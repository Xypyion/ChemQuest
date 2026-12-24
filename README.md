# 🧪 BigBot Chem Arena — A Chemistry Learning Adventure

A chemistry game for the classroom, dressed like a tactical shooter's menus:
white, one red accent, condensed capitals. Students work through an adventure
map of levels, guided by **Kru CJ**, a friendly mascot who tells a story, shows a
video, and quizzes them at every level. Pass a level to earn a **badge** and climb
the **leaderboard**.

**Hand in work, check in, play live quizzes and battles, collect scores, and let
the grades work themselves out.** Teachers get a separate console to build levels,
run a **Live Quiz** on the projector, take **attendance**, and keep a **gradebook**
that cuts grades automatically (Thai 4–0 scale by default, with มส for low attendance).

Built for **Suankularb Wittayalai Nonthaburi School**.

---

## ✨ Features

### 🌐 Thai / English
- The **entire UI** switches between **English and ไทย** with one accessible toggle
  (top-right on every page). Your choice is
  remembered, and the page `lang` attribute updates for screen readers.

### For Students
- 🔐 **Sign up & log in** — pick a difficulty (Easy / Medium / Hard) when joining.
- 🗺️ **Adventure map** — a winding journey through three illustrated biomes
  (**Meadow → Ember Canyon → Sky Summit**) with rivers, bridges and props, and a
  little 3D-style character model standing on every level. Levels unlock one at a time.
- 🏠 **Level board** — tapping a level opens a game-themed board with tabs
  **🏠 Board · 📒 Assignments · 🧩 Challenges** and a menu of everything the level holds:
  the **Storyboard**, the **Pre-test**, the **Assignments** feed, your **Challenges**,
  and the **Post-test** (locked until the teacher opens it). Your teacher decides whether
  the storyboard or the pre-test comes first — the other one waits its turn.
- 🔴 **Kru CJ the guide** — an animated mascot who narrates each storyboard, reacts to
  your answers, and cheers you on. Storyboards can include **pictures/diagrams** and a
  **video dropped in wherever the teacher placed it**.
- 🎬 **Embedded videos** — watch a short YouTube clip right inside the story.
- ⏱️ **Timed quizzes** — when a teacher sets a timer it counts down on screen; if it runs
  out, your latest answers are saved and scored automatically.
- ❓ **Pre-test** — instant feedback per question, with explanations. Questions match
  the difficulty you chose; pass to earn a certificate.
- 📒 **Assignments feed** — a Facebook-group-style board per level. Post your work with
  **image / PDF / any-file attachments** (images preview inline), **like** and **comment**
  on classmates' posts, and quietly ask the teacher a private question
  ("นักเรียนสงสัยอะไรมั้ย") that only they can see.
- 🧩 **Challenges** — extra worksheets your teacher assigns you, sorted into categories.
  They can ask you to pick an answer, tick several, type a short answer, write a paragraph,
  **fill in a table**, or play with an **interactive simulation** and answer the questions
  underneath it. You get your score the moment you hand in — apart from the parts your
  teacher marks by hand, which come back with their comments.
- 🧾 **Post-test** — a separate test the teacher opens when the class is ready; earns
  points (no certificate).
- 🤺 **Coin Battles** — pick your fight (easy, medium or hard), pick your opponent, then
  **write a question** for them. Kru CJ checks it before it goes out. Or fight right away
  with your teacher's questions. Win and you take their coins; lose and you pay up.
- 🎖️ **Certificates** — earn one for every level you pass; collect them in your inventory.
- ⚙️ **Settings** — your own page, reached from your avatar in the top bar. Change
  your **display name** and **your picture** (upload a photo, make an avatar, or pick a
  ready-made face), **change your password**, see your points, coins, certificates and how many levels you have
  finished — and log out. Your difficulty is shown here too, but only your
  teacher can change it.
- 🏆 **Leaderboard** — see who has the highest (and lowest) points, with a podium for the top 3.
- 📡 **Live Quiz** — join the teacher's game on your phone with a 6-digit PIN (or scan the
  QR code), answer on coloured, shaped tiles, and see your points, streak and rank after
  every question.
