const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const game = require('../game');
const { finalizeAttempt } = require('../grading');
const challengeLib = require('../challenges');
const gradeScale = require('../gradeScale');
const config = require('../config');
const aiLimit = require('../aiLimit');
const ai = require('../aiQuestions');          // failureOf/describeFailure: one failure vocabulary
const marking = require('../aiMarking');
const photos = require('../photos');
const { pickAvatar } = require('./auth.routes');
const { authMiddleware, requireRole, publicUser, hashPassword, signViewAsToken } = require('../auth');

const router = express.Router();

// Everything here is teacher-only.
router.use(authMiddleware, requireRole('teacher'));

const TERRAINS = ['plain', 'mountain', 'snow'];

function normalizeQuestion(q) {
  q = q || {};
  const type = q.type === 'written' ? 'written' : 'mcq';
  // Per-question points (default 1). Correct MCQ earns the full points; a
  // written answer is graded 0..points by the teacher.
  let points = parseInt(q.points, 10);
  if (!Number.isFinite(points) || points < 1) points = 1;
  const base = {
    id: q.id || crypto.randomUUID(),
    type,
    question: (q.question || '').toString().trim(),
    points: Math.min(points, 100),
    explanation: (q.explanation || '').toString().trim(),
    // Offer the student a scratch whiteboard on this question (never graded).
    whiteboard: !!q.whiteboard,
  };
  // Written (ข้อเขียน) questions have no choices — the student types a free
  // answer that the teacher grades by hand later. Multiple-choice questions
  // keep their choices + correct answer index.
  if (type === 'written') return base;
  let correctIndex = Number(q.correctIndex);
  if (!Number.isInteger(correctIndex) || correctIndex < 0) correctIndex = 0;
  base.choices = (Array.isArray(q.choices) ? q.choices : []).map((c) => (c == null ? '' : c.toString()));
  base.correctIndex = correctIndex;
  return base;
}

/** A question is keepable if it has text and (for MCQ) at least two choices. */
function isUsableQuestion(q) {
  if (!q.question) return false;
  return q.type === 'written' ? true : (q.choices || []).length >= 2;
}

// Cap inline (data-URL) storyboard images so the JSON store stays reasonable.
const MAX_IMAGE_CHARS = 800 * 1024; // ~800KB of base64

/**
 * Ordered storyboard: a mix of spoken "line" steps, "video" steps and
 * "question" steps.
 *
 * A question step is NOT graded. The student answers it in the middle of the
 * story, Kru CJ reads the answer for the teacher (src/aiDiagnosis.js), and both
 * land in Student Logs. It keeps a stable `id` because each student's answer is
 * stored against it (`storyAnswers.stepId`) — re-saving the level must not
 * orphan the answers already given, so the editor sends the id back.
 */
function normalizeStoryboard(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((it) => {
      it = it || {};
      if (it.type === 'video') {
        return { type: 'video', url: (it.url || '').toString().trim(), title: (it.title || '').toString().trim() };
      }
      if (it.type === 'question') {
        let image = (it.image || '').toString();
        if (image.length > MAX_IMAGE_CHARS) image = '';
        return {
          type: 'question',
          id: (it.id || '').toString().slice(0, 80) || crypto.randomUUID(),
          question: (it.question || '').toString().trim().slice(0, 4000),
          image,
          // The answer the teacher hopes for, and their instruction to Kru CJ.
          // Teacher-only: lessons.routes.js buildSteps never sends either.
          expected: (it.expected || '').toString().trim().slice(0, 2000),
          aiNote: (it.aiNote || '').toString().trim().slice(0, 800),
          whiteboard: !!it.whiteboard,
        };
      }
      let image = (it.image || '').toString();
      if (image.length > MAX_IMAGE_CHARS) image = ''; // drop oversized uploads
      return {
        type: 'line',
        character: (it.character || 'Kru CJ').toString().trim() || 'Kru CJ',
        mood: (it.mood || 'happy').toString(),
        text: (it.text || '').toString(),
        image,
      };
    })
    .filter((it) => {
      if (it.type === 'video') return it.url;
      if (it.type === 'question') return it.question || it.image;
      return it.text.trim() || it.image;
    });
}

