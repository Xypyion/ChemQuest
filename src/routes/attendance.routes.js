/**
 * Attendance — the register.
 *
 * A session is one lesson on one day (a teacher who sees the class twice in a
 * day adds a second session with a note such as "Period 5"). Each student's
 * mark in it is one of:
 *
 *   present · late · absent · leave (excused: sick, school activity)
 *
 * The teacher can mark by hand, or open a check-in: a four-digit code shown on
 * the projector (with a QR code) that students type on their phones. Checking
 * in within `lateAfterMin` minutes of opening marks a student present, after
 * that late. A check-in never overwrites a mark the teacher already made.
 *
 * The rate that matters at a Thai school is time attended: present + late over
 * every marked session (an excused leave is still a session missed). Below the
 * teacher's minimum (80% by default) a student is not eligible for the final
 * exam — shown as "มส" in the gradebook (src/gradeScale.js).
 *
 * Collection: `attendance` — { id, date, note, createdAt, check, marks: { userId: { status, at, by } } }
 */
const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const { authMiddleware, requireRole } = require('../auth');

const STATUSES = ['present', 'late', 'absent', 'leave'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/* ---- shared ---- */

const students = () => db.filter('users', (u) => u.role === 'student' && !u.practice)
  .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

const sessions = () => db.all('attendance').slice()
  .sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.createdAt).localeCompare(String(a.createdAt)));

function counts(session) {
  const c = { present: 0, late: 0, absent: 0, leave: 0 };
  Object.values(session.marks || {}).forEach((m) => { if (c[m.status] != null) c[m.status]++; });
  return c;
}

/** One student's totals across every session. */
function tally(userId, all) {
  const t = { present: 0, late: 0, absent: 0, leave: 0, unmarked: 0, sessions: all.length };
  all.forEach((s) => {
    const m = (s.marks || {})[userId];
    if (m && t[m.status] != null) t[m.status]++;
    else t.unmarked++;
  });
  const marked = t.present + t.late + t.absent + t.leave;
  t.marked = marked;
  // Time in class: late still came. An excused leave is still a lesson missed.
  t.rate = marked ? Math.round(((t.present + t.late) / marked) * 1000) / 10 : null;
  // For a score: late counts half.
  t.scoreRatio = marked ? (t.present + 0.5 * t.late) / marked : null;
  return t;
}

const minRate = () => require('../gradeScale').getSettings(db).minAttendance;

function checkView(check) {
  if (!check) return null;
  return { open: !!check.open, code: check.code, openedAt: check.openedAt, lateAfterMin: check.lateAfterMin, closedAt: check.closedAt || null };
}

function sessionSummary(s) {
  return { id: s.id, date: s.date, note: s.note || '', createdAt: s.createdAt, counts: counts(s), check: checkView(s.check) };
}

/* ================================================================== *
 * Teacher
 * ================================================================== */
const teacherRouter = express.Router();
teacherRouter.use(authMiddleware, requireRole('teacher'));

teacherRouter.get('/', (req, res) => {
  const all = sessions();
  const roster = students();
  res.json({
    sessions: all.map(sessionSummary),
    students: roster.map((u) => ({ id: u.id, name: u.name, avatar: u.avatar || '', ...tally(u.id, all) })),
    minRate: minRate(),
  });
});

teacherRouter.post('/sessions', (req, res) => {
  const body = req.body || {};
  const date = DATE_RE.test(body.date || '') ? body.date : new Date().toISOString().slice(0, 10);
  const doc = {
    id: crypto.randomUUID(),
    date,
    note: String(body.note || '').trim().slice(0, 60),
    createdAt: new Date().toISOString(),
    check: null,
    marks: {},
  };
  db.insert('attendance', doc);
  res.json({ session: doc });
});

function findSession(req, res) {
  const s = db.findById('attendance', req.params.id);
  if (!s) res.status(404).json({ error: 'That register was not found.' });
  return s;
}

teacherRouter.get('/sessions/:id', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  res.json({ session: { ...s, counts: counts(s), check: checkView(s.check) } });
});

teacherRouter.put('/sessions/:id', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  const body = req.body || {};
  if (body.date != null) {
    if (!DATE_RE.test(body.date)) return res.status(400).json({ error: 'Pick a date.' });
    s.date = body.date;
  }
  if (body.note != null) s.note = String(body.note).trim().slice(0, 60);
  db.save();
  res.json({ session: sessionSummary(s) });
});

teacherRouter.delete('/sessions/:id', (req, res) => {
  if (!db.remove('attendance', req.params.id)) return res.status(404).json({ error: 'That register was not found.' });
  res.json({ ok: true });
});

/** Mark one student (status null clears the mark). */
teacherRouter.post('/sessions/:id/mark', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  const { studentId, status } = req.body || {};
  const u = db.findById('users', studentId);
  if (!u || u.role !== 'student') return res.status(404).json({ error: 'Student not found.' });
  s.marks = s.marks || {};
  if (status == null || status === '') delete s.marks[studentId];
  else if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
  else s.marks[studentId] = { status, at: new Date().toISOString(), by: 'teacher' };
  db.save();
  res.json({ mark: s.marks[studentId] || null, counts: counts(s) });
});

