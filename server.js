/**
 * BigBot Chem Arena — a colorful chemistry learning adventure.
 * Express server: JSON API + static cartoony front-end.
 *
 * Runs two ways:
 *   • `npm start`  — long-lived Node process (school machine, Render, Railway…).
 *   • Serverless   — `api/index.js` imports the exported app (Vercel). In that
 *     mode nothing calls `listen()`; the platform invokes the handler instead.
 */
const path = require('path');
const express = require('express');
const db = require('./src/db');
const config = require('./src/config');
const { seedIfEmpty } = require('./src/seed');

// Demo mode only (`npm run demo`): a canned Kru CJ. Throws on a real server.
if (config.aiFake()) require('./src/aiFake').install();

const app = express();
const PORT = process.env.PORT || 4000;

// Generous: storyboards may embed uploaded images.
// NOTE: serverless hosts cap the request body well below this (Vercel ~4.5 MB)
// and reject it before Express sees it — see docs/KNOWN-ISSUE-vercel-persistence.md §4.
app.use(express.json({ limit: process.env.JSON_LIMIT || '16mb' }));

// Tiny request log so the teacher can see activity in the console.
// The live quiz's polls (/api/live, every phone, every second) are left out.
app.use((req, res, next) => {
  if (req.url.startsWith('/api') && !(req.method === 'GET' && req.url.startsWith('/api/live/'))) {
    console.log(`${new Date().toLocaleTimeString()}  ${req.method} ${req.url}`);
  }
  next();
});

/* ------------------------------------------------------------------ *
 * Database bootstrap
 *
 * Every /api request:
 *   1. makes sure the database is loaded (and, on Postgres, re-read — several
 *      serverless instances each keep their own in-memory copy),
 *   2. seeds on a genuinely empty database,
 *   3. for mutating requests, wraps res.json so the durable write completes
 *      *before* the client is told the save succeeded.
 *
 * Step 3 is the actual fix for "Something went wrong on the server.": the old
 * code mutated memory, failed to write, and returned 500 — while the change
 * lingered in memory just long enough to look saved after a refresh.
 * ------------------------------------------------------------------ */
const liveRoutes = require('./src/routes/live.routes');

/* The live quiz in progress: mounted BEFORE the reload below on purpose.
   Thirty phones poll it every second, and it keeps its own small store
   (src/liveStore.js), so it must not re-read the whole database each time. */
app.use('/api/live', liveRoutes.fastRouter);

let seedChecked = false;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

app.use('/api', async (req, res, next) => {
  try {
    if (db.backend === 'postgres') await db.refresh();
    else await db.ready();

    if (!seedChecked) {
      if (seedIfEmpty()) await db.flush();
      seedChecked = true;
    }
  } catch (err) {
    return next(err);
  }

  if (MUTATING.has(req.method)) {
    const send = res.json.bind(res);
    res.jsonRaw = send; // the error handler must not re-enter the flush
    res.json = (body) => {
      db.flush().then(() => send(body), next);
      return res;
    };
  }
  next();
});

/* ---- Demo mode only (`npm run demo`) ----
   GET /demo-login signs this browser in as the teacher and opens the console,
   so the demo starts with no password to type. It exists only when DEMO=1, it
   refuses to exist on a hosted or Postgres-backed server, and it only answers
   requests from this computer. */
if (config.demoMode()) {
  if (config.isProductionLike()) {
    throw new Error('DEMO=1 is for a local demo copy only. Refusing to start on a hosted or Postgres-backed server.');
  }
  const { signToken, publicUser } = require('./src/auth');
  const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  app.get('/demo-login', async (req, res, next) => {
    try {
      if (!LOOPBACK.has(req.socket.remoteAddress)) return res.status(403).send('The demo login only works on this computer.');
      await db.ready();
      const teacher = db.find('users', (u) => u.role === 'teacher');
      if (!teacher) return res.status(503).send('The demo has no teacher yet. Run npm run demo again.');
      // `<` escaped so nothing in a name can close the script tag.
      const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
      res.set('Cache-Control', 'no-store');
      res.type('html').send(`<!doctype html><meta charset="utf-8"><title>BigBot Chem Arena demo</title><script>
localStorage.removeItem('cq_teacher_token');
localStorage.removeItem('cq_teacher_user');
localStorage.setItem('cq_token', ${json(signToken(teacher))});
localStorage.setItem('cq_user', ${json(JSON.stringify(publicUser(teacher)))});
location.replace('/teacher.html');
</script>`);
    } catch (err) {
      next(err);
    }
  });
}

