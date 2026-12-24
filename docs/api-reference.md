# API Reference

Base URL: `http://localhost:4000`. All payloads are JSON.
Authenticated requests send `Authorization: Bearer <JWT>`. A `401` clears the session and
redirects to the login page; a `403` means wrong role or a locked resource.

Roles: **public** (no token), **student**, **teacher**.

---

## Auth — `/api/auth`

| Method | Path | Role | Body | Notes |
|--------|------|------|------|-------|
| POST | `/api/auth/signup` | public | `{ name, email, password }` | Creates a **student**. `password` ≥ 6 chars. Returns `{ token, user }`. (There is no difficulty any more.) |
| POST | `/api/auth/login` | public | `{ email, password }` | Works for students and the teacher. Email is case-insensitive. Returns `{ token, user }`. |
| GET | `/api/auth/me` | any | — | Returns the current `{ user }`. |
| GET | `/api/auth/profile` | any | — | The account plus the summary Settings shows: `{ user, avatars, stats }`. `avatars` is the whitelist the picker offers; `stats` is `{ points, coins, certificates, levelsDone, levelsTotal, joinedAt }`. `levelsDone` is counted with `game.levelDone`, so it agrees with the map. |
| PATCH | `/api/auth/me` | any | `{ name?, avatar? }` | Self-service edit of display name and avatar. `name` is trimmed, must be non-empty and ≤ 40 chars. `avatar` must be one of the strings in `avatars`, a made avatar (`m:` and nine part numbers that exist), or the photo already on this account — it is a whitelist, not a length check, because the value is rendered into the leaderboard, battles and the feed. Any other field in the body is **ignored**: `difficulty`, `points`, `coins` and `role` are not self-settable. |
| PUT | `/api/auth/photo` | any | `{ image }` | Upload a profile photo and wear it. `image` is a base64 data URL, JPEG, PNG or WebP, up to 400 KB (the page sends about 40 KB); the bytes are checked, not the label. Returns `{ user }`, or 400 `PHOTO_BAD`. |
| DELETE | `/api/auth/photo` | any | — | Delete my photo. If I was using it I get a drawn face. Returns `{ user }`. |
| GET | `/photo/:key` | public | — | The photo itself, or a redirect to a drawn face when there is none. No login, because an `<img>` cannot send one; the key is 24 random hex characters. |
| POST | `/api/auth/password` | any | `{ currentPassword, newPassword }` | Change your own password. `currentPassword` must verify even though the token already identifies the caller — 30-day tokens on shared school machines. `newPassword` ≥ 6 chars and must differ from the current one. Returns `{ ok, token }` with a fresh token. **Returns 403, not 401, on a wrong current password**: the browser's fetch wrapper treats every 401 as an expired session and logs the user out, so a typo would end the session. Does not invalidate tokens on other devices. |

---

## Lessons (student) — `/api/lessons`

All require a **student** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/lessons` | — | The map: every level with `locked`, `lockReason`, `opensAt`, `completed`, `preDone`, `bestScore`, `postTest` summary. |
| GET | `/api/lessons/:id` | — | Full level. Answers stripped, plus `activities` (see below). The storyboard is empty when `storyLocked`; the questions are empty when `preLocked`. `403` if the level is locked. |
| POST | `/api/lessons/:id/story-complete` | — | Marks the storyboard as read (`progress.storyDone`). This is what unlocks the pre-test under `story-first`. `403` `STORY_LOCKED` if the storyboard is not open yet. |
| POST | `/api/lessons/:id/story-position` | `{ index }` | The storyboard step on screen (0-based), so the story reopens there. Saved as `progress.storyAt`; cleared by `story-complete`. `400` for an index outside the storyboard, `403` `STORY_LOCKED`. |
| POST | `/api/lessons/:id/check` | `{ questionIndex, answer }` | Instant feedback for one pre-test question. |
| POST | `/api/lessons/:id/complete` | `{ answers: [...] }` | Grades the pre-test, awards a certificate on first pass, recalculates points. |
| GET | `/api/lessons/:id/posttest` | — | Post-test questions. `403` unless the level is unlocked **and** the post-test is open. |
| POST | `/api/lessons/:id/posttest/check` | `{ questionIndex, answer }` | Instant feedback for one post-test question. |
| POST | `/api/lessons/:id/posttest/complete` | `{ answers: [...] }` | Grades the post-test, adds points (no certificate). Passing unlocks the next level. |
| GET | `/api/lessons/me/certificates` | — | The student's earned certificates. |

**Lock reasons** (`lockReason`): `teacher` (force-locked), `scheduled` (with `opensAt`),
`posttest` (previous post-test not passed), `progress` (previous level not done).

**`activities`** (on `GET /api/lessons/:id`) — the storyboard and the pre-test are
two separate activities and the teacher picks the order:

```jsonc
{ "flow": "story-first",   // story-first | test-first
  "hasStory": true, "hasPre": true,
  "storyDone": false, "preAttempted": false, "prePassed": false,
  "storyAt": 3,            // step to reopen the storyboard at (0 = the start)
  "storyLength": 7,
  "storyLocked": false,    // true → the storyboard is not open yet
  "preLocked": true }      // true → /check and /complete return 403 PRETEST_LOCKED
