# BigBot Chem Arena design direction

The whole of BigBot Chem Arena, as the owner asked for it: **the look of a current tactical shooter's menus (Valorant and its kind), in white, and not a copy of any one game's screens.** The tokens live in `public/css/theme.css`; the student skin is `public/css/arena.css`; the teacher console is `public/css/teacher.css` (the parts: panels, buttons, fields, tables) and `public/css/teacher-hq.css` (the game around them: top bar, home, stage select, level path, studio, preview); the Live Quiz projector and phone screens are `public/css/live.css`. All of them use the same palette.

**Design read:** a classroom chemistry game for Thai secondary students, in the language of a tactical game lobby.
**Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.**

## The palette

| Token | Value | Used for |
|---|---|---|
| `--bg` | `#f3f5f8` | The ground: every page sits on it, with a faint grid and one red slab. |
| `--bg-deep`, `--surface` | `#fff` | The top bar and every panel. Fields are white too, with a `--line-2` edge. |
| `--surface-2` / `-3` | `#eff2f5` / `#e1e7ec` | A panel inside a panel; pressed, selected, or an empty track. |
| `--line` / `--line-2` | ink at 13% / 28% | The 1px edges that hold panels apart instead of shadows. |
| `--ink` / `--ink-soft` | `#14202b` / `#55636f` | Text / quiet text (5.6:1 on the ground). |
| `--slate` | `#0f1923` | The one dark fill: hexagons, the second button on a screen, a card that starts a game. White text on it. |
| `--red` / `--red-ink` / `--red-fill` | `#ff4655` / `#c8202f` / `#da3140` | The one accent, as a mark / as words / behind white text. |
| `--teal` / `--teal-ink` / `--teal-deep` | `#1cc7a0` / `#08735a` / `#0b7d62` | Right, done, present: as a mark / as words / behind white text. |
| `--gold` / `--gold-ink` | `#f5c451` / `#855700` | Coins and top grades: as a mark / as words. |

**A bright colour is never words on white.** Red, teal and gold each have an `-ink` for text and a fill dark enough for white text. Use the plain token only for lines, bars and shapes.

No purple, no navy. A colour that is not one of these is a state colour (a green, amber or red tint behind a status tag), and every state also has a word or an icon, so colour is never the only signal.

## The decisions, and the reason for each

| Decision | Reason |
|---|---|
| **White everywhere** | The owner asked for the whole site in white, on the student pages and in the console alike, so a teacher who plays as a student is in the same world. |
| **Red as the only accent** | It marks two things and nothing else: the main action on a screen, and "this is you / this is current". |
| **Bebas Neue for titles** | Tall condensed capitals are the voice of the menus the owner pointed at. Display sizes only. |
| **Chakra Petch for labels and buttons** | A squared technical face that also has Thai, so both languages share one voice. **Thai text is never letter-spaced and never set in Bebas Neue** (it has no Thai); Thai titles use Chakra Petch bold. |
| **Cut corner on buttons** | The cut corner means "this is an action". Content panels stay square so the two read differently. |
| **One choice per screen** | Coin Battles goes fight, opponent, question, each a screen with one red button to the next. The teacher's side is a menu of pages, not one long form. |
| **Each fight has its colour** | Easy is green, medium amber, hard red, everywhere that fight appears. The name is always printed too. |
| **Hexagon as the motif** | A benzene ring: the one shape that says "chemistry". Level markers, badges, the stage a character stands on. |
| **Diagonal slab** | The angular gesture of a game menu: behind every page, and on the profile banner. |
| **A scene behind the lobby** | The main menu sits on the owner's detective-office picture (`public/assets/lobby-wallpaper.webp`) under a white wash, heaviest at the edges where the menu words and panels are. Every other page keeps the plain ground. |
| **Answer tiles: colour and shape** | Live Quiz answers are red triangle, blue diamond, amber circle, green square. The shape is printed on the projector and the phone, so a colour-blind student matches by shape. |
| **Shadow only on things that float** | The sticky top bar, toasts, the phone tab bar, the bottom sheet, modals. Everything else sits flat on a 1px line. |
| **Table cells stay table cells** | Never `display: flex` on a `<td>`: it cuts the cell off from the row height. Put a flex `<span>` inside instead. |
| **The console is the same game** | Teachers land on a home screen with their missions and one card per mode, not a sidebar of tables. Four places across the top (Home, Levels, Arena, Class), a second row for the screens in one, a dock on phones. |
| **A level is a path** | Storyboard, pre-test, challenges, post-test: four hexagons on a line, in the order students meet them. A red one has answers waiting. |
| **The preview is the real page** | The level studio frames `lesson.html` itself, at a phone's or a computer's real size. An imitation drifts from what students get. |
| **No endless animation** | Motion marks a moment: a view opening, a badge won, a reveal, confetti on a pass. The loops left are real warnings (a timer's last seconds). Everything respects `prefers-reduced-motion`. |

## What was asked for, and kept on purpose

- **It looks like a tactical shooter's menus.** That is the brief. It borrows the language (one red, condensed capitals, hexagons, cut corners), not any game's screens, art or logo.
- **Capital letters in menus and titles.** Part of that brief. Small descriptive labels are sentence case.
- **The name is BigBot Chem Arena.** The wordmark is "BIGBOT" in red and "CHEM ARENA" in ink.
