/**
 * Live Quiz — HTTP.
 *
 * Two routers, mounted in different places on purpose (see server.js):
 *
 *   fastRouter     /api/live          the game in progress. Mounted BEFORE the
 *                                     middleware that reloads the whole database
 *                                     on every request, because thirty phones
 *                                     poll it every second. It reads and writes
 *                                     the live store (src/liveStore.js) only,
 *                                     never the document store.
 *
 *   teacherRouter  /api/teacher/live  quiz sets, starting a game, and saving a
 *                                     finished game's results and gradebook
 *                                     column. Normal routes: fresh data in,
 *                                     durable write before the reply.
 */
const crypto = require('crypto');
const express = require('express');
const jwt = require('jsonwebtoken');
const db = require('../db');
const live = require('../live');
const store = require('../liveStore');
const game = require('../game');
const { authMiddleware, requireRole, JWT_SECRET } = require('../auth');

/* ================================================================== *
 * Fast router: the game in progress
 * ================================================================== */
const fastRouter = express.Router();

/**
 * Sign-in for the fast routes. The same check as authMiddleware, without the
 * per-request database reload: the database is loaded once per process, and
 * only re-read when a token names someone this copy has not met yet (a
 * student who signed up on another serverless instance a minute ago).
 */
async function liveAuth(req, res, next) {
  try {
    await db.ready();
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'You need to log in first.' });
    let payload;
    try { payload = jwt.verify(token, JWT_SECRET); }
    catch { return res.status(401).json({ error: 'Your session has expired. Please log in again.' }); }
    let user = db.findById('users', payload.id);
    if (!user && db.backend === 'postgres') {
      await db.refresh();
      user = db.findById('users', payload.id);
    }
    if (!user) return res.status(401).json({ error: 'Your account no longer exists.' });
    req.user = user;
    res.set('Cache-Control', 'no-store');
    next();
  } catch (err) { next(err); }
}
fastRouter.use(liveAuth);

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const cleanCode = (v) => String(v || '').replace(/\D/g, '').slice(0, 6);
const only = (role) => (req, res, next) =>
  (req.user.role === role ? next() : res.status(403).json({ error: 'You do not have permission to do that.' }));

/** Players who are still in (joined and not removed by the host). */
function activePlayers(g, players) {
  const kicked = new Set(g.kicked || []);
  return Object.fromEntries(Object.entries(players).filter(([uid]) => !kicked.has(uid)));
}

/**
 * Move a question on to its reveal once the clock has run out or everyone has
 * answered. Called from the host's poll (the host screen drives the game); a
 * phone never changes the game, so the game row has exactly one writer.
 */
async function tick(g) {
  if (g.phase !== 'question') return g;
  const players = activePlayers(g, await store.getPlayers(g.code));
  const answered = await store.countAnswers(g.code, g.q);
  if (!live.questionOver(g, answered, Object.keys(players).length)) return g;
  live.revealQuestion(g, players, await store.getAnswers(g.code, g.q));
  await store.saveGame(g);
  return g;
}

/** Everything the host screen draws, in one reply. */
async function hostView(g) {
  const players = activePlayers(g, await store.getPlayers(g.code));
  const list = Object.entries(players).map(([id, p]) => ({ id, name: p.name, avatar: p.avatar }));
  const q = g.q >= 0 ? g.questions[g.q] : null;
  const answered = g.phase === 'question' ? await store.countAnswers(g.code, g.q) : 0;
  return {
    now: Date.now(),
    game: {
      id: g.id, code: g.code, title: g.title, phase: g.phase, q: g.q, total: g.questions.length,
      qShownAt: g.qShownAt, qOpenAt: g.qOpenAt, qEndsAt: g.qEndsAt, locked: !!g.locked,
      version: g.version, savedResultId: g.savedResultId || null, startedAt: g.startedAt, endedAt: g.endedAt,
    },
    question: q,                         // the host sees the key: it is the projector, at the reveal
    players: list,
    answered,
    reveal: g.reveal,
    totals: g.totals,
    perQuestion: g.perQuestion,
    // The questions played so far, for the per-question tab (text only).
    asked: g.questions.slice(0, g.perQuestion.length).map((x) => String(x.question).slice(0, 140)),
    top: g.phase === 'lobby' ? [] : live.topList(g, 10),
    playerCount: list.length,
  };
}

