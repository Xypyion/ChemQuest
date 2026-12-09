/* Shared front-end helpers: session, fetch wrapper, guards, toasts, confetti. */

const API = {
  token() { return localStorage.getItem('cq_token'); },
  user() {
    try { return JSON.parse(localStorage.getItem('cq_user')); } catch { return null; }
  },
  setSession(token, user) {
    localStorage.setItem('cq_token', token);
    localStorage.setItem('cq_user', JSON.stringify(user));
  },
  updateUser(user) { localStorage.setItem('cq_user', JSON.stringify(user)); },
  clear() { localStorage.removeItem('cq_token'); localStorage.removeItem('cq_user'); },

  /* "Sign in as a student" (teacher console). The teacher's own session is
     parked under cq_teacher_* while the student's sits in the normal slots,
     so every student page works unchanged. Leaving puts the teacher back. */
  viewingAs() { return !!localStorage.getItem('cq_teacher_token') && (API.user() || {}).role === 'student'; },
  startViewAs(token, user) {
    localStorage.setItem('cq_teacher_token', API.token());
    localStorage.setItem('cq_teacher_user', localStorage.getItem('cq_user'));
    API.setSession(token, user);
  },
  endViewAs() {
    const token = localStorage.getItem('cq_teacher_token');
    const user = localStorage.getItem('cq_teacher_user');
    localStorage.removeItem('cq_teacher_token');
    localStorage.removeItem('cq_teacher_user');
    if (!token) { API.clear(); return false; }
    localStorage.setItem('cq_token', token);
    localStorage.setItem('cq_user', user);
    return true;
  },

  async call(method, path, body) {
    let res;
    try {
      res = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(API.token() ? { Authorization: 'Bearer ' + API.token() } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error('Cannot reach the server. Is it running?');
    }
    // Not every failure comes back as JSON — a host can reject an oversized
    // upload or time the function out before the app is reached, and those
    // reply in plain text or HTML. Fall back to a message that says what
    // actually happened instead of a blank "something went wrong".
    const json = await res.json().catch(() => null);
    if (res.status === 401 && !path.endsWith('/login') && !path.endsWith('/signup')) {
      // A borrowed student session expired: go back to the teacher, not the login page.
      const back = API.viewingAs() && API.endViewAs();
      if (!back) API.clear();
      location.href = back ? '/teacher.html' : '/';
      throw new Error((json && json.error) || 'Session expired');
    }
    if (!res.ok) {
      // The reply rides along: some carry more than the message (a list of
      // what is missing from a form, say).
      if (json && json.error) throw Object.assign(new Error(json.error), { status: res.status, data: json });
      if (res.status === 413) throw new Error('That upload is too large. Try smaller images, or fewer of them in one save.');
      if (res.status === 504 || res.status === 408) throw new Error('The server took too long to respond. Your change may not have been saved.');
      if (res.status >= 500) throw new Error(`The server could not complete that (error ${res.status}). Your change was not saved.`);
      throw new Error(`Request failed (${res.status}).`);
    }
    return json || {};
  },
  get(p) { return API.call('GET', p); },
  post(p, b) { return API.call('POST', p, b); },
  put(p, b) { return API.call('PUT', p, b); },
  patch(p, b) { return API.call('PATCH', p, b); },
  del(p) { return API.call('DELETE', p); },
};

/** Redirect to the right place if not logged in / wrong role. Returns the user. */
function guard(role) {
  const user = API.user();
  if (!API.token() || !user) { location.href = '/'; return null; }
  if (role && user.role !== role) {
    location.href = user.role === 'teacher' ? '/teacher.html' : '/dashboard.html';
    return null;
  }
  return user;
}

function logout() {
  // Signed in as a student from the teacher console: "Log out" means "go back".
  if (API.viewingAs()) return backToTeacher();
  API.clear();
  location.href = '/';
}

function backToTeacher() {
  location.href = API.endViewAs() ? '/teacher.html' : '/';
}

/* ---------- "Signed in as a student" bar ---------- */
/* Fixed to the bottom of every student page while a teacher is borrowing a
   student account, so it is never in doubt whose account is in use — and the
   way back is always one click away, on the in-level pages too. */
function mountViewAsBar() {
  if (!API.viewingAs() || document.querySelector('.viewas-bar')) return;
  const user = API.user();
  const bar = document.createElement('div');
  bar.className = 'viewas-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `
    <span class="viewas-who">${avatarHtml(user.avatar, 22)}
      <span>${escapeHtml(t('viewAs.bar', { name: user.name }))}</span></span>
    <button type="button" class="viewas-back" onclick="backToTeacher()">${escapeHtml(t('viewAs.back'))}</button>`;
  document.body.appendChild(bar);
  document.body.classList.add('has-viewas-bar');
}

/* ---------- Toast notifications ---------- */
function toast(message, kind = '') {
  let host = document.querySelector('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    document.body.appendChild(host);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s, transform .3s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(-10px)';
    setTimeout(() => el.remove(), 300);
  }, 2600);
}

/* ---------- Confetti burst ---------- */
function confetti(count = 130) {
  const colors = ['#ff4655', '#2bd8b0', '#f5c451', '#ece8e1', '#4f8dff', '#ff8a5c'];
  const host = document.createElement('div');
  host.className = 'confetti';
  for (let i = 0; i < count; i++) {
    const bit = document.createElement('i');
    bit.style.left = Math.random() * 100 + 'vw';
    bit.style.background = colors[(Math.random() * colors.length) | 0];
    bit.style.animationDuration = 2 + Math.random() * 2 + 's';
    bit.style.animationDelay = Math.random() * 0.6 + 's';
    bit.style.width = bit.style.height = 8 + Math.random() * 8 + 'px';
    if (Math.random() > 0.5) bit.style.borderRadius = '50%';
    host.appendChild(bit);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 4500);
}

/* ---------- Small utilities ---------- */
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Turn any YouTube URL/ID into an embeddable URL, or null if unrecognisable. */
function youtubeEmbed(url) {
  if (!url) return null;
  url = url.trim();
  let id = null;
  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/,
    /(?:youtu\.be\/)([\w-]{11})/,
    /(?:youtube\.com\/embed\/)([\w-]{11})/,
    /(?:youtube\.com\/shorts\/)([\w-]{11})/,
  ];
  for (const re of patterns) { const m = url.match(re); if (m) { id = m[1]; break; } }
  if (!id && /^[\w-]{11}$/.test(url)) id = url;
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

/* ---------- Decorative clouds (call once per page) ---------- */
function addClouds() {
  const host = document.createElement('div');
  host.className = 'clouds';
  host.innerHTML = '<div class="cloud c1"></div><div class="cloud c2"></div><div class="cloud c3"></div>';
  document.body.prepend(host);
}

/* ---------- Daily-quest coin balance in the topbar ---------- */

/** Write a balance into the #navCoins pill, if the page has one. */
function setNavCoins(n) {
  const el = document.getElementById('navCoins');
  if (el) el.textContent = n || 0;
}

/**
 * Fetch the balance and show it. Pages that render from the cached
 * localStorage user must not trust it for a number that changes as the
 * student plays, so this asks the server.
 */
async function refreshNavCoins() {
  if (!document.getElementById('navCoins')) return;
  try {
    const me = await API.get('/api/auth/me');
    API.updateUser(me.user);
    setNavCoins(me.user.coins);
  } catch { /* the pill just stays at 0 — never block a page over it */ }
}

/* ---------- The top bar ---------- *

   Every student page used to hand-write its own topbar, and every one wrote a
   DIFFERENT one: a different set of destinations, in a different order, with a
   different button coloured. The map showed four (no Map), Battle showed three
   (no Certificates), Leaderboard highlighted Certificates in purple for no
   reason. So the buttons genuinely moved, changed colour and changed count on
   every single navigation.

   One renderer, one order, on every page. The page you are on is MARKED, never
   removed — taking it out is what made the row change length. Which page you
   are on comes from <body data-page="…">.

   The destinations are pushed to the right edge (see .nav-links in theme.css).
   That matters: the coins and points pills are different widths on different
   pages, and anchoring the row to the right means that difference can never
   push the destinations sideways.
*/

const NAV_ITEMS = [
  { page: 'map',          href: '/dashboard.html#map', key: 'nav.map',          icon: 'map' },
  { page: 'quests',       href: '/quests.html',      key: 'nav.quests',       icon: 'quests' },
  { page: 'battle',       href: '/battle.html',      key: 'nav.battle',       icon: 'battle' },
  { page: 'lab',          href: '/lab.html',         key: 'nav.lab',          icon: 'flask' },
  { page: 'certificates', href: '/inventory.html',   key: 'nav.certificates', icon: 'certificates' },
  { page: 'leaderboard',  href: '/leaderboard.html', key: 'nav.leaderboard',  icon: 'leaderboard' },
  // In class, on a phone: behind More on the dock, and in the lobby menu on a
  // computer. The top bar has no room for them (bar: false).
  { page: 'live',         href: '/live.html',        key: 'lobby.live',       icon: 'live',    bar: false },
  { page: 'checkin',      href: '/checkin.html',     key: 'lobby.checkin',    icon: 'checkin', bar: false },
];

function mountNav() {
  const host = document.querySelector('.topbar');
  if (!host || host.dataset.mounted) return;
  host.dataset.mounted = '1';

  const here = document.body.dataset.page || '';
  const user = API.user();

  /* Pages that sit INSIDE a level (the level board, the lesson player, the
     challenge player) carry context in the stats slot instead of coins and
     points: which level you are in. The slot is the
     same box either way, so the destinations do not move between the map and
     a level — which is exactly what they used to do, because those three
     pages hand-wrote a topbar of their own with no destinations in it at all. */
  const ctx = document.body.dataset.navContext;
  const stats = ctx === 'level' ? `
      <span class="pill" id="lessonTitlePill">…</span>`
    : ctx === 'challenge' ? `
      <span class="pill" id="chTitlePill">…</span>
      <span class="pill" id="chTimerPill" hidden></span>`
    : `
      <span class="pill coins">${ICON.coin(16)} <b id="navCoins">0</b>
        <span class="pill-unit" data-i18n="nav.coins">${escapeHtml(t('nav.coins'))}</span></span>
      <span class="pill points">${ICON.star(16)} <b id="navPoints">0</b>
        <span class="pill-unit" data-i18n="nav.pts">${escapeHtml(t('nav.pts'))}</span></span>`;

  /* The lesson player and the challenge player are a task you are in the
     middle of (often timed), so on a phone they get a way BACK instead of the
     tab bar: a tab bar there is one stray thumb away from leaving a quiz. The
     page script points the link at the right level once it knows it. */
  const flow = document.body.dataset.navFlow;
  const levelId = new URLSearchParams(location.search).get('id');
  const backHref = flow === 'lesson' && levelId
    ? '/level.html?id=' + encodeURIComponent(levelId) : '/dashboard.html#map';
  const back = flow ? `<a class="nav-back" id="navBack" href="${backHref}"
      aria-label="${escapeHtml(t('nav.back'))}">${ICON.back(20)}</a>` : '';

  const links = NAV_ITEMS.filter((item) => item.bar !== false).map((item) => {
    const on = item.page === here;
    return `<a class="nav-link${on ? ' is-current' : ''}" href="${item.href}"
               ${on ? 'aria-current="page"' : ''}>${ICON[item.icon](19)}<span
               data-i18n="${item.key}">${escapeHtml(t(item.key))}</span></a>`;
  }).join('');

  host.innerHTML = `${back}
    <a class="brand" href="/dashboard.html">${ICON.brand(26)}<span
      class="wordmark">BigBot<b>Chem Arena</b></span></a>

    <div class="nav-stats">${stats}</div>

    <nav class="nav-links" aria-label="${escapeHtml(t('nav.sections'))}">${links}</nav>

    <div class="nav-account">
      <a class="nav-who${here === 'settings' ? ' is-current' : ''}" href="/settings.html"
         ${here === 'settings' ? 'aria-current="page"' : ''}
         title="${escapeHtml(t('nav.settings'))}">
        <span class="nav-av">${user ? avatarHtml(user.avatar, 26) : ''}</span>
        <span class="nav-name" id="navUser">${user ? escapeHtml(user.name) : ''}</span>
      </a>
      <span id="langHost"></span>
      <button class="nav-out" onclick="logout()">${ICON.logout(18)}<span
        data-i18n="nav.logout">${escapeHtml(t('nav.logout'))}</span></button>
    </div>`;

  /* Below the breakpoint the five destinations scroll sideways. Fade the
     trailing edge so it is visible that the row continues, and drop the fade
     once there is nothing left to scroll to — a permanent fade reads as a bug. */
  const strip = host.querySelector('.nav-links');
  const atEnd = () => strip.classList.toggle(
    'is-end', strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 2);
  strip.addEventListener('scroll', atEnd, { passive: true });
  window.addEventListener('resize', atEnd);
  /* Scroll the strip only, and only when it actually overflows: calling
     scrollIntoView() unconditionally scrolls the PAGE and throws the header
     off the first viewport on arrival. */
  const mark = strip.querySelector('.is-current');
  if (mark && strip.scrollWidth > strip.clientWidth + 2) {
    strip.scrollLeft = mark.offsetLeft - (strip.clientWidth - mark.offsetWidth) / 2;
  }
  atEnd();

  if (!flow) mountDock(here, user);
}

/* ---------- The phone tab bar ("dock") ---------- *

   On a phone the top bar used to carry everything: brand, coins, points,
   avatar, language, log out, then six destinations in a sideways strip that
   hid three of them off the right edge. It took a quarter of the screen and
   half the app was invisible unless you thought to swipe it.

   Below 640px the top bar keeps only "what you have" and the destinations move
   to the bottom, where a thumb is. Four go in the bar; the rest (Live quiz
   and Check in, used in class; Certificates, Leaderboard) go behind More, together with the account
   things the top bar no longer has room for: Settings, language, log out.
   Above 640px this markup is display:none and nothing changes. */
const DOCK_MAIN = ['map', 'quests', 'battle', 'lab'];
const DOCK_MORE = ['live', 'checkin', 'certificates', 'leaderboard'];

function mountDock(here, user) {
  const item = (p) => NAV_ITEMS.find((n) => n.page === p);
  const inMore = DOCK_MORE.includes(here) || here === 'settings';

  const tab = (n) => {
    const on = n.page === here;
    return `<a class="dock-link${on ? ' is-current' : ''}" href="${n.href}"
               ${on ? 'aria-current="page"' : ''}><span class="dock-ic">${ICON[n.icon](22)}</span><span
               class="dock-label" data-i18n="${n.key}">${escapeHtml(t(n.key))}</span></a>`;
  };
  const row = (n) => {
    const on = n.page === here;
    return `<a class="sheet-link${on ? ' is-current' : ''}" href="${n.href}"
               ${on ? 'aria-current="page"' : ''}>${ICON[n.icon](22)}<span
               data-i18n="${n.key}">${escapeHtml(t(n.key))}</span></a>`;
  };

  const dock = document.createElement('nav');
  dock.className = 'dock';
  dock.setAttribute('aria-label', t('nav.sections'));
  dock.innerHTML = DOCK_MAIN.map((p) => tab(item(p))).join('') + `
    <button type="button" class="dock-link${inMore ? ' is-current' : ''}" id="dockMore"
            aria-haspopup="dialog" aria-expanded="false"><span class="dock-ic">${ICON.more(22)}</span><span
            class="dock-label" data-i18n="nav.more">${escapeHtml(t('nav.more'))}</span></button>`;

  const sheet = document.createElement('dialog');
  sheet.className = 'more-sheet';
  sheet.setAttribute('aria-label', t('nav.more'));
  sheet.innerHTML = `
    <div class="sheet-head">
      <a class="sheet-who${here === 'settings' ? ' is-current' : ''}" href="/settings.html"
         ${here === 'settings' ? 'aria-current="page"' : ''}>
        <span class="sheet-av">${user ? avatarHtml(user.avatar, 44) : ''}</span>
        <span class="sheet-id"><b>${user ? escapeHtml(user.name) : ''}</b>
          <span data-i18n="nav.settings">${escapeHtml(t('nav.settings'))}</span></span>
      </a>
      <button type="button" class="sheet-close" aria-label="${escapeHtml(t('common.close'))}">${ICON.close(18)}</button>
    </div>
    ${DOCK_MORE.map((p) => row(item(p))).join('')}
    <div class="sheet-lang"><span data-i18n="common.langSwitch">${escapeHtml(t('common.langSwitch'))}</span>
      <span id="sheetLang"></span></div>
    <button type="button" class="sheet-out" onclick="logout()">${ICON.logout(20)}<span
      data-i18n="nav.logout">${escapeHtml(t('nav.logout'))}</span></button>`;

  document.body.append(dock, sheet);
  document.body.classList.add('has-dock');
  mountLangSwitch(sheet.querySelector('#sheetLang'));

  const more = dock.querySelector('#dockMore');
  const close = () => sheet.close();
  more.addEventListener('click', () => {
    sheet.showModal();
    more.setAttribute('aria-expanded', 'true');
  });
  sheet.addEventListener('close', () => more.setAttribute('aria-expanded', 'false'));
  sheet.querySelector('.sheet-close').addEventListener('click', close);
  /* A tap on the dimmed page behind the sheet lands on the <dialog> itself
     (its box is the whole screen); a tap inside lands on a child. */
  sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });

  /* An Android keyboard pushes fixed elements up with it, so the tab bar would
     ride up and sit on top of the field being typed in (and on the chemistry
     keys bar docked there). Step it out of the way while typing. */
  const typing = (el) => el && el.matches && el.matches('input, textarea, select, [contenteditable="true"]');
  document.addEventListener('focusin', (e) => document.body.classList.toggle('is-typing', typing(e.target)));
  document.addEventListener('focusout', () => document.body.classList.remove('is-typing'));
}

/* The three in-level pages (level, lesson, challenge) deliberately do NOT use
   the shared bar: theirs carries the level title, the difficulty and the quiz
   timer, which page scripts fill by id. Mounting the global nav over them
   would delete those elements.

   They are told apart by <body data-page>, which only the global-nav pages
   set. Without this guard mountNav ran on them too and threw "ICON is not
   defined" — a red error in the console on three of the app's busiest pages,
   on every visit. It was invisible because mountNav() is the last statement
   in this file, so the throw took nothing else down with it.

   Note the guard is still required now that those pages DO load icons.js for
   the brand mark: with ICON defined, mountNav would stop throwing and start
   succeeding, and succeeding is the worse outcome — it would overwrite their
   topbar and delete the very pills this comment is about. */
function mountBrandMarks() {
  document.querySelectorAll('[data-brand-mark]').forEach((el) => {
    if (typeof ICON !== 'undefined') el.innerHTML = ICON.brand(Number(el.dataset.brandMark) || 26);
  });
}

/* Bootstrap runs at the BOTTOM of this file, not here. mountNav() calls
   avatarHtml(), which reads the STUDENT_AVATARS const further down — running
   it from the middle of the file hit that const's temporal dead zone, threw,
   and killed the whole script, so every page came up blank. */

/* ---------- Chemical formulas ---------- *

   BigBot Chem Arena is a stoichiometry course, so formulas are everywhere: in the
   level titles a teacher writes, in storyboard lines, in quiz questions and in
   the answer choices. Typed as plain text they read "H2O" and "Fe2(SO4)3",
   which is wrong on a chemistry site — the digits belong below the line.

   WHY AN ELEMENT TABLE AND NOT A PATTERN
   A pattern like /([A-Z][a-z]?)(\d+)/ also matches "M4" (the school's year
   groups), "A4", "B2" and half the ids in the app. So a run of letters and
   digits is only treated as a formula when EVERY letter group in it is a real
   element symbol. "H2O" and "CaCO3" convert; "M4", "COVID19" and "Level 2" are
   left exactly as they are.

   ORDER MATTERS: this runs on text that has ALREADY been escaped, and it only
   ever inserts <sub> tags. It can never introduce markup from user content. */

const ELEMENTS = new Set(('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe ' +
  'Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La ' +
  'Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra ' +
  'Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split(' '));

/* a candidate token: letters, digits, parentheses and middle dots, e.g.
   H2O, Fe2(SO4)3, CuSO4·5H2O — no spaces, so "Level 2" is never a candidate */
const FORMULA_TOKEN = /[A-Za-z0-9()·]*[A-Za-z][A-Za-z0-9()·]*/g;

/** Is this token actually a chemical formula? */
function isFormula(token) {
  if (!/\d/.test(token)) return false;              // no digits, nothing to lower
  if (/^\d/.test(token)) return false;              // "2H2O" — leading coefficient handled below
  const letters = token.match(/[A-Z][a-z]?/g) || [];
  if (!letters.length) return false;
  // every letter group must be an element, and nothing may be left over
  const consumed = letters.join('').length + (token.match(/[\d()·]/g) || []).length;
  if (consumed !== token.length) return false;      // stray lowercase, e.g. "Level2"
  return letters.every((el) => ELEMENTS.has(el));
}

/**
 * Lower the digits in any chemical formula found in ALREADY-ESCAPED text.
 * @param {string} escaped text that has been through escapeHtml()
 * @returns {string} the same text with <sub> around formula digits
 */
function subscriptFormulas(escaped) {
  return escaped.replace(FORMULA_TOKEN, (token) => {
    // a leading coefficient stays full size: 2H2O -> 2H₂O
    const m = token.match(/^(\d*)(.*)$/);
    const lead = m[1], body = m[2];
    if (!isFormula(body)) return token;
    return lead + body.replace(/\d+/g, (d, i) => (isCoefficient(body, i) ? d : `<sub>${d}</sub>`));
  });
}

/**
 * Is the digit run at `i` a coefficient rather than a subscript?
 * Only one case inside a token: the water count in a hydrate, which follows the
 * middle dot — CuSO4·5H2O is "…sulfate, five waters", so the 5 is full size
 * while the 4 and the 2 are not.
 */
function isCoefficient(body, i) {
  return i > 0 && body[i - 1] === '·';
}

/**
 * Escape text and lower its formula digits. Use anywhere teacher-authored
 * chemistry is displayed, in place of escapeHtml().
 */
function chem(text) {
  return subscriptFormulas(escapeHtml(text == null ? '' : String(text)));
}

/* A link a teacher pastes into a storyboard used to be dead text: students had
   to copy it and paste it into the address bar. chemLinks() is chem() plus
   clickable links that open in a new tab.

   The URL is cut out of the RAW text first, so chem() never sees it — a link
   such as ".../Co2..." must not grow a <sub> in the middle — and only http(s)
   and www. addresses become links, so "javascript:" can never be one. ASCII
   only, so Thai written straight after a link is not swallowed into it. */
const LINK_RE = /\b(?:https?:\/\/|www\.)[A-Za-z0-9\-._~:/?#[\]@!$&()*+,;=%]+/gi;

function linkHtml(url) {
  // A sentence often ends right after a link: "see https://x.org." — the
  // full stop belongs to the sentence, and so does an unmatched ")".
  let tail = '';
  while (/[.,;:!?'")\]]$/.test(url)) {
    const last = url.slice(-1);
    if (last === ')' && (url.match(/\(/g) || []).length >= (url.match(/\)/g) || []).length) break;
    tail = last + tail;
    url = url.slice(0, -1);
  }
  const href = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  return `<a class="ext-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>${escapeHtml(tail)}`;
}

/** chem(), plus every web address turned into a link that opens a new tab. */
function chemLinks(text) {
  const s = text == null ? '' : String(text);
  let out = '';
  let last = 0;
  s.replace(LINK_RE, (m, offset) => {
    out += chem(s.slice(last, offset)) + linkHtml(m);
    last = offset + m.length;
    return m;
  });
  return out + chem(s.slice(last));
}

/* chem() is for DISPLAY: it produces <sub> markup. The two below are for INPUT
   VALUES, where markup is impossible and the character itself has to be real —
   what a student types into an answer box, and what gets stored and graded. */

const SUB_DIGITS = '₀₁₂₃₄₅₆₇₈₉';

/** Turn ₂ back into 2, so the element table (which reads ASCII) can see it. */
function unsubscript(text) {
  return String(text == null ? '' : text).replace(/[₀-₉]/g, (c) => String(SUB_DIGITS.indexOf(c)));
}

/**
 * Rewrite the formulas in a plain string using real subscript characters:
 * "H2O" -> "H₂O". The same element-table test as chem(), so "M4" and "Level 2"
 * are left alone.
 *
 * Folds any existing subscripts back to ASCII first, which makes it idempotent
 * — running it twice, or on half-converted text like "H₂O2", gives one answer.
 */
function toSubscript(text) {
  return unsubscript(text).replace(FORMULA_TOKEN, (token) => {
    const m = token.match(/^(\d*)(.*)$/);
    const lead = m[1], body = m[2];
    if (!isFormula(body)) return token;
    return lead + body.replace(/\d+/g, (d, i) => (isCoefficient(body, i)
      ? d
      : d.replace(/\d/g, (c) => SUB_DIGITS[Number(c)])));
  });
}

/* ---------- Avatars ---------- *

   An avatar is either one of the original emoji or the id of a drawn student
   ("s1".."s8" -> /assets/avatars/s1.png). Both have to keep working: accounts
   created before the drawn set existed still hold an emoji, and the server's
   picker still accepts them.

   Every place that shows an avatar goes through here, because the two kinds
   need different markup and printing the raw value would put the literal text
   "s3" on the leaderboard. */

const STUDENT_AVATARS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];