/** Mark many at once: everyone, or only those not marked yet. */
teacherRouter.post('/sessions/:id/mark-all', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  const { status, onlyUnmarked } = req.body || {};
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status.' });
  s.marks = s.marks || {};
  const at = new Date().toISOString();
  let changed = 0;
  students().forEach((u) => {
    if (onlyUnmarked && s.marks[u.id]) return;
    s.marks[u.id] = { status, at, by: 'teacher' };
    changed++;
  });
  db.save();
  res.json({ session: { ...s, counts: counts(s), check: checkView(s.check) }, changed });
});

/** Open a check-in code. Re-opening keeps the code but restarts the late clock. */
teacherRouter.post('/sessions/:id/open', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  let late = Number((req.body || {}).lateAfterMin);
  if (!Number.isFinite(late) || late < 0) late = 15;
  late = Math.min(Math.round(late), 180);
  // Codes must not clash with another open check-in.
  const taken = new Set(db.filter('attendance', (x) => x.check && x.check.open && x.id !== s.id).map((x) => x.check.code));
  let code = s.check && s.check.code;
  while (!code || taken.has(code)) code = String(crypto.randomInt(1000, 10000));
  s.check = { open: true, code, openedAt: new Date().toISOString(), lateAfterMin: late, closedAt: null };
  db.save();
  res.json({ session: { ...s, counts: counts(s), check: checkView(s.check) } });
});

teacherRouter.post('/sessions/:id/close', (req, res) => {
  const s = findSession(req, res); if (!s) return;
  if (s.check) { s.check.open = false; s.check.closedAt = new Date().toISOString(); }
  db.save();
  res.json({ session: { ...s, counts: counts(s), check: checkView(s.check) } });
});

/**
 * Put attendance in the gradebook: one column, `max` points, scored as
 * max x (present + half of late) / marked sessions. Updated in place when
 * sent again, like every other import.
 */
teacherRouter.post('/gradebook', (req, res) => {
  let max = Number((req.body || {}).max);
  if (!Number.isFinite(max) || max < 1) max = 10;
  max = Math.min(Math.round(max), 1000);
  const all = sessions();
  if (!all.length) return res.status(400).json({ error: 'There are no registers to count yet.' });
  let col = db.find('gradebook', (c) => c.source === 'attendance');
  if (col) col.max = max;
  else {
    col = { id: crypto.randomUUID(), name: 'Attendance', max, order: db.all('gradebook').length, source: 'attendance' };
    db.insert('gradebook', col);
  }
  students().forEach((u) => {
    const t = tally(u.id, all);
    u.grades = u.grades || {};
    if (t.scoreRatio == null) delete u.grades[col.id];
    else u.grades[col.id] = Math.round(max * t.scoreRatio * 100) / 100;
  });
  db.save();
  res.json({ column: col });
});

/* ================================================================== *
 * Student
 * ================================================================== */
const studentRouter = express.Router();
studentRouter.use(authMiddleware, requireRole('student'));

/** Wrong codes, per student, so a code cannot be guessed by trying them all. */
const misses = new Map(); // userId -> { n, until }
const MISS_LIMIT = 8;
const MISS_WINDOW_MS = 10 * 60 * 1000;

studentRouter.get('/me', (req, res) => {
  const all = sessions();
  const uid = req.user.id;
  res.json({
    sessions: all.slice(0, 60).map((s) => ({
      id: s.id, date: s.date, note: s.note || '',
      status: ((s.marks || {})[uid] || {}).status || null,
      by: ((s.marks || {})[uid] || {}).by || null,
      checkOpen: !!(s.check && s.check.open),
    })),
    totals: tally(uid, all),
    minRate: minRate(),
    openNow: all.some((s) => s.check && s.check.open && !(s.marks || {})[uid]),
  });
});

studentRouter.post('/checkin', (req, res) => {
  const uid = req.user.id;
  const now = Date.now();
  const m = misses.get(uid);
  if (m && m.until > now && m.n >= MISS_LIMIT) {
    return res.status(429).json({ error: 'Too many wrong codes. Ask your teacher, or try again in a few minutes.' });
  }
  const code = String((req.body || {}).code || '').replace(/\D/g, '');
  const s = code.length === 4 && db.find('attendance', (x) => x.check && x.check.open && x.check.code === code);
  if (!s) {
    const cur = m && m.until > now ? m : { n: 0, until: now + MISS_WINDOW_MS };
    cur.n++;
    misses.set(uid, cur);
    return res.status(404).json({ error: 'That code is not open. Check the number on the board.' });
  }
  misses.delete(uid);
  s.marks = s.marks || {};
  const existing = s.marks[uid];
  if (existing) return res.json({ status: existing.status, already: true, date: s.date, note: s.note || '' });
  const openedAt = Date.parse(s.check.openedAt) || now;
  const status = now - openedAt > (s.check.lateAfterMin || 0) * 60 * 1000 ? 'late' : 'present';
  s.marks[uid] = { status, at: new Date(now).toISOString(), by: 'self' };
  db.save();
  res.json({ status, already: false, date: s.date, note: s.note || '' });
});

module.exports = { studentRouter, teacherRouter, STATUSES, tally };