fastRouter.get('/host/:code', only('teacher'), wrap(async (req, res) => {
  let g = await store.getGame(cleanCode(req.params.code));
  if (!g) return res.status(404).json({ error: 'That game has finished or does not exist.' });
  g = await tick(g);
  res.json(await hostView(g));
}));

fastRouter.post('/host/:code/:action', only('teacher'), wrap(async (req, res) => {
  const g = await store.getGame(cleanCode(req.params.code));
  if (!g) return res.status(404).json({ error: 'That game has finished or does not exist.' });
  const action = req.params.action;
  const players = activePlayers(g, await store.getPlayers(g.code));
  const count = Object.keys(players).length;

  if (action === 'start') {
    if (g.phase !== 'lobby') return res.status(409).json({ error: 'The game has already started.' });
    if (!count) return res.status(400).json({ error: 'Wait for at least one player to join.' });
    live.openQuestion(g, 0);
  } else if (action === 'reveal') {
    if (g.phase !== 'question') return res.status(409).json({ error: 'There is no question to close.' });
    live.revealQuestion(g, players, await store.getAnswers(g.code, g.q));
  } else if (action === 'ranking') {
    if (g.phase !== 'reveal') return res.status(409).json({ error: 'Show the answer first.' });
    g.phase = 'ranking';
    live.touch(g);
  } else if (action === 'next') {
    if (g.phase !== 'reveal' && g.phase !== 'ranking') return res.status(409).json({ error: 'Finish this question first.' });
    if (g.q + 1 >= g.questions.length) {
      g.phase = 'ended';
      g.endedAt = new Date().toISOString();
      live.touch(g);
    } else {
      live.openQuestion(g, g.q + 1);
    }
  } else if (action === 'end') {
    if (g.phase === 'question') live.revealQuestion(g, players, await store.getAnswers(g.code, g.q));
    g.phase = 'ended';
    g.endedAt = g.endedAt || new Date().toISOString();
    live.touch(g);
  } else if (action === 'lock' || action === 'unlock') {
    g.locked = action === 'lock';
    live.touch(g);
  } else if (action === 'kick') {
    const uid = String((req.body || {}).userId || '');
    if (!uid) return res.status(400).json({ error: 'Who should be removed?' });
    g.kicked = [...new Set([...(g.kicked || []), uid])];
    delete g.board[uid];
    live.rankBoard(g.board);
    live.touch(g);
  } else {
    return res.status(404).json({ error: 'Unknown action.' });
  }
  await store.saveGame(g);
  res.json(await hostView(g));
}));

/** A phone joins with the code. Signed-in students only: the score is theirs. */
fastRouter.post('/join', only('student'), wrap(async (req, res) => {
  const code = cleanCode((req.body || {}).code);
  const g = code.length === 6 && await store.getGame(code);
  if (!g || g.phase === 'ended') return res.status(404).json({ error: 'No game is running with that code.' });
  if ((g.kicked || []).includes(req.user.id)) return res.status(403).json({ error: 'The teacher removed you from this game.' });
  const mine = await store.getPlayer(code, req.user.id);
  if (!mine) {
    if (g.locked) return res.status(423).json({ error: 'The teacher has locked this game. Ask them to let you in.' });
    const players = await store.getPlayers(code);
    if (Object.keys(players).length >= live.MAX_PLAYERS) return res.status(409).json({ error: 'This game is full.' });
    await store.addPlayer(code, req.user.id, {
      name: req.user.name, avatar: req.user.avatar || '', joinedAt: new Date().toISOString(),
    });
  }
  res.json({ ok: true, code, title: g.title });
}));

