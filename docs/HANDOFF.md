# BigBot Chem Arena — Developer Handoff

> **Read this first.** It is the single entry point for a developer taking over
> **BigBot Chem Arena**, a chemistry learning game built for **Suankularb Wittayalai
> Nonthaburi School (โรงเรียนสวนกุหลาบวิทยาลัย นนทบุรี)**. Deeper references live
> alongside this file in `docs/` — see [§14](#14-where-to-read-more).

---

> ✅ **RECENTLY FIXED — READ FIRST:** every save on the Vercel deployment used to
> return *"Something went wrong on the server."* while appearing to save after a
> refresh. Cause: a serverless read-only filesystem vs. the `data/db.json` store.
> **`src/db.js` now supports Postgres** (selected automatically when
> `DATABASE_URL` is set; the file backend is unchanged for the school machine).
>
> ⚠️ **The live site stays broken until someone creates a Postgres database and
> sets `DATABASE_URL` + `JWT_SECRET` in Vercel.** Steps:
> **[KNOWN-ISSUE-vercel-persistence.md §7b](KNOWN-ISSUE-vercel-persistence.md#7-finishing-the-deployment)**.

---

## 0. ⚠️ Mandatory rules (do not skip)

1. **Push to GitHub every time a job is finished.** When a unit of work is done
   **and verified**, commit with a clear message and `git push origin main`.
   Do not leave finished work sitting only on the local machine. Repo:
   <https://github.com/Xypyion/ChemQuest>.
2. **The app runs on port 4000, never 3000.** Port 3000 is permanently occupied
   by an unrelated process on the school's machine. The default is already 4000
   in `server.js`; override only with the `PORT` env var.
3. **`git fetch` before you start.** This repo has more than one contributor.
   Check for new branches/commits and integrate them before doing new work.
4. **Never commit `data/`.** `data/db.json` (the live database) and
   `data/uploads/` (assignment files) and `data/photos/` (profile photos) are git-ignored on purpose — they hold real
   student data. Committing them would leak data and cause merge pain.
5. **Verify before you claim done.** Run the app, exercise the change in the
   browser (or via the API), and confirm it works. Don't ask the user to test.
6. **Keep it bilingual.** Every user-facing string must go through the i18n
   system (`t('key')`) with both `en` and `th` entries. No hard-coded UI text.

---

## 1. What BigBot Chem Arena is

A **bilingual (ไทย / English)** web game that teaches chemistry, dressed like a
tactical shooter's menus (white, one red accent, condensed capitals: see
[`DESIGN.md`](../DESIGN.md)). Students work through an adventure map, learn from
storyboards narrated by the mascot **Kru CJ**, take pre-tests and teacher-gated
post-tests, submit work on a class feed, rate each other's work, and earn
certificates and leaderboard points. Teachers get a separate console to build
levels, control access, grade written answers, run a **Live Quiz** on the
projector, take **attendance**, keep a **gradebook that cuts grades
automatically**, and manage students.

Two audiences, one server:
- **Student game** — game-menu pages (`public/*.html` + `js/`), including the Live
  Quiz phone screen (`live.html`) and check-in (`checkin.html`).
- **Teacher console** — dashboard UI (`public/teacher.html` + `js/teacher*.js`), and
  the full-screen projector view for a Live Quiz (`live-host.html`).

---

## 2. Current state (as of the latest commit)

**Status: working, tested, in active use.** Everything below is implemented and
verified end-to-end.

Implemented features:
- Sign up / log in (JWT). **No student difficulty** — easy/medium/hard levels were
  removed: one question set per test, no score multiplier (see `src/game.js`).
- Adventure map: the teacher's levels, in order, on a clean board. It used to
  paint terrain bands, hills, rivers with bridges, scenery props, a trail and a
  finish gate; all of that was removed so the board shows the levels only.
- **AI tutor "Kru CJ"** on the challenge player: Socratic hints, 3 free
  questions a day then 50 coins each. Given the question only **after**
  `sanitizeQuestion`, so it is never told the answer.
- **✨ AI question writing** in the teacher console: Kru CJ drafts stoichiometry
  questions with answer keys and worked solutions for a Daily Quest or a Coin
  Battles bank. Nothing saves until the teacher reads them and presses Save.
- **Duels** (the "Write a question" screen of Coin Battles): a student writes their own stoichiometry
  question, Kru CJ checks it is on topic, solvable, correctly keyed and
  classroom-appropriate, and only then can it be sent to a classmate — who is
  the one who answers it.
- **Storyboard questions** (ungraded) and the **whiteboard** — see
  [features.md](features.md). A storyboard step can be a question; any pre/post-test,
  challenge or storyboard question can switch on a scratch board the student sends in.
  Kru CJ reads both **for the teacher** (`src/aiDiagnosis.js`, routes in
  `src/routes/work.routes.js`); nothing he writes there reaches a student.
- **📋 Student Logs** (teacher console): each student's whole record — scores, every
  piece of work, Kru CJ's analyses, an activity timeline, and an AI profile on request.
- **Clickable links** in storyboards, challenge text and board posts (`chemLinks()`).
- **Level board hub** (`level.html`): tabs 🏠 Board · 📒 Assignments · 🧩 Challenges;
  the board menu lists Storyboard · Pre-test · Assignments · Challenges · Post-test.
- **Storyboards**: dialogue lines (moods, optional images) + inline YouTube video
  placed anywhere in the sequence. Played on their own (`lesson.html?mode=story`).
- **Pre-test**: instant feedback, explanations, per-difficulty questions; passing
  (≥60%) earns a **certificate**. Played on its own (`lesson.html?mode=pre`).
- **Activity order** (`lesson.flow`): the storyboard and the pre-test are two
  separate activities and the teacher picks which comes first —
  `story-first` (default) or `test-first`. The second one stays locked, and the
  server refuses it, until the first is finished.
- **Challenges**: a teacher-built section of the level board (see below).
- **Post-test**: separate quiz, **teacher-gated** (open/close), **one attempt
  only**, **points-based**, supports **multiple-choice + written** questions.
- **Written-answer grading**: written questions go to a teacher **"Writing
  Grading"** queue (badge = notification); teacher awards a **numeric score
  (0..question points)**; MCQ stays auto-graded; the attempt finalizes on grade.
- **Timed quizzes** (per-level seconds; auto-submit latest answers on timeout).
- **Assignment board** per level: posts with file attachments (image preview /
  PDF / any file), likes, comments, and **private student→teacher questions**
  (only on the teacher's assignment post).
- **Challenges** per level (the tab right under Assignments): teacher-built
  worksheets sorted into **categories** and **assigned** to everyone or to picked
  students. A challenge holds any mix of question types — **multiple choice ·
  choose-many · short answer · paragraph · fill-in-the-table · simulation** —
  each with optional **image** and its own points. A **simulation** question
  embeds teacher-authored HTML (or a URL) in a **sandboxed iframe** with its own
  sub-questions underneath. Auto-markable answers are scored on submit; the rest
  land in the challenge's **Responses** list for the teacher to mark, with
  optional written feedback. The Responses list shows **every student's answer to
  every question** (not just the score) — including what they picked, their filled
  table redrawn as a grid, and the correct answer next to anything wrong — and
  exports the class set to **CSV** (built client-side, UTF-8 BOM for Excel).
  Scores can be imported into the gradebook.
- **Peer + teacher rating**: teacher-defined **rating criteria** per level;
  students rate each other's works 1–5 stars per criterion; teacher rates too.
- **Gradebook with automatic grades**: spreadsheet-style grid (rows = students,
  columns = grade items) with editable cells, import of pre/post-test, challenge,
  Live Quiz and attendance scores, a Total, and a **Grade** column cut
  automatically (`src/gradeScale.js`): the Thai 4 / 3.5 / … / 0 scale at
  80 / 75 / … / 0% by default, teacher-editable cut-offs, optional per-column
  **weights** (weighted columns only, once any has a weight), empty cells count
  as 0, and **มส** below the attendance minimum (80% by default). A grade
  distribution sits above the table; the whole book exports to CSV.
- **Live Quiz** (`src/live.js`, `src/liveStore.js`, `src/routes/live.routes.js`):
  teacher-built quiz sets (2–4 choices, per-question time limit, double points),
  or questions brought in from a level's tests or a battle bank. The projector
  (`live-host.html`) shows a lobby with a six-digit PIN and QR code, each
  question with a timer and live answer count, the reveal with per-choice counts,
  and a ranking with podium, streaks and rank changes. Phones (`live.html`) answer
  on coloured, shaped tiles. Scoring is server-timed (500–1000 by speed, streak
  bonus, ×2 on double). Saving keeps an answer matrix (`liveResults`) and can add
  a gradebook column. Running games are kept outside the document store (memory,
  or three Postgres tables) because every phone polls about once a second; the
  `/api/live` router is mounted before the per-request database reload.
- **Attendance** (`src/routes/attendance.routes.js`): one register per class day;
  the teacher marks present / late / absent / leave by hand or opens a four-digit
  check-in code (with QR) that students type in `checkin.html`; check-ins after
  the late time are marked late. The class record shows each student's rate
  ((present + late) / marked) and flags anyone below the minimum; the rate feeds
  the gradebook's มส rule, and an attendance score column can be sent to the
  gradebook.
- **Daily Quests + coins**: a global `quests.html` page of teacher-assigned
  side questions that pay an in-game currency. Auto-marked only (mcq /
  choose-many / short answer / fill-in-the-table, each needing an answer key),
  so coins land on submit; payout is `round(reward x earned / maxPoints)`. One
  attempt per quest, and the teacher's opens/closes window is enforced by the
  server. Coins live in `user.coins` / `user.coinsEarned`, deliberately outside
  `recalcPoints`. There is no shop yet — the balance and its history are the
  reward. Teacher console gets a read-only Responses view and a manual coin
  adjustment (the only debit path).
- **Coin Battles**: a global `battle.html` arena where a student stakes coins,
  answers questions from the teacher's bank for the difficulty they picked, and
  either takes that many coins off a classmate or hands the same number over.
  Instant raid — the opponent is passive and sees it in their battle log. The
  question set is **drawn and stored on the battle document** so it cannot be
  re-rolled, the win rule is "every drawn question right", and coins can never
  take a balance below zero. Guard rails: one open battle at a time, a cooldown
  per opponent, a daily limit, and the arena has an off switch.
- **Leaderboard** (podium + full ranking), **certificate inventory**.
- **Teacher console**: lesson CRUD + storyboard builder, quiz
  builder (MCQ + written, per-question points), post-test open/close, per-level
  **access gate** (auto / locked / scheduled), assignment board view, writing
  grading, Live Quiz, attendance, gradebook, student management incl.
  **password reset**, and a read-only "Play as student" preview. The top bar has
  four places (Home / Levels / Arena / Class, `SECTIONS` in `js/teacher.js`), and the
  URL hash remembers the screen (`#gradebook`, `#level=<id>`, `#studio=<id>`).
- **Access gate & progression**: a level unlocks only when the teacher's gate is
  open **and** the previous level is "done" (its post-test passed, if it has one).
- **i18n**: full Thai/English switch on every page.

Known **non**-features / limitations: no email verification, no rate limiting on
auth, single-classroom scale (JSON file store), no automated test suite in the
repo (tests are written ad-hoc during development — see [§12](#12-testing)).

---

## 3. Quick start

Requirements: **Node.js 18+** (tested on 25). No database server, no build step.

```bash
cd chemquest
npm install
npm start            # serves http://localhost:4000
# npm run dev        # same, with --watch auto-restart
# npm run seed       # (re)seed teacher + sample lessons if the DB is empty
```

On first run the app auto-creates the teacher account and 6 sample lessons.

**Default teacher login:** `krucj@gmail.com` / `StoiVenture2026` (email is
case-insensitive). It lives in `src/seed.js`, so it is public — before a real class
uses the site, change it with `npm run teacher` (asks in the terminal, never echoes),
or set `TEACHER_EMAIL` / `TEACHER_PASSWORD` in the git-ignored `.env` before the first
seed. Students self-register on the welcome page.

To reset everything: stop the server, delete `data/db.json` (and optionally
`data/uploads/`), start again → it re-seeds.

### Demo mode: a fake class to click through

```bash
npm run demo              # demo copy on http://localhost:4100, filled with ~30 students, browser opens signed in as the teacher
npm run demo -- --reset   # wipe the demo data and fill it again
```

It runs the normal server with `DATA_DIR=data-demo` (git-ignored; `data/` is never
touched), `AI_FAKE=1` (a canned Kru CJ, `src/aiFake.js`: no key, no cost) and
`DEMO=1` (`/demo-login`, a passwordless teacher sign-in that only answers this
computer). Both flags refuse to start when `VERCEL` or `DATABASE_URL` is set.

The class is filled **through the real HTTP API** (`scripts/demo-fill.js`), from the
personas and hand-written answers in `scripts/demo-class.js`. **When a feature adds
new data, add it there too**, or the demo stops showing it. If a rule change makes a
step fail, the fill stops and prints the API's error.

---

## 4. Tech stack

| Layer | Choice |
|-------|--------|
| Runtime | Node.js (CommonJS) |
| Server | Express 4 |
| Auth | `jsonwebtoken` (JWT) + `bcryptjs` (password hashing) |
| Storage | Custom document store → `data/db.json` (atomic writes), **or Postgres when `DATABASE_URL` is set** |
| Uploads | Files written to `data/uploads/`, served at `/uploads`; profile photos in `data/photos/` or the table `profile_photos`, served at `/photo/<key>` |
| Front-end | Plain HTML + CSS + vanilla JS — **no framework, no bundler** |
| Fonts | Google Fonts (**Rubik** + **Mitr** for Thai glyphs) |

Five runtime dependencies (`express`, `jsonwebtoken`, `bcryptjs`, `pg`,
`@google/genai`). Keep it that way unless there's a strong reason — the "just
`npm install` and run" story is a feature for a school with minimal
infrastructure.

---

## 5. Repository structure

```
chemquest/
├── server.js                 # Express bootstrap: routes, static, db bootstrap; exports the app
├── vercel.json               # serverless deployment config (routes everything to api/index.js)
├── api/index.js              # serverless entrypoint — imports the exported Express app
├── scripts/
│   └── migrate-to-postgres.js  # one-off: data/db.json -> Postgres  (npm run migrate)
├── package.json              # scripts: start / dev / seed / migrate
├── .gitignore                # ignores node_modules, data/db.json(.tmp), data/uploads/, .env
├── README.md                 # player-facing readme
├── data/                     # RUNTIME STATE — git-ignored, do not commit
│   ├── db.json               # the whole database (users, lessons, posts, submissions, gradebook)
│   └── uploads/              # assignment file attachments
├── src/
│   ├── db.js                 # document store (all/find/insert/update/remove/save)
│   │                         #   backends: data/db.json  OR  Postgres (DATABASE_URL)
│   ├── auth.js               # hashPassword, verifyPassword, signToken, publicUser, authMiddleware, requireRole
│   ├── game.js               # scoring, pass rule, level-completion, access gate + activity order
│   ├── challenges.js         # challenge model: normalising, sanitising, auto-marking
│   ├── quests.js             # daily-quest model on top of challenges.js (auto-mark only)
│   ├── grading.js            # finalizeAttempt() — applies a graded attempt to progress (MCQ+written points)
│   ├── gradeScale.js         # gradebook grade cut-offs + the มส attendance rule (settings "grading")
│   ├── live.js               # Live Quiz rules: quiz validation, phases, scoring, the saved result
│   ├── liveStore.js          # running Live Quiz games: memory, or live_* Postgres tables
│   ├── seed.js               # teacher account + 6 sample lessons (first run only)
│   └── routes/
│       ├── auth.routes.js         # signup, login, me
│       ├── lessons.routes.js      # student: map, play, pre-test, post-test, grading submit
│       ├── teacher.routes.js      # teacher: lesson CRUD, gate, criteria, post-test open,
│       │                          #          students, password reset, writing grading, gradebook
│       ├── posts.routes.js        # assignment board: posts, files, comments, likes, questions, ratings
│       ├── challenges.routes.js   # challenges: student router + teacher router (CRUD, assign, mark)
│       ├── quests.routes.js       # daily quests: student router + teacher router, coin payouts
│       ├── work.routes.js         # storyboard answers + whiteboards (student) and Student Logs (teacher)
│       ├── live.routes.js         # Live Quiz: fast /api/live (host + phones) and /api/teacher/live
│       ├── attendance.routes.js   # registers + check-in codes (teacher) and check-in (student)
│       └── leaderboard.routes.js  # ranked students
└── public/                   # front-end (served statically; no build)
    ├── index.html            # welcome / login / signup
    ├── challenge.html        # challenge player + the AI tutor panel
    ├── dashboard.html        # adventure map
    ├── level.html            # level board hub (start / assignments / post-test)
    ├── lesson.html           # storyboard + quiz player (mode=story | pre | post)
    ├── quests.html           # daily quests + coin wallet
    ├── battle.html           # coin battles: one shell, screens switched by the #hash
    ├── inventory.html        # certificate collection
    ├── leaderboard.html
    ├── settings.html         # name, picture, password
    ├── live.html             # Live Quiz on a student's phone
    ├── live-host.html        # Live Quiz on the projector (teacher)
    ├── checkin.html          # check in with the teacher's code + my attendance
    ├── teacher.html          # teacher console shell
    ├── css/                  # theme, map, lesson, teacher, feed, pages, character,
    │                         #   challenge, quests, battle, tutor, login, settings
    └── js/
        ├── i18n.js           # en/th dictionaries, t(), tDiff(), fmtWhen(), mountLangSwitch()  [load FIRST]
        ├── icons.js          # the inline SVG icon set  [load before i18n's consumers]
        ├── avatar.js         # avatarHtml() and the avatar maker's art  [load BEFORE api.js]
        ├── api.js            # fetch wrapper (API.get/post/put/del), session guard, toast,
        │                     #   confetti, chem()/toSubscript(), mountNav()
        ├── character.js      # Kru CJ mascot (original inline SVG) + moods, student avatars
        ├── welcome.js, dashboard.js, board.js, lesson.js, inventory.js, leaderboard.js, settings.js
        ├── look.js           # Settings: "Your picture" (upload + crop, avatar maker, ready-made)
        ├── feed.js           # the assignment board, shared by student and teacher
        ├── qrender.js        # SHARED question markup + answer collection
        │                     #   (challenge + quest + battle + duel players)
        ├── challenge.js      # challenge player (all question types + sandboxed simulation)
        ├── quests.js         # daily quest page: list, player and wallet
        ├── battle.js         # coin battles: Battle (the screens) and Fight (the arena, raids + duels)
        ├── duel.js           # duels: the inbox and the writing desk
        ├── tutor.js          # the Kru CJ help panel on the challenge player
        ├── teacher-ai.js     # teacher console: the ✨ AI question-writing dialog
        ├── teacher-quests.js # teacher console: the ⚔️ Daily Quests section
        ├── teacher-battles.js# teacher console: 🤺 Coin Battles, a menu and six sub pages (#battles/easy …)
        ├── teacher-challenges.js  # teacher console: the 🧩 Challenges section
        ├── teacher-logs.js   # teacher console: the 📋 Student Logs section
        ├── whiteboard.js     # the student's scratch whiteboard (shared by every player)
        ├── teacher-studio.js # teacher console: the level studio (TStudio)
        ├── teacher-preview.js# teacher console: the framed student page beside it (TPreview)
        ├── lesson-preview.js # inside that frame: lesson.html fed by messages, saving nothing
        └── teacher.js        # the rest of the teacher console
```

`js/mapart.js` used to hold the map's scenery props. The map no longer paints a
landscape, so the file was deleted.

---

## 6. Architecture & request flow

```
Browser (HTML/CSS/JS)                Express (server.js)                 data/db.json
  localStorage: cq_token, cq_user      ├─ /api/auth        auth.routes         (users)
  localStorage: cq_lang (en|th)        ├─ /api/lessons     lessons.routes      (lessons, submissions)
        │                              ├─ /api/teacher     teacher.routes      (lessons, users, gradebook)
        │  fetch() + Bearer <JWT>      ├─ /api/posts       posts.routes        (posts)
        └──────────────────────────►   ├─ /api/leaderboard leaderboard.routes
                                       ├─ /uploads         static file attachments  → data/uploads/
                                       └─ static           public/*
```

- Every `/api/*` call except signup/login carries `Authorization: Bearer <JWT>`.
- `authMiddleware` verifies the token and loads the full user onto `req.user`;
  `requireRole('student'|'teacher')` restricts each router.
- **Game rules are enforced server-side** — a student cannot reach a locked level,
  an unopened/already-taken post-test, or a teacher route by editing the URL. The
  client mirrors these rules for UX, but the server is authoritative.
- The JSON store persists atomically: write to `db.json.tmp`, then `rename`.

---

## 7. Data model

Collections in `data/db.json`: **`users`, `lessons`, `posts`, `submissions`,
`gradebook`, `challenges`, `challengeCategories`, `challengeSubmissions`,
`quests`, `questSubmissions`, `battles`, `battleQuestions`, `battleSettings`,
`storyAnswers`, `whiteboards`, `studentInsights`**. Full field-by-field detail is in
[`data-model.md`](data-model.md); the essentials:

- **user**: `{ id, role:'student'|'teacher', name, email(lowercased),
  passwordHash, avatar, progress{}, certificates[], earnedPoints,
  bonusPoints, points, grades{colId:score} }`
  - `progress[lessonId] = { attempts, bestScore, passed (pre-test), storyDone,
    post:{ attempts, bestScore, passed, awaitingGrading }, ... }`
- **lesson**: `{ id, order, title, description, terrain:'plain'|'mountain'|'snow',
  icon, timeLimit, flow:'story-first'|'test-first', storyboard[],
  quizzes{easy,medium,hard} (ONE set — game.questionSet merges the three keys;
  saves write it all to `easy`), postTest{ open, timeLimit, quizzes{} },
  gate{ mode:'auto'|'locked'|'scheduled', openAt }, ratingCriteria[{id,label}] }`
  - **storyboard step**: `{type:'line', character, mood, text, image}` or
    `{type:'video', url, title}`.
  - **question**: `{id, type:'mcq'|'written', question, points, explanation,
    choices?, correctIndex?}`.
- **post** (assignment board): `{ id, lessonId, author{id,name,avatar,role},
  isAssignment, text, attachments[], likes[], comments[], questions[] (private),
  ratings[{raterId,raterRole,scores{critId:1..5}}] }`.
- **submission** (writing-grading queue): `{ id, userId, lessonId, mode:'pre'|'post',
  mcqCorrect, mcqTotal, mcqPoints, maxPoints, written[{questionId, answer, points,
  awarded}], status:'pending'|'graded' }`.
- **gradebook**: array of columns `{ id, name, max, order }`; a student's scores
  live on `user.grades[columnId]`.
- **challenge**: `{ id, lessonId, categoryId, title, description, icon, order,
  published, allowRetake, timeLimit, dueAt, assign{ mode:'all'|'some', studentIds[] },
  questions[] }`; a **question** is `{ id, type:'mcq'|'multi'|'short'|'written'|
  'table'|'simulation', question, image, points, explanation, … }` plus per-type
  fields (`choices`/`correctIndex`, `correctIndexes`, `accepted`, `table`,
  `sim`+`sub[]`).
- **challengeCategory**: `{ id, name, icon, order }` (global, reused across levels).
- **challengeSubmission**: `{ id, challengeId, userId, answers{}, results[],
  autoEarned, manual[{questionId,points,awarded}], earned, maxPoints,
  status:'pending'|'graded', feedback }`.

---

## 8. Key business rules

- **Progression / unlock** (`game.js` + `lessons.routes.js unlockInfo`): a level is
  open only when **(a)** the teacher gate is open (`auto`, or `scheduled` time
  reached; `locked` = shut) **and (b)** the previous level is "done" — meaning its
  **post-test passed** when it has one, otherwise its pre-test passed.
- **Activity order** (`game.activityState`): when a level has **both** a
  storyboard and a pre-test, the one the teacher put second is locked until the
  first is done (`progress.storyDone` / `progress.attempts`). An activity the
  student already finished never re-locks, even if the teacher flips the order.
- **Certificate**: awarded on the first pre-test pass of a level.
- **Challenges**: a student sees a challenge only when it is `published` **and**
  assigned to them. One attempt unless `allowRetake` (then a new submission
  replaces the old one). Auto-marking: MCQ / choose-many are all-or-nothing;
  a short answer needs a matching `accepted` entry (trimmed, case-insensitive
  unless `caseSensitive`); a table is marked pro-rata **only if every blank cell
  has an answer key**, otherwise the teacher marks it. Paragraphs are always
  teacher-marked. Challenge points are **separate from the leaderboard** — import
  them into the gradebook if you want them to count.
- **Daily quests**: visible only when `published` **and** assigned. Every
  question must be auto-markable — `normalizeQuestion` defaults a missing mcq
  `correctIndex` to 0, so `quests.rawKeyed()` rejects keyless mcqs up front
  rather than letting choice "A" become a key nobody set. Coins =
  `round(reward x earned / maxPoints)`, paid once (one submission per
  quest+student) and recorded in `coinsAwarded`. **The open/close window is
  enforced on the server**, unlike a challenge's advisory `dueAt`.
- **Coin battles**: `battles.canAttack()` is the single gate — it covers the off
  switch, self-attack, an unfinished battle, the daily limit, the per-opponent
  cooldown, "you cannot stake what you do not hold" and "they have nothing to
  take". The client greys out the same cases purely to save a round trip; the
  server is authoritative. The drawn questions are written onto the battle
  document, so grading uses the set the student actually saw and abandoning a
  hard draw is a **loss on the next answer**, not a free re-roll.
  `battles.transferCoins()` caps the move at what the loser actually holds, so a
  balance can never go negative; only the winner's `coinsEarned` moves, matching
  the manual adjustment path.
- **Coins are not points.** `game.recalcPoints()` rebuilds `user.points` from
  quiz scores on every award path, so anything added to `points` is wiped.
  Coins therefore live in their own fields and never touch that function; the
  leaderboard stays ranked on `points`.
- **Post-test: one attempt only.** Once submitted, the server blocks re-open and
  re-submit (`openPostTest` returns `ALREADY_SUBMITTED`); the board shows a
  non-clickable "done"/"awaiting grading" state.
- **Scoring** (`game.js`): `computeScore = round(ratio × 100)`, where
  `ratio = earnedPoints / totalPoints`. Pass = ratio ≥ 0.6. (The old easy/medium/
  hard multiplier is gone; points already earned under it are left as they are.)
- **Points**: every question has `points` (default 1). A correct MCQ earns its
  points; a written answer is teacher-graded 0..points. Because the default is 1,
  older content behaves exactly as a "correct-count / total" quiz.
- **Written questions** put the attempt into `awaitingGrading`; `grading.js
  finalizeAttempt(user, lesson, mode, earned, max)` finalizes score/pass/points/
  certificate once the teacher grades.
- **Leaderboard points** (`recalcPoints`): best pre-test + best post-test score per
  level + teacher bonus adjustment.
- **Ratings** apply only to student posts (never a teacher assignment post) and
  never to your own post.
- **Private questions** are visible only to the teacher and the asking student.

---

## 9. Front-end conventions

- **No build step.** Edit files under `public/` and reload. Each HTML page loads
  `js/i18n.js` **first** (so `t()` exists), then `js/api.js`, then page scripts.
- **i18n** (`js/i18n.js`): `t(key, vars)` with `{placeholder}` substitution;
  `tDiff(difficulty)`, `fmtWhen(iso)`. Static HTML uses `data-i18n` /
  `data-i18n-ph` attributes. Language is stored in `localStorage.cq_lang`;
  switching **reloads** the page. Add every new string to **both** `en` and `th`.
- **Session** (`js/api.js`): `cq_token` + `cq_user` in localStorage;
  `guard('student'|'teacher')` redirects if wrong role; a 401 clears the session.
- **Shared feed** (`js/feed.js`) powers the assignment board for both the student
  board and the teacher console (`Feed.mount(el, lessonId, {teacher})`).
- **Teacher console** is `js/teacher.js` with a `view` switch, plus one file per section.
  Inline handlers call each section's global: `TC` challenges, `TQ` quests, `TB` battles,
  `TA` attendance, `TS` studio, `TL` **Live Quiz**, `TLogs` student logs. Two sections once
  shared the name `TL` and every Student Logs button died, so keep them distinct.
- **Live preview:** the studio posts `{target:'lesson-preview', level, mode, index}` to a
  same-origin iframe of `lesson.html?preview=1`. There `lesson-preview.js` replaces
  `API.call`, so nothing a teacher clicks in the frame reaches the server.
- **Mascot** "Kru CJ" is an **original inline SVG** in `js/character.js` — not based
  on any existing IP. Keep it that way.
- **Chemical formulas** have two halves, and they are easy to confuse:
  - `chem(text)` in `js/api.js` is for **display**. It escapes, then wraps
    formula digits in `<sub>`, so "H2O" *reads* as H₂O. Use it in place of
    `escapeHtml()` anywhere teacher-authored chemistry is shown.
  - `toSubscript(text)` is for **input values**, where markup is impossible.
    It rewrites the string with real ₂ characters. `unsubscript()` reverses it.
  - Both share one element table: a run only counts as a formula when every
    letter group is a real element symbol, so "M4", "Level 2" and "COVID19" are
    left alone. A digit after `·` is a hydrate coefficient and stays full size.
- **Chemistry keys** (`js/chemkey.js` + `css/chemkey.css`) let a student
  actually type ₂ — no phone or school keyboard has that character. The bar
  attaches itself to any field in its `FIELDS` selector list (one place to
  read and to extend; `[data-chem]` opts in anything else), docks above the
  on-screen keyboard on a phone and anchors under the field on a computer.
  It inserts real characters and fires an `input` event, so the teacher
  editors' `syncDraft` and the players' `collectAnswers` keep working
  untouched. Load it after `api.js`.

---

## 10. Accounts, config & environment

- **Teacher (seeded):** `krucj@gmail.com` / `StoiVenture2026`, overridable with
  `TEACHER_EMAIL` / `TEACHER_PASSWORD`. `npm run teacher` changes it on an existing
  database. (The reset in the console resets *student* passwords, not the teacher's.)
- **Env vars:** `PORT` (default 4000), `JWT_SECRET` (set a strong value in
  production — it falls back to a dev default otherwise), `DATABASE_URL`
  (unset = JSON file store; set = Postgres — **required on serverless hosts**),
  `JSON_LIMIT` (default `16mb`), `GEMINI_API_KEY` (all three AI features),
  `GEMINI_MODEL` (which model all three use; blank = the built-in default,
  `gemini-3.1-flash-lite`),
  `AI_REVIEW_LIMIT` / `AI_CHECK_LIMIT` / `AI_DIAGNOSE_LIMIT` (daily AI calls per
  student, 0 = unlimited; teachers have no limit), `AI_UNLIMITED_EMAILS` (student
  accounts with no AI limit at all; default `test@skn.ac.th`), `TUTOR_UNLIMITED=1` (testing only — makes tutor hints free).
  `.env.example` documents all of them; copy it to `.env`, which is git-ignored.
- **Real student accounts:** this list kept going stale, so it is no longer
  kept here. Read the database instead — the accounts on the school machine at
  the time of writing were the teacher `shinozuke67@skn.ac.th` plus students
  **Google** and **test**:

  ```bash
  node -e "console.log(require('./data/db.json').users.map(u=>u.role+' '+u.name+' <'+u.email+'>').join('\n'))"
  ```

  Anything that is not an `@test.local` address is somebody's real work. Do not
  delete it.
- **Preview launch config** for the in-editor browser lives at the workspace root:
  `../.claude/launch.json` (runs `node chemquest/server.js`).

---

## 11. Git & collaboration workflow

- **Remote:** <https://github.com/Xypyion/ChemQuest>, branch **`main`**.
  (The project was renamed to BigBot Chem Arena; the GitHub repo is still ChemQuest.)
  Commit identity `user.name = Xypyion`; auth via Git Credential Manager (browser
  popup on first push).
- **Multiple contributors.** Always `git fetch` first and check for their
  branches/commits (`git log --oneline origin/main..origin/<branch>`). Their
  branches tend to fork from `main` HEAD, so merges are usually fast-forward.
  Merge/integrate cleanly, then continue.
- **Commit finished, verified work** with a descriptive message, then **push**
  (mandatory rule #1). Prefer new commits over amending.
- **CRLF warnings** ("LF will be replaced by CRLF") on Windows are harmless.
- **Do not commit** `data/`, `node_modules/`, or throwaway test scripts.

---

## 12. Testing

There is **no committed automated test suite**. The working pattern is:

1. Write a throwaway Node script (e.g. `test-xyz.js`) that hits the API with
   `fetch` and asserts, run it with `node test-xyz.js`, then **delete it**.
2. For UI, run the app and drive it in a browser (or DevTools console) — check the
   rendered DOM and the console for errors.
3. **Test accounts use `@test.local` emails.** Always clean them up afterward: a
   small `cleanup-test-data.js` (written, run, then self-deleted) removes
   `@test.local` users plus their posts, ratings, submissions, quest
   submissions, battles, duels and duel drafts, and (if touched) resets gates /
   closes post-tests / clears test gradebook columns. Then re-read the user list
   and check that every real account survived — don't check against a list of
   names written down here, which is how this instruction went stale last time.

For clicking through the app with realistic data and no risk to real accounts,
`npm run demo` (see §3) is usually faster than a throwaway script.

If you add a permanent test suite, wire it into `package.json` and document it
here.

---

## 13. Gotchas & known issues

- **Port 4000, not 3000** (rule #2). Changing to 3000 will `EADDRINUSE`.
- **Question markup is shared.** `public/js/qrender.js` renders the answer
  controls and collects the answers for **both** the challenge and quest
  players. Its output must keep matching what `challenges.gradeQuestion`
  expects (index for mcq, index array for multi, `{"row_col": value}` for
  table) — change it and test both players.
- **Editing `data/db.json` directly** while the server is running is unsafe — the
  in-memory copy will overwrite your file on the next mutation. Stop the server,
  edit, restart.
- **Live YouTube iframes** hang some headless screenshot tools; verify the video
  step via DOM inspection instead of screenshots.
- **Coin transfers are not atomic across serverless instances.** Two battles
  resolving against the same defender on two Vercel instances can each read the
  balance before either flushes, so the pair can over-deduct in total (each is
  still capped at what that instance saw, so nobody goes negative). A single
  `npm start` process is unaffected because a whole handler runs before the
  flush. Fixing it properly means a conditional UPDATE in Postgres rather than
  the whole-document diff `db.js` uses today.
- **Deleting a student leaves their battle history behind**, exactly as it
  leaves quest and challenge submissions behind — the teacher's battle log can
  therefore name an account that no longer exists.
- **Simulation HTML is teacher-authored code.** It is rendered with
  `sandbox="allow-scripts allow-popups"` and **no** `allow-same-origin`, so it
  runs in an opaque origin and cannot touch the session, the token or the page.
  Keep it that way — dropping the sandbox would hand any teacher-pasted script
  full access to student sessions.
- **Data lives in `data/`** and is git-ignored, so a fresh `git clone` starts with
  an empty DB that re-seeds on first `npm start`. Back up `data/db.json` and
  `data/uploads/` to preserve real classroom data.
- **JSON store = single-classroom scale.** For many concurrent classes, migrate
  `src/db.js` to a real database (its small API — `all/find/insert/update/
  remove/save` — is the seam to swap).
- **Security to harden before public exposure:** set `JWT_SECRET`, add HTTPS via a
  reverse proxy, consider rate limiting / CAPTCHA on auth, and change the default
  teacher password. See [`security-privacy.md`](security-privacy.md).

---

## 14. Where to read more

Other docs in this folder:

| File | What |
|------|------|
| 🔴 [KNOWN-ISSUE-vercel-persistence.md](KNOWN-ISSUE-vercel-persistence.md) | **Open bug: saves fail on Vercel — diagnosis + fix plan** |
| [overview.md](overview.md) | Plain-language system overview |
| [architecture.md](architecture.md) | Deeper architecture & module notes |
| [features.md](features.md) | Full feature catalog |
| [api-reference.md](api-reference.md) | Every API endpoint, method, body, role |
| [data-model.md](data-model.md) | Field-by-field data shapes |
| [deployment.md](deployment.md) | Install, env vars, backups, production notes |
| [security-privacy.md](security-privacy.md) | Auth, roles, privacy, hardening |
| [teacher-guide-th.md](teacher-guide-th.md) | คู่มือครู (teacher user guide, Thai) |
| [student-guide-th.md](student-guide-th.md) | คู่มือนักเรียน (student guide, Thai) |
| [executive-summary-th.md](executive-summary-th.md) / `ExecutiveSummary-TH.docx` | บทสรุปผู้บริหาร (for school leadership) |

> ⚠️ Some of the reference docs above were written before the newest features
> (points-based post-test, written grading, one-attempt rule, rating criteria,
> gradebook). `api-reference.md` and `data-model.md` do cover Live Quiz,
> attendance and grading. This HANDOFF is the most up-to-date summary; when a reference doc
> disagrees with the code, **trust the code** and update the doc.

---

## 15. Suggested next steps (optional)

Not committed to, just ideas surfaced during development:
- Several classes (rooms) per teacher: registers, gradebook and Live Quiz
  results are one class today.
- Optional pre-test-before-post-test enforcement (currently the teacher controls
  timing via the post-test open gate).
- A committed automated test suite (`npm test`).
- Migrate the store to SQLite/Postgres if scaling beyond one classroom.

---

## Student Settings (`/settings.html`)

Self-service account editing. Server side is in
`src/routes/auth.routes.js` and `src/photos.js`; front end is `public/settings.html`,
`public/js/settings.js` and `public/css/settings.css`.

What a student may change: **display name** and **avatar** (`PATCH
/api/auth/me`), their **photo** (`PUT` / `DELETE /api/auth/photo`), and their **password** (`POST /api/auth/password`). What they
may not: `difficulty`, `points`, `coins` and `role` are never read off the
request body, so posting them does nothing. Difficulty is rendered read-only
on the page because it picks the question bank a graded quiz draws from.

Things worth knowing before changing this code:

- **`AVATARS` in `src/routes/auth.routes.js` is append-only.** The first
  twelve are the original set that `pickAvatar()` used before Settings
  existed, and every account created back then stores one of them. The PATCH
  route validates against this same array, so removing or reordering the first
  twelve would make existing avatars fail their own picker.
- **`user.avatar` is always a short string**, one of four kinds: an emoji, `s1`–`s8`
  (a drawn student), `m:` + nine numbers joined by dots (a made avatar) or
  `p:<key>.<version>` (an uploaded photo). `src/photos.js` checks them and
  `public/js/avatar.js` draws them. `MADE_PARTS` in the first and `PARTS` in the
  second must agree. **Only ever append to a part list**: a saved avatar stores
  positions.
- **Photos never go in the document store**, because every API request re-reads
  all of it. The bytes live in `data/photos/`, or in the Postgres table
  `profile_photos` (created on first use). `GET /photo/:key` needs no login, since
  an `<img>` cannot send one: the key is random, but anyone who has a photo's
  address can open it. A deleted photo redirects to a drawn face.
- **The key stays the same for one student and only the version changes**, so old
  posts that copied the avatar show the new photo, or the drawn face after a
  removal. `user.photo` is set while a photo exists, worn or not.
- **The wrong-current-password response is 403 on purpose.** `API.call()` in
  `public/js/api.js` treats *every* 401 as a dead session: it clears the token
  and redirects to `/`. Returning 401 here logged a student out for a typo.
  Any future re-authentication check has the same trap.
- **Changing a password does not end sessions on other devices.** Tokens carry
  only `id` and `role`, so nothing in an old token stops verifying when the
  hash changes. The route returns a fresh token for the calling tab only.
  Fixing this properly needs a token version on the user record.
- **`mountNav()` is guarded on `document.body.dataset.page`.** The account chip
  that links to Settings is rendered by it. The three in-level pages (level,
  lesson, challenge) deliberately keep their own topbar and so have no chip —
  they are reached from the map, which does.

Verified with a 33-check API suite covering the whitelist, the length bounds,
every password guard rail, and that `difficulty`/`points`/`coins`/`role` cannot
be set by a student; then driven through the browser in English and Thai, with
every test account removed afterwards.

*Welcome aboard — and remember rule #1: push to GitHub every time a job is done.* 🚀
