/**
 * Where a RUNNING live quiz lives.
 *
 * A live game is the one place in the app where thirty phones ask the server
 * "what now?" every second. Every other route goes through the document store,
 * which on Postgres re-reads the whole database before each request and on the
 * file backend rewrites the whole of db.json after each change. Neither is
 * something to do thirty times a second, so a game in progress is kept here
 * instead, and only its final results are written to the document store
 * (`liveResults`, see src/routes/live.routes.js).
 *
 *   • memory   — no DATABASE_URL: one Node process (`npm start`), so a Map is
 *                the whole truth. A restart ends any game in progress.
 *   • postgres — DATABASE_URL set: three small tables, because a serverless
 *                host runs several instances and memory is not shared.
 *                Players and answers are separate rows written with
 *                "insert if absent", so two phones answering at the same
 *                moment can never overwrite each other. Only the host changes
 *                the game row itself.
 *
 * Every function is async so the two backends are interchangeable.
 */
const db = require('./db');

/** A game nobody has touched for this long is gone (a lesson is not 12 hours). */
const STALE_MS = 12 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ *
 * Memory
 * ------------------------------------------------------------------ */
function memoryStore() {
  const games = new Map(); // code -> { game, players: Map, answers: Map<q, Map<uid, ans>> }
  const copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

  function sweep() {
    const cut = Date.now() - STALE_MS;
    for (const [code, g] of games) if ((g.game.touchedAt || 0) < cut) games.delete(code);
  }

  return {
    name: 'memory',
    async createGame(game) {
      sweep();
      if (games.has(game.code)) return false;
      games.set(game.code, { game: copy(game), players: new Map(), answers: new Map() });
      return true;
    },
    async getGame(code) {
      const g = games.get(code);
      return g ? copy(g.game) : null;
    },
    async saveGame(game) {
      const g = games.get(game.code);
      if (!g) return false;
      g.game = copy(game);
      return true;
    },
    async deleteGame(code) { games.delete(code); },
    async activeCodes() { sweep(); return [...games.keys()]; },
    async listGames() {
      sweep();
      return [...games.values()].map((g) => ({ ...copy(g.game), playerCount: g.players.size }));
    },
    async addPlayer(code, userId, info) {
      const g = games.get(code);
      if (!g) return false;
      if (!g.players.has(userId)) g.players.set(userId, copy(info));
      return true;
    },
    async getPlayers(code) {
      const g = games.get(code);
      return g ? Object.fromEntries([...g.players].map(([k, v]) => [k, copy(v)])) : {};
    },
    async getPlayer(code, userId) {
      const g = games.get(code);
      return g && g.players.has(userId) ? copy(g.players.get(userId)) : null;
    },
    async addAnswer(code, q, userId, ans) {
      const g = games.get(code);
      if (!g) return false;
      if (!g.answers.has(q)) g.answers.set(q, new Map());
      const m = g.answers.get(q);
      if (m.has(userId)) return false;
      m.set(userId, copy(ans));
      return true;
    },
    async getAnswer(code, q, userId) {
      const g = games.get(code);
      const m = g && g.answers.get(q);
      return m && m.has(userId) ? copy(m.get(userId)) : null;
    },
    async getAnswers(code, q) {
      const g = games.get(code);
      const m = g && g.answers.get(q);
      return m ? Object.fromEntries([...m].map(([k, v]) => [k, copy(v)])) : {};
    },
    async countAnswers(code, q) {
      const g = games.get(code);
      const m = g && g.answers.get(q);
      return m ? m.size : 0;
    },
    async allAnswers(code) {
      const g = games.get(code);
      const out = {};
      if (g) for (const [q, m] of g.answers) out[q] = Object.fromEntries([...m].map(([k, v]) => [k, copy(v)]));
      return out;
    },
  };
}

/* ------------------------------------------------------------------ *
 * Postgres
 * ------------------------------------------------------------------ */
