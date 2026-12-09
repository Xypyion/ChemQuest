# BigBot Chem Arena — Documentation / เอกสารประกอบระบบ

BigBot Chem Arena is a colorful, bilingual (ไทย / English) chemistry learning game built for
**Suankularb Wittayalai Nonthaburi School (โรงเรียนสวนกุหลาบวิทยาลัย นนทบุรี)**.
Students climb an adventure map through three biomes, learn from storyboards narrated by
the mascot **Kru CJ**, take pre-tests and teacher-gated post-tests, answer teacher-built
**challenges** (including interactive simulations), submit assignments on a class feed, and
earn certificates and leaderboard points. Teachers get a full console to build levels,
decide whether the storyboard or the pre-test comes first, create and mark challenges,
control access, and manage students.

This folder contains the project's documentation.

## 📑 Index

| Document | Audience | Language |
|----------|----------|----------|
| ⚠️ **[KNOWN-ISSUE-vercel-persistence.md](KNOWN-ISSUE-vercel-persistence.md)** | **Vercel save bug — fixed in code; needs DATABASE_URL set** | English |
| **[HANDOFF.md](HANDOFF.md)** | **New developers — start here** | English |
| [ExecutiveSummary-TH.docx](ExecutiveSummary-TH.docx) | School executives / ผู้บริหาร | ไทย (formal) |
| [executive-summary-th.md](executive-summary-th.md) | Reading mirror of the .docx | ไทย |
| [overview.md](overview.md) | Everyone | English |
| [architecture.md](architecture.md) | Developers | English |
| [features.md](features.md) | Product / teachers / developers | English |
| [api-reference.md](api-reference.md) | Developers | English |
| [data-model.md](data-model.md) | Developers | English |
| [deployment.md](deployment.md) | IT / operators | English |
| [security-privacy.md](security-privacy.md) | IT / administrators | English |
| [teacher-guide-th.md](teacher-guide-th.md) | Teachers / คุณครู | ไทย |
| [student-guide-th.md](student-guide-th.md) | Students / นักเรียน | ไทย |

## 🚀 Quick facts

- **Stack:** Node.js + Express, plain HTML/CSS/JS front-end (no build step), JSON file storage.
- **Port:** `http://localhost:4000`.
- **Default teacher account:** `krucj@gmail.com` / `StoiVenture2026` (email is case-insensitive).
  It is in the source, so it is public — change it before a real class uses the
  site with `npm run teacher`, or set `TEACHER_EMAIL` / `TEACHER_PASSWORD` in `.env`.
- **Source code:** <https://github.com/Xypyion/BigBot Chem Arena>

To run it:

```bash
cd chemquest
npm install
npm start
# open http://localhost:4000
```