```

An activity the student already finished never locks again.

---

## Teacher — `/api/teacher`

All require a **teacher** token.

### Lessons

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/lessons` | — | All lessons (full objects, including answers, post-test, gate). |
| GET | `/api/teacher/lessons/:id` | — | One full lesson. |
| GET | `/api/teacher/lessons/:id/overview` | — | Class counts for the level page: `{ students, storyDone, storyReading, preTaken, prePassed, postTaken, postPassed, posts, studentPosts }`. The teacher's test account is not counted. |
| POST | `/api/teacher/lessons` | lesson | Create. |
| PUT | `/api/teacher/lessons/:id` | lesson | Update (preserves post-test `open` state and gate). |
| DELETE | `/api/teacher/lessons/:id` | — | Delete. |
| POST | `/api/teacher/lessons/:id/move` | `{ direction: 'up'\|'down' }` | Reorder on the map. |
| POST | `/api/teacher/lessons/:id/posttest-open` | `{ open: bool }` | Open/close the post-test for all students. |
| POST | `/api/teacher/lessons/:id/gate` | `{ mode, openAt? }` | Set access gate. `mode` ∈ `auto`/`locked`/`scheduled`; `openAt` (ISO) required for `scheduled`. |

The lesson body also takes **`flow`** (`story-first` | `test-first`) — which of
the two level activities the student must do first.

**Lesson body shape** (create/update):
```jsonc
{
  "title": "What is Matter?",
  "description": "…",
  "terrain": "plain",            // plain | mountain | snow
  "icon": "🌱",
  "timeLimit": 90,                // pre-test seconds, 0 = none
  "storyboard": [
    { "type": "line", "character": "Kru CJ", "mood": "happy", "text": "…", "image": "" },
    { "type": "video", "url": "https://youtu.be/…", "title": "…" }
  ],
  "quizzes": {                    // pre-test: ONE set; medium/hard are merged into easy on save
    "easy":   [{ "question": "…", "choices": ["…"], "correctIndex": 1, "explanation": "…" }],
    "medium": [ … ],
    "hard":   [ … ]
  },
  "postTest": {                   // separate quiz
    "timeLimit": 45,
    "quizzes": { "easy": [ … ], "medium": [ … ], "hard": [ … ] }
  }
}
```