function normalizeLesson(body, existing) {
  const lesson = existing || { id: crypto.randomUUID(), createdAt: new Date().toISOString() };
  lesson.title = (body.title || '').toString().trim() || 'Untitled Level';
  lesson.description = (body.description || '').toString().trim();
  lesson.terrain = TERRAINS.includes(body.terrain) ? body.terrain : 'plain';
  lesson.icon = (body.icon || '🧪').toString().trim() || '🧪';

  lesson.storyboard = normalizeStoryboard(body.storyboard);

  // Which of the two level activities comes first for the student: the
  // storyboard, or the pre-test? (The second one stays locked until the first
  // is finished — see game.activityState.)
  lesson.flow = game.FLOWS.includes(body.flow) ? body.flow : 'story-first';

  // Per-lesson quiz timer (seconds). 0 = no timer. Capped at 1 hour.
  let timeLimit = parseInt(body.timeLimit, 10);
  if (!Number.isFinite(timeLimit) || timeLimit < 0) timeLimit = 0;
  lesson.timeLimit = Math.min(timeLimit, 3600);

  // One question set per test (there is no student difficulty any more). Any
  // easy/medium/hard sets the body still carries are merged, never dropped,
  // and the result lives in `easy` — see game.questionSet.
  const oneSet = (qz) => ({
    easy: game.questionSet(qz).map(normalizeQuestion).filter(isUsableQuestion),
    medium: [],
    hard: [],
  });
  lesson.quizzes = oneSet(body.quizzes);

  // Post-test: built separately from the pre-test, locked until the teacher
  // opens it. Keep the current open/closed state when re-saving the lesson.
  const pt = body.postTest || {};
  const ptq = pt.quizzes || {};
  let ptTime = parseInt(pt.timeLimit, 10);
  if (!Number.isFinite(ptTime) || ptTime < 0) ptTime = 0;
  lesson.postTest = {
    open: !!(lesson.postTest && lesson.postTest.open),
    timeLimit: Math.min(ptTime, 3600),
    quizzes: oneSet(ptq),
  };

  // Per-level access gate (managed via its own endpoint; default to auto).
  if (!lesson.gate) lesson.gate = { mode: 'auto', openAt: null };
  // Peer/teacher rating criteria (managed via its own endpoint; preserve).
  if (!Array.isArray(lesson.ratingCriteria)) lesson.ratingCriteria = [];

  lesson.updatedAt = new Date().toISOString();
  return lesson;
}

function nextOrder() {
  const lessons = db.all('lessons');
  return lessons.reduce((max, l) => Math.max(max, l.order || 0), 0) + 1;
}

/* ----------------------------- Lessons CRUD ----------------------------- */

router.get('/lessons', (req, res) => {
  const lessons = db.all('lessons').slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  res.json({ lessons });
});

router.get('/lessons/:id', (req, res) => {
  const lesson = db.findById('lessons', req.params.id);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  res.json({ lesson });
});

/**
 * GET /api/teacher/lessons/:id/overview — how the class is getting on with one
 * level, for the level page in the console: who has read the story, taken
 * each test, and how busy its assignment board is. Counts only; the names
 * live in Student Logs. The teacher's own test account is left out.
 */
router.get('/lessons/:id/overview', (req, res) => {
  const lesson = db.findById('lessons', req.params.id);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  const students = db.filter('users', (u) => u.role === 'student' && !u.practice);
  const out = {
    students: students.length,
    storyDone: 0, storyReading: 0,
    preTaken: 0, prePassed: 0,
    postTaken: 0, postPassed: 0,
  };
  students.forEach((u) => {
    const p = (u.progress || {})[lesson.id] || {};
    if (p.storyDone) out.storyDone += 1;
    else if (p.storyAt && p.storyAt.index > 0) out.storyReading += 1;
    if (p.attempts || p.awaitingGrading) out.preTaken += 1;
    if (p.passed) out.prePassed += 1;
    const post = p.post || {};
    if (post.attempts || post.awaitingGrading) out.postTaken += 1;
    if (post.passed) out.postPassed += 1;
  });
  const posts = db.filter('posts', (x) => x.lessonId === lesson.id);
  out.posts = posts.length;
  out.studentPosts = posts.filter((x) => !x.isAssignment).length;
  res.json({ overview: out });
});