// ---- API ----
app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/lessons', require('./src/routes/lessons.routes'));
const challengeRoutes = require('./src/routes/challenges.routes');
app.use('/api/challenges', challengeRoutes.studentRouter);          // students answer challenges
app.use('/api/teacher/challenges', challengeRoutes.teacherRouter);  // teacher builds & grades them
const questRoutes = require('./src/routes/quests.routes');
app.use('/api/quests', questRoutes.studentRouter);                  // students answer daily quests
app.use('/api/teacher/quests', questRoutes.teacherRouter);          // teacher builds & assigns them
const battleRoutes = require('./src/routes/battles.routes');
app.use('/api/battles', battleRoutes.studentRouter);                // students raid each other for coins
app.use('/api/teacher/battles', battleRoutes.teacherRouter);        // teacher sets stakes & question banks
app.use('/api/lab', require('./src/routes/lab.routes'));             // the Lab: games, coins, the element collection
app.use('/api/teacher/ai', require('./src/routes/ai.routes'));       // AI writes questions
app.use('/api/teacher/live', liveRoutes.teacherRouter);              // live quiz sets, results, gradebook
app.use('/api/attendance', require('./src/routes/attendance.routes').studentRouter);          // students check in
app.use('/api/teacher/attendance', require('./src/routes/attendance.routes').teacherRouter);  // registers
const workRoutes = require('./src/routes/work.routes');
app.use('/api/work', workRoutes.studentRouter);                      // storyboard answers + whiteboards
app.use('/api/teacher/logs', workRoutes.teacherRouter);              // Student Logs
app.use('/api/teacher', require('./src/routes/teacher.routes'));
app.use('/api/leaderboard', require('./src/routes/leaderboard.routes'));
app.use('/api/users', require('./src/routes/users.routes'));          // public player profiles (badges, posts)
app.use('/api/posts', require('./src/routes/posts.routes'));
app.use('/api/tutor', require('./src/routes/tutor.routes'));        // Kru CJ, the AI challenge tutor

app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));

// Surface unexpected errors as JSON instead of HTML stack traces.
app.use((err, req, res, next) => {
  console.error('[error]', err);
  if (res.headersSent) return next(err);

  const send = (status, body) => {
    res.status(status);
    (res.jsonRaw || res.json.bind(res))(body);
  };

  // Body bigger than the configured limit, or malformed JSON.
  if (err.type === 'entity.too.large') {
    return send(413, {
      error: 'That upload is too large. Try smaller images, or fewer of them in one save.',
    });
  }
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return send(400, { error: 'The request was not valid JSON.' });
  }
  // Anything thrown by the storage layer: say so, rather than a blank shrug.
  if (err.code === 'EROFS' || err.code === 'EACCES' || err.code === 'ENOSPC') {
    return send(500, {
      error: 'The server could not save your change to disk. Please tell the administrator.',
    });
  }
  // Database unreachable / refused / auth failure. Postgres SQLSTATEs are
  // 5 characters (08xxx connection, 28xxx auth, 53xxx resources, 57xxx
  // operator intervention, 3Dxxx missing database); the rest are socket errors.
  const NETWORK_CODES = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EPIPE', 'EAI_AGAIN'];
  const code = String(err.code || '');
  const isDbDown =
    NETWORK_CODES.includes(code) ||
    /^(08|28|3D|53|57)\d{3}$/.test(code) ||
    /Connection terminated|timeout exceeded when trying to connect/i.test(err.message || '');
  if (isDbDown) {
    return send(503, {
      error: MUTATING.has(req.method)
        ? 'The server could not reach the database, so your change was NOT saved. Please try again.'
        : 'The server could not reach the database. Please try again in a moment.',
    });
  }
  send(500, { error: 'Something went wrong on the server.' });
});

// ---- Front-end (static cartoony pages) ----
app.use(express.static(path.join(__dirname, 'public')));

// Assignment attachments that live in the database (serverless hosts have no
// writable disk, so posts.routes.js stores the bytes instead of a file).
app.get('/uploads/db/:id', async (req, res, next) => {
  try {
    if (db.backend === 'postgres') await db.refresh();
    else await db.ready();
    const file = db.findById('uploads', req.params.id);
    if (!file) return res.status(404).send('Not found');
    res.setHeader('Content-Type', file.type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.name || 'file')}"`);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(file.b64, 'base64'));
  } catch (err) {
    next(err);
  }
});

// Profile pictures (src/photos.js).
app.get('/photo/:key', require('./src/photos').serve);

// Assignment attachments uploaded to the board (disk-backed hosts).
app.use('/uploads', express.static(path.join(db.dataDir, 'uploads')));

// ---- Standalone mode ----
// Only when run directly (`node server.js`). Under serverless the platform owns
// the lifecycle, so we must not bind a port.
if (require.main === module) {
  db.ready()
    .then(async () => {
      if (seedIfEmpty()) await db.flush();
      seedChecked = true;
      app.listen(PORT, () => {
        console.log('\n  🧪  BigBot Chem Arena is live!');
        console.log(`  ➜  Open  http://localhost:${PORT}  in your browser`);
        console.log(`  ➜  Storage: ${db.backend}\n`);
      });
    })
    .catch((err) => {
      console.error('[startup] Could not open the database:', err.message);
      process.exit(1);
    });
}

module.exports = app;