/** What a phone shows right now. */
fastRouter.get('/play/:code', only('student'), wrap(async (req, res) => {
  const code = cleanCode(req.params.code);
  const g = await store.getGame(code);
  if (!g) return res.status(404).json({ error: 'That game has finished.' });
  const uid = req.user.id;
  if ((g.kicked || []).includes(uid)) return res.status(403).json({ error: 'The teacher removed you from this game.' });
  const me = await store.getPlayer(code, uid);
  if (!me) return res.status(404).json({ error: 'You are not in this game. Join with the code first.' });

  const out = {
    now: Date.now(),
    code, title: g.title, phase: g.phase, q: g.q, total: g.questions.length,
    qShownAt: g.qShownAt, qOpenAt: g.qOpenAt, qEndsAt: g.qEndsAt,
    version: g.version,
    me: { name: me.name, avatar: me.avatar },
  };
  const row = g.board[uid];
  if (row) out.standing = { ...live.publicRow(row), last: row.last, players: Object.keys(g.board).length };
  if (g.phase === 'question') {
    out.question = live.questionForPlayer(g.questions[g.q]);
    out.myAnswer = await store.getAnswer(code, g.q, uid);
  } else if (g.phase === 'reveal' || g.phase === 'ranking') {
    const q = g.questions[g.q];
    out.question = { ...live.questionForPlayer(q), correctIndex: q.correctIndex };
  }
  if (g.phase === 'lobby') out.playerCount = Object.keys(await store.getPlayers(code)).length;
  res.json(out);
}));

fastRouter.post('/play/:code/answer', only('student'), wrap(async (req, res) => {
  const now = Date.now();
  const code = cleanCode(req.params.code);
  const g = await store.getGame(code);
  if (!g) return res.status(404).json({ error: 'That game has finished.' });
  const body = req.body || {};
  if (g.phase !== 'question' || Number(body.q) !== g.q) return res.status(409).json({ error: 'Too late — that question has closed.' });
  if (!(await store.getPlayer(code, req.user.id)) || (g.kicked || []).includes(req.user.id)) {
    return res.status(403).json({ error: 'You are not in this game.' });
  }
  if (now < g.qOpenAt - 250) return res.status(409).json({ error: 'Answers are not open yet.' });
  if (now > g.qEndsAt + live.GRACE_MS) return res.status(409).json({ error: 'Too late — time is up.' });
  const choice = Number(body.choice);
  const q = g.questions[g.q];
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.choices.length) {
    return res.status(400).json({ error: 'Pick one of the answers.' });
  }
  const ms = Math.max(0, Math.min(now - g.qOpenAt, q.timeLimit * 1000));
  const stored = await store.addAnswer(code, g.q, req.user.id, { choice, ms });
  // The first answer counts. A second tap is not an error, it just changes nothing.
  res.json({ ok: true, locked: true, changed: stored, myAnswer: await store.getAnswer(code, g.q, req.user.id) });
}));

/* ================================================================== *
 * Teacher router: quiz sets, games, results
 * ================================================================== */
const teacherRouter = express.Router();
teacherRouter.use(authMiddleware, requireRole('teacher'));

function quizSummary(qz) {
  return {
    id: qz.id, title: qz.title, count: (qz.questions || []).length,
    seconds: (qz.questions || []).reduce((s, q) => s + (q.timeLimit || 0), 0),
    createdAt: qz.createdAt, updatedAt: qz.updatedAt,
    plays: db.filter('liveResults', (r) => r.quizId === qz.id).length,
  };
}

function resultSummary(r) {
  const n = r.players.length;
  // Out of every answer the class could have given: a question left blank
  // counts against it, the same way the big screen's "answered right" does.
  const possible = n * r.questions.length;
  return {
    id: r.id, quizId: r.quizId, title: r.title, startedAt: r.startedAt, endedAt: r.endedAt,
    players: n, questions: r.questions.length,
    accuracy: possible && r.totals ? Math.round((r.totals.correct / possible) * 100) : 0,
    winner: n ? { name: r.players[0].name, avatar: r.players[0].avatar, score: r.players[0].score } : null,
    gradebookColumnId: r.gradebookColumnId || null,
  };
}

teacherRouter.get('/quizzes', (req, res) => {
  const quizzes = db.all('liveQuizzes').slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .map(quizSummary);
  res.json({ quizzes, limits: live.TIME_LIMITS, maxChoices: live.MAX_CHOICES });
});

teacherRouter.get('/quizzes/:id', (req, res) => {
  const qz = db.findById('liveQuizzes', req.params.id);
  if (!qz) return res.status(404).json({ error: 'Quiz not found.' });
  res.json({ quiz: qz });
});