router.post('/lessons', (req, res) => {
  const lesson = normalizeLesson(req.body || {}, null);
  lesson.order = Number.isFinite(req.body && req.body.order) ? req.body.order : nextOrder();
  db.insert('lessons', lesson);
  res.status(201).json({ lesson });
});

router.put('/lessons/:id', (req, res) => {
  const existing = db.findById('lessons', req.params.id);
  if (!existing) return res.status(404).json({ error: 'Level not found.' });
  normalizeLesson(req.body || {}, existing);
  if (Number.isFinite(req.body && req.body.order)) existing.order = req.body.order;
  db.save();
  res.json({ lesson: existing });
});

router.delete('/lessons/:id', (req, res) => {
  const ok = db.remove('lessons', req.params.id);
  if (!ok) return res.status(404).json({ error: 'Level not found.' });
  res.json({ ok: true });
});

/** Move a level earlier/later in the adventure by swapping order with a neighbour. */
router.post('/lessons/:id/move', (req, res) => {
  const dir = (req.body && req.body.direction) === 'up' ? -1 : 1;
  const lessons = db.all('lessons').slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const i = lessons.findIndex((l) => l.id === req.params.id);
  if (i === -1) return res.status(404).json({ error: 'Level not found.' });
  const j = i + dir;
  if (j < 0 || j >= lessons.length) return res.json({ ok: true }); // already at the edge
  const a = lessons[i];
  const b = lessons[j];
  const tmp = a.order;
  a.order = b.order;
  b.order = tmp;
  db.save();
  res.json({ ok: true });
});

/** Set a level's access gate: auto (normal progression), locked, or scheduled. */
router.post('/lessons/:id/gate', (req, res) => {
  const lesson = db.findById('lessons', req.params.id);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  const body = req.body || {};
  const mode = ['auto', 'locked', 'scheduled'].includes(body.mode) ? body.mode : 'auto';
  let openAt = null;
  if (mode === 'scheduled') {
    const ts = Date.parse(body.openAt);
    if (Number.isNaN(ts)) return res.status(400).json({ error: 'Please pick a valid date & time.' });
    openAt = new Date(ts).toISOString();
  }
  lesson.gate = { mode, openAt };
  db.save();
  res.json({ ok: true, gate: lesson.gate });
});

/** Set the peer/teacher rating criteria for a level's student works. */
router.post('/lessons/:id/criteria', (req, res) => {
  const lesson = db.findById('lessons', req.params.id);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  const arr = Array.isArray(req.body && req.body.criteria) ? req.body.criteria : [];
  lesson.ratingCriteria = arr
    .map((c) => ({ id: (c && c.id) || crypto.randomUUID(), label: ((c && c.label) || '').toString().trim().slice(0, 80) }))
    .filter((c) => c.label)
    .slice(0, 8); // keep the rubric focused
  db.save();
  res.json({ ok: true, criteria: lesson.ratingCriteria });
});

/** Open or close the post-test for every student on this level. */
router.post('/lessons/:id/posttest-open', (req, res) => {
  const lesson = db.findById('lessons', req.params.id);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  lesson.postTest = lesson.postTest || { open: false, timeLimit: 0, quizzes: { easy: [], medium: [], hard: [] } };
  const open = !!(req.body && req.body.open);
  // Opening an empty post-test would show students a test with nothing in it.
  // Closing is always allowed.
  const q = lesson.postTest.quizzes || {};
  const count = ['easy', 'medium', 'hard'].reduce((n, k) => n + ((q[k] || []).length), 0);
  if (open && !count) return res.status(400).json({ error: 'Add and save post-test questions before opening it.' });
  lesson.postTest.open = open;
  db.save();
  res.json({ ok: true, open: lesson.postTest.open });
});

/* --------------------------- Student management -------------------------- */

function studentSummary(u) {
  const progress = u.progress || {};
  const completed = Object.values(progress).filter((p) => p.passed).length;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    points: u.points || 0,
    earnedPoints: u.earnedPoints || 0,
    bonusPoints: u.bonusPoints || 0,
    certificates: (u.certificates || []).length,
    levelsCompleted: completed,
    avatar: u.avatar || '🧑‍🎓',
    photo: u.photo || null,           // set when they uploaded one, worn or not
    practice: !!u.practice,
    createdAt: u.createdAt,
  };
}

