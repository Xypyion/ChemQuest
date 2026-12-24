/**
 * Coin Battles: the student's side, as a set of game screens.
 *
 * Every screen has its own address, so the phone's back button walks back
 * through them and a refresh stays put:
 *
 *   battle.html              pick your fight (easy / medium / hard), then Next
 *   battle.html#easy         pick your opponent
 *   battle.html#easy/<id>    write a question for them         (js/duel.js)
 *   battle.html#inbox        questions for me, and mine still waiting
 *   battle.html#history      everything that has been fought
 *   battle.html#fight        the fight that is on now
 *
 * Two ways to fight share these screens. "Write a question" sends a classmate a
 * question you wrote (a duel); "Fight now" has you answer the teacher's own
 * questions there and then (a raid). Fight, below, is the one arena for both
 * raids and answering a duel.
 *
 * The server owns the rules. Everything closed here is closed there too; this
 * only saves the student a pointless round trip.
 */
const me = guard('student');
addClouds();
mountLangSwitch();

const LEVELS = ['easy', 'medium', 'hard'];

const Battle = (() => {
  const host = document.getElementById('content');

  let rules = null;        // GET /api/battles/settings
  let opponents = [];
  let raids = [];          // raids already fought, newest first
  let level = null;        // the difficulty picked on the first screen
  let search = '';
  let busy = false;

  /* --------------------------------- boot --------------------------------- */

  async function start() {
    try {
      // guard() reads a cached user, so ask the server for a balance that moves.
      const [who] = await Promise.all([API.get('/api/auth/me'), load()]);
      API.updateUser(who.user);
      document.getElementById('navPoints').textContent = who.user.points || 0;
      // A battle walked away from is resumed, not re-rolled: see the server.
      const open = (await API.get('/api/battles/open')).battle;
      if (open) Fight.set(raidFight(open));
    } catch (e) {
      host.innerHTML = `<div class="q-empty"><p>${escapeHtml(e.message || t('battle.loadFail'))}</p></div>`;
      return;
    }
    window.addEventListener('hashchange', () => { route(); toTop(); });
    // A running clock does not wait for someone to find the right screen.
    if (Fight.live()) location.replace('#fight');
    route();
  }

  async function load() {
    const [s, o, h] = await Promise.all([
      API.get('/api/battles/settings'),
      API.get('/api/battles/opponents'),
      API.get('/api/battles/history'),
      // Duels need Kru CJ; raids do not. One failing must not take the page down.
      Duel.load().catch(() => null),
    ]);
    rules = s; opponents = o.opponents || []; raids = h.battles || [];
    setNavCoins(s.coins || 0);
  }

  /** After anything that moved coins or used a turn. */
  async function refresh() {
    try { await load(); } catch (e) { toast(e.message, 'bad'); }
  }

  /* -------------------------------- screens ------------------------------- */

  function route() {
    const [a, b] = decodeURIComponent(location.hash.slice(1)).split('/');
    if (a !== 'fight') Fight.leave();
    if (!rules.enabled && a !== 'history') return paintOff();
    if (a === 'fight') return Fight.live() ? Fight.paint(host) : go('');
    if (a === 'inbox') return Duel.paintInbox(host);
    if (a === 'history') return paintHistory();
    if (LEVELS.includes(a)) {
      level = a;
      const foe = b && opponents.find((o) => o.id === b);
      if (!b) return paintOpponents();
      if (!foe) return go('#' + a);
      return Duel.paintWrite(host, { foe, level: a, stake: rules.stakes[a] });
    }
    paintPick();
  }

  /** Move to a screen. The same address again repaints it. */
  function go(hash) {
    if (location.hash === hash || (!hash && !location.hash)) { route(); toTop(); return; }
    if (hash) location.hash = hash;
    else { history.pushState(null, '', location.pathname); route(); toTop(); }
  }
  /** A new screen starts at the top, with the keyboard and the screen reader on its title. */
  function toTop() {
    window.scrollTo(0, 0);
    const h = host.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }

  function backLink(href, label) {
    return `<a class="map-back bt-back" href="${href}"><span class="map-back-ic" aria-hidden="true">◀</span>${escapeHtml(label)}</a>`;
  }

  /* ------------------------------ pick a fight ----------------------------- */

  /** Why nobody can be fought at this level, or '' when somebody can. */
  function closedWhy(d) {
    if (!opponents.length) return t('battle.noOpponents');
    if (opponents.some((o) => !blockOf(o, d))) return '';
    if ((rules.coins || 0) < (rules.stakes[d] || 0)) return t('bt.needCoins', { n: rules.stakes[d] });
    const first = opponents.find((o) => !['targetBroke', 'cooldown', 'duelPending'].includes(blockOf(o, d)));
    return first ? reasonText(blockOf(first, d), first, d) : t('bt.nobodyNow');
  }

  /** The reason code when neither kind of fight is possible, or null. */
  function blockOf(o, d) {
    const { raid, duel } = o.can[d];
    if (!raid || !duel) return null;
    if (raid !== 'noQuestions') return raid;
    return duel === 'AI_DISABLED' ? raid : duel;
  }

  function paintPick() {
    const time = (d) => (rules.timeLimits[d] ? t('bt.seconds', { n: rules.timeLimits[d] }) : t('battle.noTimer'));
    const card = (d, i) => {
      const why = closedWhy(d), stake = rules.stakes[d] || 0;
      return `
        <label class="bt-fight is-${d} ${why ? 'closed' : ''}">
          <input type="radio" name="level" value="${d}" ${why ? 'disabled' : ''} ${d === level && !why ? 'checked' : ''}>
          ${ICON.rings(i + 1)}
          <span class="bt-fight-name">${escapeHtml(tDiff(d))}</span>
          <span class="bt-fight-stake">${ICON.coin(34)}<b>${stake}</b><small>${escapeHtml(t('bt.coinsAtStake'))}</small></span>
          <span class="bt-fight-facts">${why
            ? `${ICON.lock(16)} ${escapeHtml(why)}`
            : `${ICON.timer(17)} ${escapeHtml(time(d))}`}</span>
        </label>`;
    };
    if (level && closedWhy(level)) level = null;

    const waiting = Duel.incoming();
    host.innerHTML = `
      <div class="bt bt-pick">
        ${stripHtml()}
        ${Fight.live() ? `
          <a class="bt-call" href="#fight">
            <span class="bt-call-face">${ICON.battle(38)}</span>
            <span><b>${escapeHtml(t('battle.resumeTitle'))}</b><small>${escapeHtml(t('battle.resumeSub'))}</small></span>
            <span class="btn">${escapeHtml(t('battle.resume'))}</span>
          </a>` : ''}
        ${waiting.length ? `
          <a class="bt-call" href="#inbox">
            <span class="bt-call-face">${avatarHtml(waiting[0].opponentAvatar, 54)}</span>
            <span><b>${escapeHtml(waiting.length === 1
              ? t('duel.fromName', { name: waiting[0].opponentName })
              : t('bt.callMany', { n: waiting.length }))}</b>
            <small>${escapeHtml(t('bt.callSub'))}</small></span>
            <span class="btn">${escapeHtml(t('bt.callGo'))}</span>
          </a>` : ''}
        <h1 class="bt-title">${escapeHtml(t('bt.pickTitle'))}</h1>
        <div class="bt-fights" role="radiogroup" aria-label="${escapeHtml(t('bt.pickTitle'))}">${LEVELS.map(card).join('')}</div>
        <div id="btNext"></div>
        ${LEVELS.every(closedWhy) && (rules.coins || 0) < rules.stakes.easy ? `
          <p class="bt-broke">${escapeHtml(t('bt.broke'))} <a href="/quests.html">${escapeHtml(t('bt.brokeGo'))}</a></p>` : ''}
      </div>`;

    host.querySelectorAll('[name=level]').forEach((r) => r.addEventListener('change', () => { level = r.value; paintNext(); }));
    paintNext();
  }

  /** The Next button, once a fight is chosen. */
  function paintNext() {
    const el = document.getElementById('btNext');
    if (!level) { el.innerHTML = LEVELS.every(closedWhy) ? '' : `<p class="bt-hint">${escapeHtml(t('bt.pickHint'))}</p>`; return; }
    el.innerHTML = `
      <div class="bt-bar is-${level}">
        <p><b>${escapeHtml(tDiff(level))}</b><span>${escapeHtml(t('battle.stakeHint', { n: rules.stakes[level] }))}</span></p>
        <a class="btn bt-go" href="#${level}">${escapeHtml(t('bt.next'))}</a>
      </div>`;
  }

  /** Coins, turns left, and the two side screens. */
  function stripHtml() {
    const n = Duel.incoming().length;
    return `
      <div class="bt-strip">
        <span class="bt-stat">${ICON.coin(22)} <b>${rules.coins}</b> ${escapeHtml(t('bt.coins'))}</span>
        <span class="bt-stat">${ICON.battle(20)} ${rules.battlesLeft == null
          ? escapeHtml(t('battle.unlimited'))
          : `<b>${rules.battlesLeft}</b> ${escapeHtml(t('bt.left'))}`}</span>
        <a class="bt-side" href="#inbox">${ICON.inbox(20)} ${escapeHtml(t('bt.inbox'))}${n ? `<em>${n}</em>` : ''}</a>
        <a class="bt-side" href="#history">${ICON.timer(20)} ${escapeHtml(t('bt.history'))}</a>
      </div>`;
  }

  /* ----------------------------- pick an opponent --------------------------- */

  function paintOpponents() {
    const stake = rules.stakes[level] || 0;
    const open = opponents.filter((o) => !blockOf(o, level));
    const closed = opponents.filter((o) => blockOf(o, level));

    host.innerHTML = `
      <div class="bt bt-opp is-${level}">
        <div class="bt-top">${backLink('#', t('bt.changeFight'))}
          <span class="bt-chip">${escapeHtml(tDiff(level))} · ${ICON.coin(17)} ${stake}</span></div>
        <div class="bt-headline">
          <h1 class="bt-title">${escapeHtml(t('bt.oppTitle'))}</h1>
          ${open.length > 8 ? `
            <label class="bt-search">${ICON.search(18)}<span class="sr-only">${escapeHtml(t('bt.search'))}</span>
              <input type="search" id="btSearch" placeholder="${escapeHtml(t('bt.search'))}" value="${escapeHtml(search)}"></label>` : ''}
        </div>
        ${open.length ? `
          <div class="bt-roster" role="radiogroup" aria-label="${escapeHtml(t('bt.oppTitle'))}">
            ${open.map((o) => `
              <label class="bt-foe" data-name="${escapeHtml(o.name.toLowerCase())}">
                <input type="radio" name="foe" value="${escapeHtml(o.id)}">
                <span class="bt-foe-face">${avatarHtml(o.avatar, 150)}</span>
                <span class="bt-foe-name">${escapeHtml(o.name)}</span>
                <span class="bt-foe-coins">${ICON.coin(16)} ${o.coins}</span>
              </label>`).join('')}
          </div>
          <p class="bt-hint hidden" id="btNobody">${escapeHtml(t('bt.searchNone'))}</p>`
          : `<div class="q-empty"><div class="q-empty-ruby">${renderRuby('sad', { size: 120, float: true })}</div>
              <p>${escapeHtml(closedWhy(level))}</p></div>`}
        ${closed.length && open.length ? `
          <details class="bt-closed">
            <summary>${escapeHtml(t('bt.cantTitle', { n: closed.length }))}</summary>
            <ul>${closed.map((o) => `
              <li>${avatarHtml(o.avatar, 38)}<b>${escapeHtml(o.name)}</b><span>${escapeHtml(reasonText(blockOf(o, level), o, level))}</span></li>`).join('')}</ul>
          </details>` : ''}
        <div id="btVs"></div>
      </div>`;

    host.querySelectorAll('[name=foe]').forEach((r) => r.addEventListener('change', () => paintVs(r.value)));
    const box = document.getElementById('btSearch');
    if (box) { box.addEventListener('input', filter); filter(); }

    function filter() {
      search = box.value;
      const want = search.trim().toLowerCase();
      let shown = 0;
      host.querySelectorAll('.bt-foe').forEach((el) => {
        const hit = el.dataset.name.includes(want);
        el.classList.toggle('hidden', !hit);
        shown += hit;
      });
      document.getElementById('btNobody').classList.toggle('hidden', shown > 0);
    }
  }

  /** Me against them, and what to do about it. */
  function paintVs(id) {
    const foe = opponents.find((o) => o.id === id), can = foe.can[level];
    const mine = API.user() || me;
    /* Writing a question is the main road. Fight now is there beside it, and
       takes over when writing is not possible (no Kru CJ, three already sent). */
    const write = !can.duel
      ? `<a class="btn bt-go" href="#${level}/${encodeURIComponent(id)}">${ICON.pen(20)} ${escapeHtml(t('duel.write'))}</a>` : '';
    const now = !can.raid
      ? `<button class="btn ${write ? 'ghost' : 'bt-go'}" id="btNow">${ICON.battle(20)} ${escapeHtml(t('bt.fightNow'))}</button>` : '';
    const note = !write ? reasonText(can.duel, foe, level) : !now ? reasonText(can.raid, foe, level) : t('bt.vsNote', { name: foe.name });
    document.getElementById('btVs').innerHTML = `
      <div class="bt-bar bt-vsbar is-${level}">
        <div class="bt-vsface">${avatarHtml(mine.avatar, 62)}<i>VS</i>${avatarHtml(foe.avatar, 62)}</div>
        <p><b>${escapeHtml(foe.name)}</b><span>${escapeHtml(note)}</span></p>
        <div class="bt-vsdo">${now}${write}</div>
      </div>`;
    const btn = document.getElementById('btNow');
    if (btn) btn.addEventListener('click', () => fightNow(foe, btn));
  }

  async function fightNow(foe, btn) {
    if (busy) return;
    busy = true; btn.disabled = true;
    try {
      const { battle } = await API.post('/api/battles/start', { opponentId: foe.id, difficulty: level });
      Fight.set(raidFight(battle));
      go('#fight');
    } catch (e) {
      toast(reasonText(e.message, foe, level), 'bad');
      await refresh();
      route();
    } finally { busy = false; }
  }

  /** A raid in the shape the arena takes. */
  function raidFight(b) {
    return {
      foe: { name: b.opponentName, avatar: b.opponentAvatar },
      stake: b.stake,
      deadline: b.expiresAt ? Date.parse(b.expiresAt) : null,
      line: t('bt.raidLine', { n: b.stake }),
      questions: b.questions,
      send: (answers) => API.post(`/api/battles/${b.id}/answer`, { answers }),
    };
  }

  /* --------------------------------- history -------------------------------- */

  function paintHistory() {
    const rows = raids.map((b) => {
      const win = b.outcome === 'win';
      const key = b.iAttacked ? (win ? 'battle.logAttackWin' : 'battle.logAttackLoss') : (win ? 'battle.logDefendLoss' : 'battle.logDefendWin');
      return { at: b.startedAt, face: b.opponentAvatar, open: b.outcome === 'open', win, coins: b.coinsMoved, text: t(key, { name: b.opponentName }) };
    }).filter((r) => !r.open).concat(Duel.settledRows()).sort((a, b) => String(b.at).localeCompare(String(a.at)));

    host.innerHTML = `
      <div class="bt bt-list">
        <div class="bt-top">${backLink('#', t('bt.toArena'))}</div>
        <h1 class="bt-title">${escapeHtml(t('bt.history'))}</h1>
        ${rows.length ? `<ul class="bt-rows">${rows.map((r) => `
          <li class="${r.win == null ? '' : r.win ? 'won' : 'lost'}">
            <span class="bt-row-face">${avatarHtml(r.face, 46)}</span>
            <span class="bt-row-main"><b>${escapeHtml(r.text)}</b><small>${escapeHtml(fmtWhen(r.at))}</small></span>
            <span class="bt-row-coins">${r.win == null ? '0' : (r.win ? '+' : '−') + r.coins} ${ICON.coin(18)}</span>
          </li>`).join('')}</ul>`
          : `<div class="q-empty"><div class="q-empty-ruby">${renderRuby('happy', { size: 120, float: true })}</div><p>${escapeHtml(t('battle.noHistory'))}</p></div>`}
      </div>`;
  }

  function paintOff() {
    host.innerHTML = `
      <div class="q-empty">
        <div class="q-empty-ruby">${renderRuby('sad', { size: 130, float: true })}</div>
        <h3>${escapeHtml(t('battle.disabledTitle'))}</h3>
        <p class="muted">${escapeHtml(t('battle.disabledSub'))}</p>
        <a class="btn ghost" href="#history">${escapeHtml(t('bt.history'))}</a>
      </div>`;
  }

  /* --------------------------------- words --------------------------------- */

  /** Turn a server reason code into a sentence. */
  function reasonText(code, foe, d) {
    const vars = { when: foe && foe.readyAt ? fmtWhen(foe.readyAt) : '', n: rules.stakes[d] || 0 };
    for (const key of ['battle.reason.' + code, 'duel.err.' + code]) {
      const text = t(key, vars);
      if (text !== key) return text;
    }
    return /^[\w]+$/.test(code || '') ? t('battle.reason.unavailable') : code;   // the server sent a sentence
  }

  return { start, go, refresh, backLink, reasonText };
})();