function saveQuiz(req, res, existing) {
  const quiz = live.normalizeQuiz(req.body);
  const problems = live.quizProblems(quiz);
  if (problems.length) return res.status(400).json({ error: 'The quiz is not ready yet.', problems });
  const now = new Date().toISOString();
  if (existing) {
    Object.assign(existing, quiz, { updatedAt: now });
    db.save();
    return res.json({ quiz: existing });
  }
  const doc = { id: crypto.randomUUID(), ...quiz, createdAt: now, updatedAt: now };
  db.insert('liveQuizzes', doc);
  res.json({ quiz: doc });
}
teacherRouter.post('/quizzes', (req, res) => saveQuiz(req, res, null));
teacherRouter.put('/quizzes/:id', (req, res) => {
  const qz = db.findById('liveQuizzes', req.params.id);
  if (!qz) return res.status(404).json({ error: 'Quiz not found.' });
  saveQuiz(req, res, qz);
});
teacherRouter.post('/quizzes/:id/duplicate', (req, res) => {
  const qz = db.findById('liveQuizzes', req.params.id);
  if (!qz) return res.status(404).json({ error: 'Quiz not found.' });
  const now = new Date().toISOString();
  const doc = {
    ...JSON.parse(JSON.stringify(qz)), id: crypto.randomUUID(),
    title: `${qz.title} (copy)`.slice(0, 80), createdAt: now, updatedAt: now,
  };
  doc.questions.forEach((q) => { q.id = crypto.randomUUID(); });
  db.insert('liveQuizzes', doc);
  res.json({ quiz: doc });
});
teacherRouter.delete('/quizzes/:id', (req, res) => {
  if (!db.remove('liveQuizzes', req.params.id)) return res.status(404).json({ error: 'Quiz not found.' });
  res.json({ ok: true });
});

/**
 * Questions a teacher already wrote, ready to drop into a live quiz: a level's
 * pre-test or post-test, or a Coin Battles bank. Only multiple-choice
 * questions with 2-4 choices fit on the big screen; the rest are counted and
 * left behind, and the reply says how many.
 */
teacherRouter.post('/import', (req, res) => {
  const body = req.body || {};
  let source = [];
  if (body.source === 'battle') {
    const diff = ['easy', 'medium', 'hard'].includes(body.difficulty) ? body.difficulty : null;
    source = db.filter('battleQuestions', (q) => !diff || q.difficulty === diff);
  } else {
    const lesson = db.findById('lessons', body.lessonId);
    if (!lesson) return res.status(404).json({ error: 'Level not found.' });
    source = body.source === 'post'
      ? game.questionSet((lesson.postTest || {}).quizzes)
      : game.questionSet(lesson.quizzes);
  }
  const fits = (q) => q && (q.type || 'mcq') === 'mcq' && Array.isArray(q.choices)
    && q.choices.length >= live.MIN_CHOICES && q.choices.length <= live.MAX_CHOICES
    && q.choices.every((c) => String(c || '').trim()) && String(q.question || '').trim();
  const questions = source.filter(fits).map((q) => live.normalizeQuestion({
    question: q.question, choices: q.choices, correctIndex: q.correctIndex,
    image: q.image, timeLimit: live.DEFAULT_LIMIT,
  }));
  res.json({ questions, skipped: source.length - questions.length });
});

/** Start hosting a quiz set: a fresh game with its own code. */
teacherRouter.post('/games', async (req, res, next) => {
  try {
    const qz = db.findById('liveQuizzes', (req.body || {}).quizId);
    if (!qz) return res.status(404).json({ error: 'Quiz not found.' });
    const quiz = live.normalizeQuiz(qz);
    if (live.quizProblems(quiz).length) return res.status(400).json({ error: 'Finish this quiz before hosting it.' });
    quiz.id = qz.id;
    for (let i = 0; i < 5; i++) {
      const code = live.newCode(await store.activeCodes());
      const g = live.newGame({ code, quiz, host: req.user });
      if (await store.createGame(g)) return res.json({ code, id: g.id });
    }
    res.status(503).json({ error: 'Could not start a game just now. Try again.' });
  } catch (err) { next(err); }
});