router.get('/students', (req, res) => {
  const students = db
    .filter('users', (u) => u.role === 'student')
    .map(studentSummary)
    .sort((a, b) => b.points - a.points);
  res.json({ students });
});

router.put('/students/:id', (req, res) => {
  const user = db.findById('users', req.params.id);
  if (!user || user.role !== 'student') return res.status(404).json({ error: 'Student not found.' });

  const body = req.body || {};
  if (typeof body.name === 'string' && body.name.trim()) user.name = body.name.trim();

  // "Update ranking" — set an absolute point total via a bonus adjustment.
  if (body.points !== undefined && body.points !== null && !Number.isNaN(Number(body.points))) {
    const target = Math.max(0, Math.round(Number(body.points)));
    user.bonusPoints = target - (user.earnedPoints || 0);
  }
  game.recalcPoints(user);
  db.save();
  res.json({ student: studentSummary(user) });
});

/** Reset a student's password (teacher sets a fresh one for them). */
router.post('/students/:id/password', (req, res) => {
  const user = db.findById('users', req.params.id);
  if (!user || user.role !== 'student') return res.status(404).json({ error: 'Student not found.' });
  const password = ((req.body || {}).password || '').toString();
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  user.passwordHash = hashPassword(password);
  db.save();
  res.json({ ok: true });
});

/** Switch to this teacher's own test student account, creating it the first
 *  time. One per teacher, linked by `practiceOf`. It is a real student
 *  account (so every student page and rule applies), but `practice: true`
 *  keeps it off the class leaderboard, the gradebook and coin battles with
 *  real students. Its password is random and never shown: the only way in
 *  is this switch. */
router.post('/practice-student', (req, res) => {
  let user = db.find('users', (u) => u.role === 'student' && u.practiceOf === req.user.id);
  if (!user) {
    user = {
      id: crypto.randomUUID(),
      role: 'student',
      practice: true,
      practiceOf: req.user.id,
      name: `${req.user.name || 'Teacher'} (Test)`,
      email: `test-${req.user.id}@practice.local`,
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      progress: {},
      certificates: [],
      earnedPoints: 0,
      bonusPoints: 0,
      points: 0,
      avatar: 's1',
      createdAt: new Date().toISOString(),
    };
    game.recalcPoints(user);
    db.insert('users', user);
  }
  res.json({ token: signViewAsToken(user, req.user), user: publicUser(user) });
});