### Students

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/students` | — | Roster with points, certificates, levels completed, and `photo` (their uploaded photo, or `null`). |
| PUT | `/api/teacher/students/:id` | `{ name?, points? }` | Edit; `points` sets an absolute ranking via a bonus adjustment. |
| POST | `/api/teacher/students/:id/password` | `{ password }` | Reset password (≥ 6 chars). |
| DELETE | `/api/teacher/students/:id` | — | Delete the account, and their photo with it. |
| DELETE | `/api/teacher/students/:id/photo` | — | Remove the photo a student uploaded. |

---

## Assignment board — `/api/posts`

Both roles. A teacher's post is flagged `isAssignment: true` and pinned to the top.

| Method | Path | Role | Body | Notes |
|--------|------|------|------|-------|
| GET | `/api/posts/lesson/:lessonId` | any | — | Feed for a level. Private questions are filtered: teacher sees all, a student sees only their own. |
| POST | `/api/posts/lesson/:lessonId` | any | `{ text, attachments?[] }` | Create a post. Attachments: `{ name, type, data }` (base64 data URL); ≤ 6 files, ≤ 8 MB each, saved to `/uploads`. |
| POST | `/api/posts/:id/comment` | any | `{ text }` | Add a comment. |
| DELETE | `/api/posts/:id/comment/:cid` | author/teacher | — | Delete a comment. |
| POST | `/api/posts/:id/like` | any | — | Toggle like. |
| POST | `/api/posts/:id/question` | student | `{ text }` | Private question to the teacher. **Only allowed on a teacher assignment post** (else `403`). |
| DELETE | `/api/posts/:id` | author/teacher | — | Delete the post (also removes its files). |

---

## Challenges (student) — `/api/challenges`

All require a **student** token. A challenge is only reachable when it is
published **and** assigned to the caller.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/challenges/lesson/:lessonId` | — | The challenges assigned to me on this level, plus the category list. Each card carries `status` (`todo`/`submitted`/`graded`), `earned`, `maxPoints`, `dueAt`. |
| GET | `/api/challenges/:id` | — | The challenge to answer. Answer keys are stripped. Returns `mySubmission` when one exists and `locked: true` when it was handed in and retakes are off. |
| POST | `/api/challenges/:id/submit` | `{ answers }` | Hand in. Auto-markable questions are scored immediately; anything else waits for the teacher. `403 ALREADY_SUBMITTED` on a second attempt without `allowRetake`. |
| GET | `/api/challenges/:id/result` | — | My marked result (score, per-question outcome, teacher feedback). |

**Answer shapes** (keyed by question id; simulation sub-questions use their own ids):
`mcq` → number · `multi` → number[] · `short`/`written` → string ·
`table` → `{ "<row>_<col>": "text" }`.

## Challenges (teacher) — `/api/teacher/challenges`