/* ================================= the arena ================================
   One question at a time, a big clock, and a lock-in that takes two taps
   instead of a browser box. Used for a raid and for answering a duel.

   Fight.set({ foe, stake, deadline, line, questions, send })   then go('#fight') */
const Fight = (() => {
  let f = null, host = null;
  let at = 0, sure = false, sending = false, timer = null, outcome = null;

  function set(fight) { f = fight; at = 0; sure = false; outcome = null; }
  const live = () => !!f;

  /** Another screen is up: stop repainting. The deadline is the server's and runs on. */
  function leave() {
    clearInterval(timer); timer = null;
    if (outcome) { f = null; outcome = null; }
  }

  function paint(el) {
    host = el;
    if (outcome) return paintResult();
    const mine = API.user() || me;
    host.innerHTML = `
      <div class="bt bt-arena">
        <div class="bt-versus">
          <div class="bt-corner"><span class="bt-portrait">${avatarHtml(mine.avatar, 130)}</span><b>${escapeHtml(mine.name)}</b></div>
          <div class="bt-pot">
            ${f.deadline ? '<div class="bt-clock" id="btClock" role="timer"></div>' : '<div class="bt-vsword">VS</div>'}
            <span class="bt-pot-coins">${ICON.coin(22)} ${f.stake}</span>
          </div>
          <div class="bt-corner them"><span class="bt-portrait">${avatarHtml(f.foe.avatar, 130)}</span><b>${escapeHtml(f.foe.name)}</b></div>
        </div>
        <p class="bt-line">${escapeHtml(f.line)}</p>
        ${f.questions.length > 1 ? `<div class="bt-steps" aria-hidden="true">${f.questions.map(() => '<i></i>').join('')}</div>` : ''}
        <div class="bt-qs">
          ${f.questions.map((q, i) => `
            <section class="ch-q bt-q" data-qid="${escapeHtml(q.id)}" data-qtype="${q.type}">
              ${f.questions.length > 1 ? `<div class="ch-q-n">${escapeHtml(t('bt.qOf', { n: i + 1, of: f.questions.length }))}</div>` : ''}
              <div class="ch-q-text">${chem(q.question)}</div>
              ${q.image ? `<img class="ch-q-img" src="${escapeHtml(q.image)}" alt="">` : ''}
              ${QRender.answerHtml(q)}
            </section>`).join('')}
        </div>
        <div class="bt-do" id="btDo"></div>
      </div>`;
    host.querySelector('.bt-qs').addEventListener('input', () => { if (sure) { sure = false; paintDo(); } });
    show(at);
    if (f.deadline) { tick(); clearInterval(timer); timer = setInterval(tick, 250); }
  }

  function show(i) {
    at = i; sure = false;
    host.querySelectorAll('.bt-q').forEach((el, n) => el.classList.toggle('hidden', n !== i));
    host.querySelectorAll('.bt-steps i').forEach((el, n) => { el.className = n < i ? 'done' : n === i ? 'on' : ''; });
    paintDo();
  }

  function paintDo() {
    const last = at === f.questions.length - 1;
    const el = document.getElementById('btDo');
    el.innerHTML = `
      ${at ? `<button class="btn ghost" data-do="prev">${escapeHtml(t('bt.prev'))}</button>` : ''}
      ${!last ? `<button class="btn bt-go" data-do="next">${escapeHtml(t('bt.next'))}</button>`
        : `<button class="btn bt-go ${sure ? 'sure' : ''}" data-do="lock" ${sending ? 'disabled' : ''}>${escapeHtml(t(sending ? 'battle.answering' : sure ? 'bt.lockSure' : 'battle.submit'))}</button>`}`;
    el.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => {
      const did = b.dataset.do;
      if (did === 'prev') return show(at - 1);
      if (did === 'next') return show(at + 1);
      if (!sure) {
        const n = Object.keys(QRender.collectAnswers(host)).length;
        if (n < f.questions.length) { toast(t(f.questions.length > 1 ? 'bt.answerAll' : 'battle.required'), 'bad'); return; }
        sure = true; paintDo();
        document.querySelector('#btDo [data-do=lock]').focus();
        return;
      }
      send();
    }));
  }

  function tick() {
    const el = document.getElementById('btClock');
    if (!el) return;
    const left = Math.max(0, Math.ceil((f.deadline - Date.now()) / 1000));
    if (el.dataset.left === String(left)) return;
    el.dataset.left = left;
    el.textContent = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left;
    el.classList.toggle('low', left <= 10);
    if (left <= 0) { clearInterval(timer); timer = null; send(); }   // running out hands in what is there: a loss
  }

  async function send() {
    if (sending) return;
    sending = true; paintDo();
    try {
      outcome = await f.send(QRender.collectAnswers(host));
      clearInterval(timer); timer = null;
      setNavCoins(outcome.coins);
      const win = outcome.outcome === 'win';
      if (win) confetti(110);
      window.sfx && sfx(win ? 'coin' : 'lose');
      paintResult();
      Battle.refresh();
    } catch (e) {
      toast(Battle.reasonText(e.message), 'bad');
      // Finished somewhere else, or out of time for good: there is nothing left to answer.
      if (['ALREADY_RESOLVED', 'DUEL_EXPIRED'].includes(e.message)) { f = null; await Battle.refresh(); Battle.go(''); }
    } finally {
      sending = false; sure = false;
      if (f && !outcome) paintDo();
    }
  }

  function paintResult() {
    const r = outcome, win = r.outcome === 'win';
    const mine = API.user() || me;
    const review = Array.isArray(r.review) ? r.review : [r.review];
    const said = !r.coinsMoved ? t('battle.noCoinsMoved')
      : t(win ? 'battle.wonCoins' : 'battle.lostCoins', { n: r.coinsMoved, name: r.opponentName });
    host.innerHTML = `
      <div class="bt bt-end ${win ? 'won' : 'lost'}">
        <div class="bt-end-top">
          <span class="bt-portrait">${avatarHtml(mine.avatar, 170)}</span>
          <h1>${escapeHtml(t(win ? 'battle.win' : 'battle.lose'))}</h1>
          <p class="bt-end-coins">${win ? '+' : '−'}${r.coinsMoved} ${ICON.coin(44)}</p>
          <p>${escapeHtml(said)}</p>
          ${r.late ? `<p>${escapeHtml(t('battle.lateNote'))}</p>` : ''}
        </div>
        <div class="bt-end-qs">
          ${review.map((q) => {
            const ok = ((r.results || []).find((x) => x.questionId === q.id) || {}).correct;
            return `
              <div class="bt-res ${ok ? 'good' : 'bad'}">
                <span>${ok ? ICON.check(24) : '✕'}<em class="sr-only">${escapeHtml(t(ok ? 'quest.correct' : 'quest.wrong'))}</em></span>
                <div><b>${chem(q.question)}</b>
                  <p>${escapeHtml(t('battle.yourAnswer'))}: ${chem(q.mine || '—')}</p>
                  ${ok ? '' : `<p class="key">${escapeHtml(t('battle.correctAnswer'))}: ${chem(q.expected || '—')}</p>`}</div>
              </div>`;
          }).join('')}
        </div>
        <div class="bt-do">
          <a class="btn ghost" href="#history">${escapeHtml(t('bt.history'))}</a>
          <button class="btn bt-go" id="btAgain">${escapeHtml(t('battle.again'))}</button>
        </div>
      </div>`;
    document.getElementById('btAgain').addEventListener('click', () => Battle.go(''));
    window.scrollTo(0, 0);
  }

  return { set, live, leave, paint };
})();

Battle.start();
