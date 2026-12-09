# BigBot Chem Arena design direction

The whole of BigBot Chem Arena, as the owner asked for it: **the look of a current tactical shooter's menus (Valorant and its kind), not a copy of any one game's screens.** The tokens live in `public/css/theme.css`; the student skin is `public/css/arena.css`; the teacher console is `public/css/teacher.css`; the Live Quiz projector and phone screens are `public/css/live.css`. All of them use the same palette.

**Design read:** a classroom chemistry game for Thai secondary students, in the language of a tactical game lobby.
**Dial: ENERGY 3 / RHYTHM 2 / MOTION 2.**

## The palette

| Token | Value | Used for |
|---|---|---|
| `--bg` | `#0f1923` | The ground: every page sits on it. |
| `--bg-deep` | `#0a1118` | The HUD: the top bar, the console sidebar, the projector's status bar. |
| `--surface` / `-2` / `-3` | `#16212c` / `#1d2a36` / `#263544` | A panel; a field or a panel inside a panel; pressed or selected. |
| `--line` / `--line-2` | cream at 12% / 26% | The 1px edges that hold panels apart instead of shadows. |
| `--ink` | `#ece8e1` | Text, and text links (which keep their underline). 13.9:1 on a panel. |
| `--ink-soft` | `#a3adb7` | Quiet text. 6.9:1 on a panel. |
| `--red` | `#ff4655` | The one accent: lines, marks, display type, the current item. |
| `--red-fill` | `#da3140` | Red behind white text (4.7:1): the main action on a screen. |
| `--teal` | `#2bd8b0` | Right, done, present, online. Dark text on it, never white. |
| `--gold` (`--accent`) | `#f5c451` | Rewards and highlights: coins, top grades, focus rings, categories. Dark text on it. |

No purple, no navy. A colour that is not one of these is a state colour (a green, amber or red tint behind a status tag), and every state also has a word or an icon, so colour is never the only signal.

## The decisions, and the reason for each

| Decision | Reason |
|---|---|
| **Dark slate ground everywhere** | The tactical-menu look the owner asked for, on the student pages and in the console alike, so a teacher who plays as a student is in the same world. |
| **Red as the only accent** | It marks two things and nothing else: the main action on a screen, and "this is you / this is current". |
| **Bebas Neue for titles** | Tall condensed capitals are the voice of the menus the owner pointed at. Display sizes only. |
| **Chakra Petch for labels and buttons** | A squared technical face that also has Thai, so both languages share one voice. **Thai text is never letter-spaced and never set in Bebas Neue** (it has no Thai); Thai titles use Chakra Petch bold. |
| **Cut corner on buttons** | The cut corner means "this is an action". Content panels stay square so the two read differently. |
| **Hexagon as the motif** | A benzene ring: the one shape that says "chemistry". Level markers, badges, the stage a character stands on. |
| **Diagonal slab** | The angular gesture of a game menu: behind every page, and on the profile banner. |
| **A scene behind the lobby** | The main menu sits on the owner's detective-office picture (`public/assets/lobby-wallpaper.webp`) under a dark wash, heaviest at the edges where the menu words and panels are. Every other page keeps the plain ground. |
| **Answer tiles: colour and shape** | Live Quiz answers are red triangle, blue diamond, amber circle, green square. The shape is printed on the projector and the phone, so a colour-blind student matches by shape. |
| **Shadow only on things that float** | The sticky top bar, toasts, the phone tab bar, the bottom sheet, modals. Everything else sits flat on a 1px line. |
| **Table cells stay table cells** | Never `display: flex` on a `<td>`: it cuts the cell off from the row height. Put a flex `<span>` inside instead. |
| **No endless animation** | Motion marks a moment: a view opening, a badge won, a reveal, confetti on a pass. The loops left are real warnings (a timer's last seconds). Everything respects `prefers-reduced-motion`. |

## What was asked for, and kept on purpose

- **It looks like a tactical shooter's menus.** That is the brief. It borrows the language (dark slate, one red, condensed capitals, cut corners), not any game's screens, art or logo.
- **Capital letters in menus and titles.** Part of that brief. Small descriptive labels are sentence case.
- **The name is BigBot Chem Arena.** The wordmark is "BIGBOT" in red and "CHEM ARENA" in cream.
