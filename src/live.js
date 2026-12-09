/**
 * Live Quiz — the rules.
 *
 * A teacher builds a quiz set (multiple-choice questions, each with its own
 * time limit), hosts it on the projector, and the class answers on their
 * phones. The host screen moves the game through its phases:
 *
 *   lobby ──start──► question ──(time up / everyone answered / host)──► reveal
 *                       ▲                                                 │
 *                       └──────────────next──── ranking ◄──ranking────────┘
 *                                                  │
 *                                   (after the last question) next ──► ended
 *
 * Scoring happens once, at REVEAL, for everyone, from the answer times the
 * server recorded when each answer arrived:
 *
 *   correct   500..1000, falling linearly with the time taken
 *   streak    +50 for each correct answer in a row after the first, up to +250
 *   double    a "double points" question counts twice
 *   wrong / no answer   0, and the streak resets
 *
 * Answers open a few seconds after a question appears (READY_MS), so the phone
 * that polled a moment later does not start behind. Pure functions only; the
 * storage is src/liveStore.js and the HTTP side is src/routes/live.routes.js.
 */
const crypto = require('crypto');

const MAX_QUESTIONS = 60;
const MIN_CHOICES = 2;
const MAX_CHOICES = 4;
const TIME_LIMITS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const DEFAULT_LIMIT = 20;
const READY_MS = 3000;       // the question is on screen this long before answers open
const GRACE_MS = 1200;       // network slack after the clock reaches zero
const MAX_PLAYERS = 150;
const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

const str = (v, max) => (v == null ? '' : String(v)).trim().slice(0, max);

/* ------------------------------------------------------------------ *
 * Quiz sets (stored in the document store as `liveQuizzes`)
 * ------------------------------------------------------------------ */

function normalizeQuestion(q) {
  q = q || {};
  const choices = (Array.isArray(q.choices) ? q.choices : [])
    .slice(0, MAX_CHOICES)
    .map((c) => str(c, 200));
  let correctIndex = Number.isInteger(q.correctIndex) ? q.correctIndex : Number(q.correctIndex);
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= choices.length) correctIndex = 0;
  let timeLimit = Number(q.timeLimit);
  if (!TIME_LIMITS.includes(timeLimit)) timeLimit = DEFAULT_LIMIT;
  const image = str(q.image, 2000);
  return {
    id: str(q.id, 64) || crypto.randomUUID(),
    question: str(q.question, 600),
    // A picture by URL only: a live quiz is read off a projector, and an
    // uploaded data: URL would be re-sent to every phone on every poll.
    image: /^https?:\/\//i.test(image) ? image : '',
    choices,
    correctIndex,
    timeLimit,
    double: !!q.double,
  };
}

function normalizeQuiz(body) {
  body = body || {};
  return {
    title: str(body.title, 80),
    questions: (Array.isArray(body.questions) ? body.questions : [])
      .slice(0, MAX_QUESTIONS)
      .map(normalizeQuestion),
  };
}

/** What is wrong with a quiz set, as i18n keys with the question number. */
function quizProblems(quiz) {
  const out = [];
  if (!quiz.title) out.push({ key: 'live.errTitle' });
  if (!quiz.questions.length) out.push({ key: 'live.errNoQuestions' });
  quiz.questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.question) out.push({ key: 'live.errQuestionText', n });
    const filled = q.choices.filter(Boolean).length;
    if (filled < MIN_CHOICES || filled !== q.choices.length) out.push({ key: 'live.errChoices', n });
  });
  return out;
}

/* ------------------------------------------------------------------ *
 * Games
 * ------------------------------------------------------------------ */

/** A six-digit code no running game is using. */
function newCode(taken) {
  const used = new Set(taken);
  for (let i = 0; i < 200; i++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!used.has(code)) return code;
  }
  throw new Error('Could not find a free game code.');
}