/** Is this avatar one of the drawn students? */
function isStudentAvatar(value) {
  return STUDENT_AVATARS.includes(value);
}

/**
 * An avatar as markup, at a given pixel size.
 * @param {string} value  an emoji, or a drawn-student id
 * @param {number} size   rendered height in px
 * @param {string} [cls]  extra classes on the wrapper
 */
function avatarHtml(value, size = 40, cls = '') {
  if (isStudentAvatar(value)) {
    /* A square, cropped to the head. The art is a full-length figure at about
       1:2, so dropping it whole into a 52px picker cell would be mostly legs —
       and an avatar has to be a FACE at the sizes it is used. The map uses
       studentFigure() below for the full body. */
    return `<img class="avatar-img${cls ? ' ' + cls : ''}" src="/assets/avatars/${value}.png"
                 width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  return `<span class="avatar-emoji${cls ? ' ' + cls : ''}"
                style="font-size:${Math.round(size * 0.8)}px">${escapeHtml(value || '')}</span>`;
}

/**
 * The full-length student to stand on the map.
 * An account still on an emoji has no drawn body to show, so it borrows one —
 * the map is a place you are standing, and an animal face floating over the
 * trail is not that.
 */
function studentFigure(value, size) {
  const id = isStudentAvatar(value) ? value : STUDENT_AVATARS[0];
  return `<img class="student-figure" src="/assets/avatars/${id}.png"
               height="${size}" alt="" aria-hidden="true" draggable="false">`;
}


/* ---------- bootstrap ---------- */
/* Last, so everything above it is defined. */
if (document.body.dataset.page) mountNav();
mountBrandMarks();
mountViewAsBar();