- ✅ **Check in** — type the 4-digit code the teacher shows (or scan its QR code) to mark
  yourself present. Your own attendance record shows your rate against the minimum.

### For Teachers (separate console UI)
- 🏠 **Home screen** — your missions (answers to mark, today's register, a game still running),
  the top of the class, and one card for each part of the game.
- 🎬 **Level studio with a live preview** — the real student page sits beside the editor and
  changes as you type, at phone or computer size. Drag scenes into order, pick Kru CJ's pose
  from pictures, drop images in, undo a delete.
- 📚 **Build levels** — title, icon, terrain zone (which biome it appears in), description.
- 📖 **Storyboard editor** — an **ordered list of steps**: dialogue lines (with mood/expression)
  and videos, **reordered by dragging** or with the arrows. Drop a video before any line, or last so it plays
  right before the quiz.
- 🖼️ **Images in stories** — add a picture to any line by **URL or upload from your computer**.
- 🎬 **Add YouTube videos** — paste any YouTube link or ID as a storyboard step.
- ⏱️ **Quiz timer** — set a per-level time limit (seconds) for the pre-test and the post-test
  independently. It starts when the student begins; on timeout their latest answers are saved.
- ❓ **Pre-test builder** — write questions, add/remove answer choices, mark the correct one,
  and add explanations. **Different questions for each difficulty (Easy / Medium / Hard).**
- 🧾 **Post-test builder** — a **separate** question set built the same way, kept **locked** until
  you press **Open post-test** (from the level list or inside the editor). Open or close it for
  the whole class with one click.
- 🔀 **Order of activities** — choose whether students meet the **storyboard first** or the
  **pre-test first** on each level. The second activity stays locked until the first is done.
- 🧩 **Challenges** — build worksheets for any level board, sort them into your own
  **categories**, and assign them to the whole class or to picked students. Six question
  types (multiple choice · choose many · short answer · paragraph · **fill in the table** ·
  **simulation**), an image on any question, and your own points per question. A simulation
  takes the **HTML of an interactive model** (or a URL) and shows its questions underneath.
  Machine-markable answers arrive already scored; you award the rest and add feedback.
- 📥 **Read every answer** — the Responses list shows what each student actually answered,
  question by question, with their filled tables redrawn as a grid and the correct answer
  beside anything they got wrong. One click exports the whole class set to **CSV**.
- 📒 **Assignment board** — post the assignment for any level, and see **every student post,
  file, comment, and private question** in one place.
- 🤺 **Coin Battles** — one page per fight (easy / medium / hard) with its stake, timer and
  questions, plus pages for the rules, the questions students wrote, and the latest fights.
- 🖼️ **Student pictures** — remove an uploaded photo from the Students page.
- 🔑 **Reset a student's password** — set a fresh password for any student from the Students tab.
- 🔀 **Reorder levels** on the map.
- 👩‍🎓 **Manage students** — rename, change difficulty, update ranking (points), or delete accounts.
- 📡 **Live Quiz** — build a quiz set (2–4 choices, a time limit and optional double points
  per question), or bring questions in from a level's pre-test, post-test or a battle bank.
  Host it on the projector: a lobby with the PIN and QR code, a timer, answer counts after
  each question, and a ranking with podium, streaks and rank changes. At the end, save the
  result: the answer matrix (every student × every question, with the key) and a gradebook
  column, both exportable to CSV.
- ✅ **Attendance** — open a register for a class day, show a check-in code and QR code on
  the board (students who check in after the late time are marked late), or mark present /
  late / absent / leave by hand. The class record shows each student's rate, flags anyone
  below the minimum, and sends an attendance score to the gradebook.
- 📊 **Gradebook with automatic grades** — a spreadsheet of score columns (test scores,
  challenges, live quizzes, attendance, or your own). Totals and grades work themselves
  out: the Thai 4 / 3.5 / … / 0 scale at 80 / 75 / … / 0% by default, your own cut-offs if
  you prefer, optional **weights** per column (say midterm 30%, final 40%), and **มส** for
  anyone below the attendance minimum. A grade distribution sits above the table, and the
  whole book exports to CSV.

---

## 🚀 Getting Started

### Requirements
- [Node.js](https://nodejs.org/) 18 or newer (tested on Node 25).

### Install & run
```bash
cd chemquest
npm install
npm start
```
Then open **http://localhost:4000** in your browser.

> The first time it runs, the app automatically creates the teacher account and
> 6 sample chemistry levels. To change the port: `PORT=8080 npm start`.

### 👩‍🏫 Teacher login
| Email | Password |
|-------|----------|
| `Shinozuke67@skn.ac.th` | `12345678` |

Log in on the welcome page — teachers are taken straight to the **Teacher Console**.
Students sign up for their own accounts.

---

## 🎮 How to play (student)
1. Sign up and choose a difficulty.
2. On the map, click the glowing **PLAY** level to open its **board**.
3. Do the activities in the order your teacher set — **📖 Storyboard** and **❓ Pre-test**
   are two separate steps, and the second one unlocks when the first is finished.
4. Score 60%+ on the pre-test to pass and earn a certificate.
5. Visit the **📒 Assignments** tab to post your work and chat with classmates.
6. Check the **🧩 Challenges** tab for the worksheets your teacher assigned you.
7. When your teacher opens the **Post-test**, take it to unlock the next level.
8. Climb the leaderboard!

---

## 🗂️ Project structure
```
chemquest/
├── server.js              # Express server (API + serves the front-end)
├── package.json
├── data/
│   ├── db.json            # auto-created JSON database (users, lessons, posts, challenges)
│   └── uploads/           # assignment file attachments (auto-created)
├── src/
│   ├── db.js              # tiny JSON document store
│   ├── auth.js            # JWT + password hashing + role middleware
│   ├── game.js            # scoring, points & activity-order rules
│   ├── challenges.js      # challenge model + auto-marking
│   ├── seed.js            # teacher account + sample levels
│   └── routes/
│       ├── auth.routes.js
│       ├── lessons.routes.js     # student: play & grade pre-test + post-test
│       ├── teacher.routes.js     # teacher: lesson CRUD, post-test gate, password reset
│       ├── posts.routes.js       # assignment board: posts, files, comments, questions
│       ├── challenges.routes.js  # challenges: student answering + teacher building/marking
│       ├── live.routes.js        # Live Quiz: host + player endpoints (running games in src/liveStore.js)
│       ├── attendance.routes.js  # check-in codes, registers, the class record
│       └── leaderboard.routes.js
└── public/                # front-end (no build step needed)
    ├── index.html         # welcome / login / signup
    ├── dashboard.html     # adventure map
    ├── level.html         # level board hub (story / pre-test / assignments / challenges / post-test)
    ├── lesson.html        # storyboard + quiz player (story, pre & post modes)
    ├── challenge.html     # challenge player (all question types + simulations)
    ├── inventory.html     # badge collection
    ├── leaderboard.html
    ├── live.html          # Live Quiz on the student's phone
    ├── live-host.html     # Live Quiz on the projector (teacher)
    ├── checkin.html       # student check-in + own attendance record
    ├── teacher.html       # teacher console
    ├── css/               # theme, map, lesson, teacher, feed styles
    └── js/                # page logic, i18n (en/th), Kru CJ mascot (SVG), feed
```

## 🛠️ Tech
- **Backend:** Node.js + Express, JSON file storage (no database server to install).
- **Auth:** JWT (stored in the browser), passwords hashed with bcrypt.
- **Frontend:** plain HTML/CSS/JavaScript — no build tools. A white tactical-game look
  (see `DESIGN.md`), an original mascot, and CSS animations that respect reduced motion.

## 📝 Notes
- **Data** lives in `data/db.json`. Delete it to reset everything; the sample content
  re-seeds on the next start.
- **Sample videos** are real kid-friendly YouTube clips (TED-Ed, Crash Course Kids,
  AsapSCIENCE, etc.). Swap any of them from the Teacher Console.
- The mascot "Kru CJ" is an **original character** designed for this project.

---
Made with ❤️ for curious young chemists.