function newGame({ code, quiz, host }) {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    code,
    quizId: quiz.id,
    title: quiz.title,
    hostId: host.id,
    hostName: host.name,
    createdAt: new Date(now).toISOString(),
    startedAt: null,
    endedAt: null,
    phase: 'lobby',
    q: -1,
    qShownAt: 0,
    qOpenAt: 0,
    qEndsAt: 0,
    questions: quiz.questions.map((q) => ({ ...q })),
    locked: false,
    kicked: [],
    board: {},              // userId -> standing, rebuilt at every reveal
    reveal: null,           // { q, counts[], answered, players }
    perQuestion: [],        // [{ correct, wrong, none }] per revealed question
    totals: { correct: 0, wrong: 0 },
    savedResultId: null,
    version: 1,
    touchedAt: now,
  };
}

function touch(game) {
  game.version = (game.version || 0) + 1;
  game.touchedAt = Date.now();
  return game;
}

function openQuestion(game, index, now = Date.now()) {
  const q = game.questions[index];
  game.phase = 'question';
  game.q = index;
  game.qShownAt = now;
  game.qOpenAt = now + READY_MS;
  game.qEndsAt = game.qOpenAt + q.timeLimit * 1000;
  game.reveal = null;
  if (!game.startedAt) game.startedAt = new Date(now).toISOString();
  return touch(game);
}

/** True when a question's time is up, or every player still in has answered. */
function questionOver(game, answeredCount, playerCount, now = Date.now()) {
  if (game.phase !== 'question') return false;
  if (now >= game.qEndsAt + GRACE_MS) return true;
  return playerCount > 0 && answeredCount >= playerCount && now >= game.qOpenAt;
}

/** Points for one answer. */
function pointsFor({ correct, ms, limitMs, streak, double }) {
  if (!correct) return 0;
  const frac = Math.min(1, Math.max(0, ms / limitMs));
  const base = Math.round(1000 * (1 - frac / 2));
  const bonus = Math.min(Math.max(streak - 1, 0), 5) * 50;
  return (base + bonus) * (double ? 2 : 1);
}

function rankBoard(board) {
  const ids = Object.keys(board).sort((a, b) =>
    (board[b].score - board[a].score) || (board[b].correct - board[a].correct)
    || String(board[a].name || '').localeCompare(String(board[b].name || '')));
  ids.forEach((id, i) => {
    // Equal scores share a rank, like a real scoreboard.
    const prev = i > 0 ? board[ids[i - 1]] : null;
    board[id].rank = prev && prev.score === board[id].score ? prev.rank : i + 1;
  });
  return ids;
}

/**
 * Close the current question: score every answer, update every player's
 * standing, and record the answer spread for the reveal screen.
 * `players` is { userId: { name, avatar } }; `answers` is { userId: { choice, ms } }.
 */
function revealQuestion(game, players, answers) {
  if (game.phase !== 'question') return game;
  const qi = game.q;
  const q = game.questions[qi];
  const kicked = new Set(game.kicked || []);
  const counts = q.choices.map(() => 0);
  let correctN = 0, wrongN = 0, noneN = 0;

  // Everyone who joined has a row, even if they arrived late or never answered.
  for (const [uid, p] of Object.entries(players)) {
    if (kicked.has(uid)) continue;
    if (!game.board[uid]) {
      game.board[uid] = { name: p.name, avatar: p.avatar, score: 0, streak: 0, best: 0,
        correct: 0, wrong: 0, answered: 0, rank: 0, prevRank: 0, last: null };
    }
  }
  for (const id of Object.keys(game.board)) game.board[id].prevRank = game.board[id].rank || 0;

  for (const [uid, row] of Object.entries(game.board)) {
    if (kicked.has(uid)) continue;
    const a = answers[uid];
    if (!a || a.choice == null) {
      row.streak = 0;
      row.last = { choice: null, correct: false, points: 0 };
      noneN++;
      continue;
    }
    if (a.choice >= 0 && a.choice < counts.length) counts[a.choice]++;
    const correct = a.choice === q.correctIndex;
    const streak = correct ? row.streak + 1 : 0;
    const points = pointsFor({ correct, ms: a.ms, limitMs: q.timeLimit * 1000, streak, double: q.double });
    row.streak = streak;
    row.best = Math.max(row.best || 0, streak);
    row.score += points;
    row.answered++;
    if (correct) { row.correct++; correctN++; } else { row.wrong++; wrongN++; }
    row.last = { choice: a.choice, correct, points, ms: a.ms };
  }
  for (const uid of kicked) delete game.board[uid];
  rankBoard(game.board);

  game.perQuestion[qi] = { correct: correctN, wrong: wrongN, none: noneN };
  game.totals = game.perQuestion.reduce((t, pq) => {
    if (pq) { t.correct += pq.correct; t.wrong += pq.wrong; }
    return t;
  }, { correct: 0, wrong: 0 });
  game.reveal = { q: qi, counts, answered: correctN + wrongN, players: correctN + wrongN + noneN };
  game.phase = 'reveal';
  return touch(game);
}

