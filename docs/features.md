# Feature Catalog

## Language (ไทย / English)

- One accessible toggle (`EN | ไทย`) switches the **entire UI**: menus, buttons, labels,
  placeholders, toasts, and dates.
- The choice persists in `localStorage` and is mirrored onto `<html lang>` for screen
  readers. The **Mali** web font renders Thai glyphs in the same cartoony style.

## Student experience

### Adventure map (dashboard)
- A vertical run of the teacher's levels, in order, on a clean board. The map
  shows **the levels and nothing else** — the terrain bands, hills, rivers,
  bridges, scenery props, trail and finish gate it used to paint were all
  removed, so the only thing carrying meaning on the board is the level itself.
- Each level shows its number, the teacher's own title, and its state:
  **available** (gold), **done** (✓ green) or **locked** (grey + 🔒). Scheduled
  levels show their open time.
- The student's own avatar stands beside the level they are on, tagged
  "You are here".
- Lessons still carry a `terrain` field in the database and the API; nothing
  reads it any more, and the teacher's picker for it was removed with the
  landscape it used to choose.

### Level board (hub)
Tapping a level opens a game-themed board with tabs **🏠 Board · 📒 Assignments ·
🧩 Challenges**. The board menu lists every activity of the level:
1. **Storyboard** — dialogue + images + inline video, on its own.
2. **Pre-test** — the questions, on their own.
3. **Assignments** — the class feed for that level.
4. **Challenges** — the challenges the teacher assigned to this student.
5. **Post-test** — locked until the teacher opens it.

The storyboard and the pre-test swap places according to the order the teacher
chose for the level; whichever comes second stays locked (🔒) until the first is
finished.

### Lessons & quizzes
- **Storyboard** narrated by Kru CJ with moods/expressions, optional images, and a YouTube
  video the teacher can place anywhere in the sequence.
- **The storyboard remembers where the student stopped.** Leaving half-way and coming
  back — on any device — reopens it at that step, with a *Welcome back* note and a
  *Start from the beginning* link; the level board says "Continue from step n of m".
  It never reopens past a question the student has not answered yet. Finishing the
  story clears the place, so reading it again starts at the beginning.
- **Links are clickable.** Any web address the teacher writes in a storyboard line, a
  storyboard question, a challenge's instructions or question, or an assignment-board post
  opens in a new tab — students no longer copy and paste it.
- **Storyboard questions** (not graded): Kru CJ asks a question in the middle of the story.
  The student types an answer and presses **Send answer**; **Next** stays shut until they
  have, and **Skip** stops at any question not yet answered. They can send an updated
  answer later. Kru CJ reads it for the teacher — the student never sees a score.
  If the teacher ticked **This question uses the whiteboard** on it, there is **no text
  box**: the student answers on the whiteboard, and sending the board is the answer that
  unlocks **Next**.
- **Whiteboard** 🖊️: on any question the teacher switched it on for, a **Whiteboard**
  button at the **bottom-left of the screen** opens a white board (on a challenge, where
  every question is on one page, it follows the question being worked on and says which) to write working on (pen, eraser, four colours, three sizes,
  undo, clear; mouse, finger or stylus). **Send to my teacher** saves a picture of it,
  and Kru CJ reads the working for the teacher. It never changes the score. Available on
  pre/post-test questions, challenge questions and storyboard questions.
- **Pre-test:** instant per-question feedback with explanations; questions match the
  same for every student. Passing (≥60%) earns a **certificate**.
- **Timed quizzes:** when the teacher sets a timer it counts down on screen; on timeout the
  latest answers are saved and graded automatically.
- **Post-test:** a separate quiz the teacher opens; earns points (no certificate) and, when
  passed, unlocks the next level.

### Assignment board (per level)
- Facebook-group-style feed. Students post text plus **attachments** — images (inline
  preview), PDFs, or any file (up to 6 files, 8 MB each).