All require a **teacher** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/challenges` | — | Every challenge (summaries), the categories, and `pending` = responses waiting to be marked. |
| GET | `/api/teacher/challenges/item/:id` | — | One challenge in full, **with** answer keys, for the editor. |
| POST | `/api/teacher/challenges` | challenge | Create. `lessonId` must name a real level. |
| PUT | `/api/teacher/challenges/:id` | challenge | Update. |
| DELETE | `/api/teacher/challenges/:id` | — | Delete the challenge **and its responses**. |
| POST | `/api/teacher/challenges/:id/publish` | `{ published }` | Show/hide it for students. |
| POST | `/api/teacher/challenges/:id/assign` | `{ mode, studentIds? }` | `mode` ∈ `all`/`some`. |
| POST | `/api/teacher/challenges/:id/move` | `{ direction }` | Reorder (`up`/`down`). |
| POST | `/api/teacher/challenges/categories` | `{ categories:[{id?,name,icon}] }` | Bulk save (add / rename / reorder / delete). Challenges in a deleted category become uncategorised. |
| GET | `/api/teacher/challenges/:id/responses` | — | The whole class set — see the shape below. |
| POST | `/api/teacher/challenges/responses/:sid/grade` | `{ scores:{qid:n}, feedback? }` | Award the manual parts and finalise the score. |

**Responses payload.** The question list is sent once, then every student's answer
to **every** question — not only the ones still waiting for a mark:

```jsonc
{
  "challenge": {
    "id": "…", "title": "…", "icon": "🧩", "maxPoints": 21,
    "questions": [{                  // flattened: a simulation contributes its sub-questions
      "id": "…", "type": "mcq", "question": "…", "points": 2,
      "guide": "…",                  // the teacher's private marking note
      "expected": "a compound",      // the correct answer as text ('' for paragraphs)
      "simTitle": "",                // the simulation this question sits under, if any
      "choices": ["…"],              // mcq / multi
      "table": { "columns": [], "rows": [] }   // table, with answer keys
    }]
  },
  "assignedCount": 12,
  "missing": [{ "id": "…", "name": "…", "email": "…", "avatar": "🧑‍🎓" }],
  "responses": [{
    "id": "…", "userId": "…", "userName": "…", "userEmail": "…", "userAvatar": "🧑‍🎓",
    "status": "pending", "autoEarned": 11, "earned": null, "maxPoints": 21,
    "feedback": "", "createdAt": "ISO", "gradedAt": null,
    "answers": [{                    // same order as challenge.questions
      "questionId": "…",
      "raw": 0,                      // as the student sent it (number | number[] | string | {cell:value})
      "text": "a compound",          // readable — table cells read "Solid / Shape: fixed"
      "answered": true,
      "auto": true,                  // false = only the teacher can mark it
      "correct": true,               // null when not machine-markable
      "earned": 2,                   // null while a manual part is unmarked
      "max": 2,
      "awarded": null,               // what the teacher gave a manual part
      "needsMark": false
    }]
  }]
}
```

Question **images are not included** — they can be megabytes of data-URI and the
teacher wrote the question themselves. The CSV export in the teacher console is
built in the browser from this payload, so no token ever appears in a URL.

`POST /api/teacher/gradebook/import` also accepts `{ challengeId }` to create a
gradebook column filled with each student's challenge points.

## Daily Quests (student) — `/api/quests`

Teacher-assigned side questions that pay an in-game currency ("coins"). Every
question is auto-marked, so coins are awarded the moment the student submits.

| Method | Path | Role | Notes |
|--------|------|------|-------|
| GET | `/api/quests/wallet` | student | `{ coins, coinsEarned, history[] }`. Declared before `/:id` so the literal path wins. |
| GET | `/api/quests` | student | Quests published **and** assigned to me, as cards with `windowState` and `status`. |
| GET | `/api/quests/:id` | student | The quest to answer, answer keys stripped. 403 before it opens, or once closed if unanswered. |
| POST | `/api/quests/:id/submit` | student | `{ answers }` → grades, pays coins, returns `{ submission, coins }`. |

**Payout:** `round(reward × earned / maxPoints)`.

**One attempt.** A second submit returns `403 { error: 'ALREADY_SUBMITTED' }`,
the same sentinel the challenge player already handles.

**The window is enforced server-side** — unlike a challenge's advisory `dueAt`,
submitting outside `opensAt`/`closesAt` is refused and pays nothing.

## Daily Quests (teacher) — `/api/teacher/quests`

Mounted **before** the generic `/api/teacher` router, or these paths are swallowed.

| Method | Path | Role | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/quests` | teacher | Every quest with its response count. |
| GET | `/api/teacher/quests/item/:id` | teacher | Full quest incl. answer keys (`/item/` avoids colliding with `/:id/responses`). |
| POST | `/api/teacher/quests` | teacher | Create → `201 { quest, dropped }`. |
| PUT | `/api/teacher/quests/:id` | teacher | Update → `{ quest, dropped }`. |
| DELETE | `/api/teacher/quests/:id` | teacher | Deletes its submissions too. |
| POST | `/api/teacher/quests/:id/publish` | teacher | `{ published }`. |
| POST | `/api/teacher/quests/:id/assign` | teacher | `{ mode:'all'\|'some', studentIds[] }`. |
| POST | `/api/teacher/quests/:id/move` | teacher | `{ direction:'up'\|'down' }`. |
| GET | `/api/teacher/quests/:id/responses` | teacher | Read-only: who answered, scores, coins, who is missing, and the answer key. |
| POST | `/api/teacher/quests/coins` | teacher | `{ studentId, delta }` — adjust a balance by hand. The only debit path. |

`dropped` counts questions the server threw away because they had no usable
answer key; the console surfaces it as a warning toast.

## Coin Battles (student) — `/api/battles`

