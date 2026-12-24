/* The icon set.
 *
 * BigBot Chem Arena used emoji as icons (🗺️ ⚔️ 🏆 🎖️ 🤺 🪙 ⭐ 🔒 🏁). Emoji are drawn
 * by the OS, so the same button was a different picture on Windows, on an
 * Android phone and on the school's machines — and several of them render as
 * flat monochrome glyphs on Windows, which is where most of this class will
 * open it. These are drawn once and look identical everywhere.
 *
 * House style, so a new icon matches without a discussion: SOLID shapes in a
 * 24x24 box, no strokes, rounded corners, `currentColor`, and enough weight to
 * survive next to Rubik 700 and the thick keyline on the mascot art. Thin
 * outline icons would look borrowed from a different product.
 *
 *   ICON.map()            -> <svg> markup at 24px
 *   ICON.map(20)          -> at 20px
 *   ICON.map(20, 'foo')   -> with an extra class
 */

const ICON = (() => {
  const svg = (body, size, cls) =>
    `<svg class="ic${cls ? ' ' + cls : ''}" width="${size}" height="${size}"
          viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">${body}</svg>`;

  const make = (body) => (size = 24, cls = '') => svg(body, size, cls);

  /* Brand colours for ICON.brand(). Token first so a future retheme has one
     place to change, literal second so the mark still renders standalone. */
  const PINK = 'var(--brand-pink, #ff4655)';
  const BLUE = 'var(--brand-blue, #ece8e1)';
  const INK = 'var(--bg, #0f1923)';

  return {
    /* A folded paper map. The alternating panel heights ARE the icon: with
       all three panels level it reads as three bars, which is what the first
       attempt did. */
    map: make('<path d="M2 6.6 8.3 4.3v13.1L2 19.7V6.6Z"/>' +
              '<path d="M9.7 4.3 14.3 6v13.1L9.7 17.4V4.3Z" opacity=".55"/>' +
              '<path d="M15.7 6 22 3.7v13.1l-6.3 2.3V6Z"/>' +
              '<circle cx="12" cy="10.4" r="2.5"/>'),

    /* A clipboard with a tick — a Daily Quest is a checklist, and a
       checklist reads at 19px where a scroll's curls do not. */
    quests: make('<path d="M9 1.6h6a1.6 1.6 0 0 1 1.6 1.6v1.3a1.6 1.6 0 0 1-1.6 1.6H9a1.6 1.6 0 0 1-1.6-1.6V3.2A1.6 1.6 0 0 1 9 1.6Z"/>' +
                 '<path d="M5.6 3.3h.6v1.2A2.9 2.9 0 0 0 9.1 7.4h5.8a2.9 2.9 0 0 0 2.9-2.9V3.3h.6A2.6 2.6 0 0 1 21 5.9v13.5a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 19.4V5.9a2.6 2.6 0 0 1 2.6-2.6Zm11.1 7.2a1.2 1.2 0 0 0-1.8-1.6l-3.7 4.2-1.6-1.7a1.2 1.2 0 1 0-1.7 1.7l2.5 2.6a1.2 1.2 0 0 0 1.8 0l4.5-5.2Z"/>'),

    /* Two crossed swords, drawn with real mass: a tapered blade, a solid
       cross-guard and a pommel. The first attempt was hairlines that
       collapsed into a plain X. */
    battle: make('<path d="M3.6 1.7 7 2.4l11.3 11.3-2.6 2.6L4.4 5 3.6 1.7Z"/>' +
                 '<path d="M20.4 1.7 19.6 5 8.3 16.3l2.6 2.6L22.2 7.6l.2-3.4-2-2.5Z" opacity=".6"/>' +
                 '<path d="M17.2 16.4a1.4 1.4 0 0 1 2 0l2.4 2.4a1.4 1.4 0 0 1-2 2l-2.4-2.4a1.4 1.4 0 0 1 0-2ZM19.9 12.6l3.1 3.1-1.7 1.7-3.1-3.1 1.7-1.7Z"/>' +
                 '<path d="M6.8 16.4a1.4 1.4 0 0 0-2 0l-2.4 2.4a1.4 1.4 0 0 0 2 2l2.4-2.4a1.4 1.4 0 0 0 0-2ZM4.1 12.6 1 15.7l1.7 1.7 3.1-3.1-1.7-1.7Z"/>'),

    /* an award rosette: disc plus two ribbon tails */
    certificates: make('<path d="M8.4 14.3 6.2 21a.7.7 0 0 0 1 .8l2.9-1.5 1.3 2.4a.7.7 0 0 0 1.2 0l1.3-2.4 2.9 1.5a.7.7 0 0 0 1-.8l-2.2-6.7H8.4Z" opacity=".55"/>' +
                       '<path d="M12 1.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 3.1 1.4 2.6 2.9.5-2 2.1.4 2.9-2.7-1.3-2.7 1.3.4-2.9-2-2.1 2.9-.5L12 4.6Z"/>'),

    /* a podium — three columns, the middle one tallest */
    leaderboard: make('<path d="M2.8 13.5h4.9a.9.9 0 0 1 .9.9v6.7a.9.9 0 0 1-.9.9H2.8a.9.9 0 0 1-.9-.9v-6.7a.9.9 0 0 1 .9-.9Z" opacity=".55"/>' +
                      '<path d="M16.3 10.4h4.9a.9.9 0 0 1 .9.9v9.8a.9.9 0 0 1-.9.9h-4.9a.9.9 0 0 1-.9-.9v-9.8a.9.9 0 0 1 .9-.9Z" opacity=".78"/>' +
                      '<path d="M9.6 5.3h4.9a.9.9 0 0 1 .9.9v14.9a.9.9 0 0 1-.9.9H9.6a.9.9 0 0 1-.9-.9V6.2a.9.9 0 0 1 .9-.9Z"/>'),

    /* a coin, seen slightly on edge */
    coin: make('<path d="M12 2.6c-5 0-9 2-9 4.5S7 11.6 12 11.6s9-2 9-4.5-4-4.5-9-4.5Z"/>' +
               '<path d="M21 10.2c-1.7 1.6-5 2.6-9 2.6s-7.3-1-9-2.6v3.1c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-3.1Z" opacity=".62"/>' +
               '<path d="M21 16.3c-1.7 1.6-5 2.6-9 2.6s-7.3-1-9-2.6V18c0 2.5 4 4.5 9 4.5s9-2 9-4.5v-1.7Z" opacity=".38"/>'),

    /* points */
    star: make('<path d="m12 1.9 3 6.1 6.7 1-4.8 4.7 1.1 6.7-6-3.2-6 3.2 1.1-6.7L2.3 9l6.7-1 3-6.1Z"/>'),

    /* a door with an arrow leaving it */
    logout: make('<path d="M4 3.4h7.6a1 1 0 0 1 0 2H5.4v13.2h6.2a1 1 0 0 1 0 2H4a1 1 0 0 1-1-1V4.4a1 1 0 0 1 1-1Z"/>' +
                 '<path d="m16.7 7.3 4.1 4a1 1 0 0 1 0 1.4l-4.1 4a1 1 0 0 1-1.4-1.4l2.3-2.3H9.8a1 1 0 0 1 0-2h7.8l-2.3-2.3a1 1 0 0 1 1.4-1.4Z"/>'),

    /* padlock, shackle closed */
    lock: make('<path d="M12 1.6a5 5 0 0 0-5 5V9h2.4V6.6a2.6 2.6 0 0 1 5.2 0V9H17V6.6a5 5 0 0 0-5-5Z"/>' +
               '<path d="M6.4 9.6h11.2a1.6 1.6 0 0 1 1.6 1.6v9.2a1.6 1.6 0 0 1-1.6 1.6H6.4a1.6 1.6 0 0 1-1.6-1.6v-9.2A1.6 1.6 0 0 1 6.4 9.6Zm5.6 3.6a1.9 1.9 0 0 0-1 3.5v1.8a1 1 0 0 0 2 0v-1.8a1.9 1.9 0 0 0-1-3.5Z"/>'),

    /* a tick */
    check: make('<path d="M20.3 5.3a1.5 1.5 0 0 1 .1 2.1l-9.4 10.3a1.5 1.5 0 0 1-2.2 0l-4.7-5a1.5 1.5 0 1 1 2.2-2l3.6 3.9 8.3-9.2a1.5 1.5 0 0 1 2.1-.1Z"/>'),

    /* calendar, for a level that opens at a set time */
    calendar: make('<path d="M7.5 1.8a1 1 0 0 1 1 1v1.1h7V2.8a1 1 0 1 1 2 0v1.1h1.1A2.4 2.4 0 0 1 21 6.3v13A2.4 2.4 0 0 1 18.6 21H5.4A2.4 2.4 0 0 1 3 19.3v-13a2.4 2.4 0 0 1 2.4-2.4h1.1V2.8a1 1 0 0 1 1-1ZM5 9.4v9.9h14V9.4H5Z"/>' +
                   '<path d="M7.6 11.6h3v3h-3v-3Zm5.8 0h3v3h-3v-3Z"/>'),

    /* a checkered finish flag */
    flag: make('<path d="M4.4 1.6a1.2 1.2 0 0 1 1.2 1.2v18.4a1.2 1.2 0 0 1-2.4 0V2.8a1.2 1.2 0 0 1 1.2-1.2Z"/>' +
               '<path d="M7 3.1h13.4a.8.8 0 0 1 .7 1.2l-2.2 4 2.2 4a.8.8 0 0 1-.7 1.2H7V3.1Z"/>'),

    /* ---- the teacher console's own vocabulary ---- */

/* An open book with a visible spine — Lessons & Levels. Two even panels
       read as the folded map icon, which is the student's. */
    book: make('<path d="M2.4 4.9c2.9-1.4 5.7-1.8 8.4-1.1v14.9c-2.7-.7-5.5-.3-8.4 1.1a1 1 0 0 1-1.4-.9V5.8a1 1 0 0 1 1.4-.9Z"/>' +
               '<path d="M21.6 4.9c-2.9-1.4-5.7-1.8-8.4-1.1v14.9c2.7-.7 5.5-.3 8.4 1.1a1 1 0 0 0 1.4-.9V5.8a1 1 0 0 0-1.4-.9Z" opacity=".5"/>' +
               '<path d="M11.1 3.4h1.8v15.9h-1.8z" opacity=".85"/>'),

/* One clean jigsaw piece — Challenges. Two overlapping pieces at different
       opacities turned to mush at 20px. */
    puzzle: make('<path d="M3.4 8.1h2.9a2.2 2.2 0 0 0 2-3.2 2.5 2.5 0 0 1 2.3-3.5 2.5 2.5 0 0 1 2.3 3.5 2.2 2.2 0 0 0 2 3.2h2.9a1.8 1.8 0 0 1 1.8 1.8v2.7a2.2 2.2 0 0 0-3.2 2 2.5 2.5 0 0 0 3.2 2v2.7a1.8 1.8 0 0 1-1.8 1.8h-2.7a2.2 2.2 0 0 1 2-3.2 2.5 2.5 0 0 0-3.5-2.3 2.5 2.5 0 0 0-2.3 3.5 2.2 2.2 0 0 1 2 2H5.2a1.8 1.8 0 0 1-1.8-1.8V9.9a1.8 1.8 0 0 1 1.8-1.8Z" transform="translate(0.6 0)"/>'),

    /* a fountain pen — Writing Grading */
    pen: make('<path d="M17.4 1.9a2.4 2.4 0 0 1 3.4 0l1.3 1.3a2.4 2.4 0 0 1 0 3.4l-1.9 1.9-4.7-4.7 1.9-1.9Z"/>' +
              '<path d="m14.1 5.4 4.7 4.7-9.2 9.2-6.2 1.5 1.5-6.2 9.2-9.2Zm-8.4 10 2.9 2.9-3.9.9.9-3.8Z"/>'),

    /* a grid of scores — Gradebook */
    table: make('<path d="M4.6 2.8h14.8a2.6 2.6 0 0 1 2.6 2.6v13.2a2.6 2.6 0 0 1-2.6 2.6H4.6A2.6 2.6 0 0 1 2 18.6V5.4a2.6 2.6 0 0 1 2.6-2.6Zm-.2 6.4v3.2h5V9.2h-5Zm7 0v3.2h5.2V9.2h-5.2Zm7.2 0v3.2h1.6V9.2h-1.6Zm-14.2 5.2v3.2a.8.8 0 0 0 .8.8h4.2v-4h-5Zm7 0v4h5.2v-4h-5.2Zm7.2 0v4h.8a.8.8 0 0 0 .8-.8v-3.2h-1.6Z"/>'),

    /* two figures — Students */
    people: make('<circle cx="9" cy="7.1" r="4.3"/>' +
                 '<path d="M9 12.8c-4 0-7.2 2.3-7.2 5.2v1.7a1.4 1.4 0 0 0 1.4 1.4h11.6a1.4 1.4 0 0 0 1.4-1.4V18c0-2.9-3.2-5.2-7.2-5.2Z"/>' +
                 '<path d="M17.2 3.5a3.8 3.8 0 0 1 0 7.4 5.6 5.6 0 0 0 0-7.4Zm1 9.6c2.6.5 4.4 2.2 4.4 4.3v1.5a1.3 1.3 0 0 1-1.3 1.3h-3.1c.1-.3.2-.7.2-1.1V18c0-1.9-.8-3.6-2.1-4.9h1.9Z" opacity=".55"/>'),

    /* a play triangle in a rounded frame — Play as student */
    play: make('<path d="M5 2.6h14a2.8 2.8 0 0 1 2.8 2.8v13.2A2.8 2.8 0 0 1 19 21.4H5a2.8 2.8 0 0 1-2.8-2.8V5.4A2.8 2.8 0 0 1 5 2.6Zm4.6 4.9v9l7.4-4.5-7.4-4.5Z"/>'),

    /* ---- the small marks on a level row ---- */

    /* lines of dialogue */
    lines: make('<path d="M4 4.4h16a1.2 1.2 0 0 1 0 2.4H4a1.2 1.2 0 0 1 0-2.4Zm0 5.4h16a1.2 1.2 0 0 1 0 2.4H4a1.2 1.2 0 1 1 0-2.4Zm0 5.4h10.4a1.2 1.2 0 0 1 0 2.4H4a1.2 1.2 0 0 1 0-2.4Z"/>'),

    /* Three dots — the row overflow menu. Vertical, because it sits at the
       end of a horizontal row of actions and a horizontal ellipsis there
       reads as more of the same row rather than as a way in. Rotating the
       hamburger was the first attempt and gave three bars, which reads as a
       chart. */
    more: make('<circle cx="12" cy="5" r="2.05"/><circle cx="12" cy="12" r="2.05"/><circle cx="12" cy="19" r="2.05"/>'),

    /* a video clip */
    video: make('<path d="M3.4 5.2h11.4a2.4 2.4 0 0 1 2.4 2.4v8.8a2.4 2.4 0 0 1-2.4 2.4H3.4A2.4 2.4 0 0 1 1 16.4V7.6a2.4 2.4 0 0 1 2.4-2.4Z"/>' +
                '<path d="m19.4 9.5 2.2-1.6a.9.9 0 0 1 1.4.8v6.6a.9.9 0 0 1-1.4.8l-2.2-1.6V9.5Z" opacity=".6"/>'),

    /* a quiz question */
    question: make('<path d="M12 1.8a10.2 10.2 0 1 0 0 20.4 10.2 10.2 0 0 0 0-20.4Zm.1 15.9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm2.6-7.3c-.4.5-.9.9-1.4 1.2-.3.2-.4.4-.4.7v.4a1.2 1.2 0 0 1-2.4 0v-.6c0-1.1.5-1.9 1.4-2.5.5-.3.8-.6 1-.8a1.4 1.4 0 0 0-1-2.3 1.5 1.5 0 0 0-1.4 1 1.2 1.2 0 1 1-2.3-.7 3.9 3.9 0 0 1 7.6 1.1c0 .9-.4 1.7-1.1 2.5Z"/>'),

    /* a stopwatch */
    timer: make('<path d="M9.4 1.4h5.2a1.2 1.2 0 0 1 0 2.4h-1.4v1.5a8.6 8.6 0 1 1-2.4 0V3.8H9.4a1.2 1.2 0 1 1 0-2.4Zm2.6 7.2a1.1 1.1 0 0 0-1.1 1.1v4.2a1.1 1.1 0 0 0 .5 1l2.9 1.7a1.1 1.1 0 1 0 1.1-2l-2.3-1.3V9.7a1.1 1.1 0 0 0-1.1-1.1Z"/>'),

    /* an open padlock — the counterpart to lock */
    unlock: make('<path d="M12 1.6a5 5 0 0 0-5 5V9h2.4V6.6a2.6 2.6 0 0 1 5.2 0V9H17V6.6a5 5 0 0 0-5-5Z" opacity=".45"/>' +
                 '<path d="M4.4 9.6h11.2a1.6 1.6 0 0 1 1.6 1.6v9.2a1.6 1.6 0 0 1-1.6 1.6H4.4a1.6 1.6 0 0 1-1.6-1.6v-9.2a1.6 1.6 0 0 1 1.6-1.6Zm5.6 3.6a1.9 1.9 0 0 0-1 3.5v1.8a1 1 0 0 0 2 0v-1.8a1.9 1.9 0 0 0-1-3.5Z"/>'),

    /* a pencil — edit */
    pencil: make('<path d="M16.8 2.1a2.6 2.6 0 0 1 3.7 0l1.4 1.4a2.6 2.6 0 0 1 0 3.7l-1.5 1.5-5.1-5.1 1.5-1.5Z"/>' +
                 '<path d="m13.6 4.9 5.1 5.1-9.4 9.4-6.6 1.5 1.5-6.6 9.4-9.4Z"/>'),

    /* a waste basket */
    trash: make('<path d="M9.4 1.8h5.2a2 2 0 0 1 2 2v.9h4a1.2 1.2 0 0 1 0 2.4H3.4a1.2 1.2 0 0 1 0-2.4h4v-.9a2 2 0 0 1 2-2Zm.4 2.9h4.4v-.5H9.8v.5Z"/>' +
                '<path d="M5.2 9.4h13.6l-.9 10.4a2.4 2.4 0 0 1-2.4 2.2H8.5a2.4 2.4 0 0 1-2.4-2.2L5.2 9.4Zm4.2 2.8a1 1 0 0 0-1 1v5.6a1 1 0 0 0 2 0v-5.6a1 1 0 0 0-1-1Zm5.2 0a1 1 0 0 0-1 1v5.6a1 1 0 0 0 2 0v-5.6a1 1 0 0 0-1-1Z"/>'),

    /* move up / move down */
    up: make('<path d="M12 3.2a1.4 1.4 0 0 1 1 .4l7 7a1.4 1.4 0 0 1-2 2l-4.6-4.6v11.8a1.4 1.4 0 0 1-2.8 0V8l-4.6 4.6a1.4 1.4 0 1 1-2-2l7-7a1.4 1.4 0 0 1 1-.4Z"/>'),
    down: make('<path d="M12 20.8a1.4 1.4 0 0 1-1-.4l-7-7a1.4 1.4 0 0 1 2-2L10.6 16V4.2a1.4 1.4 0 0 1 2.8 0V16l4.6-4.6a1.4 1.4 0 1 1 2 2l-7 7a1.4 1.4 0 0 1-1 .4Z"/>'),

    /* a speech bubble — asking Kru CJ for help */
    chat: make('<path d="M12 2.4c-5.7 0-10.3 3.8-10.3 8.5 0 2.6 1.4 4.9 3.6 6.5v3.4a.9.9 0 0 0 1.4.8l3.4-2.1c.6.1 1.2.1 1.9.1 5.7 0 10.3-3.8 10.3-8.7S17.7 2.4 12 2.4Zm-4.3 9.9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm4.3 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm4.3 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z"/>'),

    /* dismiss / remove one item from a list */
    close: make('<path d="M5.3 3.6a1.6 1.6 0 0 0-2.3 2.3l6.1 6.1-6.1 6.1a1.6 1.6 0 1 0 2.3 2.3l6.1-6.1 6.1 6.1a1.6 1.6 0 0 0 2.3-2.3L13.7 12l6.1-6.1a1.6 1.6 0 0 0-2.3-2.3L11.4 9.7 5.3 3.6Z"/>'),

    /* add something */
    plus: make('<path d="M12 2.6a1.5 1.5 0 0 1 1.5 1.5v6.4h6.4a1.5 1.5 0 0 1 0 3h-6.4v6.4a1.5 1.5 0 0 1-3 0v-6.4H4.1a1.5 1.5 0 0 1 0-3h6.4V4.1A1.5 1.5 0 0 1 12 2.6Z"/>'),

    /* a conical flask, monochrome — still used wherever a flask is just an
       icon (a lesson row, an empty state) rather than the logo. */
    flask: make('<path d="M9.3 1.9h5.4a1 1 0 0 1 0 2h-.5v5.4l5.5 9.2a2.4 2.4 0 0 1-2 3.6H6.3a2.4 2.4 0 0 1-2-3.6l5.5-9.2V3.9h-.5a1 1 0 1 1 0-2Zm.9 9.7-1.7 2.9h7l-1.7-2.9V3.9h-3.6v7.7Z"/>'),

    /* a whiteboard on an easel, two lines of working cut out — the scratch board */
    board: make('<path fill-rule="evenodd" d="M3.6 2.8h16.8A1.6 1.6 0 0 1 22 4.4v11.2a1.6 1.6 0 0 1-1.6 1.6h-6.9l2.4 3.6a1.1 1.1 0 0 1-1.8 1.2L12 18.6l-2.1 3.4a1.1 1.1 0 0 1-1.8-1.2l2.4-3.6H3.6A1.6 1.6 0 0 1 2 15.6V4.4a1.6 1.6 0 0 1 1.6-1.6Zm3 4.4a1.1 1.1 0 0 0 0 2.2h7.6a1.1 1.1 0 0 0 0-2.2H6.6Zm0 4a1.1 1.1 0 0 0 0 2.2h4.8a1.1 1.1 0 0 0 0-2.2H6.6Z"/>'),

    /* a tilted rubber block with its worn tip cut out — the whiteboard eraser */
    eraser: make('<path fill-rule="evenodd" d="M14.5 2.9a2.1 2.1 0 0 1 3 0l4.6 4.6a2.1 2.1 0 0 1 0 3l-9.4 9.4h7.1a1.1 1.1 0 0 1 0 2.2H8.9a2.1 2.1 0 0 1-1.5-.6l-4.5-4.5a2.1 2.1 0 0 1 0-3L14.5 2.9ZM8.1 12.4l-3.6 3.6 4.1 4.1h3.3l1.6-1.6-5.4-6.1Z"/>'),

    /* a hooked arrow turning back — undo the last stroke */
    undo: make('<path d="M9.8 3.2a1.2 1.2 0 0 1 0 1.7L7.6 7.1H14a7.1 7.1 0 1 1 0 14.2h-3.4a1.2 1.2 0 1 1 0-2.4H14a4.7 4.7 0 1 0 0-9.4H7.6l2.2 2.2a1.2 1.2 0 0 1-1.7 1.7L3.9 9.2a1.2 1.2 0 0 1 0-1.7l4.2-4.3a1.2 1.2 0 0 1 1.7 0Z"/>'),

    /* ---- phone chrome and the small marks that used to be emoji ---- */

    /* a chevron pointing back — the phone top bar's way out of a quiz */
    back: make('<path d="M15.6 3.4a1.6 1.6 0 0 1 0 2.3L9.3 12l6.3 6.3a1.6 1.6 0 1 1-2.3 2.3l-7.4-7.5a1.6 1.6 0 0 1 0-2.2l7.4-7.5a1.6 1.6 0 0 1 2.3 0Z"/>'),

    /* a house — the level board's home tab */
    home: make('<path d="M10.6 2.5a2.2 2.2 0 0 1 2.8 0l7.8 6.4a2.2 2.2 0 0 1 .8 1.7v9.2a2.2 2.2 0 0 1-2.2 2.2h-4.2v-5.8a1.4 1.4 0 0 0-1.4-1.4h-4.4a1.4 1.4 0 0 0-1.4 1.4V22H4.2A2.2 2.2 0 0 1 2 19.8v-9.2a2.2 2.2 0 0 1 .8-1.7l7.8-6.4Z"/>'),

    /* a three-point crown — first place on the leaderboard */
    crown: make('<path d="M2.6 7.2a1 1 0 0 1 1.6-.9l3.9 3.2 3-5.2a1 1 0 0 1 1.8 0l3 5.2 3.9-3.2a1 1 0 0 1 1.6.9l-1.6 10a1.2 1.2 0 0 1-1.2 1H5.4a1.2 1.2 0 0 1-1.2-1l-1.6-10Z"/>' +
                '<path d="M5.6 19.6h12.8a1.1 1.1 0 0 1 0 2.2H5.6a1.1 1.1 0 0 1 0-2.2Z" opacity=".6"/>'),

    /* a heart — liking a post */
    heart: make('<path d="M12 21.2a1.3 1.3 0 0 1-.8-.3C5.4 16.1 1.8 12.9 1.8 8.6A5.4 5.4 0 0 1 7.3 3.1c1.9 0 3.6.9 4.7 2.4a5.8 5.8 0 0 1 4.7-2.4 5.4 5.4 0 0 1 5.5 5.5c0 4.3-3.6 7.5-9.4 12.3a1.3 1.3 0 0 1-.8.3Z"/>'),

    /* a page with its corner folded — an attached file */
    file: make('<path d="M6 1.8h7.4v5a2 2 0 0 0 2 2h5v12.4a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8V3.6A1.8 1.8 0 0 1 6 1.8Z"/>' +
               '<path d="M15.4 2.3 19.9 6.8h-4a.5.5 0 0 1-.5-.5v-4Z" opacity=".55"/>'),

    /* a framed picture: a sun over two hills — an attached image */
    image: make('<path fill-rule="evenodd" d="M4.6 2.8h14.8a2.6 2.6 0 0 1 2.6 2.6v13.2a2.6 2.6 0 0 1-2.6 2.6H4.6A2.6 2.6 0 0 1 2 18.6V5.4a2.6 2.6 0 0 1 2.6-2.6Zm11.2 3.6a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM4.4 17.4v1.2c0 .1.1.2.2.2h14.8c.1 0 .2-.1.2-.2v-2.1l-3.4-3.3a1 1 0 0 0-1.4 0l-1.5 1.5-4.3-4.6a1 1 0 0 0-1.5 0l-3.1 3.6v3.7Z"/>'),

    /* the level studio: preview sizes, moving a scene, copying one */
    phone: make('<path fill-rule="evenodd" d="M8 1.8h8a2.4 2.4 0 0 1 2.4 2.4v15.6a2.4 2.4 0 0 1-2.4 2.4H8a2.4 2.4 0 0 1-2.4-2.4V4.2A2.4 2.4 0 0 1 8 1.8Zm0 3v12h8v-12H8Zm4 13.4a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/>'),
    laptop: make('<path fill-rule="evenodd" d="M5.4 3.6h13.2A2.4 2.4 0 0 1 21 6v10H3V6a2.4 2.4 0 0 1 2.4-2.4Zm.4 2.7v7h12.4v-7H5.8Z"/>' +
                 '<path d="M1.6 17.4h20.8a.8.8 0 0 1 .8.8 2.2 2.2 0 0 1-2.2 2.2H3a2.2 2.2 0 0 1-2.2-2.2.8.8 0 0 1 .8-.8Z" opacity=".6"/>'),
    left: make('<path d="M15.6 4.5a1.4 1.4 0 0 1 0 2L10.1 12l5.5 5.5a1.4 1.4 0 0 1-2 2L7.1 13a1.4 1.4 0 0 1 0-2l6.5-6.5a1.4 1.4 0 0 1 2 0Z"/>'),
    right: make('<path d="M8.4 4.5a1.4 1.4 0 0 0 0 2l5.5 5.5-5.5 5.5a1.4 1.4 0 0 0 2 2l6.5-6.5a1.4 1.4 0 0 0 0-2l-6.5-6.5a1.4 1.4 0 0 0-2 0Z"/>'),
    copy: make('<path d="M9.4 7h9.2A2.4 2.4 0 0 1 21 9.4v9.2a2.4 2.4 0 0 1-2.4 2.4H9.4A2.4 2.4 0 0 1 7 18.6V9.4A2.4 2.4 0 0 1 9.4 7Z"/>' +
               '<path d="M5.4 3h9.2A2.4 2.4 0 0 1 17 5.4H8.6a3.2 3.2 0 0 0-3.2 3.2V17A2.4 2.4 0 0 1 3 14.6V5.4A2.4 2.4 0 0 1 5.4 3Z" opacity=".55"/>'),

    /* a clipboard of notes — Student Logs */
    logs: make('<path fill-rule="evenodd" d="M9 1.8h6a1.5 1.5 0 0 1 1.5 1.5v.7h2A2.5 2.5 0 0 1 21 6.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 19.5v-13A2.5 2.5 0 0 1 5.5 4h2v-.7A1.5 1.5 0 0 1 9 1.8Zm-1 8.2a1.1 1.1 0 0 0 0 2.2h8a1.1 1.1 0 0 0 0-2.2H8Zm0 4.2a1.1 1.1 0 0 0 0 2.2h5a1.1 1.1 0 0 0 0-2.2H8Z"/>'),

    /* a broadcast: a dot with signal arcs either side — Live Quiz */
    live: make('<circle cx="12" cy="12" r="3.2"/>' +
               '<path d="M6.3 6.3a1.2 1.2 0 0 1 0 1.7 5.7 5.7 0 0 0 0 8 1.2 1.2 0 1 1-1.7 1.7 8.1 8.1 0 0 1 0-11.4 1.2 1.2 0 0 1 1.7 0Zm11.4 0a1.2 1.2 0 0 1 1.7 0 8.1 8.1 0 0 1 0 11.4 1.2 1.2 0 1 1-1.7-1.7 5.7 5.7 0 0 0 0-8 1.2 1.2 0 0 1 0-1.7Z"/>' +
               '<path d="M3.5 3.5a1.2 1.2 0 0 1 0 1.7 9.6 9.6 0 0 0 0 13.6 1.2 1.2 0 1 1-1.7 1.7 12 12 0 0 1 0-17 1.2 1.2 0 0 1 1.7 0Zm17 0a1.2 1.2 0 0 1 1.7 0 12 12 0 0 1 0 17 1.2 1.2 0 1 1-1.7-1.7 9.6 9.6 0 0 0 0-13.6 1.2 1.2 0 0 1 0-1.7Z" opacity=".55"/>'),

    /* a clipboard with a tick — attendance */
    checkin: make('<path fill-rule="evenodd" d="M9 1.8h6a1.5 1.5 0 0 1 1.5 1.5v.7h2A2.5 2.5 0 0 1 21 6.5v13a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 19.5v-13A2.5 2.5 0 0 1 5.5 4h2v-.7A1.5 1.5 0 0 1 9 1.8Zm7.6 8.3a1.2 1.2 0 0 0-1.7.1l-4 4.5-1.8-1.9a1.2 1.2 0 1 0-1.7 1.7l2.7 2.8a1.2 1.2 0 0 0 1.7 0l4.9-5.5a1.2 1.2 0 0 0-.1-1.7Z"/>'),

    camera: make('<path fill-rule="evenodd" d="M9.3 3.2h5.4a1.6 1.6 0 0 1 1.4.8l1 1.7h2.6A2.3 2.3 0 0 1 22 8v10.3a2.3 2.3 0 0 1-2.3 2.3H4.3A2.3 2.3 0 0 1 2 18.3V8a2.3 2.3 0 0 1 2.3-2.3h2.6l1-1.7a1.6 1.6 0 0 1 1.4-.8ZM12 8.2a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8Z"/><circle cx="12" cy="13.1" r="2.7" opacity=".55"/>'),
    dice: make('<path fill-rule="evenodd" d="M5.2 2.6h13.6a2.6 2.6 0 0 1 2.6 2.6v13.6a2.6 2.6 0 0 1-2.6 2.6H5.2a2.6 2.6 0 0 1-2.6-2.6V5.2a2.6 2.6 0 0 1 2.6-2.6Zm2.7 3.7a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Zm8.2 0a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4ZM12 10.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Zm-4.1 4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Zm8.2 0a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z"/>'),
    search: make('<path fill-rule="evenodd" d="M10.3 2.2a8.1 8.1 0 1 1-4.9 14.5 8.1 8.1 0 0 1 4.9-14.5Zm0 2.8a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z"/><path d="m16.8 14.8 4.7 4.7a1.5 1.5 0 0 1-2.1 2.1l-4.7-4.7 2.1-2.1Z" opacity=".55"/>'),
    /* three sliders — rules and limits */
    sliders: make('<path d="M3.4 5h17.2a1.4 1.4 0 0 1 0 2.8H3.4a1.4 1.4 0 0 1 0-2.8ZM3.4 10.6h17.2a1.4 1.4 0 0 1 0 2.8H3.4a1.4 1.4 0 0 1 0-2.8ZM3.4 16.2h17.2a1.4 1.4 0 0 1 0 2.8H3.4a1.4 1.4 0 0 1 0-2.8Z" opacity=".45"/><path d="M13.5 3h3.2v6.8h-3.2V3ZM6.5 8.6h3.2v6.8H6.5V8.6Zm8.5 5.6h3.2V21H15v-6.8Z"/>'),
    /* an envelope — a challenge someone sent you */
    inbox: make('<path d="M4.3 4h15.4A2.3 2.3 0 0 1 22 6.3v.5l-10 6.4L2 6.8v-.5A2.3 2.3 0 0 1 4.3 4Z"/><path d="M2 9.4v8.3A2.3 2.3 0 0 0 4.3 20h15.4a2.3 2.3 0 0 0 2.3-2.3V9.4l-9.2 5.9a1.5 1.5 0 0 1-1.6 0L2 9.4Z" opacity=".55"/>'),

    /* How hard a fight is, without a colour: one benzene ring for easy, two
       fused for medium, three for hard. Big and thin, so not one of make()'s. */
    rings: (n) => {
      const hexagon = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
      }).join(' ');
      const at = [[[50, 50]], [[31, 50], [69, 50]], [[31, 34], [69, 34], [50, 67]]][n - 1];
      const r = n === 1 ? 34 : 22;
      return `<svg class="rings" viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round">${
        at.map(([x, y]) => `<polygon points="${hexagon(x, y, r)}"/><circle cx="${x}" cy="${y}" r="${(r * 0.48).toFixed(1)}" stroke-width="3.5"/>`).join('')}</svg>`;
    },

    /* The BigBot Chem Arena mark: BigBot's head inside a hexagon.

       The hexagon is the benzene ring, the one shape the app already uses for
       what a student collects (level markers, badges, the lobby stage); the
       robot is BigBot. Red is the arena's accent, the head is the cream of
       the text, and the visor is the ground colour, so the mark reads as one
       piece on the dark bar and still survives on its own (the favicon in
       assets/logo-mark.svg is the same drawing with the colours inlined).

       Like every logo it ignores `currentColor`. Below 24px the antenna
       ball is dropped: at that size it fills in to a smudge. */
    brand: (size = 26, cls = '') => `<svg class="ic brand-mark${cls ? ' ' + cls : ''}"
        width="${size}" height="${size}" viewBox="0 0 32 32" fill="none"
        aria-hidden="true" focusable="false">
        <path fill="${PINK}" d="M16 1.2 29.2 8.8v14.4L16 30.8 2.8 23.2V8.8L16 1.2Z"/>
        <path fill="${BLUE}" d="M9.6 12.4a2 2 0 0 1 2-2h8.8a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2h-8.8a2 2 0 0 1-2-2v-8.4Z"/>
        <rect x="15.1" y="6.6" width="1.8" height="4.2" fill="${BLUE}"/>
        ${size >= 24 ? `<circle cx="16" cy="6.3" r="1.6" fill="${BLUE}"/>` : ''}
        <rect x="7.4" y="14.4" width="2.4" height="4.6" fill="${BLUE}"/>
        <rect x="22.2" y="14.4" width="2.4" height="4.6" fill="${BLUE}"/>
        <path fill="${INK}" d="M11.4 14.2h9.2a.8.8 0 0 1 .8.8v2.8a.8.8 0 0 1-.8.8h-9.2a.8.8 0 0 1-.8-.8V15a.8.8 0 0 1 .8-.8Z"/>
        <rect x="12.6" y="15.3" width="2.4" height="1.6" fill="${PINK}"/>
        <rect x="17" y="15.3" width="2.4" height="1.6" fill="${PINK}"/>
        <rect x="13" y="20" width="6" height="1.1" fill="${INK}"/>
      </svg>`,
  };
})();