- **Like** and **comment** on classmates' posts.
- **Private question to the teacher** ("นักเรียนสงสัยอะไรมั้ย") appears **only on the
  teacher's assignment post** and is visible **only to the teacher**.

### Challenges 🧩
- Grouped under the teacher's categories, each card showing its points, due date
  and state (not started / handed in / marked).
- Questions can be **multiple choice**, **choose-many**, **short answer**,
  **paragraph**, **fill in the table**, or a **simulation** — an interactive
  embed the student plays with, answering the questions printed underneath it.
- Any question may carry an **image**, and the whole challenge may be timed.
- Answers the machine can mark are scored the moment the work is handed in; the
  rest show as "waiting for your teacher" until they are marked, and the teacher
  can attach a written comment to the score.

### Coin Battles 🤺
One step per screen, each with its own address, so Back and refresh work:

1. **Pick your fight** — easy, medium or hard, each with its own stake and timer.
   A fight the student cannot start is grey and says why. Then **Next**.
2. **Pick your opponent** — every classmate they can battle, with a search box.
   Classmates who cannot be fought now are listed last, with the reason.
3. **Write a question** for that opponent (see Duels below), or **Fight now** and
   answer the teacher's questions on the spot.

- Get them right and you **take** the stake off them; get them wrong and you
  **pay** the same number over.
- Nobody can be pushed below zero: the win is capped at what the loser holds.
- **Challenges** holds the questions waiting for you, **History** both sides: the
  fights you started and the ones started on you.

### Duels ✍️ — questions students write themselves
- The third Coin Battles screen: a student **writes their own stoichiometry question**,
  pick one / pick several / type the answer, and sets its answer key, with a live
  preview of what the classmate will see. The draft survives a refresh.
- **Kru CJ checks it before anyone sees it.** He judges four things separately —
  is it stoichiometry, can a classmate solve it from what was written, is the
  answer key actually right, and is it fit for a classroom — and approves only
  when all four hold. A rejection says which one failed and what to change, and
  the student writes it again. An approved question is frozen; editing it sends
  it back for another check.
- Approved, it goes to a classmate, who is the one who **answers** it. They get
  it right and they take the author's stake; they get it wrong, or run the
  timer down, and the author takes theirs.
- **Declining costs nothing.** A student who cannot refuse a duel has been handed
  a way to bully a classmate out of their coins.
- Raids and duels share one daily allowance and one per-opponent cooldown, so a
  duel is not a way around either. At most three unanswered duels out at a time,
  and one per classmate. Unanswered duels expire after 48 hours with no coins
  moved.
- The teacher sees every duel — the question, its key and Kru CJ's verdict — and
  can take one down.

### Typing chemical formulas
- A chemistry key bar appears whenever an answer box or question field is
  focused: the subscript digits ₀–₉, the symbols a stoichiometry course needs
  (→ ⇌ · ⁺ ⁻), and an **H₂O** button that lowers every formula in the field at
  once — one press turns "Fe2(SO4)3" into "Fe₂(SO₄)₃".
- On a phone it sits just above the on-screen keyboard; on a computer it appears
  under the field being typed into.
- Using it is optional. A student who just types "H2O" is still marked correct —
  marking treats H2O, H₂O and h₂o as the same answer.

### Rewards

### ⚙️ Settings (per student)

Reached from the account chip at the right of the topbar (the avatar stays
visible on narrow screens, so it is reachable on a phone). Each card
saves independently:

- **Profile summary** — avatar, name, email, points, coins,
  certificates earned, and levels finished out of the total.
- **Your picture** — edit the display name (≤ 40 chars) and choose a picture. This
  is the name and face shown in the lobby, on the leaderboard, in Coin Battles
  and on every post. Three ways:
  - **Upload a photo**: drag and zoom to crop it. It is cut to a 400px square in
    the browser before it is sent. The student can delete it at any time.
  - **Make an avatar**: hair, skin, eyes, mouth, extras, clothes and background,
    or **Surprise me**.
  - **Ready-made**: the eight drawn students and the emoji faces.