All require a **student** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/battles/settings` | — | Stakes, time limits, questions per battle, cooldown, daily limit, bank sizes, my balance and `battlesLeft`. |
| GET | `/api/battles/opponents` | — | Classmates: `{ id, name, avatar, coins, can, readyAt }`. `can.<easy\|medium\|hard>` is `{ raid, duel }`: `null` when that is allowed, else the reason code. **No email addresses** — this list goes to every student. |
| GET | `/api/battles/history` | — | My last 30 battles, attacking and defending, with `outcome` already flipped to my side. |
| GET | `/api/battles/open` | — | The battle I walked away from, so the page can resume it. |
| POST | `/api/battles/start` | `{ opponentId, difficulty }` | Draws the questions and puts the stake at risk. Returns them **with answer keys stripped**. |
| POST | `/api/battles/:id/answer` | `{ answers }` | Grades, moves the coins, and returns the outcome plus a review with the correct answers. |

Answer shapes are the challenge/quest shapes — see
[Challenges (student)](#challenges-student--apichallenges).

`POST /start` refuses with a **reason code** the client localises, not a
sentence: `disabled`, `battleInProgress`, `self`, `notAStudent`, `dailyLimit`,
`cooldown` (with `readyAt`), `poor`, `targetBroke`, `noQuestions`.

## Duels (student) — `/api/battles/duels`

All require a **student** token. A duel is the mirror image of a raid: the
challenger **writes** the question and the classmate they send it to is the one
who answers.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| POST | `/api/battles/duels/check` | `{ question, lang? }` | Kru CJ reads a question the student wrote. On approval the question is **parked as that student's single draft** and `draftId` comes back; on rejection nothing is stored. Costs one `review` call from the daily AI allowance. |
| GET | `/api/battles/duels` | — | My duels both directions (40 newest), my parked draft, `openSent` / `maxOpen`, `aiEnabled`, and what is left of today's allowance. Also sweeps duels past their expiry into `expired`. |
| POST | `/api/battles/duels` | `{ draftId, opponentId, difficulty }` | Sends it. The question comes **from the parked draft, never from this body** — otherwise a client could send one Kru CJ never saw. |
| POST | `/api/battles/duels/:id/open` | — | Defender only. Returns the question with **answer keys stripped** and starts the clock. Idempotent: re-opening returns the same deadline, so refreshing does not buy another minute. |
| POST | `/api/battles/duels/:id/answer` | `{ answers }` | Defender only. Grades, moves the coins, returns the outcome and the correct answer. |
| POST | `/api/battles/duels/:id/decline` | — | Defender only. **Costs nothing** — see the note below. |
| POST | `/api/battles/duels/:id/cancel` | — | Challenger only, while it is still pending. |

**Who wins what.** The defender answers correctly → the defender takes the stake
off the challenger. The defender gets it wrong, or runs the clock down → the
challenger takes the stake off the defender. Declined, cancelled or expired →
nothing moves. `transferCoins` caps every move at what the loser actually holds,
so no balance can go negative.

**Declining is free on purpose.** A student who cannot get out of a duel has
been handed a way to bully a classmate out of their coins, and no amount of
question review fixes that.

**Shared limits.** The daily limit and the per-opponent cooldown count raids and
duels *together*. Counting them separately would make "send a duel" the way to
keep attacking once the raid allowance is spent. On top of that a student may
have at most `MAX_OPEN_DUELS` (3) unanswered duels out at once, and only one
pending against any given classmate.

Reason codes on `POST /duels` are the raid codes plus `tooManyDuels` and
`duelPending`. Other error codes: `DUEL_NOT_CHECKED`, `DUEL_INCOMPLETE`,
`DUEL_EXPIRED`, `DUEL_NOT_OPENED`, `ALREADY_RESOLVED`, `AI_DISABLED`,
`AI_DAILY_LIMIT`, `AI_BUSY`, `AI_FAILED`.

## Coin Battles (teacher) — `/api/teacher/battles`

All require a **teacher** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/battles` | — | Settings, per-difficulty bank sizes, and the 40 most recent battles. |
| GET | `/api/teacher/battles/bank/:difficulty` | — | That bank, answer keys included. |
| POST | `/api/teacher/battles/bank/:difficulty` | `{ questions }` | Replaces the bank. Question ids are preserved by the editor, so re-saving is a small diff. Returns `dropped` = how many were thrown away for having no answer key. |
| POST | `/api/teacher/battles/settings` | settings | Stakes, time limits, questions per battle, cooldown, daily limit, on/off. Any field left out keeps its current value. |
| GET | `/api/teacher/battles/log` | — | Every battle, newest first, both names, outcome and coins moved. |
| GET | `/api/teacher/battles/duels` | — | Every duel, **with the question, its answer key and Kru CJ's verdict**. Duels are the only place in BigBot Chem Arena where one student's writing is put in front of another, and an AI reviewer is a filter rather than a guardian — the teacher has to be able to read what the class is actually sending. |
| DELETE | `/api/teacher/battles/duels/:id` | — | Take a duel down. A pending one is simply gone; a resolved one keeps the coins where they landed, because unwinding a transfer days later is a worse surprise than the question was. |

