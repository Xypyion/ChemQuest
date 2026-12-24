/* Teacher Console: the shell (top bar, home, navigation), the levels, one
   level's page with its marking, the gradebook and the students. The other
   sections have files of their own (teacher-*.js), and so does the level
   studio, where a level is built (teacher-studio.js). */

const me = guard('teacher');
if (me) document.getElementById('teacherName').textContent = me.name;
mountLangSwitch(document.getElementById('langHost'));

let LESSONS = [];
let STUDENTS = [];
let CHALLENGES = [];                          // challenge summaries (for the gradebook import)
// The two sources of written work waiting to be marked. They are fetched
// separately because they are stored separately, and merged for display in one
// "To mark" queue — see the block comment there.
let POST_PENDING = [];                        // post-test written answers
let CH_PENDING = [];                          // challenge written answers
let GRADEBOOK = { columns: [], rows: [] };    // spreadsheet-style gradebook
let view = 'home';
let boardLessonId = null;                    // lesson whose assignment board is open
/* The level page: one level's storyboard, tests, assignment board and
   challenges in one place, with the marking for each test inside it. */
let levelId = null;                          // level whose page is open
let levelSub = null;                         // null | 'mark-pre' | 'mark-post' | 'challenge'
let levelOverview = null;                    // { lessonId, data } class counts for that page
let chDetailOpen = {};                       // level page: challenge id -> full challenge, or 'loading' / 'error'
let catsFoldOpen = false;                    // level page: is the categories fold open?
let CH_CATS = [];                            // challenge categories, for the tags on challenge rows
let playing = null;                          // "play as student": { id, mode } of the level on screen

const viewEl = document.getElementById('view');
const esc = (s) => escapeHtml(s);
/* Level titles are chemistry, so their digits belong below the line:
   "Balancing H2O" reads wrong on a stoichiometry course. Names, emails
   and form values keep plain esc(). */
const escChem = (s) => chem(s);
const oneSet = TStudio.oneSet;               // a test's one question list, however it was stored

/* The challenge editor and Responses screens open from a level page and
   come back to it — after Back, Cancel, Save, or a row action. */
TChallenges.attach(viewEl, () => {
  levelSub = null;
  reload().catch(() => {}).then(() => { render(); if (levelId) loadLevelOverview(levelId); });
});

init();
async function init() {
  try { await reload(); await restoreHash(); if (TStudio.isOpen()) afterStudio(); else render(); }
  catch (e) { viewEl.innerHTML = `<div class="t-card empty">${esc(e.message)}</div>`; }
}
async function reload() {
  LESSONS = (await API.get('/api/teacher/lessons')).lessons;
  STUDENTS = (await API.get('/api/teacher/students')).students;
  // Post-test answers arrive in their own shape; give them the same field
  // names the challenge queue uses so one card can render either.
  POST_PENDING = (await API.get('/api/teacher/submissions')).submissions.map((s) => ({
    id: s.id,
    source: 'post',
    userId: s.userId,
    userName: s.userName,
    userAvatar: s.userAvatar || '',
    mode: s.mode === 'pre' ? 'pre' : 'post',
    lessonId: s.lessonId,
    title: s.lessonTitle || '',
    autoPoints: s.mcqPoints || 0,
    autoCorrect: s.mcqCorrect || 0,
    autoOf: s.mcqTotal || 0,
    maxPoints: s.maxPoints || 0,
    written: s.written || [],
    createdAt: s.createdAt,
  }));
  try {
    const ch = await API.get('/api/teacher/challenges');
    CHALLENGES = ch.challenges;
    CH_CATS = ch.categories || [];
  } catch { CHALLENGES = []; }
  try {
    CH_PENDING = (await API.get('/api/teacher/challenges/pending')).submissions;
  } catch { CH_PENDING = []; }
  paintNav();
}

/* ============================ THE SHELL ============================
   A game's main menu, not an admin sidebar: four places across the top, and
   the screens inside the one that is open on a second row. On a phone the
   four places are the tab bar at the bottom, like the student pages.

   A badge means one thing: work is waiting for you in there. All marking
   happens inside a level, so Levels counts every answer waiting. */
const SECTIONS = [
  { id: 'home', icon: 'home', key: 'th.home', views: ['home'] },
  { id: 'levels', icon: 'map', key: 'th.levels', views: ['lessons'] },
  { id: 'arena', icon: 'battle', key: 'th.arena', views: ['live', 'battles', 'quests'] },
  { id: 'class', icon: 'people', key: 'th.class', views: ['attendance', 'gradebook', 'students', 'logs'] },
];
const SCREENS = {
  live: { icon: 'live', key: 'tl.nav' }, battles: { icon: 'battle', key: 't.navBattles' },
  quests: { icon: 'quests', key: 't.navQuests' }, attendance: { icon: 'checkin', key: 'ta.nav' },
  gradebook: { icon: 'table', key: 't.navGradebook' }, students: { icon: 'people', key: 't.navStudents' },
  logs: { icon: 'logs', key: 't.navLogs' },
};
const lastIn = {};                            // section id -> the screen last open in it
const sectionOf = (v) => SECTIONS.find((s) => s.views.includes(v));
const waitingCount = () => POST_PENDING.length + CH_PENDING.length;

function openSection(id) {
  const s = SECTIONS.find((x) => x.id === id);
  setView(lastIn[id] || s.views[0]);
}

function paintNav() {
  const here = sectionOf(view);
  if (here) lastIn[here.id] = view;
  const badge = (s) => (s.id === 'levels' && waitingCount() ? `<b class="t-badge">${waitingCount()}</b>` : '');
  const tabs = (size) => SECTIONS.map((s) => `
    <button type="button" data-section="${s.id}" ${s === here ? 'aria-current="page"' : ''} onclick="openSection('${s.id}')">
      ${ICON[s.icon](size)}<span>${esc(t(s.key))}</span>${badge(s)}</button>`).join('');
  document.getElementById('hudTabs').innerHTML = tabs(19);
  document.getElementById('hudDock').innerHTML = tabs(22);
  document.getElementById('brandMark').innerHTML = ICON.brand(28);
  const play = document.getElementById('hudPlay');
  play.innerHTML = `${ICON.play(17)}<span>${esc(t('t.playAsStudent'))}</span>`;
  play.toggleAttribute('aria-current', view === 'preview');
  document.getElementById('hudOut').innerHTML = `${ICON.logout(18)}<span class="sr-only">${esc(t('nav.logout'))}</span>`;

  const sub = document.getElementById('hudSub');
  sub.hidden = !here || here.views.length < 2;
  sub.innerHTML = sub.hidden ? '' : here.views.map((v) => `
    <button type="button" data-view="${v}" ${v === view ? 'aria-current="page"' : ''} onclick="setView('${v}')">
      ${ICON[SCREENS[v].icon](17)}<span>${esc(t(SCREENS[v].key))}</span></button>`).join('');
}
function updateChallengeBadge() { paintNav(); }
function updateGradingBadge() { paintNav(); }   // kept: called from other console files

/* ========================= UNSAVED CHANGES =========================
   Every editor in the console (a level, a challenge, a daily quest, a battle
   bank) used to drop what the teacher had typed, without a word, the moment
   they clicked another menu item, Back or Cancel. Each editor now keeps a
   snapshot of what it opened with; leaving while it differs asks first, and
   so does closing or reloading the tab (switching language reloads too).
   The level studio does the same for itself (TStudio.isDirty). */
function anyUnsaved() {
  return TStudio.isDirty()
    || markingChanged()
    || (typeof TChallenges !== 'undefined' && TChallenges.isDirty())
    || (typeof TQuests !== 'undefined' && TQuests.isDirty())
    || (typeof TBattles !== 'undefined' && TBattles.isDirty())
    || (typeof TLive !== 'undefined' && TLive.isDirty());
}
/** True when it is fine to leave: nothing unsaved, or the teacher said so. */
function confirmDiscard() { return !anyUnsaved() || window.confirm(t('t.unsavedLeave')); }
window.addEventListener('beforeunload', (e) => {
  if (anyUnsaved()) { e.preventDefault(); e.returnValue = ''; }
});

function setView(v) {
  if (!confirmDiscard()) return;
  view = v; boardLessonId = null; playing = null;
  levelId = null; levelSub = null;
  TStudio.close();
  // These are top-level consts, which are not properties of window.
  if (typeof TChallenges !== 'undefined') TChallenges.reset();
  if (typeof TQuests !== 'undefined') TQuests.reset();
  if (typeof TBattles !== 'undefined') TBattles.reset();
  if (typeof TLogs !== 'undefined') TLogs.reset();
  if (typeof TLive !== 'undefined') TLive.reset();
  if (typeof TAttend !== 'undefined') TAttend.reset();
  render();
  window.scrollTo({ top: 0 });
}
function render() {
  syncHash();
  paintNav();
  document.body.dataset.view = TStudio.isOpen() ? 'studio' : view;
  if (TStudio.isOpen()) return TStudio.render(viewEl);
  if (boardLessonId) return renderBoard();
  if (view === 'home') return renderHome();
  if (view === 'preview') return playing ? renderPlay() : renderPlayPicker();
  if (view === 'quests') return TQuests.render(viewEl);
  if (view === 'battles') return TBattles.render(viewEl);
  if (view === 'logs') return TLogs.render(viewEl);
  if (view === 'live') return TLive.render(viewEl);
  if (view === 'attendance') return TAttend.render(viewEl);
  if (view === 'gradebook') return renderGradebook();
  if (view === 'students') return renderStudents();
  return levelId ? renderLevel() : renderLessons();
}

/* ---- in and out of the level studio (teacher-studio.js) ---- */
const newLesson = () => { if (confirmDiscard()) { view = 'lessons'; levelId = null; TStudio.create(); afterStudio(); } };
const editLesson = async (id, tab, at) => {
  if (!confirmDiscard()) return;
  view = 'lessons';
  await TStudio.edit(id, tab, at);
  afterStudio();
};
function afterStudio() {
  if (!TStudio.isOpen()) return render();       // it could not be opened; the reason is in a notice
  document.body.dataset.view = 'studio';
  syncHash(); paintNav();
}
function leaveStudio() {
  if (!confirmDiscard()) return;
  TStudio.close();
  render();
  window.scrollTo({ top: 0 });
  if (levelId) loadLevelOverview(levelId);
}
// A level saved for the first time has a page now: Back goes there.
TStudio.whenSaved((id) => { levelId = id; syncHash(); paintNav(); });

/* ============================== HOME ==============================
   The first screen. What a teacher needs on opening the console is what is
   waiting for them, so that is a list of missions, each one click from the
   place it is done; the rest of the screen is the way to everywhere else. */

let homeExtra = null;                         // { register, running } — loaded after the page is up

function missions() {
  const out = [];
  const add = (icon, text, note, action, hot) => out.push({ icon, text, note, action, hot });
  if (homeExtra && homeExtra.running) {
    const g = homeExtra.running;
    add('live', t('th.mLive', { title: g.title }), t('tl.nPlayers', { n: g.players }), `TL.openHost('${g.code}')`, true);
  }
  LESSONS.forEach((l) => {
    ['pre', 'post'].forEach((mode) => {
      const n = pendingFor(l.id, mode).length;
      if (n) add('pen', t('th.mMark', { n }), `${l.title} · ${t(mode === 'pre' ? 't.lvPre' : 't.lvPost')}`, `goMark('${l.id}','${mode}')`, true);
    });
    levelChallenges(l.id).filter((c) => c.pending).forEach((c) => {
      add('pen', t('th.mMark', { n: c.pending }), `${l.title} · ${c.title}`, `goChallenge('${l.id}','${c.id}')`, true);
    });
  });
  if (homeExtra && homeExtra.register === false) add('checkin', t('th.mRegister'), t('th.mRegisterNote'), "setView('attendance')");
  LESSONS.forEach((l) => {
    if (!oneSet(l.quizzes).length) add('question', t('th.mNoPre'), l.title, `editLesson('${l.id}','pre')`);
  });
  if (!LESSONS.length) add('plus', t('th.mFirst'), t('th.mFirstNote'), 'newLesson()');
  return out;
}
function goMark(id, mode) { openLevel(id); openLevelMarking(mode); }
function goChallenge(id, chId) { openLevel(id); openLevelChallenge(chId); }