- **Password** — change it with the current password as confirmation. The
  teacher's reset is still there for a forgotten one.
- **This device** — Log out, with a note to use it on shared machines.

- **Certificates** collected in a personal inventory.
- **Leaderboard** with a top-3 podium; highlights the highest and lowest scorers.

### ⚔️ Daily Quests

- A page of its own (`quests.html`), reached from the topbar on every student page.
- Short **side questions the teacher assigns**, each worth a **coin reward**.
- Marked instantly, so the coins arrive the moment the quest is handed in.
  Partial credit pays the same share of the reward.
- **One try per quest**, and the teacher decides when it opens and closes.
- A **wallet** shows the balance and the recent rewards that built it.
- There is **no shop yet** — the balance is the reward. Teachers can adjust a
  balance by hand if they need to.

### 📡 Live Quiz (on a phone)
- Join the teacher's game with the six-digit PIN on the projector, or by scanning its QR code
  (signed-out phones sign in first and come straight back).
- Answer on four coloured tiles that also carry a shape (triangle, diamond, circle, square), so
  colour is never the only cue. The first tap counts.
- After each reveal: right or wrong, points won, streak, and rank (with how it moved).
  The final screen shows your place; the top three get confetti.

### ✅ Check in
- Type the four-digit code the teacher shows (or scan the QR code). After the teacher's late
  time it counts as late. The lobby flags the menu item while a check-in is open.
- "My attendance": the rate against the minimum, counts of present / late / absent / leave,
  and every register.

## Teacher console

### Level page
**Lessons & Levels → a level** opens everything about that level on one page:
- **Storyboard** — lines, videos and questions; how many students have read it to the
  end and how many are part-way; *Edit storyboard* and *Story answers* (Student Logs).
- **Pre-test** and **Post-test** — question counts, how many took and passed each, and
  **Mark answers (n)** when written answers are waiting. Marking happens right there,
  one card per student; *Edit questions* opens the editor at that test. The post-test
  also opens and closes from its card.
- **Assignment board** — post count and an **Open board** button (also on each level's
  row in the list, as **Assignment board**). Back from the board returns to the level.
- **Challenges in this level** — each one with its hand-in count and **Mark answers (n)**,
  which opens its Responses screen; Back returns to the level.

There is no separate "To mark" menu any more. The badge on **Levels** in the top bar counts
every answer waiting, the home screen lists them as missions, and a level's card shows a red
**n to mark** tag. The open level is kept in the
address (`#level=<id>`), so a refresh or a language switch comes back to it.

### Console home
The first screen after signing in. **Your missions** lists what is waiting: a live game still
running, answers to mark, today's register, a level with no pre-test. Next to it, the top five
students, and a card for each part of the console. The top bar has four places: **Home**,
**Levels**, **Arena** (Live Quiz, Coin Battles, Daily Quests) and **Class** (Attendance,
Gradebook, Students, Student Logs). **Play as student** is always in the bar.

### Level builder (the level studio)
- **Live preview:** the real student page beside the editor, at phone or computer size. It
  changes as the teacher types, follows the scene or question being edited, and can be clicked
  through. It sends and saves nothing.
- Every scene is a tile in a strip, every question a number. Click one to edit it, drag it to
  move it. Deleting can be undone.
- **Save** keeps the studio open (Ctrl/⌘+S works too). Leaving with unsaved work asks first. A
  half-written question stops the save and is marked in red.
- Title, emoji icon, description.
- **Order of activities:** choose whether students meet the **storyboard first**
  (then the pre-test) or the **pre-test first** (then the storyboard) — useful for
  measuring what the class already knows before teaching it. The second activity
  is locked, server-side, until the first one is done.
- **Storyboard editor:** ordered list of dialogue lines (character + mood + text + optional
  image by URL, upload or drag and drop) and videos. Large pictures are shrunk to fit.
- **Pre-test builder:** questions, answer choices, correct answer, explanation — a separate
  one set for the whole class.