## AI question writing (teacher) — `/api/teacher/ai`

All require a **teacher** token. Disabled with `503 AI_DISABLED` when no
`GEMINI_API_KEY` is configured.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/ai/status` | — | `{ enabled, model, maxBatch, types[] }` plus what is left of today's `generate` allowance. |
| POST | `/api/teacher/ai/questions` | `{ target:'battle'\|'quest', difficulty, count, types[], notes?, lang? }` | Writes stoichiometry questions with their answer keys. Returns `{ questions[], dropped }`. |

**It saves nothing.** The questions come back as drafts for the teacher to read
and then save through the ordinary quest or battle-bank endpoints. That keeps
one save path per feature and, more to the point, means no question reaches a
student without the teacher having looked at it.

Everything the model returns is put through the same normalising and
auto-markable checks as a hand-typed question (`challenges.normalizeQuestion` +
`quests.isAutoMarkable`), so anything malformed or unkeyed is dropped here
rather than surfacing later as a quest that cannot pay out. `dropped` says how
many went.

Error codes: `AI_DISABLED`, `AI_DAILY_LIMIT` (our own daily cap; teachers have none, so it does not happen here now),
`AI_BUSY` (the model provider's rate limit — routine on a free tier),
`AI_FAILED`, `AI_NOTHING_USABLE`.

## AI tutor (student) — `/api/tutor`

All require a **student** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/tutor/status` | — | `{ enabled, freeLeft, freePerDay, coins, price, canAsk, nextIsFree }`. |
| POST | `/api/tutor/ask` | `{ challengeId, questionId, message, draft?, history?, lang? }` | Kru CJ helps with one challenge question. Returns `{ reply, refused }` plus the refreshed quota. |

The model is given the question **after `sanitizeQuestion`**, exactly the
projection the student's own browser receives — so it is never told the answer
and cannot leak a key it was never given. This is the opposite of the AI
question routes above, which are given answer keys because producing or
checking one is their whole job.

Paid for out of the Daily Quest coin wallet: 3 free questions a day, then 50
coins each (`src/tutorCredit.js`). A failed or refused reply is refunded.
`402 INSUFFICIENT_COINS` when they cannot pay; `429` when the model provider
rate-limits.

## Student work (student) — `/api/work`