function pgStore() {
  let ready = null;
  const q = (text, params) => db.query(text, params);

  function init() {
    if (!ready) {
      ready = (async () => {
        await q(`CREATE TABLE IF NOT EXISTS live_games (
          code        text PRIMARY KEY,
          data        jsonb NOT NULL,
          updated_at  timestamptz NOT NULL DEFAULT now())`);
        await q(`CREATE TABLE IF NOT EXISTS live_players (
          code        text NOT NULL,
          user_id     text NOT NULL,
          data        jsonb NOT NULL,
          seq         bigserial,
          PRIMARY KEY (code, user_id))`);
        await q(`CREATE TABLE IF NOT EXISTS live_answers (
          code        text NOT NULL,
          q           integer NOT NULL,
          user_id     text NOT NULL,
          data        jsonb NOT NULL,
          PRIMARY KEY (code, q, user_id))`);
      })().catch((err) => { ready = null; throw err; });
    }
    return ready;
  }

  async function sweep() {
    const { rows } = await q(
      `DELETE FROM live_games WHERE updated_at < now() - ($1 || ' milliseconds')::interval RETURNING code`,
      [String(STALE_MS)]);
    for (const r of rows) {
      await q('DELETE FROM live_players WHERE code = $1', [r.code]);
      await q('DELETE FROM live_answers WHERE code = $1', [r.code]);
    }
  }

  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r.user_id, r.data]));

  return {
    name: 'postgres',
    async createGame(game) {
      await init();
      await sweep();
      const r = await q(
        'INSERT INTO live_games (code, data) VALUES ($1, $2::jsonb) ON CONFLICT (code) DO NOTHING',
        [game.code, JSON.stringify(game)]);
      return r.rowCount === 1;
    },
    async getGame(code) {
      await init();
      const { rows } = await q('SELECT data FROM live_games WHERE code = $1', [code]);
      return rows.length ? rows[0].data : null;
    },
    async saveGame(game) {
      await init();
      const r = await q('UPDATE live_games SET data = $2::jsonb, updated_at = now() WHERE code = $1',
        [game.code, JSON.stringify(game)]);
      return r.rowCount === 1;
    },
    async deleteGame(code) {
      await init();
      await q('DELETE FROM live_games WHERE code = $1', [code]);
      await q('DELETE FROM live_players WHERE code = $1', [code]);
      await q('DELETE FROM live_answers WHERE code = $1', [code]);
    },
    async activeCodes() {
      await init();
      const { rows } = await q('SELECT code FROM live_games');
      return rows.map((r) => r.code);
    },
    async listGames() {
      await init();
      await sweep();
      const { rows } = await q(`SELECT g.data, (SELECT count(*) FROM live_players p WHERE p.code = g.code)::int AS n
        FROM live_games g`);
      return rows.map((r) => ({ ...r.data, playerCount: r.n }));
    },
    async addPlayer(code, userId, info) {
      await init();
      await q(`INSERT INTO live_players (code, user_id, data) VALUES ($1, $2, $3::jsonb)
        ON CONFLICT (code, user_id) DO NOTHING`, [code, userId, JSON.stringify(info)]);
      return true;
    },
    async getPlayers(code) {
      await init();
      const { rows } = await q('SELECT user_id, data FROM live_players WHERE code = $1 ORDER BY seq', [code]);
      return toMap(rows);
    },
    async getPlayer(code, userId) {
      await init();
      const { rows } = await q('SELECT data FROM live_players WHERE code = $1 AND user_id = $2', [code, userId]);
      return rows.length ? rows[0].data : null;
    },
    async addAnswer(code, qi, userId, ans) {
      await init();
      const r = await q(`INSERT INTO live_answers (code, q, user_id, data) VALUES ($1, $2, $3, $4::jsonb)
        ON CONFLICT (code, q, user_id) DO NOTHING`, [code, qi, userId, JSON.stringify(ans)]);
      return r.rowCount === 1;
    },
    async getAnswer(code, qi, userId) {
      await init();
      const { rows } = await q('SELECT data FROM live_answers WHERE code = $1 AND q = $2 AND user_id = $3',
        [code, qi, userId]);
      return rows.length ? rows[0].data : null;
    },
    async getAnswers(code, qi) {
      await init();
      const { rows } = await q('SELECT user_id, data FROM live_answers WHERE code = $1 AND q = $2', [code, qi]);
      return toMap(rows);
    },
    async countAnswers(code, qi) {
      await init();
      const { rows } = await q('SELECT count(*)::int AS n FROM live_answers WHERE code = $1 AND q = $2', [code, qi]);
      return rows[0].n;
    },
    async allAnswers(code) {
      await init();
      const { rows } = await q('SELECT q, user_id, data FROM live_answers WHERE code = $1', [code]);
      const out = {};
      for (const r of rows) (out[r.q] = out[r.q] || {})[r.user_id] = r.data;
      return out;
    },
  };
}

module.exports = db.backend === 'postgres' ? pgStore() : memoryStore();