/** Games still running (to get back to a host screen), and finished ones. */
teacherRouter.get('/games', async (req, res, next) => {
  try {
    const running = (await store.listGames())
      .filter((g) => g.phase !== 'ended' || !g.savedResultId)
      .map((g) => ({ code: g.code, title: g.title, phase: g.phase, q: g.q, total: g.questions.length,
        players: g.playerCount, createdAt: g.createdAt }))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const results = db.all('liveResults').slice()
      .sort((a, b) => String(b.endedAt || '').localeCompare(String(a.endedAt || '')))
      .map(resultSummary);
    res.json({ running, results });
  } catch (err) { next(err); }
});

/** Throw away a game that is still in the live store (nothing is saved). */
teacherRouter.delete('/games/:code', async (req, res, next) => {
  try {
    await store.deleteGame(cleanCode(req.params.code));
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ---- gradebook: one column per game, score = questions answered correctly ---- */
function gradebookColumnFor(result) {
  const source = 'live:' + result.id;
  let col = db.find('gradebook', (c) => c.source === source);
  const max = Math.max(1, result.questions.length);
  if (col) col.max = max;
  else {
    const day = String(result.endedAt || '').slice(0, 10);
    col = {
      id: crypto.randomUUID(),
      name: `Live: ${result.title} ${day}`.trim().slice(0, 60),
      max,
      order: db.all('gradebook').length,
      source,
    };
    db.insert('gradebook', col);
  }
  const played = new Map(result.players.map((p) => [p.userId, p]));
  db.filter('users', (u) => u.role === 'student' && !u.practice).forEach((u) => {
    u.grades = u.grades || {};
    const p = played.get(u.id);
    // Not in the game: an empty cell, not a 0 — "absent" and "scored nothing" differ.
    if (!p) delete u.grades[col.id];
    else u.grades[col.id] = p.correct;
  });
  result.gradebookColumnId = col.id;
  return col;
}

/**
 * Save a game: end it if it is still going, keep its results in the document
 * store, and (if asked) put each student's correct-answer count in the
 * gradebook. Saving twice updates the same record and the same column.
 */
teacherRouter.post('/games/:code/save', async (req, res, next) => {
  try {
    const code = cleanCode(req.params.code);
    const g = await store.getGame(code);
    if (!g) return res.status(404).json({ error: 'That game has finished or does not exist.' });
    if (g.phase === 'lobby' || !g.perQuestion.length) {
      return res.status(400).json({ error: 'Nobody has answered a question yet, so there is nothing to save.' });
    }
    if (g.phase !== 'ended') {
      if (g.phase === 'question') {
        const players = activePlayers(g, await store.getPlayers(code));
        live.revealQuestion(g, players, await store.getAnswers(code, g.q));
      }
      g.phase = 'ended';
      g.endedAt = new Date().toISOString();
      live.touch(g);
    }
    const result = live.buildResult(g, activePlayers(g, await store.getPlayers(code)), await store.allAnswers(code));
    const old = db.findById('liveResults', result.id);
    if (old) result.gradebookColumnId = old.gradebookColumnId || null;
    let column = null;
    if ((req.body || {}).gradebook) column = gradebookColumnFor(result);
    if (old) Object.assign(old, result);
    else db.insert('liveResults', result);
    db.save();
    g.savedResultId = result.id;
    live.touch(g);
    await store.saveGame(g);
    res.json({ result: resultSummary(result), column });
  } catch (err) { next(err); }
});

teacherRouter.get('/results/:id', (req, res) => {
  const r = db.findById('liveResults', req.params.id);
  if (!r) return res.status(404).json({ error: 'Result not found.' });
  res.json({ result: r });
});

teacherRouter.post('/results/:id/gradebook', (req, res) => {
  const r = db.findById('liveResults', req.params.id);
  if (!r) return res.status(404).json({ error: 'Result not found.' });
  const column = gradebookColumnFor(r);
  db.save();
  res.json({ result: resultSummary(r), column });
});

teacherRouter.delete('/results/:id', (req, res) => {
  if (!db.remove('liveResults', req.params.id)) return res.status(404).json({ error: 'Result not found.' });
  res.json({ ok: true });
});

module.exports = { fastRouter, teacherRouter };