Work that is read but never graded: answers to **storyboard questions** and
**whiteboards** (a picture of the student's scratch working). All require a
**student** token. Saving is instant; Kru CJ's analysis is a second call the
page fires without waiting, and its result is **only ever returned to the
teacher**.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/work/story/:lessonId` | — | `{ answers: { stepId: {id, answer, updatedAt} }, boards: { key: {id, updatedAt} } }` — what I already sent on this level. |
| POST | `/api/work/story/:lessonId/:stepId` | `{ answer, lang }` | Answer (or re-answer) one storyboard question. Same lock rules as the level; `403 STORY_LOCKED` while the storyboard is the second activity. A re-send keeps the old answer in `history` and clears the analysis. Returns `{ id, needsAnalysis }` — `needsAnalysis` is false when no AI key is set. |
| POST | `/api/work/story-answer/:id/analyze` | `{ lang }` | Kru CJ reads my answer for the teacher. Counts against `AI_DIAGNOSE_LIMIT`. Returns `{ ok }` only. |
| POST | `/api/work/whiteboard` | `{ kind, lessonId?, challengeId?, questionId, image, answer?, lang }` | Send a board. `kind` ∈ `challenge` / `pre` / `post` / `story`. `image` is a PNG/JPEG/WebP data URL (≤ ~1.8 MB). The question must have its whiteboard switched on (`400 NO_WHITEBOARD`). One board per student per question — a resend replaces it. |
| POST | `/api/work/whiteboard/:id/analyze` | `{ lang }` | Kru CJ reads the board (a multimodal call) for the teacher. |

## Student Logs (teacher) — `/api/teacher/logs`

All require a **teacher** token.

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/logs` | — | One row per student: levels done, pre/post-test and challenge averages, counts, Kru CJ's level mix, last active. |
| GET | `/api/teacher/logs/student/:id` | — | One student's whole record: levels, story answers (+ analyses), whiteboards (**no images**), written test answers, challenges, quests, battles/duels, Kru CJ conversations, board/Lab activity, Kru CJ's profile, and a typed `timeline` (`{at, type, p}` — the browser builds the sentence from `lg.ev.<type>` so it is bilingual). |
| GET | `/api/teacher/logs/story` | — | Every storyboard question with every student's answer. |
| GET | `/api/teacher/logs/whiteboards` | — | Every board, newest first, no images. |
| GET | `/api/teacher/logs/whiteboard/:id/image` | — | `{ image }` — one board's picture, fetched lazily. |
| POST | `/api/teacher/logs/story-answer/:id/analyze` | `{ lang }` | Run / re-run Kru CJ on one answer (teacher's `mark` allowance). |
| POST | `/api/teacher/logs/whiteboard/:id/analyze` | `{ lang }` | Run / re-run Kru CJ on one board. |
| POST | `/api/teacher/logs/student/:id/summary` | `{ lang }` | Kru CJ writes an overall profile of the student from their whole record; stored in `studentInsights`. The student's name is not sent to the model. |

Error codes on the analyse routes: `AI_DISABLED`, `AI_DAILY_LIMIT`, `AI_BUSY`,
`AI_BAD_KEY`, `AI_FAILED`, and `ANSWER_CHANGED` / `BOARD_CHANGED` when the
student re-sent while the model was reading.

## Gradebook (teacher) — `/api/teacher/gradebook`

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/gradebook` | — | `{ columns, rows, settings, attendance }`. `rows[].grades` maps column id → score; `attendance` maps student id → attendance totals (with `rate`). |
| POST | `/api/teacher/gradebook/columns` | `{ columns: [{ id?, name, max, weight? }] }` | Saves the whole column list (add, rename, reorder, delete). `weight` is the column's share of the grade in percent; blank = raw points. A column keeps the `source` it was imported from. |
| POST | `/api/teacher/gradebook/score` | `{ columnId, studentId, score }` | One cell; `score: null` clears it. |
| POST | `/api/teacher/gradebook/import` | `{ lessonId, source: 'pre'\|'post' }` or `{ challengeId }` | A column filled from test or challenge scores. Importing again updates the same column. |
| POST | `/api/teacher/gradebook/settings` | `{ scale: [{ grade, min }], attendanceRule, minAttendance }` | Grade cut-offs (percent) and the มส rule. An empty body resets to the Thai 4–0 scale at 80/75/…/50/0 with a minimum attendance of 80%. |

The total and the grade are worked out in the console (`gbFinal` in
`public/js/teacher.js`, rules in `src/gradeScale.js`): with no weights, total
points over total maximums; with weights, the weighted average of the weighted
columns only. An empty cell counts as 0 in the grade. With the attendance rule
on, a student below the minimum is **มส** whatever the score.

## Live Quiz (teacher) — `/api/teacher/live`

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/live/quizzes` | — | Quiz sets, plus the allowed `limits` (seconds) and `maxChoices`. |
| GET | `/api/teacher/live/quizzes/:id` | — | One quiz set. |
| POST / PUT | `/api/teacher/live/quizzes[/:id]` | `{ title, questions: [{ question, choices[2–4], correctIndex, timeLimit, double?, image? }] }` | `400 { problems: [...] }` lists what is missing. `image` is a URL only. |
| POST | `/api/teacher/live/quizzes/:id/duplicate` | — | A copy titled "… (copy)". |
| DELETE | `/api/teacher/live/quizzes/:id` | — | Saved results are kept. |
| POST | `/api/teacher/live/import` | `{ lessonId, source: 'pre'\|'post' }` or `{ source: 'battle', difficulty? }` | The multiple-choice questions (2–4 choices) from a level's test or a battle bank, ready to add to a quiz. `skipped` counts the rest. |
| POST | `/api/teacher/live/games` | `{ quizId }` | Starts hosting: `{ code, id }`, a six-digit game PIN. |
| GET | `/api/teacher/live/games` | — | `{ running, results }`: games still going (to get back to a host screen) and saved results. |
| DELETE | `/api/teacher/live/games/:code` | — | Throw away a running game. |
| POST | `/api/teacher/live/games/:code/save` | `{ gradebook?: true }` | Ends the game if needed and saves its result; with `gradebook`, a column of correct answers per student (an empty cell for anyone who did not play). Saving again updates the same result and column. |
| GET | `/api/teacher/live/results/:id` | — | The full result: questions with the key, and every player's answers (the answer matrix). |
| POST | `/api/teacher/live/results/:id/gradebook` | — | Send (or update) a saved result's gradebook column. |
| DELETE | `/api/teacher/live/results/:id` | — | The gradebook column, if any, stays. |

## Live Quiz (game in progress) — `/api/live`

Mounted before the per-request database reload, because thirty phones poll it
every second. Running games live in `src/liveStore.js` (memory, or three
Postgres tables), not in the document store.

| Method | Path | Who | Notes |
|--------|------|-----|-------|
| GET | `/api/live/host/:code` | teacher | The host screen's poll. Moves a question to its reveal once time is up or everyone has answered. |
| POST | `/api/live/host/:code/:action` | teacher | `start` · `reveal` · `ranking` · `next` · `end` · `lock` · `unlock` · `kick { userId }`. |
| POST | `/api/live/join` | student | `{ code }`. `404` no such game, `403` removed by the host, `423` locked, `409` full. |
| GET | `/api/live/play/:code` | student | The phone's poll: phase, the question without its key, and after a reveal the key, your result, points, streak and rank. |
| POST | `/api/live/play/:code/answer` | student | `{ q, choice }`. The first answer counts (`changed: false` after that). `409` before answers open or after time is up. |

The polls carry `now` (server time) so the phones and the projector count
down from the same clock.

## Attendance (teacher) — `/api/teacher/attendance`

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/teacher/attendance` | — | Registers (newest first) with counts, every student's totals and `rate`, and the minimum rate. |
| POST | `/api/teacher/attendance/sessions` | `{ date: 'YYYY-MM-DD', note? }` | A new register (a class day; a note such as "Period 5" tells two apart). |
| GET / PUT / DELETE | `/api/teacher/attendance/sessions/:id` | PUT: `{ date?, note? }` | One register with its marks. |
| POST | `/api/teacher/attendance/sessions/:id/mark` | `{ studentId, status }` | `present` · `late` · `absent` · `leave`, or `null` to clear. |
| POST | `/api/teacher/attendance/sessions/:id/mark-all` | `{ status, onlyUnmarked? }` | "Mark the rest". |
| POST | `/api/teacher/attendance/sessions/:id/open` | `{ lateAfterMin }` | Opens a check-in with a four-digit code. Check-ins after `lateAfterMin` minutes are marked late. |
| POST | `/api/teacher/attendance/sessions/:id/close` | — | Closes the check-in. |
| POST | `/api/teacher/attendance/gradebook` | `{ max }` | An "Attendance" column: `max × (present + ½ late) / marked`. Sending again updates it. |

## Attendance (student) — `/api/attendance`

| Method | Path | Body | Notes |
|--------|------|------|-------|
| GET | `/api/attendance/me` | — | My registers and totals, the minimum rate, and `openNow` (a check-in is open that I have not used). |
| POST | `/api/attendance/checkin` | `{ code }` | `{ status: 'present'\|'late', already }`. A check-in never overwrites the teacher's mark. Eight wrong codes in ten minutes → `429`. |

## Leaderboard — `/api/leaderboard`

| Method | Path | Role | Notes |
|--------|------|------|-------|
| GET | `/api/leaderboard` | any | All students ranked by points: `{ leaderboard[], meId, total }`. |