router.delete('/students/:id', async (req, res, next) => {
  const user = db.findById('users', req.params.id);
  if (!user || user.role !== 'student') return res.status(404).json({ error: 'Student not found.' });
  try {
    await photos.clearPhoto(user, 's1');
    db.remove('users', req.params.id);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/** Take down a student's uploaded picture. Their classmates see it on the
 *  leaderboard, in battles and on the board, so the teacher can remove it. */
router.delete('/students/:id/photo', async (req, res, next) => {
  const user = db.findById('users', req.params.id);
  if (!user || user.role !== 'student') return res.status(404).json({ error: 'Student not found.' });
  try {
    res.json({ student: studentSummary(await photos.clearPhoto(user, pickAvatar(user.name))) });
  } catch (err) { next(err); }
});

/* ------------------------------ Gradebook -------------------------------- */
/* A spreadsheet-style gradebook. Columns are grade items the teacher defines
   (e.g. "L1 Assignment", "L1 Post-test", "Midterm"); each student's score per
   column is stored on the user as `grades[columnId]`. Fully manual, so it never
   interferes with the auto-graded tests — the teacher has full control. */

function gradebookColumns() {
  return db.all('gradebook').slice().sort((a, b) => (a.order || 0) - (b.order || 0));
}
function gradebookRows() {
  return db
    .filter('users', (u) => u.role === 'student' && !u.practice) // a teacher's test account is not a grade
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    .map((u) => ({ id: u.id, name: u.name, avatar: u.avatar || '🧑‍🎓', grades: u.grades || {} }));
}

/** Each student's attendance rate, for the "not eligible" (มส) rule. */
function attendanceRates() {
  const { tally } = require('./attendance.routes');
  const all = db.all('attendance');
  const out = {};
  if (!all.length) return out;
  db.filter('users', (u) => u.role === 'student' && !u.practice).forEach((u) => {
    const t = tally(u.id, all);
    out[u.id] = { rate: t.rate, marked: t.marked, present: t.present, late: t.late, absent: t.absent, leave: t.leave };
  });
  return out;
}

router.get('/gradebook', (req, res) => {
  res.json({
    columns: gradebookColumns(),
    rows: gradebookRows(),
    settings: gradeScale.getSettings(db),
    attendance: attendanceRates(),
  });
});

/** Grade cut-offs and the attendance rule (src/gradeScale.js). */
router.post('/gradebook/settings', (req, res) => {
  const next = gradeScale.normalizeSettings(req.body);
  const old = db.findById('settings', 'grading');
  if (old) Object.assign(old, next);
  else db.insert('settings', next);
  db.save();
  res.json({ settings: gradeScale.getSettings(db) });
});

/** Bulk-save the column list (add / rename / reorder / delete / set max). */
router.post('/gradebook/columns', (req, res) => {
  const arr = Array.isArray(req.body && req.body.columns) ? req.body.columns : [];
  const cols = arr.slice(0, 40).map((c, i) => {
    let max = Number(c && c.max);
    if (!Number.isFinite(max) || max < 1) max = 100;
    const col = {
      id: (c && c.id) || crypto.randomUUID(),
      name: ((c && c.name) || '').toString().trim().slice(0, 60) || 'Untitled',
      max: Math.min(Math.round(max), 100000),
      order: i,
    };
    // Optional share of the final grade, in percent. Blank = raw points.
    const w = c && c.weight !== '' && c.weight != null ? Number(c.weight) : NaN;
    if (Number.isFinite(w) && w >= 0) col.weight = Math.min(Math.round(w * 100) / 100, 1000);
    // An imported column remembers what it was imported from (server-side
    // only, so the client cannot forge it), so importing again updates it.
    const old = c && c.id && db.findById('gradebook', c.id);
    if (old && old.source) col.source = old.source;
    return col;
  });
  const keep = new Set(cols.map((c) => c.id));
  // Drop scores that belonged to removed columns.
  db.filter('users', (u) => u.role === 'student').forEach((u) => {
    if (u.grades) Object.keys(u.grades).forEach((cid) => { if (!keep.has(cid)) delete u.grades[cid]; });
  });
  const live = db.all('gradebook');
  live.length = 0;
  cols.forEach((c) => live.push(c));
  db.save();
  res.json({ columns: gradebookColumns() });
});

/** Set (or clear) one student's score for one column. */
router.post('/gradebook/score', (req, res) => {
  const body = req.body || {};
  const col = db.findById('gradebook', body.columnId);
  if (!col) return res.status(404).json({ error: 'Grade column not found.' });
  const user = db.findById('users', body.studentId);
  if (!user || user.role !== 'student') return res.status(404).json({ error: 'Student not found.' });
  user.grades = user.grades || {};
  if (body.score === '' || body.score === null || body.score === undefined) {
    delete user.grades[body.columnId];
  } else {
    let v = Number(body.score);
    if (!Number.isFinite(v) || v < 0) return res.status(400).json({ error: 'Score must be 0 or more.' });
    user.grades[body.columnId] = Math.min(Math.round(v * 100) / 100, 100000);
  }
  db.save();
  res.json({ ok: true, score: user.grades[body.columnId] == null ? null : user.grades[body.columnId] });
});

/** Create a column pre-filled from a level's pre-test or post-test best scores,
 *  or from the points students earned on one challenge.
 *
 *  Importing the same source again UPDATES its column instead of adding a
 *  second one: an import is a snapshot, and re-importing is how a teacher
 *  refreshes it after more marking. (It used to add a duplicate every time.)
 *  A student who never took the test or handed in the challenge gets an empty
 *  cell, not a 0 — "not done" and "scored nothing" are different things. */
function importColumn(source, name, max) {
  let col = db.find('gradebook', (c) => c.source === source);
  const updated = !!col;
  if (col) col.max = max; // keep the name: the teacher may have renamed it
  else {
    col = { id: crypto.randomUUID(), name, max, order: db.all('gradebook').length, source };
    db.insert('gradebook', col);
  }
  return { col, updated };
}
function setImported(u, colId, score) {
  u.grades = u.grades || {};
  if (score == null) delete u.grades[colId];
  else u.grades[colId] = score;
}

router.post('/gradebook/import', (req, res) => {
  const body = req.body || {};

  // Challenge import: one column holding each student's earned challenge points.
  if (body.challengeId) {
    const challenge = db.findById('challenges', body.challengeId);
    if (!challenge) return res.status(404).json({ error: 'Challenge not found.' });
    const { col, updated } = importColumn('challenge:' + challenge.id,
      `${challenge.icon || '🧩'} ${challenge.title}`.trim().slice(0, 60),
      Math.max(1, challengeLib.maxPoints(challenge)));
    db.filter('users', (u) => u.role === 'student').forEach((u) => {
      const sub = db.find('challengeSubmissions', (s) => s.challengeId === challenge.id && s.userId === u.id);
      // Never handed it in: empty cell for the teacher.
      setImported(u, col.id, !sub ? null : sub.status === 'graded' ? (sub.earned || 0) : (sub.autoEarned || 0));
    });
    db.save();
    return res.json({ columns: gradebookColumns(), rows: gradebookRows(), updated });
  }

  const lesson = db.findById('lessons', body.lessonId);
  if (!lesson) return res.status(404).json({ error: 'Level not found.' });
  const src = body.source === 'pre' ? 'pre' : 'post';
  const { col, updated } = importColumn(src + ':' + lesson.id,
    `${lesson.icon || ''} ${lesson.title} — ${src === 'pre' ? 'Pre-test' : 'Post-test'}`.trim().slice(0, 60), 100);
  db.filter('users', (u) => u.role === 'student').forEach((u) => {
    const p = (u.progress || {})[lesson.id] || {};
    const t = src === 'pre' ? p : (p.post || {});
    // Same "has taken it" test as the level page's class counts.
    setImported(u, col.id, t.attempts ? (t.bestScore || 0) : null);
  });
  db.save();
  res.json({ columns: gradebookColumns(), rows: gradebookRows(), updated });
});

/* ------------------------- Written-answer grading ------------------------ */

/** Public shape of a pending submission for the grading queue. */
function submissionView(s) {
  return {
    id: s.id,
    userName: s.userName,
    userAvatar: s.userAvatar || '🧑‍🎓',
    lessonId: s.lessonId,
    lessonTitle: s.lessonTitle,
    lessonIcon: s.lessonIcon || '🧪',
    mode: s.mode,
    total: s.total,
    mcqCorrect: s.mcqCorrect,
    mcqTotal: s.mcqTotal,
    mcqPoints: s.mcqPoints || 0,      // points already earned from auto-graded MCQs
    maxPoints: s.maxPoints || 0,      // total points possible on this attempt
    written: (s.written || []).map((w) => ({
      questionId: w.questionId,
      question: w.question,
      guide: w.guide || '',
      answer: w.answer || '',
      points: w.points || 1,          // max points the teacher may award for this answer
      ai: w.ai || null,               // Kru CJ's suggestion, if the teacher asked for one
    })),
    createdAt: s.createdAt,
  };
}

/** GET /api/teacher/submissions — written answers still waiting to be graded. */
router.get('/submissions', (req, res) => {
  const pending = db
    .filter('submissions', (s) => s.status === 'pending')
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) // oldest first
    .map(submissionView);
  res.json({ submissions: pending });
});

/**
 * POST /api/teacher/submissions/:id/ai-mark — Kru CJ suggests marks for a
 * pre/post-test's written answers. Body: { questionId?, expected?, note?, lang }.
 *
 * Same rules as challenge AI marking: it only SUGGESTS (w.ai) and never writes
 * `awarded` or grades the attempt — the teacher's Save does that. The
 * teacher's expected answer is the standard; it comes from the dialog
 * (`expected`) or, if not typed there, the question's answer guide. With
 * neither, nothing is marked. `questionId` limits it to one question, which
 * is how the by-question marking screen asks: one question, every student.
 */
router.post('/submissions/:id/ai-mark', async (req, res) => {
  if (!config.aiEnabled()) return res.status(503).json({ error: 'AI_DISABLED' });
  const sub = db.findById('submissions', req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  if (sub.status === 'graded') return res.status(400).json({ error: 'This submission was already graded.' });
  const body = req.body || {};
  const only = body.questionId ? String(body.questionId) : null;
  const items = (sub.written || [])
    .filter((w) => w.awarded == null && (!only || w.questionId === only))
    .map((w) => ({
      questionId: w.questionId,
      question: w.question,
      rubric: String(typeof body.expected === 'string' ? body.expected : (w.guide || '')).slice(0, 2000),
      aiNote: String(typeof body.note === 'string' ? body.note : '').slice(0, 800),
      expected: '',
      points: w.points || 1,
      answer: w.answer || '',
    }))
    .filter((it) => it.rubric.trim());
  if (!items.length) return res.status(400).json({ error: 'NO_RUBRIC_QUESTIONS' });
  const lang = body.lang === 'th' ? 'th' : 'en';

  // Spend the allowance BEFORE the await — see the note in aiLimit.take().
  try {
    aiLimit.take(req.user, 'mark');
  } catch (err) {
    if (err.code === 'AI_DAILY_LIMIT') {
      return res.status(429).json({ error: 'AI_DAILY_LIMIT', ...aiLimit.statusOf(req.user, 'mark') });
    }
    throw err;
  }
  db.save();
  await db.flush();

  try {
    const lesson = db.findById('lessons', sub.lessonId);
    const out = await marking.markSubmission({
      challengeTitle: `${lesson ? lesson.title : sub.lessonTitle || ''} — ${sub.mode === 'pre' ? 'Pre-test' : 'Post-test'}`,
      items,
      lang,
    });
    // Re-find after the await: on Postgres the store may have been re-read.
    const live = db.findById('submissions', sub.id) || sub;
    const at = new Date().toISOString();
    let marked = 0;
    out.marks.forEach((mk) => {
      const w = (live.written || []).find((x) => x.questionId === mk.questionId);
      if (!w || w.awarded != null) return;
      // A SUGGESTION. `w.awarded` is deliberately not touched.
      w.ai = { score: mk.score, outOf: mk.outOf, feedback: mk.feedback, criteria: mk.criteria, rubricSilent: mk.rubricSilent, at };
      marked++;
    });
    db.save();
    res.json({ marked, marks: out.marks, ...aiLimit.statusOf(req.user, 'mark') });
  } catch (err) {
    const liveUser = db.findById('users', req.user.id) || req.user;
    aiLimit.refund(liveUser, 'mark');   // the teacher got nothing
    db.save();
    console.error('[ai/test-mark]', ai.describeFailure(err));
    const { status, code } = ai.failureOf(err);
    res.status(status).json({ error: code, ...aiLimit.statusOf(req.user, 'mark') });
  }
});

/**
 * POST /api/teacher/submissions/:id/grade
 * body: { scores: { [questionId]: number } }
 * The teacher awards each written answer a numeric score (0..question points).
 * That is added to the auto-graded MCQ points and finalises the student's
 * attempt (score, pass/fail, points, certificate) against the total possible.
 */
router.post('/submissions/:id/grade', (req, res) => {
  const sub = db.findById('submissions', req.params.id);
  if (!sub) return res.status(404).json({ error: 'Submission not found.' });
  if (sub.status === 'graded') return res.status(400).json({ error: 'This submission was already graded.' });

  const scores = (req.body && req.body.scores) || {};
  let writtenPoints = 0;
  (sub.written || []).forEach((w) => {
    const max = w.points || 1;
    let v = Math.round(Number(scores[w.questionId]));
    if (!Number.isFinite(v) || v < 0) v = 0;
    if (v > max) v = max;
    w.awarded = v;
    writtenPoints += v;
  });

  const user = db.findById('users', sub.userId);
  const lesson = db.findById('lessons', sub.lessonId);
  if (!user || lesson === undefined || !lesson) {
    // Student or level was deleted — just close the submission out.
    sub.status = 'graded';
    sub.gradedAt = new Date().toISOString();
    db.save();
    return res.json({ ok: true, finalized: false });
  }

  const earned = (sub.mcqPoints || 0) + writtenPoints;
  const max = sub.maxPoints || 0;
  const result = finalizeAttempt(user, lesson, sub.mode, earned, max);

  sub.status = 'graded';
  sub.gradedAt = new Date().toISOString();
  sub.writtenPoints = writtenPoints;
  sub.finalEarned = earned;
  sub.score = result.score;
  sub.passed = result.passed;
  db.save();

  res.json({ ok: true, finalized: true, result });
});

module.exports = router;