- **Post-test builder:** a second question set, built the same way, kept locked until opened.
- **Timers:** independent time limits for the pre-test and the post-test.

### Access control
- **Post-test open/close** per level (one click, applies to all students).
- **Per-level access gate:**
  - **Auto** — normal progression (unlock after the previous level's post-test is passed).
  - **Locked** — force the level shut even when the student qualifies.
  - **Scheduled** — pick a date & time; the level opens automatically then.

### Assignment management
- Post the assignment for any level.
- Review **every** student post, attachment, comment, and **private question** in one place.

### Challenges 🧩
- **Categories** the teacher defines and reuses across levels.
- A challenge belongs to one level board and is **published** and **assigned**
  either to the whole class or to hand-picked students.
- **Question builder** with six types: multiple choice, choose-many, short answer
  (with a list of accepted answers), paragraph, fill-in-the-table (any cell can be
  a fixed label or a blank with an answer key), and **simulation** — paste the HTML
  of an interactive model (or a URL) and add the questions that go underneath it.
  Every question takes an image, its own points, and a private marking guide.
- **Responses**: the teacher reads the **whole class set** — every question, every
  student's actual answer, not just the score. Multiple-choice shows what they picked,
  a filled table is redrawn as a grid with right/wrong cells, and the correct answer is
  shown beside anything they got wrong. Auto-marked answers arrive already scored; the
  teacher awards the written parts, adds optional feedback, and sees who has not handed in.
- **⬇ Download CSV** — the class set as a spreadsheet: one row per student, one column
  per question plus its points, and a row for every student who never handed in. Written
  with a UTF-8 byte-order mark so Excel opens Thai answers correctly.
- Challenge scores can be imported into the **gradebook** as a column.
- A challenge's Responses screen can also be reached from its level's page.

### Coin Battles 🤺
A menu with six pages behind it, and a switch that closes the arena without
losing any questions.

- **Easy, medium, hard** — one page each: the stake, the time limit and that
  fight's questions, with a preview of what the student sees and one Save. Each
  battle draws at random from the page's questions. Auto-marked types only
  (choice · choose-many · short answer · fill-in-the-table). Saving with an
  unfinished question opens that question and says what is missing.
- **Rules** — how many questions a battle draws, the cooldown before the same
  student can be fought again, and a daily cap per student.
- **Written by students** — every question a student wrote for a classmate, its
  answer key, and what Kru CJ said about it, with a way to delete one.
- **Latest fights** — who fought whom, at what level, who won, and how many
  coins changed hands.

### Student pictures 🖼️
- The Students page shows each student's picture. If they uploaded a photo, the
  row's menu has **Remove photo**: it disappears everywhere, and a student who was
  using it gets a drawn face instead.

### ✨ AI question writing
In both the **Daily Quests** editor and each **Coin Battles** bank, a
"✨ Write with AI" button asks Kru CJ for a batch of stoichiometry questions.

- Choose how many, how hard, and which types; add a free-text steer
  ("limiting reagent only", "use everyday substances") if you want one.
- He writes the question, the choices, the answer key **and the worked
  solution**, so the arithmetic can be checked at a glance before it is kept.
- The questions the bank already holds are sent along as "do not write these
  again", so a second batch is not the first one reworded.
- **Nothing is saved.** Untick what you do not want, add the rest to the editor
  you are already in, and press your normal Save. No question reaches a student
  without a teacher having read it.
- Everything the model writes is put through the same checks as a hand-typed
  question; anything unkeyed or malformed is dropped, and you are told how many.
- Stoichiometry only — that is the whole scope of the battle arena, and quests
  draw on the same skills.

### Storyboard questions & the whiteboard switch
- **＋ Add question** in the storyboard editor adds a question step. The teacher writes the
  question, optionally an image, the **expected answer** (แนวคำตอบ — students never see it)
  and a note to Kru CJ, and can tick **This question uses the whiteboard**.
- The same **This question uses the whiteboard** tick is on every pre/post-test question and
  every challenge question.

### 📋 Student Logs
A menu of its own. Everything each student has done, in one place:
- **Students** tab — the class at a glance: levels done, pre-test / post-test / challenge
  averages, how many storyboard answers and whiteboards, Kru CJ's read, last active.
- **One student** — profile and sign-ins; tiles for points, coins, levels, averages,
  certificates; per-level table (storyboard read, story questions answered, pre-test and
  post-test with tries and pass); their storyboard answers and whiteboards **with Kru CJ's
  analysis of each**; written test answers; challenges with marks and Kru CJ's diagnosis;
  quests; battles and duels; every conversation with Kru CJ; board posts and Lab games;
  and a dated **activity timeline** of all of it.
- **Kru CJ's profile** — one button asks Kru CJ to read the whole record and write a short
  profile: overall level, trend, strengths, weaknesses, repeated patterns, engagement and
  three next steps.
- **Storyboard answers** tab — every storyboard question with the whole class's answers.
- **Whiteboards** tab — every board sent, newest first, with the picture (click to open full
  size or download) next to Kru CJ's reading: the method, the steps on the board, each
  mistake, and the final answer.
- Analysis runs automatically when the student sends; if it could not (no AI key, daily
  limit, a busy model), the teacher presses **Analyse with Kru CJ** on that item.

### Student management
- View roster with levels completed, certificates, and points.
- Rename, adjust ranking (points), **reset password**, or delete accounts.

### Reorder levels
- Move any level earlier/later on the map.

### 📡 Live Quiz
- Quiz sets: 2–4 choices per question, a time limit (5–120 s), double points, an optional
  picture by URL. "Bring in questions" copies the multiple-choice questions of a level's
  pre-test or post-test, or of a battle bank.
- The projector screen: lobby (PIN, QR, players joining; lock the room, remove a name),
  question (timer, answered count), reveal (per-choice counts, accuracy), ranking (podium,
  streaks, rank changes, per-player right/wrong).
- Scoring, timed by the server: 500–1000 for a right answer by speed, +50 per answer in a
  streak (up to +250), ×2 on a double-points question.
- Save: the result keeps the answer matrix (every student × every question, with the key row
  and % right per question), exportable to CSV, and can add a gradebook column (correct answers).

### ✅ Attendance
- One register per class day (with a note to tell two lessons apart). Mark present / late /
  absent / leave by hand, or "mark the rest".
- Check-in by code: a four-digit code and QR code to show on the board; check-ins after the
  late time are marked late, and never overwrite the teacher's own mark.
- Class record: each student's rate ((present + late) / marked), with a มส badge below the
  minimum. "Send to gradebook" adds an attendance score column (late counts half).

### 📊 Gradebook and automatic grades
- Columns from tests, challenges, Live Quizzes, attendance, or typed in by hand.
- Total and Grade update as you type. The default scale is the Thai 4 / 3.5 / 3 / 2.5 / 2 /
  1.5 / 1 / 0 at 80 / 75 / 70 / 65 / 60 / 55 / 50 / 0%; every cut-off can be changed.
- Optional weights per column (e.g. midterm 30%, final 40%): once any column has a weight,
  only weighted columns count. Empty cells count as 0 in the grade and are flagged.
- มส: below the attendance minimum (80% by default) the grade is มส whatever the score.
- A grade distribution above the table, the class average, and CSV export.

## Scoring summary

| Item | Rule |
|------|------|
| Pass threshold | ≥ 60% correct |
| Score | `round(accuracy × 100)` — no difficulty multiplier (scores earned before it was removed keep theirs) |
| Points total | best pre-test + best post-test (per level) + teacher bonus |
| Certificate | granted on first pre-test pass of a level |
| Next level unlock | previous level's post-test passed **and** access gate open |
| Challenge score | auto-marked points + teacher-awarded points, out of the challenge total (kept out of the leaderboard; import into the gradebook to use it) |
| Quest coins | `round(reward × earned ÷ quest total)`, paid once on submit (kept out of the leaderboard — coins are meant to be spent) |