/** The top of the scoreboard, in order, for the host's ranking screen. */
function topList(game, limit = 10) {
  return rankBoard(game.board).slice(0, limit).map((id) => ({ id, ...publicRow(game.board[id]) }));
}

function publicRow(r) {
  return {
    name: r.name, avatar: r.avatar, score: r.score, streak: r.streak, best: r.best || 0,
    correct: r.correct, wrong: r.wrong, answered: r.answered, rank: r.rank, prevRank: r.prevRank,
  };
}

/** A question as a phone sees it: no answer key until the reveal. */
function questionForPlayer(q) {
  return { question: q.question, image: q.image, choices: q.choices, timeLimit: q.timeLimit, double: q.double };
}

/**
 * Turn a finished game into the record kept in `liveResults`: one row per
 * player with every answer, so the console can draw the answer matrix and
 * a gradebook column can be made from it at any time.
 */
function buildResult(game, players, allAnswers) {
  const kicked = new Set(game.kicked || []);
  const asked = game.perQuestion.length; // questions that were actually revealed
  const questions = game.questions.slice(0, asked).map((q) => ({
    question: q.question, choices: q.choices, correctIndex: q.correctIndex, timeLimit: q.timeLimit, double: q.double,
  }));
  const rows = Object.entries(players)
    .filter(([uid]) => !kicked.has(uid))
    .map(([uid, p]) => {
      const b = game.board[uid] || { score: 0, correct: 0, wrong: 0, answered: 0, rank: 0, best: 0 };
      const answers = questions.map((q, qi) => {
        const a = (allAnswers[qi] || {})[uid];
        if (!a || a.choice == null) return null;
        return { choice: a.choice, ms: a.ms, correct: a.choice === q.correctIndex };
      });
      return {
        userId: uid, name: p.name, avatar: p.avatar,
        score: b.score, correct: b.correct, wrong: b.wrong, answered: b.answered,
        rank: b.rank || 0, best: b.best || 0, answers,
      };
    })
    .sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || a.name.localeCompare(b.name));
  return {
    id: game.id,
    code: game.code,
    quizId: game.quizId,
    title: game.title,
    hostId: game.hostId,
    startedAt: game.startedAt,
    endedAt: game.endedAt || new Date().toISOString(),
    questionCount: game.questions.length,
    questions,
    totals: game.totals,
    perQuestion: game.perQuestion,
    players: rows,
  };
}

module.exports = {
  MAX_QUESTIONS, MIN_CHOICES, MAX_CHOICES, TIME_LIMITS, DEFAULT_LIMIT,
  READY_MS, GRACE_MS, MAX_PLAYERS, CHOICE_LETTERS,
  normalizeQuiz, normalizeQuestion, quizProblems,
  newCode, newGame, touch, openQuestion, questionOver, pointsFor,
  revealQuestion, rankBoard, topList, publicRow, questionForPlayer, buildResult,
};