function missionsHtml() {
  const list = missions();
  if (!list.length) return `<div class="hq-clear">${renderRuby('cheer', { size: 96 })}<p>${esc(t('th.clear'))}</p></div>`;
  const shown = list.slice(0, 6);
  return `<ul class="hq-missions">${shown.map((m) => `
    <li><button type="button" class="${m.hot ? 'is-hot' : ''}" onclick="${esc(m.action)}">
      <span class="hexa hexa-s">${ICON[m.icon](16)}</span>
      <span><b>${esc(m.text)}</b><small>${escChem(m.note)}</small></span>${ICON.right(16)}</button></li>`).join('')}</ul>
    ${list.length > shown.length ? `<p class="hq-more">${esc(t('th.moreMissions', { n: list.length - shown.length }))}</p>` : ''}`;
}

function modeCard(o) {
  return `
    <button type="button" class="mode ${o.cls || ''}" onclick="${o.action}">
      <span class="hexa">${ICON[o.icon](24)}</span>
      <span class="mode-words"><b>${esc(o.name)}</b><span>${esc(o.what)}</span></span>
      ${o.extra || ''}
    </button>`;
}

function renderHome() {
  const real = STUDENTS.filter((s) => !s.practice);
  const top = [...real].sort((a, b) => b.points - a.points).filter((s) => s.points > 0).slice(0, 5);
  const path = LESSONS.slice(0, 7).map((l) => `<i class="hexa hexa-s">${esc(l.icon || '🧪')}</i>`).join('')
    + (LESSONS.length > 7 ? `<i class="mode-more">+${LESSONS.length - 7}</i>` : '');
  const stat = (n, key) => `<div><dt>${esc(t(key))}</dt><dd>${n}</dd></div>`;

  viewEl.innerHTML = `
    <div class="hq">
      <section class="hq-hero">
        <div class="hq-kru">${renderRuby('wave', { size: 260 })}</div>
        <div class="hq-hello">
          <h1>${esc(t('th.hello', { name: me ? me.name : '' }))}</h1>
          <p>${esc(t(waitingCount() ? 'th.helloWork' : 'th.helloClear', { n: waitingCount() }))}</p>
          <dl class="hq-stats">${stat(real.length, 'th.sStudents')}${stat(LESSONS.length, 'th.sLevels')}${stat(waitingCount(), 'th.sToMark')}</dl>
        </div>
      </section>

      <div class="hq-modes">
        ${modeCard({ cls: 'mode-wide', icon: 'map', name: t('th.levels'), what: t('th.levelsWhat'), action: "setView('lessons')", extra: `<span class="mode-path" aria-hidden="true">${path}</span>` })}
        ${modeCard({ cls: 'mode-wide mode-dark', icon: 'live', name: t('tl.nav'), what: t('th.liveWhat'), action: "setView('live')" })}
        ${modeCard({ icon: 'checkin', name: t('ta.nav'), what: t('th.attWhat'), action: "setView('attendance')" })}
        ${modeCard({ icon: 'table', name: t('t.navGradebook'), what: t('th.gbWhat'), action: "setView('gradebook')" })}
        ${modeCard({ icon: 'battle', name: t('t.navBattles'), what: t('th.batWhat'), action: "setView('battles')" })}
        ${modeCard({ icon: 'quests', name: t('t.navQuests'), what: t('th.qWhat'), action: "setView('quests')" })}
      </div>

      <aside class="hq-side">
        <section class="hq-panel"><h2>${esc(t('th.missions'))}</h2><div id="hqMissions">${missionsHtml()}</div></section>
        <section class="hq-panel"><h2>${esc(t('th.top'))}</h2>
          ${top.length ? `<ol class="hq-top">${top.map((s, i) => `
            <li><span class="hq-rank">${i + 1}</span><span class="av">${avatarHtml(s.avatar, 30)}</span>
              <b>${esc(s.name)}</b><span class="hq-pts">${s.points}</span></li>`).join('')}</ol>
            <button type="button" class="hq-link" onclick="setView('students')">${esc(t('th.allStudents'))} ${ICON.right(13)}</button>`
    : `<p class="hq-none">${esc(t(real.length ? 'th.noPoints' : 't.noStudents'))}</p>`}
        </section>
      </aside>
    </div>`;
  loadHomeExtra();
}

/** Today's register and a running game: two small requests the page does not wait for. */
async function loadHomeExtra() {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [att, games] = await Promise.allSettled([API.get('/api/teacher/attendance'), API.get('/api/teacher/live/games')]);
  homeExtra = {
    // only on a school day, and only once there is a class to call
    register: att.status !== 'fulfilled' || [0, 6].includes(d.getDay()) || !att.value.students.length
      ? null : att.value.sessions.some((s) => s.date === today),
    running: games.status === 'fulfilled' ? (games.value.running || []).find((g) => g.phase !== 'ended') : null,
  };
  const el = document.getElementById('hqMissions');
  if (el) el.innerHTML = missionsHtml();
}

/* ========================= ROW OVERFLOW MENU =========================

   Every list in this console had grown the same way: one more action, one more
   button on the row. A challenge row reached seven buttons in five colours, a
   level row five, and the loudest thing on all of them was a red Delete
   repeated once per row — a destructive action given the strongest visual
   weight on the page, eighteen times over.

   So each row now shows the ONE action a teacher actually came for, and
   everything else lives behind a "..." button. Delete goes in there with the
   rest and is styled as danger only inside the menu, where it cannot be hit by
   accident and cannot shout.

   Deliberately no framework and no library: one module, inline `onclick`
   strings like the rest of this file, and a single document-level listener
   rather than one per row.

   Keyboard: the trigger is a real <button> with aria-haspopup/aria-expanded,
   the menu items are real buttons in DOM order so Tab reaches them, Escape
   closes and returns focus to the trigger.                                   */

const TMenu = (() => {
  let openId = null;

  /** Build a row's menu. `items` are {label, action, icon?, danger?, disabled?}. */
  function html(id, items, label) {
    const rows = items.filter(Boolean).map((it) => `
      <button role="menuitem" type="button"
              class="tmenu-item${it.danger ? ' danger' : ''}"
              ${it.disabled ? 'disabled' : ''}
              onclick="TMenu.run(event, ${JSON.stringify(it.action).replace(/"/g, '&quot;')})">
        ${it.icon && ICON[it.icon] ? ICON[it.icon](15) : '<i class="tmenu-gap"></i>'}
        <span>${escapeHtml(it.label)}</span>
      </button>`).join('');

    return `
      <div class="tmenu" data-menu="${escapeHtml(id)}">
        <button class="iconbtn tmenu-trigger" type="button"
                aria-haspopup="menu" aria-expanded="false"
                aria-label="${escapeHtml(label || t('t.moreActions'))}"
                title="${escapeHtml(label || t('t.moreActions'))}"
                onclick="TMenu.toggle(event, '${escapeHtml(id)}')">${ICON.more(16)}</button>
        <div class="tmenu-pop" role="menu" hidden>${rows}</div>
      </div>`;
  }

  function nodeOf(id) { return document.querySelector(`.tmenu[data-menu="${CSS.escape(id)}"]`); }

  function close() {
    if (!openId) return;
    const n = nodeOf(openId);
    if (n) {
      n.classList.remove('is-open');
      n.querySelector('.tmenu-pop').hidden = true;
      n.querySelector('.tmenu-trigger').setAttribute('aria-expanded', 'false');
    }
    openId = null;
  }

  function toggle(ev, id) {
    ev.stopPropagation();
    const wasOpen = openId === id;
    close();
    if (wasOpen) return;
    const n = nodeOf(id);
    if (!n) return;
    n.classList.add('is-open');
    n.querySelector('.tmenu-pop').hidden = false;
    n.querySelector('.tmenu-trigger').setAttribute('aria-expanded', 'true');
    openId = id;
    // Flip upward when there is not room below, so the last row's menu is
    // never cut off by the bottom of the page.
    const pop = n.querySelector('.tmenu-pop');
    pop.classList.remove('up');
    const r = pop.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8) pop.classList.add('up');
    const first = pop.querySelector('.tmenu-item:not([disabled])');
    if (first) first.focus();
  }

  /** Run an item's action, then close. Actions are inline calls, as elsewhere. */
  function run(ev, action) {
    ev.stopPropagation();
    close();
    // eslint-disable-next-line no-new-func
    try { new Function(action)(); } catch (e) { console.error('[TMenu]', action, e); }
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('.tmenu')) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !openId) return;
    const n = nodeOf(openId);
    close();
    if (n) n.querySelector('.tmenu-trigger').focus();
  });

  return { html, toggle, run, close };
})();

/* ============================ THE LEVELS ============================
   Stage select. One card per level in the order students meet them: its
   number and picture, how much is in each part, and the two facts a teacher
   changes from here (who can enter, is the post-test open). Those two are
   chips, because they are state you read before they are something to press. */

function fmtTimer(seconds) {
  if (!seconds) return t('t.noTimer');
  const m = Math.floor(seconds / 60), s = seconds % 60;
  return m ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

/** "1 point" / "4 points" — numbers on a row always say what they count. */
function qCountLabel(n) { return Number(n) === 1 ? t('t.question1') : `${n} ${t('t.questions')}`; }
function ptsLabel(n) { return t(Number(n) === 1 ? 't.chdPt1' : 't.chdPts', { n }); }

function metaBit(icon, text) {
  return `<i>${ICON[icon](15)}${esc(text)}</i>`;
}

/** The parts of a level in the order a student does them. */
function levelParts(l) {
  const story = { id: 'story', icon: 'book', name: t('t.storyboard'), n: (l.storyboard || []).length };
  const pre = { id: 'pre', icon: 'question', name: t('t.lvPre'), n: oneSet(l.quizzes).length };
  return [
    ...(l.flow === 'test-first' ? [pre, story] : [story, pre]),
    { id: 'challenges', icon: 'puzzle', name: t('t.lvChallenges'), n: levelChallenges(l.id).length },
    { id: 'post', icon: 'pen', name: t('t.lvPost'), n: oneSet((l.postTest || {}).quizzes).length },
  ];
}
function gateChip(l) {
  const gate = gateMode(l);
  const icon = gate === 'locked' ? 'lock' : gate === 'scheduled' ? 'calendar' : 'unlock';
  return `<button class="chip chip-${gate}" onclick="openGate('${l.id}')">
    ${ICON[icon](14)}<b>${esc(t('t.access'))}</b> ${esc(gateLabel(l))}</button>`;
}
function postChip(l) {
  const pt = l.postTest || {};
  if (!pt.open && !oneSet(pt.quizzes).length) {
    return `<span class="chip chip-off" title="${esc(t('t.postTestNeedsQs'))}">
      ${ICON.lock(14)}<b>${esc(t('t.postTestShort'))}</b> ${esc(t('t.lvNoQs'))}</span>`;
  }
  return `<button class="chip ${pt.open ? 'chip-on' : ''}" onclick="togglePostTest('${l.id}', ${!pt.open})"
      title="${esc(pt.open ? t('t.closePostTest') : t('t.openPostTest'))}">
    ${ICON[pt.open ? 'unlock' : 'lock'](14)}<b>${esc(t('t.postTestShort'))}</b> ${esc(pt.open ? t('t.open') : t('t.closed'))}</button>`;
}
function levelMenu(l, i) {
  return TMenu.html('lesson-' + l.id, [
    { label: t('t.lvBoardBtn'), action: `openBoard('${l.id}')`, icon: 'people' },
    { label: t('t.previewPlay'), action: `startPlay('${l.id}')`, icon: 'play' },
    { label: t('th.earlier'), action: `moveLesson('${l.id}','up')`, icon: 'left', disabled: i === 0 },
    { label: t('th.later'), action: `moveLesson('${l.id}','down')`, icon: 'right', disabled: i === LESSONS.length - 1 },
    { label: t('t.deleteLevel'), action: `confirmDeleteLesson('${l.id}')`, icon: 'trash', danger: true },
  ], t('t.rowActions', { title: l.title }));
}

function renderLessons() {
  const cards = LESSONS.map((l, i) => {
    const toMark = POST_PENDING.filter((s) => s.lessonId === l.id).length
      + levelChallenges(l.id).reduce((n, c) => n + (c.pending || 0), 0);
    return `
    <article class="stage">
      <button type="button" class="stage-art" onclick="openLevel('${l.id}')" tabindex="-1" aria-hidden="true">
        <span class="stage-no">${i + 1}</span><span class="hexa hexa-l">${esc(l.icon || '🧪')}</span>
        ${toMark ? `<span class="stage-mark">${ICON.pen(14)} ${esc(t('t.lvToMarkChip', { n: toMark }))}</span>` : ''}
      </button>
      <div class="stage-body">
        <h2><button type="button" onclick="openLevel('${l.id}')">${escChem(l.title)}</button></h2>
        <ol class="stage-parts">${levelParts(l).map((p) => `
          <li class="${p.n ? '' : 'is-none'}">${ICON[p.icon](16)}<b>${p.n}</b><span>${esc(p.name)}</span></li>`).join('')}</ol>
        <div class="lr-state">${gateChip(l)}${postChip(l)}</div>
        <div class="stage-acts">
          <button class="tbtn" onclick="openLevel('${l.id}')">${esc(t('t.lvOpen'))}</button>
          <button class="tbtn ghost" onclick="editLesson('${l.id}','story')">${ICON.pencil(15)} ${esc(t('th.build'))}</button>
          ${levelMenu(l, i)}
        </div>
      </div>
    </article>`;
  }).join('');

  viewEl.innerHTML = `
    <div class="t-head">
      <div><h1>${esc(t('th.levels'))}</h1><div class="sub">${esc(t('t.lessonsSub'))}</div></div>
      <button class="tbtn" onclick="newLesson()">${ICON.plus(16)} ${esc(t('t.newLevel'))}</button>
    </div>
    <div class="stages">${cards}
      <button type="button" class="stage stage-new" onclick="newLesson()">
        <span class="hexa hexa-l">${ICON.plus(30)}</span><b>${esc(t('t.newLevel'))}</b><span>${esc(t('th.newWhat'))}</span></button>
    </div>`;
}
async function moveLesson(id, direction) {
  try { await API.post(`/api/teacher/lessons/${id}/move`, { direction }); await reload(); render(); }
  catch (e) { toast(e.message, 'bad'); }
}
async function togglePostTest(id, open) {
  try {
    const r = await API.post(`/api/teacher/lessons/${id}/posttest-open`, { open });
    toast(r.open ? t('t.postTestNowOpen') : t('t.postTestNowClosed'), 'good');
    await reload(); render();
  } catch (e) { toast(e.message, 'bad'); }
}
/* ---- per-level access gate ---- */
function gateMode(l) { return (l.gate && l.gate.mode) || 'auto'; }
function gateLabel(l) {
  const m = gateMode(l);
  return m === 'locked' ? t('t.accessLocked') : m === 'scheduled' ? t('t.accessScheduled') : t('t.accessAuto');
}
function toLocalInput(iso) {
  const d = new Date(iso); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function openGate(id) {
  const l = LESSONS.find((x) => x.id === id);
  const g = l.gate || { mode: 'auto', openAt: null };
  const localVal = g.openAt ? toLocalInput(g.openAt) : '';
  const opt = (val, label, desc) => `
    <label class="gate-opt ${g.mode === val ? 'on' : ''}">
      <input type="radio" name="gate-mode" value="${val}" ${g.mode === val ? 'checked' : ''} onchange="syncGateUI()">
      <span><b>${label}</b><br><span class="sub" style="color:var(--t-soft)">${desc}</span></span>
    </label>`;
  openModal(`
    <h3>${t('t.accessTitle', { title: esc(l.title) })}</h3>
    <p class="sub" style="color:var(--t-soft);margin-top:-4px">${t('t.accessHint')}</p>
    ${opt('auto', t('t.gateAuto'), t('t.gateAutoDesc'))}
    ${opt('locked', t('t.gateLocked'), t('t.gateLockedDesc'))}
    ${opt('scheduled', t('t.gateScheduled'), t('t.gateScheduledDesc'))}
    <div id="gate-when" style="${g.mode === 'scheduled' ? '' : 'display:none'};margin-top:6px">
      <label class="t-label">${t('t.opensAtLabel')}</label>
      <input id="gate-openat" class="t-input" type="datetime-local" value="${localVal}" style="max-width:260px">
    </div>
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="saveGate('${id}')">${t('common.save')}</button>
    </div>`);
}
function syncGateUI() {
  const mode = document.querySelector('input[name=gate-mode]:checked').value;
  document.getElementById('gate-when').style.display = mode === 'scheduled' ? '' : 'none';
  document.querySelectorAll('.gate-opt').forEach((el) => el.classList.toggle('on', el.querySelector('input').checked));
}
async function saveGate(id) {
  const mode = document.querySelector('input[name=gate-mode]:checked').value;
  const body = { mode };
  if (mode === 'scheduled') {
    const v = document.getElementById('gate-openat').value;
    if (!v) { toast(t('t.opensAtLabel'), 'bad'); return; }
    body.openAt = new Date(v).toISOString();
  }
  try {
    const r = await API.post(`/api/teacher/lessons/${id}/gate`, body);
    closeModal(); await reload(); render();
    toast(r.gate.mode === 'scheduled' ? t('t.gateSchedSavedAt', { time: fmtWhen(r.gate.openAt) }) : t('t.gateSaved'), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}

function confirmDeleteLesson(id) {
  const l = LESSONS.find((x) => x.id === id);
  openModal(`<h3>${t('t.deleteLevelQ')}</h3><p>${t('t.deleteLevelMsg', { title: esc(l.title) })}</p>
    <div class="editor-actions" style="border:none;padding:0">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn danger" onclick="doDeleteLesson('${id}')">${t('common.delete')}</button></div>`);
}
async function doDeleteLesson(id) {
  try { await API.del('/api/teacher/lessons/' + id); closeModal(); await reload(); render(); toast(t('t.levelDeleted'), 'good'); }
  catch (e) { toast(e.message, 'bad'); }
}

/* ====================== ASSIGNMENT BOARD (teacher view) ====================== */

function openBoard(id) {
  boardLessonId = id;
  render();
}
/* Back from the board goes where the teacher came from: the level's page if
   they opened it there, the list of levels if they opened it from a row. */
function closeBoard() { boardLessonId = null; render(); }
function renderBoard() {
  const l = LESSONS.find((x) => x.id === boardLessonId);
  viewEl.innerHTML = `
    <div class="t-head">
      <div><h1>${t('t.boardFor', { title: esc(l ? l.title : '') })}</h1><div class="sub">${t('t.boardSub')}</div></div>
      <button class="tbtn ghost" onclick="closeBoard()">${t('common.back')}</button>
    </div>
    <div id="tFeed"></div>`;
  /* Rating criteria used to be one card here for the whole level. Each
     assignment now has its own, set when it is posted or edited on its card. */
  Feed.mount(document.getElementById('tFeed'), boardLessonId, { teacher: true, title: l ? l.title : '', icon: l ? l.icon : '' });
}

/* ============================ STUDENTS ============================ */
/* Eighteen students used to mean fifty-four buttons — an Edit, a key and a red
   bin on every single row, the destructive one the brightest thing on the page.
   Now: one Edit, everything else behind the row menu, and a filter box, because
   a real class is forty names and scanning is the actual task here. */
let studentQuery = '';

function setStudentQuery(v) {
  studentQuery = v;
  const body = document.getElementById('studentRows');
  if (body) body.innerHTML = studentRowsHtml();
  const count = document.getElementById('studentCount');
  if (count) count.textContent = t('t.studentsShowing', { n: filteredStudents().length, total: STUDENTS.length });
}

function filteredStudents() {
  const q = studentQuery.trim().toLowerCase();
  if (!q) return STUDENTS;
  return STUDENTS.filter((s) => (s.name || '').toLowerCase().includes(q)
    || (s.email || '').toLowerCase().includes(q));
}

function studentRowsHtml() {
  const list = filteredStudents();
  if (!list.length) {
    return `<tr><td colspan="5" class="empty">${esc(STUDENTS.length ? t('t.noStudentMatch') : t('t.noStudents'))}</td></tr>`;
  }
  return list.map((s) => `
    <tr>
      <td class="st-who">
        <span class="av">${avatarHtml(s.avatar, 30)}</span>
        <span class="st-id">
          <b>${esc(s.name)}${s.practice ? `<span class="practice-chip">${esc(t('t.practiceChip'))}</span>` : ''}</b>
          <span class="st-mail">${esc(s.email)}</span>
        </span>
      </td>
      <td class="num">${s.levelsCompleted}</td>
      <td class="num">${s.certificates}</td>
      <td class="num"><b>${s.points}</b></td>
      <td class="st-acts">
        <button class="tbtn ghost sm" onclick='editStudent("${s.id}")'>${ICON.pencil(14)} ${esc(t('t.edit'))}</button>
        ${TMenu.html('student-' + s.id, [
          { label: t('t.resetPw'), action: `resetPassword("${s.id}")`, icon: 'lock' },
          ...(s.photo ? [{ label: t('t.removePhoto'), action: `confirmRemovePhoto("${s.id}")`, icon: 'image' }] : []),
          { label: t('t.deleteStudent'), action: `confirmDeleteStudent("${s.id}")`, icon: 'trash', danger: true },
        ], t('t.rowActions', { title: s.name }))}
      </td>
    </tr>`).join('');
}

function renderStudents() {

  viewEl.innerHTML = `
    <div class="t-head">
      <div>
        <h1>${esc(t('t.studentsTitle'))}</h1>
        <div class="sub" id="studentCount">${esc(t('t.studentsShowing', { n: filteredStudents().length, total: STUDENTS.length }))}</div>
      </div>
      <input class="t-input t-search" type="search" id="studentSearch"
             placeholder="${esc(t('t.studentSearchPh'))}" aria-label="${esc(t('t.studentSearchPh'))}"
             value="${esc(studentQuery)}" oninput="setStudentQuery(this.value)">
    </div>
    <div class="t-card t-tablewrap">
      <table class="t-table">
        <thead><tr>
          <th>${esc(t('t.thName'))}</th>
          <th class="num">${esc(t('t.thLevels'))}</th>
          <th class="num">${esc(t('t.thCerts'))}</th>
          <th class="num">${esc(t('t.thPoints'))}</th>
          <th></th>
        </tr></thead>
        <tbody id="studentRows">${studentRowsHtml()}</tbody>
      </table>
    </div>`;
}
function editStudent(id) {
  const s = STUDENTS.find((x) => x.id === id);
  openModal(`<h3>${t('t.editStudent')}</h3>
    <label class="t-label">${t('t.name')}</label><input id="es-name" class="t-input" value="${esc(s.name)}">
    <label class="t-label">${t('t.points')}</label>
    <input id="es-points" class="t-input" type="number" min="0" value="${s.points}">
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="saveStudent('${id}')">${t('common.save')}</button></div>`);
}
async function saveStudent(id) {
  const body = {
    name: document.getElementById('es-name').value,
    points: Number(document.getElementById('es-points').value),
  };
  try { await API.put('/api/teacher/students/' + id, body); closeModal(); await reload(); render(); toast(t('t.studentUpdated'), 'good'); }
  catch (e) { toast(e.message, 'bad'); }
}

/* ---- password reset ---- */
function resetPassword(id) {
  const s = STUDENTS.find((x) => x.id === id);
  openModal(`<h3>${t('t.resetPwFor', { name: esc(s.name) })}</h3>
    <label class="t-label">${t('t.newPw')}</label>
    <input id="rp-pass" class="t-input" type="text" placeholder="${esc(t('t.newPwPh'))}" minlength="6" autocomplete="off">
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="doResetPassword('${id}')">${t('t.resetPw')}</button></div>`);
  setTimeout(() => { const el = document.getElementById('rp-pass'); if (el) el.focus(); }, 50);
}
async function doResetPassword(id) {
  const s = STUDENTS.find((x) => x.id === id);
  const password = document.getElementById('rp-pass').value;
  try {
    await API.post(`/api/teacher/students/${id}/password`, { password });
    closeModal();
    toast(t('t.pwResetDone', { name: s ? s.name : '' }), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}

/* A photo a student uploaded is seen by the whole class, so it can be taken down. */
function confirmRemovePhoto(id) {
  const s = STUDENTS.find((x) => x.id === id);
  openModal(`<h3>${esc(t('t.removePhotoQ', { name: s.name }))}</h3>
    <p>${avatarHtml(s.photo, 120)}</p><p>${esc(t('t.removePhotoMsg'))}</p>
    <div class="editor-actions" style="border:none;padding:0">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn danger" onclick="doRemovePhoto('${id}')">${t('t.removePhoto')}</button></div>`);
}
async function doRemovePhoto(id) {
  try { await API.del(`/api/teacher/students/${id}/photo`); closeModal(); await reload(); render(); toast(t('t.photoRemoved'), 'good'); }
  catch (e) { toast(e.message, 'bad'); }
}

function confirmDeleteStudent(id) {
  const s = STUDENTS.find((x) => x.id === id);
  openModal(`<h3>${t('t.deleteStudentQ')}</h3><p>${t('t.deleteStudentMsg', { name: esc(s.name) })}</p>
    <div class="editor-actions" style="border:none;padding:0">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn danger" onclick="doDeleteStudent('${id}')">${t('common.delete')}</button></div>`);
}
async function doDeleteStudent(id) {
  try { await API.del('/api/teacher/students/' + id); closeModal(); await reload(); render(); toast(t('t.studentDeleted'), 'good'); }
  catch (e) { toast(e.message, 'bad'); }
}

/* ========================= PLAY AS STUDENT =========================
   Two ways to see what the class sees. A level opens in the live preview: the
   real student page, saving nothing (teacher-preview.js). The test account is
   a real student login, for trying points, coins and Kru CJ for real. */

function renderPlayPicker() {
  const cards = LESSONS.map((l, i) => `
    <button type="button" class="play-card" onclick="startPlay('${l.id}')">
      <span class="hexa">${esc(l.icon || '🧪')}</span>
      <span><small>${esc(t('st.levelN', { n: i + 1 }))}</small><b>${escChem(l.title)}</b></span>${ICON.play(18)}</button>`).join('');
  viewEl.innerHTML = `
    <div class="t-head"><div><h1>${t('t.previewTitle')}</h1><div class="sub">${t('t.previewPickSub')}</div></div></div>
    ${cards ? `<div class="play-cards">${cards}</div>` : `<div class="t-card empty">${esc(t('t.noLevels'))}</div>`}
    ${practiceCardHtml()}`;
}

/* ---- the teacher's own test student account ----
   One real student account that belongs to the teacher, so the full student
   flow (saving, points, coins, Kru CJ) can be tested without using a real
   student. The server creates it on the first switch and keeps it off the
   leaderboard, the gradebook and battles with real students. api.js parks the
   teacher's session while it is in use. */
function practiceCardHtml() {
  const mine = STUDENTS.find((s) => s.practice);
  return `
    <div class="t-card practice-card">
      <span class="av">${avatarHtml(mine ? mine.avatar : 's1', 44)}</span>
      <div class="practice-info">
        <b>${esc(t('t.practiceTitle'))}</b>
        <span class="sub">${esc(t('t.practiceSub'))}</span>
      </div>
      <button class="tbtn" onclick="switchToPractice()">${ICON.play(15)} ${esc(t('t.practiceBtn'))}</button>
    </div>`;
}

async function switchToPractice() {
  try {
    const { token, user } = await API.post('/api/teacher/practice-student');
    API.startViewAs(token, user);
    location.href = '/dashboard.html';
  } catch (e) { toast(e.message, 'bad'); }
}

let playFrame = null;
function startPlay(id) {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) return;
  const first = levelParts(l).find((p) => p.id !== 'challenges' && p.n);
  playing = { id, mode: first ? first.id : 'story', from: view };
  view = 'preview';
  render();
  window.scrollTo({ top: 0 });
}
function exitPlay() { view = playing.from; playing = null; render(); }   // back to where Play was pressed
function playPart(mode) { playing.mode = mode; paintPlayTabs(); sendPlay(); }
function sendPlay() {
  const l = LESSONS.find((x) => x.id === playing.id);
  playFrame.send({ level: TPreview.levelOf(l, oneSet), mode: playing.mode, index: 0, reset: true });
}
function paintPlayTabs() {
  const l = LESSONS.find((x) => x.id === playing.id);
  document.getElementById('playTabs').innerHTML = levelParts(l).filter((p) => p.id !== 'challenges').map((p) => `
    <button type="button" role="tab" aria-selected="${p.id === playing.mode}" ${p.n ? '' : 'disabled'} onclick="playPart('${p.id}')">
      ${ICON[p.icon](17)}<span>${esc(p.name)}</span><b>${p.n}</b></button>`).join('');
}
function renderPlay() {
  const l = LESSONS.find((x) => x.id === playing.id);
  if (!l) { playing = null; return renderPlayPicker(); }
  viewEl.innerHTML = `
    <header class="st-head">
      <button type="button" class="st-back" onclick="exitPlay()" aria-label="${esc(t('common.back'))}" title="${esc(t('common.back'))}">${ICON.left(20)}</button>
      <span class="hexa" aria-hidden="true">${esc(l.icon || '🧪')}</span>
      <div class="st-name"><span class="st-where">${esc(t('t.playAsStudent'))}</span><h1>${escChem(l.title)}</h1></div>
      <div class="st-save"><span>${esc(t('t.previewBanner'))}</span>
        <button class="tbtn ghost" onclick="editLesson('${l.id}', playing.mode)">${ICON.pencil(15)} ${esc(t('th.build'))}</button></div>
    </header>
    <div class="st-tabs" role="tablist" id="playTabs"></div>
    <div class="play-host" id="playHost"></div>`;
  playFrame = TPreview.mount(document.getElementById('playHost'), {
    onStep: (m) => { if (playing && m.mode !== playing.mode) { playing.mode = m.mode; paintPlayTabs(); } },
    onExit: exitPlay,
  });
  paintPlayTabs();
  sendPlay();
}

/* ============================= LEVEL PAGE =============================

   Everything about one level, in one place: Lessons & Levels -> a level ->
   its storyboard, pre-test, post-test, assignment board and challenges.

   Marking used to be a separate "To mark" queue in the sidebar that mixed
   every level's post-tests with every challenge. A teacher thinks "how did my
   class do on Level 3's post-test?", not "what is in the queue?", so the
   written answers now sit inside the test they belong to:

     Level page -> Pre-test / Post-test card -> "Mark answers" -> the cards
     Level page -> a challenge -> its Responses screen (same as Challenges)

   Where the marks are saved is unchanged and decided by `source` on each card:

     post (pre- or post-test) -> POST /api/teacher/submissions/:id/grade
     challenge                -> POST /api/teacher/challenges/responses/:id/grade

   The sidebar keeps the counts: Lessons & Levels shows the test answers
   waiting, Challenges the challenge answers waiting.                       */

function openLevel(id) {
  levelId = id;
  levelSub = null;
  boardLessonId = null;
  view = 'lessons';
  render();
  window.scrollTo({ top: 0 });
  loadLevelOverview(id);
}
function closeLevel() {
  if (markingChanged() && !window.confirm(t('t.unsavedLeave'))) return;
  levelId = null; levelSub = null; chDetailOpen = {}; render();
}
function backToLevel() {
  if (markingChanged() && !window.confirm(t('t.unsavedLeave'))) return;
  levelSub = null; render(); window.scrollTo({ top: 0 });
}

/** The class counts on the level page. Painted when they arrive; the page does not wait. */
async function loadLevelOverview(id) {
  try {
    const r = await API.get(`/api/teacher/lessons/${encodeURIComponent(id)}/overview`);
    levelOverview = { lessonId: id, data: r.overview };
    if (view === 'lessons' && levelId === id && !levelSub && !TStudio.isOpen() && !boardLessonId) renderLevel();
  } catch { /* the page still works without the counts */ }
}

/* Where the teacher is stays in the address (#level=<id>, #studio=<id>, #live,
   #gradebook, ...), so switching language, which reloads the page, or pressing
   refresh brings them back to it - and the live quiz screen can link straight
   back to its section. */
const HASH_VIEWS = ['quests', 'battles', 'live', 'attendance', 'gradebook', 'students', 'logs', 'preview'];
function syncHash() {
  const want = TStudio.openId() ? '#studio=' + TStudio.openId()
    : view === 'lessons' ? (levelId ? '#level=' + levelId : '#levels')
    : view === 'battles' ? TBattles.hash()
      : HASH_VIEWS.includes(view) ? '#' + view : '';
  if (location.hash !== want) {
    history.replaceState(null, '', location.pathname + location.search + want);
  }
  hashNow = want;
}
async function restoreHash() {
  const v = location.hash.slice(1);
  if (v.startsWith('battles/')) { view = 'battles'; TBattles.reset(v.slice(8)); return; }
  if (HASH_VIEWS.includes(v)) { view = v; return; }
  if (v === 'levels') { view = 'lessons'; return; }
  const m = /^#(level|studio)=([\w-]+)$/.exec(location.hash);
  if (!m || !LESSONS.some((l) => l.id === m[2])) return;
  view = 'lessons';
  levelId = m[2];
  if (m[1] === 'studio') await TStudio.edit(levelId);
  else loadLevelOverview(levelId);
}

/* Coin Battles is several pages and leaves each in the browser's history, so
   Back and Forward have to work in the console. */
let hashNow = location.hash;
window.addEventListener('popstate', async () => {
  if (location.hash === hashNow || !viewEl) return;
  if (!confirmDiscard()) { history.pushState(null, '', location.pathname + location.search + hashNow); return; }
  view = 'home'; boardLessonId = null; playing = null; levelId = null; levelSub = null;
  TStudio.close();
  [TChallenges, TQuests, TBattles, TLogs, TLive, TAttend].forEach((m) => m.reset());
  await restoreHash();
  if (TStudio.isOpen()) afterStudio(); else render();
  window.scrollTo({ top: 0 });
});

/** Written answers waiting on one test of one level. */
function pendingFor(lessonId, mode) {
  return POST_PENDING.filter((s) => s.lessonId === lessonId && s.mode === mode);
}
function levelChallenges(lessonId) {
  return CHALLENGES.filter((c) => c.lessonId === lessonId);
}

function renderLevel() {
  const i = LESSONS.findIndex((x) => x.id === levelId);
  const l = LESSONS[i];
  if (!l) { levelId = null; levelSub = null; return renderLessons(); }
  if (levelSub === 'challenge') return TChallenges.render(viewEl);
  if (levelSub === 'mark-pre') return renderLevelMarking(l, 'pre');
  if (levelSub === 'mark-post') return renderLevelMarking(l, 'post');

  const ov = levelOverview && levelOverview.lessonId === l.id ? levelOverview.data : null;
  const pt = l.postTest || {};

  /* The level as a path, in the order a student walks it. Each stop says what
     is in it, how far the class has got, and what the teacher can do there. */
  const bar = (n, label, extra) => `
    <div class="stop-bar">
      <div class="stop-track"><i style="width:${ov.students ? Math.round((n / ov.students) * 100) : 0}%"></i></div>
      <span><b>${n}</b>/${ov.students} ${esc(label)}${extra ? ` · ${esc(extra)}` : ''}</span>
    </div>`;
  const stop = (p) => {
    let meta = ''; let progress = ''; let acts = ''; let work = 0; let tag = '';
    if (p.id === 'story') {
      const kinds = { line: 0, video: 0, question: 0 };
      (l.storyboard || []).forEach((s) => { kinds[s.type === 'video' || s.type === 'question' ? s.type : 'line'] += 1; });
      meta = metaBit('chat', `${kinds.line} ${t('t.lines')}`)
        + (kinds.video ? metaBit('video', `${kinds.video} ${t(kinds.video === 1 ? 't.videos' : 't.videosPlural')}`) : '')
        + (kinds.question ? metaBit('question', `${kinds.question} ${t('t.storyQCount')}`) : '');
      if (ov) progress = bar(ov.storyDone, t('t.lvRead'), ov.storyReading ? `${ov.storyReading} ${t('t.lvReading')}` : '');
      acts = `<button class="tbtn sm" onclick="editLesson('${l.id}','story')">${ICON.pencil(15)} ${esc(t('t.lvEditStory'))}</button>
        ${kinds.question ? `<button class="tbtn ghost sm" onclick="openStoryAnswers()">${ICON.chat(15)} ${esc(t('t.lvStoryAnswers'))}</button>` : ''}`;
    } else if (p.id === 'challenges') {
      const chs = levelChallenges(l.id);
      work = chs.reduce((n, c) => n + (c.pending || 0), 0);
      const live = chs.filter((c) => c.published).length;
      meta = metaBit('flag', t('th.chLive', { n: live })) + (chs.length > live ? metaBit('pencil', t('th.chDraft', { n: chs.length - live })) : '');
      acts = `<button class="tbtn ghost sm" onclick="document.getElementById('lvChs').scrollIntoView({ behavior: 'smooth', block: 'start' })">${ICON.down(15)} ${esc(t('th.seeCh'))}</button>
        <button class="tbtn ghost sm" onclick="levelNewChallenge()">${ICON.plus(14)} ${esc(t('t.chNewShort'))}</button>`;
    } else {
      const post = p.id === 'post';
      const qs = oneSet(post ? pt.quizzes : l.quizzes);
      const written = qs.filter((q) => q.type === 'written').length;
      work = pendingFor(l.id, p.id).length;
      if (post) tag = `<span class="stop-tag ${pt.open ? 'on' : ''}">${ICON[pt.open ? 'unlock' : 'lock'](13)} ${esc(pt.open ? t('t.open') : t('t.closed'))}</span>`;
      meta = metaBit('question', qCountLabel(qs.length))
        + (written ? metaBit('pen', t('t.lvWrittenN', { n: written })) : '')
        + metaBit('timer', fmtTimer(post ? pt.timeLimit : l.timeLimit));
      if (ov && qs.length) progress = bar(post ? ov.postTaken : ov.preTaken, t('t.lvTaken'), `${post ? ov.postPassed : ov.prePassed} ${t('t.lvPassed')}`);
      acts = `${work ? `<button class="tbtn sm" onclick="openLevelMarking('${p.id}')">${ICON.pen(15)} ${esc(t('t.lvMarkN', { n: work }))}</button>` : ''}
        <button class="tbtn ${work ? 'ghost' : ''} sm" onclick="editLesson('${l.id}','${p.id}')">${ICON.pencil(15)} ${esc(t(qs.length ? 't.lvEditQs' : 'th.writeQs'))}</button>
        ${post && (pt.open || qs.length) ? `<button class="tbtn ghost sm" onclick="togglePostTest('${l.id}', ${!pt.open})">
          ${ICON[pt.open ? 'lock' : 'unlock'](15)} ${esc(pt.open ? t('t.closePostTest') : t('t.openPostTest'))}</button>` : ''}`;
    }
    return `
      <li class="stop${p.n ? '' : ' is-none'}${work ? ' has-work' : ''}">
        <span class="hexa stop-hex">${ICON[p.icon](26)}${work ? `<b class="t-badge">${work}</b>` : ''}</span>
        <div class="stop-card">
          <h2>${esc(p.name)} ${tag}</h2>
          <div class="lr-meta">${meta}</div>
          ${progress}
          <div class="stop-acts">${acts}</div>
        </div>
      </li>`;
  };

  const chs = levelChallenges(l.id);
  const catName = (id) => { const c = CH_CATS.find((x) => x.id === id); return c ? c.name : ''; };
  const chRows = chs.length ? chs.map((c, n) => {
    const assigned = c.assign && c.assign.mode === 'some'
      ? t('t.chAssignedN', { n: (c.assign.studentIds || []).length })
      : t('t.chAssignedAll');
    const open = !!chDetailOpen[c.id];
    return `
      <div class="lv-ch-row">
        <div class="lv-ch-main">
          <span class="hexa hexa-s">${esc(c.icon || '🧩')}</span>
          <div class="lv-ch-info">
            <div class="lv-ch-title">${chem(c.title)}
              <span class="t-pill ${c.published ? 'pub' : 'draft'}">${esc(c.published ? t('t.chPublished') : t('t.chDraft'))}</span>
              ${catName(c.categoryId) ? `<span class="lv-ch-cat">${esc(catName(c.categoryId))}</span>` : ''}
            </div>
            <div class="lr-meta">
              ${metaBit('question', qCountLabel(c.questionCount || 0))}
              ${metaBit('star', ptsLabel(c.maxPoints || 0))}
              ${metaBit('people', assigned)}
              ${metaBit('pen', t('t.lvHandedIn', { n: c.responses || 0 }))}
              ${c.dueAt ? metaBit('calendar', t('t.chdDue', { when: fmtWhen(c.dueAt) })) : ''}
            </div>
          </div>
          <div class="lv-ch-acts">
            <button class="tbtn ghost sm" aria-expanded="${open}" onclick="toggleChDetail('${c.id}')">
              ${ICON[open ? 'up' : 'down'](14)} ${esc(t('t.chdView'))}</button>
            <button class="tbtn ${c.pending ? '' : 'ghost'} sm" onclick="openLevelChallenge('${c.id}')">
              ${esc(c.pending ? t('t.lvMarkN', { n: c.pending }) : t('t.chResponses'))}
            </button>
            ${TMenu.html('lvch-' + c.id, [
              { label: t('t.edit'), action: `levelEditChallenge('${c.id}')`, icon: 'pencil' },
              { label: t('t.chAssign'), action: `TC.openAssign('${c.id}')`, icon: 'people' },
              { label: c.published ? t('t.chUnpublish') : t('t.chPublish'),
                action: `TC.togglePublish('${c.id}', ${c.published ? 'false' : 'true'})`,
                icon: c.published ? 'lock' : 'unlock' },
              { label: t('t.moveUp'), action: `TC.move('${c.id}','up')`, icon: 'up', disabled: n === 0 },
              { label: t('t.moveDown'), action: `TC.move('${c.id}','down')`, icon: 'down', disabled: n === chs.length - 1 },
              { label: t('t.chDelete'), action: `TC.confirmDelete('${c.id}')`, icon: 'trash', danger: true },
            ], t('t.rowActions', { title: c.title }))}
          </div>
        </div>
        <div class="lv-ch-detail" id="chd-${c.id}" ${open ? '' : 'hidden'}>${open ? chDetailBody(c.id) : ''}</div>
      </div>`;
  }).join('')
    : `<p class="lv-empty">${esc(t('t.lvNoChallenges'))}</p>`;

  viewEl.innerHTML = `
    <header class="brief">
      <button type="button" class="st-back" onclick="closeLevel()" aria-label="${esc(t('common.back'))}" title="${esc(t('common.back'))}">${ICON.left(20)}</button>
      <span class="hexa hexa-l" aria-hidden="true">${esc(l.icon || '🧪')}</span>
      <div class="brief-words">
        <span class="st-where">${esc(t('st.levelN', { n: i + 1 }))}</span>
        <h1>${escChem(l.title)}</h1>
        ${l.description ? `<p>${escChem(l.description)}</p>` : ''}
        <div class="lr-state">${gateChip(l)}
          ${ov ? `<span class="lv-class">${ICON.people(15)} ${esc(t('t.lvStudents', { n: ov.students }))}</span>` : ''}</div>
      </div>
      <div class="brief-acts">
        <button class="tbtn" onclick="editLesson('${l.id}','basics')">${ICON.pencil(16)} ${esc(t('t.lvEditLevel'))}</button>
        <button class="tbtn ghost" onclick="startPlay('${l.id}')">${ICON.play(16)} ${esc(t('t.previewPlay'))}</button>
        ${levelMenu(l, i)}
      </div>
    </header>

    <ol class="path">${levelParts(l).map(stop).join('')}</ol>

    <section class="t-card lv-board">
      <span class="hexa">${ICON.people(22)}</span>
      <div><h2>${esc(t('t.lvBoardTitle'))}</h2><p>${esc(t('t.lvBoardDesc'))}</p></div>
      ${ov ? `<div class="lv-stats"><span><b>${ov.posts}</b> ${esc(t('t.lvPosts'))}</span>
        <span><b>${ov.studentPosts}</b> ${esc(t('t.lvFromStudents'))}</span></div>` : ''}
      <button class="tbtn" onclick="openBoard('${l.id}')">${esc(t('t.lvOpenBoard'))}</button>
    </section>

    <section class="t-card lv-chs" id="lvChs">
      <div class="t-head">
        <h2>${ICON.puzzle(20)} ${esc(t('t.lvChallenges'))}</h2>
        <button class="tbtn sm" onclick="levelNewChallenge()">${ICON.plus(14)} ${esc(t('t.chNewShort'))}</button>
      </div>
      ${chRows}
      <details class="t-fold lv-cats" ${catsFoldOpen ? 'open' : ''} ontoggle="catsFoldOpen = this.open">
        <summary>${ICON.lines(15)} ${esc(t('t.lvCatsFold'))}</summary>
        <div class="t-card" id="catCard"></div>
      </details>
    </section>`;
  TChallenges.mountCategories();
}

/* ---- the level's challenges ----
   Everything the old Challenges menu item did now happens here, in the level
   the challenge belongs to. "View" opens a read-only list of a challenge's
   questions with their answer keys — published challenges included, without
   going through the editor. */

function chDetailBody(id) {
  const d = chDetailOpen[id];
  if (d === 'loading') return `<p class="lv-empty">${esc(t('common.loading'))}</p>`;
  if (!d || d === 'error') return `<p class="lv-empty">${esc(t('t.chdError'))}</p>`;
  return TChallenges.detailHtml(d);
}
async function toggleChDetail(id) {
  if (chDetailOpen[id]) { delete chDetailOpen[id]; return renderLevel(); }
  chDetailOpen[id] = 'loading';
  renderLevel();
  try { chDetailOpen[id] = await TChallenges.fetchFull(id); }
  catch { chDetailOpen[id] = 'error'; }
  if (chDetailOpen[id] && levelId && !levelSub) renderLevel();
}
function levelNewChallenge() {
  levelSub = 'challenge';
  TC.newChallenge(levelId);
  window.scrollTo({ top: 0 });
}
function levelEditChallenge(id) {
  levelSub = 'challenge';
  chDetailOpen = {};          // it may be about to change
  TC.edit(id);
  window.scrollTo({ top: 0 });
}

function openLevelMarking(mode) {
  levelSub = mode === 'pre' ? 'mark-pre' : 'mark-post';
  render();
  window.scrollTo({ top: 0 });
}

/* One test's written answers, grouped BY QUESTION: each question once at the
   top, every student's answer to it underneath. It used to be one card per
   student, each repeating every question in full, so a class set of one
   paragraph question filled screen after screen with the same words.

   A student's attempt is finalised as a whole (the server adds the written
   marks to the auto-marked part and works out pass/fail), so "Save marks"
   saves only the students whose every answer has a score. Boxes start empty
   rather than at 0 — an untouched box used to save as a real 0. Exceptions:
   a blank answer starts at 0, and Kru CJ's suggestion, if there is one,
   pre-fills its box as before. */
function markingQuestions(rows) {
  const qs = [];
  const byId = {};
  rows.forEach((s) => s.written.forEach((w) => {
    let q = byId[w.questionId];
    if (!q) {
      q = byId[w.questionId] = { qid: w.questionId, question: w.question, points: w.points, guide: w.guide, answers: [] };
      qs.push(q);
    }
    q.answers.push({ s, w });
  }));
  return qs;
}

function renderLevelMarking(l, mode) {
  const rows = pendingFor(l.id, mode);
  const testName = mode === 'pre' ? t('t.lvPre') : t('t.lvPost');
  const qs = markingQuestions(rows);
  const blocks = qs.map((q, qi) => `
    <section class="t-card mq">
      <div class="mq-head">
        <span class="grade-q-n">${qi + 1}</span>
        <div class="mq-qtext">${escChem(q.question)}</div>
        <span class="grade-qpts">${esc(t('t.outOf', { n: q.points }))}</span>
      </div>
      ${q.guide ? `<div class="grade-guide">${ICON.question(13)} ${esc(q.guide)}</div>` : ''}
      <div class="mq-ai">
        <button class="tbtn ghost sm" onclick="analyzeTestQuestion('${l.id}','${mode}','${esc(q.qid)}')">
          ${ICON.chat(14)} ${esc(t('t.anButton'))}</button>
        <span class="lg-muted">${esc(t('t.anTestHint', { n: q.answers.length }))}</span>
      </div>
      <div class="mq-answers">
        ${q.answers.map(({ s, w }) => {
          const start = w.ai ? w.ai.score : (w.answer ? '' : 0);
          return `
          <div class="mq-ans">
            <div class="mq-who"><span class="av">${avatarHtml(s.userAvatar, 28)}</span><b>${esc(s.userName)}</b></div>
            <div class="mq-text">${w.answer ? escChem(w.answer) : `<span class="grade-blank">${esc(t('t.gradeNoAnswer'))}</span>`}
              ${w.ai ? `<div class="grade-ai">${ICON.chat(13)} ${esc(t('t.aiSuggests', { s: w.ai.score, m: w.ai.outOf }))}
                ${w.ai.feedback ? `<span>${esc(w.ai.feedback)}</span>` : ''}</div>
                ${(w.ai.criteria || []).length ? `<ul class="ai-crit">${w.ai.criteria.map((c) => `
                  <li class="${c.met ? 'met' : 'unmet'}">${c.met ? ICON.check(13) : ICON.close(13)}<span>${esc(c.name)}</span></li>`).join('')}</ul>` : ''}` : ''}</div>
            <label class="mq-score">
              <span class="sr-only">${esc(t('t.mqScoreFor', { name: s.userName }))}</span>
              <input type="number" class="mq-input" min="0" max="${w.points}" step="1" placeholder="–"
                     data-sid="${esc(s.id)}" data-qid="${esc(w.questionId)}" data-max="${w.points}"
                     data-init="${start}" value="${start}" oninput="markingCount()">
              <span class="grade-outof">/ ${w.points}</span>
            </label>
          </div>`;
        }).join('')}
      </div>
    </section>`).join('');

  viewEl.innerHTML = `
    <nav class="lv-crumbs" aria-label="${esc(t('t.lvCrumbs'))}">
      <button type="button" onclick="closeLevel()">${esc(t('th.levels'))}</button>
      <span aria-hidden="true">/</span>
      <button type="button" onclick="backToLevel()">${escChem(l.title)}</button>
      <span aria-hidden="true">/</span>
      <span>${esc(testName)}</span>
    </nav>
    <div class="t-head">
      <div>
        <h1>${esc(t('t.lvMarkTitle', { test: testName }))}</h1>
        <div class="sub">${esc(rows.length === 1 ? t('t.mqSub1') : rows.length ? t('t.mqSub', { n: rows.length }) : t('t.markSubEmpty'))}</div>
      </div>
      <div class="row" style="gap:8px">
        <button class="tbtn ghost" onclick="backToLevel()">${t('common.back')}</button>
        <button class="tbtn ghost" onclick="reloadLevelMarking()">${esc(t('t.refresh'))}</button>
      </div>
    </div>
    ${rows.length ? blocks + `
      <div class="mq-foot">
        <span id="mqCount"></span>
        <button class="tbtn" id="mqSave" onclick="saveLevelMarks()">${esc(t('t.mqSave'))}</button>
      </div>` : `<div class="t-card empty">${esc(t('t.lvAllMarked'))}</div>`}`;
  markingCount();
}

/** Each submission's score boxes; a student is ready when none is empty. */
function markingStudents() {
  const by = {};
  document.querySelectorAll('.mq-input').forEach((inp) => {
    (by[inp.dataset.sid] = by[inp.dataset.sid] || []).push(inp);
  });
  return Object.entries(by).map(([sid, inputs]) => ({
    sid, inputs, ready: inputs.every((i) => i.value.trim() !== ''),
  }));
}
function markingCount() {
  const st = markingStudents();
  const ready = st.filter((x) => x.ready).length;
  const el = document.getElementById('mqCount');
  if (el) el.textContent = t('t.mqReady', { r: ready, n: st.length });
  const btn = document.getElementById('mqSave');
  if (btn) btn.disabled = !ready;
}
function markingChanged() {
  if (!levelSub || !levelSub.startsWith('mark-')) return false;
  return [...document.querySelectorAll('.mq-input')].some((i) => i.value !== i.dataset.init);
}

async function saveLevelMarks() {
  const st = markingStudents();
  const ready = st.filter((x) => x.ready);
  if (!ready.length) return;
  const btn = document.getElementById('mqSave');
  if (btn) { btn.disabled = true; btn.textContent = t('t.gradeSaving'); }
  let saved = 0;
  const failed = [];
  for (const x of ready) {
    const scores = {};
    x.inputs.forEach((inp) => {
      const max = Number(inp.dataset.max) || 0;
      let v = parseInt(inp.value, 10);
      if (!Number.isFinite(v) || v < 0) v = 0; if (v > max) v = max;
      scores[inp.dataset.qid] = v;
    });
    try { await API.post(`/api/teacher/submissions/${x.sid}/grade`, { scores }); saved += 1; }
    catch (e) { failed.push(e.message); }
  }
  const left = st.length - saved;
  if (failed.length) toast(failed[0], 'bad');
  toast(left ? t('t.mqSavedSome', { n: saved, left }) : t('t.mqSavedAll', { n: saved }), saved ? 'good' : 'bad');
  /* Re-render with what is still waiting; typed-but-unsaved boxes of students
     who were not complete are kept, so a partial pass is not thrown away. */
  const keep = {};
  st.filter((x) => !x.ready).forEach((x) => x.inputs.forEach((i) => { if (i.value.trim() !== '') keep[x.sid + '|' + i.dataset.qid] = i.value; }));
  try { await reload(); } catch { /* render what we have */ }
  render();
  document.querySelectorAll('.mq-input').forEach((i) => {
    const k = keep[i.dataset.sid + '|' + i.dataset.qid];
    if (k != null) i.value = k;
  });
  markingCount();
  loadLevelOverview(levelId);
}

/* "Analyze with Kru CJ" on one question: the teacher sees the question and
   its answer guide, can change the criteria and add an instruction, then Kru
   CJ reads every student's answer to it — one request per student, so a long
   class set never hits the host's time limit and the teacher sees progress.
   Suggestions pre-fill only EMPTY score boxes; anything typed stays. */
function analyzeTestQuestion(lessonId, mode, qid) {
  const rows = pendingFor(lessonId, mode).filter((s) => s.written.some((w) => w.questionId === qid));
  const w0 = rows.length ? rows[0].written.find((w) => w.questionId === qid) : null;
  if (!w0) return;
  TAnalyze.open({
    intro: t('t.anTestIntro', { n: rows.length }),
    items: [{ id: qid, question: w0.question, expected: w0.guide || '', note: '' }],
    needExpected: true,
    run: async (overrides, progress) => {
      const o = overrides[qid];
      const typed = typedMarks();
      let done = 0;
      for (const s of rows) {
        progress(t('t.aiMarking', { n: done + 1, total: rows.length, name: s.userName }));
        await API.post(`/api/teacher/submissions/${s.id}/ai-mark`, { questionId: qid, expected: o.expected, note: o.note, lang: getLang() });
        done += 1;
      }
      try { await reload(); } catch { /* repaint what we have */ }
      render();
      restoreTypedMarks(typed);
      toast(t('t.anDone', { n: done }), 'good');
    },
  });
}
/** Score boxes the teacher has typed in (keyed submission|question), to survive a repaint. */
function typedMarks() {
  const out = {};
  document.querySelectorAll('.mq-input').forEach((i) => {
    if (i.value.trim() !== '' && i.value !== i.dataset.init) out[i.dataset.sid + '|' + i.dataset.qid] = i.value;
  });
  return out;
}
function restoreTypedMarks(map) {
  document.querySelectorAll('.mq-input').forEach((i) => {
    const k = map[i.dataset.sid + '|' + i.dataset.qid];
    if (k != null) i.value = k;
  });
  markingCount();
}

async function reloadLevelMarking() {
  try { await reload(); render(); }
  catch (e) { toast(e.message, 'bad'); }
}

/** A challenge's Responses screen, opened from the level page; Back returns here. */
function openLevelChallenge(id) {
  levelSub = 'challenge';
  TC.openResponses(id);
  window.scrollTo({ top: 0 });
}

/** The storyboard questions' answers live in Student Logs, by question. */
function openStoryAnswers() {
  view = 'logs'; boardLessonId = null; levelId = null; levelSub = null;
  syncHash();
  TLogs.reset();
  TLogs.openTab(viewEl, 'story');
}

/* ============================ GRADEBOOK ============================ */
/* Two numbers per student, because they answer two questions:

   Total  "how is this student doing so far?" — earned / possible over the
          cells that HAVE a score. An empty cell is "not marked yet", not 0.
          (It used to add raw scores across columns with different maximums.)

   Grade  "what goes on the report?" — the term grade, cut automatically from
          the final percent (src/gradeScale.js explains the rules): every
          column counts and an empty cell is 0, because at the end of term
          work not handed in is work not done. If any column has a weight,
          the final percent is the weighted one. Below the attendance minimum
          the grade is มส (not eligible for the final exam).

   The Total cell says how many cells are empty, so a teacher sees why the
   grade is lower than the total before it surprises a student. */
const gbSettings = () => GRADEBOOK.settings || { scale: [], attendanceRule: false, minAttendance: 80 };
const gbWeighted = () => (GRADEBOOK.columns || []).some((c) => c.weight != null);
const gbHasScore = (v) => v != null && v !== '';
const r2 = (n) => Math.round(n * 100) / 100;

/** The running total over marked cells: { earned, possible, pct } or null. */
function gbSoFar(grades) {
  let earned = 0, possible = 0;
  (GRADEBOOK.columns || []).forEach((c) => {
    const v = grades[c.id];
    if (!gbHasScore(v)) return;
    earned += Number(v) || 0;
    possible += Number(c.max) || 0;
  });
  return possible ? { earned, possible, pct: (earned / possible) * 100 } : null;
}

/** The final percent for the grade: { pct, empty } — empty cells count as 0. */
function gbFinal(grades) {
  const cols = GRADEBOOK.columns || [];
  if (!cols.length) return null;
  const weighted = gbWeighted();
  let num = 0, den = 0, empty = 0;
  cols.forEach((c) => {
    if (weighted && c.weight == null) return;     // with weights, an unweighted column is information only
    const v = gbHasScore(grades[c.id]) ? Number(grades[c.id]) || 0 : 0;
    if (!gbHasScore(grades[c.id])) empty++;
    if (weighted) { num += (v / (Number(c.max) || 1)) * c.weight; den += c.weight; }
    else { num += v; den += Number(c.max) || 0; }
  });
  return den ? { pct: Math.min(100, (num / den) * 100), empty } : null;
}

/** { grade, ms, why } for one student. */
function gbGradeOf(row) {
  const st = gbSettings();
  const fin = gbFinal(row.grades);
  const att = (GRADEBOOK.attendance || {})[row.id];
  if (st.attendanceRule && att && att.rate != null && att.rate < st.minAttendance) {
    return { grade: 'มส', ms: true, pct: fin ? fin.pct : null, why: t('t.gbMsWhy', { rate: att.rate, min: st.minAttendance }) };
  }
  if (!fin) return null;
  const pct = Math.round(fin.pct * 100) / 100;
  const band = (st.scale || []).find((b) => pct >= b.min) || (st.scale || [])[st.scale.length - 1];
  return band ? { grade: band.grade, ms: false, pct } : null;
}

function gbTotalHtml(row) {
  const so = gbSoFar(row.grades);
  const fin = gbFinal(row.grades);
  if (!so && !fin) return '—';
  const sofar = so ? `<b>${r2(so.earned)}</b> / ${r2(so.possible)}` : '';
  const empty = fin && fin.empty ? ` <span class="gb-empty" title="${esc(t('t.gbEmptyTitle', { n: fin.empty }))}">${esc(t('t.gbEmptyN', { n: fin.empty }))}</span>` : '';
  return `${sofar} <span class="gb-pct" title="${esc(t('t.gbFinalTitle'))}">${fin ? r2(fin.pct) + '%' : ''}</span>${empty}`;
}

function gbGradeCls(g) {
  if (!g) return '';
  if (g.ms) return 'ms';
  const top = (gbSettings().scale || [])[0];
  const low = (gbSettings().scale || []).slice(-1)[0];
  if (top && g.grade === top.grade) return 'top';
  if (low && g.grade === low.grade) return 'fail';
  return '';
}
function gbGradeHtml(row) {
  const g = gbGradeOf(row);
  if (!g) return '—';
  return `<span class="gb-grade ${gbGradeCls(g)}" title="${esc(g.why || '')}">${esc(g.grade)}</span>`;
}

/** How many students got each grade, and the class average. */
function gbDistHtml() {
  const rows = GRADEBOOK.rows || [];
  const st = gbSettings();
  if (!rows.length || !(GRADEBOOK.columns || []).length) return '';
  const counts = {};
  let sum = 0, n = 0;
  rows.forEach((r) => {
    const g = gbGradeOf(r);
    if (!g) return;
    counts[g.grade] = (counts[g.grade] || 0) + 1;
    if (g.pct != null) { sum += g.pct; n++; }
  });
  const order = [...(st.scale || []).map((b) => b.grade), 'มส'];
  const chips = order.filter((g) => counts[g]).map((g) =>
    `<span class="gb-dist-chip ${g === 'มส' ? 'ms' : g === (st.scale[0] || {}).grade ? 'top' : ''}"><b>${esc(g)}</b> × ${counts[g]}</span>`).join('');
  return `<div class="gb-dist" id="gbDist">
      <span class="sub">${esc(t('t.gbDist'))}</span> ${chips}
      ${n ? `<span class="sub" style="margin-left:auto">${esc(t('t.gbAvg', { pct: r2(sum / n) }))}</span>` : ''}
    </div>`;
}

function gbColHead(c) {
  const w = c.weight != null ? ` <span class="gb-weight" title="${esc(t('t.gbWeightTitle'))}">${r2(c.weight)}%</span>` : '';
  return `<th class="gb-col"><button class="gb-col-edit" onclick="editGbColumn('${c.id}')" title="${esc(t('t.gbEditCol'))}">${esc(c.name)} <span class="gb-max">/${c.max}</span>${w} ${ICON.pencil(13)}</button></th>`;
}

async function renderGradebook() {
  viewEl.innerHTML = `<div class="t-head"><div><h1>${t('t.gradebookTitle')}</h1><div class="sub">${t('t.gradebookSub')}</div></div></div>
    <div class="t-card"><p class="center" style="color:var(--t-soft)">${t('common.loading')}</p></div>`;
  try { GRADEBOOK = await API.get('/api/teacher/gradebook'); paintGradebook(); }
  catch (e) { toast(e.message, 'bad'); }
}

function paintGradebook() {
  const cols = GRADEBOOK.columns || [];
  const rows = GRADEBOOK.rows || [];
  const st = gbSettings();
  const att = GRADEBOOK.attendance || {};
  const hasAtt = Object.keys(att).length > 0;
  const head = `
    <tr>
      <th class="gb-sticky gb-corner">${t('t.gbStudent')}</th>
      ${cols.map(gbColHead).join('')}
      <th class="gb-total-h">${t('t.gbTotal')}</th>
      ${hasAtt ? `<th class="gb-total-h" title="${esc(t('ta.rateHint'))}">${t('ta.rate')}</th>` : ''}
      <th class="gb-total-h gb-grade-h">${t('t.gbGrade')}</th>
    </tr>`;
  const body = rows.length ? rows.map((r) => {
    const cells = cols.map((c) => {
      const v = r.grades[c.id];
      return `<td><input class="gb-cell" type="number" min="0" max="${c.max}" step="any" value="${v == null ? '' : v}"
        data-sid="${r.id}" data-cid="${c.id}" aria-label="${esc(r.name + ' · ' + c.name)}" onchange="saveScore('${r.id}','${c.id}',this)"></td>`;
    }).join('');
    const a = att[r.id];
    const low = a && a.rate != null && a.rate < st.minAttendance;
    return `<tr>
      <td class="gb-sticky"><span class="gb-name"><span class="av">${avatarHtml(r.avatar, 24)}</span> ${esc(r.name)}</span></td>
      ${cells}
      <td class="gb-total" data-sid="${r.id}">${gbTotalHtml(r)}</td>
      ${hasAtt ? `<td class="gb-total gb-att${low ? ' low' : ''}">${a && a.rate != null ? a.rate + '%' : '—'}</td>` : ''}
      <td class="gb-total gb-grade-cell" data-gsid="${r.id}">${gbGradeHtml(r)}</td>
    </tr>`;
  }).join('') : `<tr><td class="gb-sticky">—</td><td colspan="${cols.length + 3}" class="empty">${t('t.gbNoStudents')}</td></tr>`;

  const scaleLine = (st.scale || []).map((b) => `${esc(b.grade)} ≥ ${b.min}%`).join(' · ');
  viewEl.innerHTML = `
    <div class="t-head">
      <div><h1>${t('t.gradebookTitle')}</h1><div class="sub">${t('t.gradebookSub')}</div></div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <button class="tbtn ghost" onclick="openGradingSettings()">${ICON.star(16)} ${t('t.gbGrading')}</button>
        <button class="tbtn ghost" onclick="exportGbCsv()" ${rows.length && cols.length ? '' : 'disabled'}>${ICON.table(16)} ${t('tl.csv')}</button>
        <button class="tbtn ghost" onclick="importGbScores()">${t('t.gbImport')}</button>
        <button class="tbtn" onclick="addGbColumn()">${t('t.gbAddColumn')}</button>
      </div>
    </div>
    <div class="t-card">
      ${cols.length === 0 ? `<div class="sub" style="color:var(--t-soft);margin-bottom:10px">${t('t.gbNoColumns')}</div>` : ''}
      <div class="gb-rules">
        <span>${ICON.star(14)} ${esc(t('t.gbAuto'))}</span>
        <span class="gb-scale">${scaleLine}</span>
        <span>${esc(t(gbWeighted() ? 't.gbModeWeighted' : 't.gbModeRaw'))}</span>
        ${st.attendanceRule ? `<span>${esc(t('t.gbMsRule', { min: st.minAttendance }))}</span>` : ''}
        <button class="tbtn ghost sm" onclick="openGradingSettings()">${t('t.gbChange')}</button>
      </div>
      ${gbDistHtml()}
      <div class="gb-wrap">
        <table class="gb-table"><thead>${head}</thead><tbody>${body}</tbody></table>
      </div>
    </div>`;
}

function recomputeGbTotal(sid) {
  const row = (GRADEBOOK.rows || []).find((x) => x.id === sid);
  if (!row) return;
  const el = document.querySelector(`.gb-total[data-sid="${sid}"]`);
  if (el) el.innerHTML = gbTotalHtml(row);
  const g = document.querySelector(`.gb-grade-cell[data-gsid="${sid}"]`);
  if (g) g.innerHTML = gbGradeHtml(row);
  const dist = document.getElementById('gbDist');
  if (dist) dist.outerHTML = gbDistHtml();
}

async function saveScore(studentId, columnId, input) {
  const raw = input.value.trim();
  try {
    const r = await API.post('/api/teacher/gradebook/score', { studentId, columnId, score: raw === '' ? '' : Number(raw) });
    input.value = r.score == null ? '' : r.score;
    const row = GRADEBOOK.rows.find((x) => x.id === studentId);
    if (row) { if (r.score == null) delete row.grades[columnId]; else row.grades[columnId] = r.score; }
    recomputeGbTotal(studentId);
  } catch (e) { toast(e.message, 'bad'); }
}

/* ---- grading settings: the cut-offs and the attendance rule ---- */
const THAI_SCALE = [['4', 80], ['3.5', 75], ['3', 70], ['2.5', 65], ['2', 60], ['1.5', 55], ['1', 50], ['0', 0]];
function gradingRowsHtml(scale) {
  return scale.map((b, i) => `
    <div class="gs-row">
      <input class="t-input gs-grade" value="${esc(b.grade)}" maxlength="6" aria-label="${esc(t('t.gbGradeLabel'))}">
      <span class="sub">${esc(t('t.gbFrom'))}</span>
      <input class="t-input gs-min" type="number" min="0" max="100" step="0.5" value="${b.min}" ${i === scale.length - 1 ? 'disabled' : ''}
        aria-label="${esc(t('t.gbMinLabel'))}"><span class="sub">%</span>
      <button type="button" class="iconbtn" onclick="dropGradingRow(${i})" ${scale.length <= 2 ? 'disabled' : ''}
        aria-label="${esc(t('t.gbRemoveBand'))}" title="${esc(t('t.gbRemoveBand'))}">${ICON.close(13)}</button>
    </div>`).join('');
}
let gsDraft = null;
function readGradingRows() {
  return [...document.querySelectorAll('.gs-row')].map((r) => ({
    grade: r.querySelector('.gs-grade').value.trim(),
    min: Number(r.querySelector('.gs-min').value) || 0,
  }));
}
function openGradingSettings() {
  const st = gbSettings();
  gsDraft = (st.scale || []).map((b) => ({ ...b }));
  openModal(`<h3>${t('t.gbGrading')}</h3>
    <p class="sub" style="color:var(--t-soft);margin-top:-4px">${t('t.gbGradingHint')}</p>
    <div id="gsRows" class="gs-rows">${gradingRowsHtml(gsDraft)}</div>
    <div class="row" style="gap:8px;margin:8px 0 14px">
      <button class="tbtn ghost sm" onclick="addGradingRow()">${ICON.plus(14)} ${t('t.gbAddBand')}</button>
      <button class="tbtn ghost sm" onclick="thaiGradingRows()">${t('t.gbThaiScale')}</button>
    </div>
    <label class="t-label" style="display:flex;gap:8px;align-items:center">
      <input type="checkbox" id="gsRule" ${st.attendanceRule ? 'checked' : ''}> ${t('t.gbRuleLabel')}</label>
    <div class="row" style="gap:8px;align-items:center;margin-top:6px">
      <span class="sub">${t('t.gbMinAtt')}</span>
      <input class="t-input" type="number" id="gsMinAtt" min="0" max="100" value="${st.minAttendance}" style="max-width:100px"> %
    </div>
    <p class="sub" style="color:var(--t-soft)">${t('t.gbWeightHint')}</p>
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="saveGradingSettings()">${t('common.save')}</button></div>`);
}
function repaintGradingRows() { document.getElementById('gsRows').innerHTML = gradingRowsHtml(gsDraft); }
function addGradingRow() {
  gsDraft = readGradingRows();
  const last = gsDraft[gsDraft.length - 2] || { min: 50 };
  gsDraft.splice(gsDraft.length - 1, 0, { grade: '', min: Math.max(1, last.min - 5) });
  repaintGradingRows();
}
function dropGradingRow(i) { gsDraft = readGradingRows(); gsDraft.splice(i, 1); repaintGradingRows(); }
function thaiGradingRows() { gsDraft = THAI_SCALE.map(([grade, min]) => ({ grade, min })); repaintGradingRows(); }
async function saveGradingSettings() {
  const scale = readGradingRows();
  if (scale.some((b) => !b.grade)) { toast(t('t.gbBandEmpty'), 'bad'); return; }
  try {
    const r = await API.post('/api/teacher/gradebook/settings', {
      scale,
      attendanceRule: document.getElementById('gsRule').checked,
      minAttendance: Number(document.getElementById('gsMinAtt').value),
    });
    GRADEBOOK.settings = r.settings;
    closeModal();
    paintGradebook();
    toast(t('t.gbSaved'), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}

/* ---- columns ---- */
/** A column as the server takes it back: keep every field, weight included. */
const gbColOut = (c) => ({ id: c.id, name: c.name, max: c.max, weight: c.weight == null ? '' : c.weight });
function gbColFields(c) {
  return `
    <label class="t-label">${t('t.gbColName')}</label>
    <input id="gc-name" class="t-input" ${c ? `value="${esc(c.name)}"` : `placeholder="${esc(t('t.gbColNamePh'))}"`} maxlength="60">
    <div class="row" style="gap:14px;flex-wrap:wrap">
      <div><label class="t-label">${t('t.gbColMax')}</label>
        <input id="gc-max" class="t-input" type="number" min="1" value="${c ? c.max : 100}" style="max-width:140px"></div>
      <div><label class="t-label">${t('t.gbColWeight')}</label>
        <input id="gc-weight" class="t-input" type="number" min="0" max="1000" step="any" value="${c && c.weight != null ? c.weight : ''}"
          placeholder="${esc(t('t.gbColWeightPh'))}" style="max-width:160px"></div>
    </div>
    <p class="sub" style="color:var(--t-soft)">${t('t.gbColWeightHint')}</p>`;
}
function readGbColFields() {
  const w = document.getElementById('gc-weight').value.trim();
  return {
    name: document.getElementById('gc-name').value.trim(),
    max: parseInt(document.getElementById('gc-max').value, 10) || 100,
    weight: w === '' ? '' : Number(w),
  };
}
function addGbColumn() {
  openModal(`<h3>${t('t.gbAddColumn')}</h3>
    ${gbColFields(null)}
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="doAddGbColumn()">${t('common.save')}</button></div>`);
  setTimeout(() => { const el = document.getElementById('gc-name'); if (el) el.focus(); }, 40);
}
async function doAddGbColumn() {
  const f = readGbColFields();
  if (!f.name) { toast(t('t.gbColName'), 'bad'); return; }
  await saveGbColumns([...GRADEBOOK.columns.map(gbColOut), f]);
  closeModal();
}

function editGbColumn(id) {
  const c = GRADEBOOK.columns.find((x) => x.id === id);
  if (!c) return;
  openModal(`<h3>${t('t.gbEditCol')}</h3>
    ${gbColFields(c)}
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn danger" onclick="deleteGbColumn('${id}')">${t('t.gbDeleteCol')}</button>
      <span style="flex:1"></span>
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="doEditGbColumn('${id}')">${t('common.save')}</button></div>`);
}
async function doEditGbColumn(id) {
  const f = readGbColFields();
  await saveGbColumns(GRADEBOOK.columns.map((c) => (c.id === id ? { id: c.id, ...f, name: f.name || c.name } : gbColOut(c))));
  closeModal();
}
function deleteGbColumn(id) {
  const c = GRADEBOOK.columns.find((x) => x.id === id);
  if (!c) return;
  const n = (GRADEBOOK.rows || []).filter((r) => r.grades[id] != null && r.grades[id] !== '').length;
  openModal(`<h3>${esc(t('t.gbDeleteColQ'))}</h3>
    <p>${esc(t('t.gbDeleteColMsg', { name: c.name, n }))}</p>
    <div class="editor-actions" style="border:none;padding:0">
      <button class="tbtn ghost" onclick="editGbColumn('${id}')">${t('common.cancel')}</button>
      <button class="tbtn danger" onclick="doDeleteGbColumn('${id}')">${t('t.gbDeleteCol')}</button></div>`);
}
async function doDeleteGbColumn(id) {
  await saveGbColumns(GRADEBOOK.columns.filter((c) => c.id !== id).map(gbColOut));
  closeModal();
}
async function saveGbColumns(columns) {
  try {
    await API.post('/api/teacher/gradebook/columns', { columns });
    GRADEBOOK = await API.get('/api/teacher/gradebook');
    paintGradebook();
    toast(t('t.gbSaved'), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}

/** The whole book as a spreadsheet: scores, total, attendance, grade. */
function exportGbCsv() {
  const cols = GRADEBOOK.columns || [];
  const att = GRADEBOOK.attendance || {};
  const cell = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [[t('t.gbStudent'), ...cols.map((c) => `${c.name} (/${c.max}${c.weight != null ? ', ' + c.weight + '%' : ''})`),
    t('t.gbFinalPct'), t('ta.rate'), t('t.gbGrade')]];
  (GRADEBOOK.rows || []).forEach((r) => {
    const fin = gbFinal(r.grades);
    const g = gbGradeOf(r);
    const a = att[r.id];
    lines.push([r.name, ...cols.map((c) => (gbHasScore(r.grades[c.id]) ? r.grades[c.id] : '')),
      fin ? r2(fin.pct) : '', a && a.rate != null ? a.rate : '', g ? g.grade : '']);
  });
  const blob = new Blob(['﻿' + lines.map((l) => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gradebook-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function importGbScores() {
  const lessonOpts = LESSONS.map((l, i) => `<option value="${l.id}">${i + 1}. ${esc(l.title)}</option>`).join('');
  const chOpts = CHALLENGES.map((c) => `<option value="${c.id}">${esc((c.icon || '🧩') + ' ' + c.title)}</option>`).join('');
  openModal(`<h3>${t('t.gbImportTitle')}</h3>
    <p class="sub" style="color:var(--t-soft);margin-top:-4px">${t('t.gbImportHint')}</p>
    <label class="t-label">${t('t.gbImportSource')}</label>
    <select id="gi-source" class="t-select" onchange="syncGbImportUI()">
      <option value="post">${t('t.gbImportPost')}</option>
      <option value="pre">${t('t.gbImportPre')}</option>
      ${CHALLENGES.length ? `<option value="challenge">${t('t.gbImportChallenge')}</option>` : ''}
    </select>
    <div id="gi-lesson-row">
      <label class="t-label">${t('t.gbImportPick')}</label>
      <select id="gi-lesson" class="t-select">${lessonOpts}</select>
    </div>
    <div id="gi-challenge-row" style="display:none">
      <label class="t-label">${t('t.gbImportChallengePick')}</label>
      <select id="gi-challenge" class="t-select">${chOpts}</select>
    </div>
    <div class="editor-actions" style="border:none;padding-top:14px">
      <button class="tbtn ghost" onclick="closeModal()">${t('common.cancel')}</button>
      <button class="tbtn" onclick="doImportGbScores()">${t('t.gbImport')}</button></div>`);
}
/** Show the level picker or the challenge picker, depending on the source. */
function syncGbImportUI() {
  const isChallenge = document.getElementById('gi-source').value === 'challenge';
  document.getElementById('gi-lesson-row').style.display = isChallenge ? 'none' : '';
  document.getElementById('gi-challenge-row').style.display = isChallenge ? '' : 'none';
}

async function doImportGbScores() {
  const source = document.getElementById('gi-source').value;
  const body = source === 'challenge'
    ? { challengeId: document.getElementById('gi-challenge').value }
    : { lessonId: document.getElementById('gi-lesson').value, source };
  try {
    // The import replies with columns and rows only; keep the grading
    // settings and attendance that are already loaded.
    const r = await API.post('/api/teacher/gradebook/import', body);
    GRADEBOOK = { ...GRADEBOOK, ...r };
    closeModal();
    paintGradebook();
    toast(r.updated ? t('t.gbImportUpdated') : t('t.gbImported'), 'good');
  } catch (e) { toast(e.message, 'bad'); }
}

/* ============================ MODAL ============================ */
/** `cls` widens the box for panes that need it ('wide'); omit it for the rest. */
function openModal(html, cls) {
  document.getElementById('modalHost').innerHTML = `<div class="modal-bg" onclick="if(event.target===this)closeModal()"><div class="modal${cls ? ' ' + cls : ''}">${html}</div></div>`;
}
function closeModal() { document.getElementById('modalHost').innerHTML = ''; }
