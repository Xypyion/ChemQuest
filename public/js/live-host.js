/**
 * Live Quiz — the projector screen.
 *
 * The teacher opens this from the console (live-host.html?code=123456) and
 * puts it on the big screen. It polls the game every second; that poll is
 * also what moves a question on to its answer when the time runs out or
 * everyone has answered (the server's tick), so this page is the game's
 * heartbeat. Closing it pauses nothing for good: open it again from the
 * console and it carries on.
 *
 *   lobby → question (get ready, then answers open) → reveal → ranking → … → ended
 */
(() => {
  const user = guard('teacher');
  if (!user) return;

  const code = (new URLSearchParams(location.search).get('code') || '').replace(/\D/g, '').slice(0, 6);
  const $title = document.getElementById('title');
  const $stats = document.getElementById('hudStats');
  const $stage = document.getElementById('stage');
  const $ready = document.getElementById('ready');
  const T = (k, v) => escapeHtml(t(k, v));
  const sfxPlay = (n) => window.sfx && window.sfx(n);
  const pad = (n) => String(n).padStart(2, '0');

  let S = null;            // the last view from the server
  let stageKey = '';       // what the stage is drawing now
  let tab = 'rank';        // ranking screen tab: rank | perq
  let busy = false;
  let rosterIds = '';
  let lastSecond = -1;
  let lastJoinSound = 0;
  let gradebook = true;    // the "save to gradebook" box, kept across redraws

  if (!code) {
    message(t('live.noGame'), t('live.noGameBody'));
    return;
  }

  /* ------------------------------------------------------------ polling */
  const poll = LIVE.poller(async () => {
    try {
      apply(await LIVE.get('/api/live/host/' + code));
      offline(false);
    } catch (e) {
      if (e.status === 401) { location.href = '/'; e.stopPolling = true; }
      else if (e.status === 404 || e.status === 403) { message(t('live.noGame'), t('live.noGameBody')); e.stopPolling = true; }
      else offline(true);
      throw e;
    }
    return S && S.game.phase === 'question' ? 800 : 1200;
  });

  async function act(action, body) {
    if (busy) return;
    busy = true;
    setButtonsDisabled(true);
    try {
      apply(await LIVE.post(`/api/live/host/${code}/${action}`, body));
    } catch (e) {
      toast(e.message, 'bad');
    } finally {
      busy = false;
      setButtonsDisabled(false);
    }
  }

  function setButtonsDisabled(on) {
    $stage.querySelectorAll('[data-act]').forEach((b) => { b.disabled = on || b.dataset.never === '1'; });
  }

  /* ------------------------------------------------------------ drawing */
  function apply(view) {
    const before = S;
    S = view;
    const g = S.game;
    document.title = `${g.title} — ${t('live.tag')}`;
    $title.textContent = g.title;
    drawHud();

    const key = [g.phase, g.q, g.version, (g.phase === 'ranking' || g.phase === 'ended') ? tab : ''].join('|');
    if (key !== stageKey) {
      const phaseChanged = !before || before.game.phase !== g.phase || before.game.q !== g.q;
      stageKey = key;
      drawStage();
      if (phaseChanged) onPhase(g.phase);
    } else {
      refresh();
    }
    clockTick();
  }

  function onPhase(phase) {
    lastSecond = -1;
    if (phase === 'reveal') sfxPlay('success');
    if (phase === 'ended') { sfxPlay('celebrate'); if (S.playerCount) confetti(90); }
  }

  let hudKey = '';
  function drawHud() {
    const g = S.game;
    // Redrawn only when it changes, so a focused button keeps its focus.
    const key = [g.phase, g.q, S.playerCount, g.locked].join('|');
    if (key === hudKey) return;
    hudKey = key;
    const wasOffline = !!document.getElementById('netStat') && !document.getElementById('netStat').hidden;
    const qStat = g.phase === 'lobby'
      ? ''
      : `<span class="lv-stat"><small>${T('live.question')}</small> ${Math.max(1, g.q + 1)}/${g.total}</span>`;
    $stats.innerHTML = `
      ${qStat}
      <span class="lv-stat" title="${T('live.players')}">${ICON.people(18)} ${S.playerCount}</span>
      <button type="button" class="lv-icon-btn" id="lockBtn" aria-pressed="${g.locked}"
        title="${T(g.locked ? 'live.unlockAria' : 'live.lockAria')}" aria-label="${T(g.locked ? 'live.unlockAria' : 'live.lockAria')}">
        ${g.locked ? ICON.lock(18) : ICON.unlock(18)}</button>
      <button type="button" class="lv-icon-btn" id="fsBtn" title="${T('live.fullscreen')}" aria-label="${T('live.fullscreen')}">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
      <span class="lv-stat" id="netStat" ${wasOffline ? '' : 'hidden'}>${T('live.offline')}</span>`;
    $stats.querySelector('#lockBtn').onclick = () => act(g.locked ? 'unlock' : 'lock');
    $stats.querySelector('#fsBtn').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    };
  }

  function offline(on) {
    const el = document.getElementById('netStat');
    if (el) el.hidden = !on;
  }

  function drawStage() {
    const phase = S.game.phase;
    if (phase === 'lobby') drawLobby();
    else if (phase === 'question') drawQuestion();
    else if (phase === 'reveal') drawReveal();
    else if (phase === 'ranking') drawRanking(false);
    else drawRanking(true);
    wire();
  }

  /** Cheap updates between full redraws: who has joined, how many answered. */
  function refresh() {
    const g = S.game;
    if (g.phase === 'lobby') drawRoster();
    if (g.phase === 'question') {
      const el = document.getElementById('ansCount');
      if (el) el.textContent = S.answered;
    }
  }

  /* ---- lobby ---- */
  function drawLobby() {
    const url = `${location.origin}/live.html?code=${code}`;
    let qr = '';
    try {
      const q = qrcode(0, 'M');
      q.addData(url);
      q.make();
      qr = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true, alt: t('live.qrAlt') });
    } catch { qr = ''; }
    rosterIds = '';
    $stage.innerHTML = `
      <div class="lv-lobby">
        <section class="lv-panel lv-join">
          <div class="lv-kicker">${T('live.joinKicker')}</div>
          <p class="lv-join-url"><span>${T('live.goTo')}</span> ${escapeHtml(location.host)}/live.html</p>
          <div class="lv-join-row">
            <div>
              <p class="lv-pin-label">${T('live.pin')}</p>
              <div class="lv-pin" aria-label="${T('live.pin')} ${code.split('').join(' ')}">
                ${code.split('').map((d) => `<span aria-hidden="true">${d}</span>`).join('')}</div>
            </div>
            ${qr ? `<div class="lv-qr">${qr}</div>` : ''}
          </div>
          <p class="lv-hint">${T('live.joinHint')}</p>
        </section>
        <section class="lv-panel lv-roster">
          <div class="lv-roster-head">
            <div class="lv-count"><span id="pCount">0</span><small>${T('live.playersReady')}</small></div>
            <p class="lv-hint" id="lockHint"></p>
          </div>
          <div class="lv-chips" id="chips"></div>
          <p class="lv-hint">${T('live.kickHint')}</p>
        </section>
      </div>
      <div class="lv-actions">
        <a class="lv-btn quiet" href="/teacher.html#live">${T('live.backConsole')}</a>
        <span class="grow"></span>
        <button type="button" class="lv-btn big" data-act="start" id="startBtn">${T('live.start')}</button>
      </div>`;
    drawRoster();
  }

  function drawRoster() {
    const chips = document.getElementById('chips');
    if (!chips) return;
    const ids = S.players.map((p) => p.id).join(',');
    document.getElementById('pCount').textContent = S.playerCount;
    document.getElementById('lockHint').textContent = S.game.locked ? t('live.lockedHint') : '';
    const start = document.getElementById('startBtn');
    if (start) {
      start.dataset.never = S.playerCount ? '' : '1';
      start.disabled = busy || !S.playerCount;
      start.title = S.playerCount ? '' : t('live.startNeed');
    }
    if (ids === rosterIds) return;
    const old = new Set(rosterIds ? rosterIds.split(',') : []);
    const fresh = S.players.some((p) => !old.has(p.id));
    rosterIds = ids;
    chips.innerHTML = S.players.length
      ? S.players.map((p) => `
          <button type="button" class="lv-chip${old.size && !old.has(p.id) ? ' new' : ''}" data-kick="${escapeHtml(p.id)}"
            data-name="${escapeHtml(p.name)}" aria-label="${T('live.kick', { name: p.name })}">
            ${avatarHtml(p.avatar, 30)}<span class="n">${escapeHtml(p.name)}</span><span class="x">${ICON.close(14)}</span>
          </button>`).join('')
      : `<p class="lv-empty"><span class="lvp-wait" aria-hidden="true"><i></i><i></i><i></i></span><br>${T('live.waitingPlayers')}</p>`;
    chips.querySelectorAll('[data-kick]').forEach((b) => {
      b.onclick = () => {
        if (confirm(t('live.kickConfirm', { name: b.dataset.name }))) act('kick', { userId: b.dataset.kick });
      };
    });
    if (fresh && old.size && Date.now() - lastJoinSound > 700) { lastJoinSound = Date.now(); sfxPlay('notify'); }
  }

  /* ---- question ---- */
  function qHead() {
    const g = S.game, q = S.question;
    return `<div class="lv-qhead">
        <span class="lv-qnum">${T('live.question')} <b>${pad(g.q + 1)}</b> / ${pad(g.total)}</span>
        ${q && q.double ? `<span class="lv-double">${T('live.double')}</span>` : ''}
      </div>`;
  }

  function tile(i, text, extra = '') {
    return `<div class="lv-tile" data-i="${i}">
        ${LIVE.shape(i, 44)}<span class="ltr" aria-hidden="true">${LIVE.LETTERS[i]}</span>
        <span class="txt"><span class="lv-sr">${LIVE.LETTERS[i]}: </span>${chem(text)}</span>${extra}
      </div>`;
  }

  function questionBlock(withClock) {
    const q = S.question;
    const r = 46, c = 2 * Math.PI * r;
    return `<section class="lv-panel lv-qbox">
        ${withClock ? `<div class="lv-timer" id="timer" role="timer" aria-label="${T('live.timeLeft')}">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="${r}"/>
            <circle class="arc" id="arc" cx="50" cy="50" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="0"/></svg>
          <b id="secs">${q.timeLimit}</b></div>` : '<span></span>'}
        <div>
          <h2 class="lv-qtext">${chem(q.question)}</h2>
          ${q.image ? `<img class="lv-qimg" src="${escapeHtml(q.image)}" alt="" referrerpolicy="no-referrer">` : ''}
        </div>
        ${withClock ? `<div class="lv-answered"><b id="ansCount">${S.answered}</b><small>${T('live.answers')}</small></div>` : '<span></span>'}
      </section>`;
  }

  function drawQuestion() {
    const q = S.question;
    $stage.innerHTML = `
      ${qHead()}
      ${questionBlock(true)}
      <div class="lv-tiles" id="tiles">${q.choices.map((c, i) => tile(i, c)).join('')}</div>
      <div class="lv-actions">
        <button type="button" class="lv-btn quiet" data-act="end">${T('live.endNow')}</button>
        <span class="grow"></span>
        <button type="button" class="lv-btn cream" data-act="reveal">${T('live.showAnswer')}</button>
      </div>`;
  }

  /* ---- reveal ---- */
  function accuracy(right, wrong, none) {
    const all = right + wrong + none;
    const pct = all ? Math.round((right / all) * 100) : 0;
    return `<div class="lv-score" role="group" aria-label="${T('live.accuracyAria', { right, wrong, pct })}">
        <div class="side ok">${LIVE.mark(true, 30)}<span>${right}</span></div>
        <div class="mid"><b>${pct}%</b><small>${T('live.pctCorrect')}</small></div>
        <div class="side no"><span>${wrong}</span>${LIVE.mark(false, 30)}</div>
        <div class="lv-split" aria-hidden="true">
          <i class="a" style="width:${all ? (right / all) * 100 : 0}%"></i><i class="b" style="width:${all ? (wrong / all) * 100 : 0}%"></i></div>
      </div>
      ${none ? `<p class="lv-hint" style="text-align:center;margin:0">${T('live.noAnswer', { n: none })}</p>` : ''}`;
  }

  function drawReveal() {
    const q = S.question, rv = S.reveal || { counts: [], answered: 0, players: 0 };
    const right = rv.counts[q.correctIndex] || 0;
    const wrong = rv.answered - right;
    const none = rv.players - rv.answered;
    const most = Math.max(1, ...rv.counts);
    const last = S.game.q + 1 >= S.game.total;
    $stage.innerHTML = `
      ${qHead()}
      ${accuracy(right, wrong, none)}
      ${questionBlock(false)}
      <div class="lv-tiles revealed">${q.choices.map((c, i) => {
        const n = rv.counts[i] || 0;
        const ok = i === q.correctIndex;
        const pct = rv.answered ? Math.round((n / rv.answered) * 100) : 0;
        return tile(i, c, `
          ${ok ? `<span class="mark" title="${T('live.rightAnswer')}">${LIVE.mark(true, 26)}</span>` : ''}
          <span class="cnt">${n}<small>${pct}%</small></span>
          <span class="bar" style="width:${(n / most) * 100}%"></span>`).replace('class="lv-tile"', `class="lv-tile${ok ? ' right' : ''}"`);
      }).join('')}</div>
      <div class="lv-actions">
        <button type="button" class="lv-btn quiet" data-act="end">${T('live.endNow')}</button>
        <span class="grow"></span>
        <button type="button" class="lv-btn ghost" data-act="next">${T(last ? 'live.finish' : 'live.next')}</button>
        <button type="button" class="lv-btn cream" data-act="ranking">${T('live.toRanking')} →</button>
      </div>`;
  }

  /* ---- ranking / final ---- */
  function podium(top) {
    const spot = (r, n) => r
      ? `<div class="lv-pod p${n}">
          ${avatarHtml(r.avatar, n === 1 ? 84 : 64)}
          <span class="who">${escapeHtml(r.name)}</span>
          <span class="pts">${r.score.toLocaleString()} ${T('live.pts')}</span>
          <div class="block">${r.rank}</div></div>`
      : `<div class="lv-pod p${n} none"><div class="block"></div></div>`;
    return `<div class="lv-podium">${spot(top[1], 2)}${spot(top[0], 1)}${spot(top[2], 3)}</div>`;
  }

  function cw(r) {
    const all = Math.max(1, r.correct + r.wrong);
    return `<span class="lv-cw" title="${T('live.cwTitle', { right: r.correct, wrong: r.wrong })}">
        <span class="bar"><i class="a" style="width:${(r.correct / all) * 100}%"></i><i class="b" style="width:${(r.wrong / all) * 100}%"></i></span>
        <span class="nums"><span class="a">✓ ${r.correct}</span><span class="b">${r.wrong} ✗</span></span></span>`;
  }

  function row(r) {
    const mv = LIVE.rankMove(r);
    return `<li class="lv-row${r.rank <= 3 ? ' top' + r.rank : ''}">
        <span class="rk">${r.rank}</span>
        <span class="mv ${mv.cls}" aria-label="${T('live.move.' + mv.cls)}">${mv.text}</span>
        ${avatarHtml(r.avatar, 34)}
        <span class="nm">${escapeHtml(r.name)}</span>
        <span class="lv-streak${r.streak ? '' : ' cold'}" title="${T('live.streak', { n: r.streak })}">${LIVE.flame(16)}${r.streak}</span>
        ${cw(r)}
        <span class="sc">${r.score.toLocaleString()}</span>
      </li>`;
  }

  function perQuestion() {
    const pq = S.perQuestion || [];
    if (!pq.length) return `<p class="lv-empty">${T('live.nobodyYet')}</p>`;
    return `<ul class="lv-perq">${pq.map((x, i) => {
      if (!x) return '';
      const all = x.correct + x.wrong + x.none;
      const pct = all ? Math.round((x.correct / all) * 100) : 0;
      return `<li><span class="qn">${pad(i + 1)}</span>
          <div><div class="qt">${chem((S.asked || [])[i] || '')}</div>
            <span class="lv-cw"><span class="bar"><i class="a" style="width:${all ? (x.correct / all) * 100 : 0}%"></i><i class="b" style="width:${all ? (x.wrong / all) * 100 : 0}%"></i></span>
            <span class="nums"><span class="a">✓ ${x.correct}</span><span class="b">${x.wrong} ✗</span></span></span></div>
          <span class="pc${pct < 50 ? ' low' : ''}">${pct}%</span></li>`;
    }).join('')}</ul>`;
  }

  function drawRanking(final) {
    const g = S.game, top = S.top || [];
    const last = g.q + 1 >= g.total;
    const tabs = `<div class="lv-tabs" role="tablist" aria-label="${T('live.tabsAria')}">
        <button type="button" class="lv-tab" role="tab" data-tab="rank" aria-selected="${tab === 'rank'}">${T('live.tabRank')}</button>
        <button type="button" class="lv-tab" role="tab" data-tab="perq" aria-selected="${tab === 'perq'}">${T('live.tabPerQ')}</button>
      </div>`;
    const body = tab === 'perq'
      ? perQuestion()
      : (top.length
        ? `<div class="lv-rank-wrap">${podium(top)}
            ${top.length > 3 ? `<ol class="lv-board">${top.slice(3).map(row).join('')}</ol>` : ''}</div>
           ${top.length <= 3 ? `<ol class="lv-board">${top.map(row).join('')}</ol>` : ''}`
        : `<p class="lv-empty">${T('live.nobodyYet')}</p>`);

    let actions;
    if (final) {
      const saved = !!g.savedResultId;
      actions = `
        <section class="lv-panel lv-save" id="savePanel">
          ${saved
            ? `<span class="done">${LIVE.mark(true, 20)} ${T('live.saved')}</span>
               <a href="/teacher.html#live">${T('live.seeAnswers')}</a>`
            : `<label><input type="checkbox" id="gbChk" ${gradebook ? 'checked' : ''}> ${T('live.gbCheck')}</label>
               <span class="grow" style="flex:1"></span>
               <button type="button" class="lv-btn" id="saveBtn">${T('live.saveScores')}</button>`}
        </section>
        <div class="lv-actions">
          <span class="grow"></span>
          <a class="lv-btn ghost" href="/teacher.html#live">${T('live.backConsole')}</a>
        </div>`;
    } else {
      actions = `<div class="lv-actions">
          <button type="button" class="lv-btn quiet" data-act="end">${T('live.endNow')}</button>
          <span class="grow"></span>
          <button type="button" class="lv-btn cream" data-act="next">${T(last ? 'live.finish' : 'live.next')} →</button>
        </div>`;
    }
    $stage.innerHTML = `
      <div class="lv-qhead">
        <div>
          <div class="lv-kicker">${final ? T('live.matchDone') : T('live.afterQ', { n: g.q + 1, total: g.total })}</div>
          ${final ? `<h2 class="lv-display" style="font-size:clamp(2rem,3.4vw,3.2rem);margin:4px 0 0">${T('live.final')}</h2>` : ''}
        </div>
        <span class="grow" style="flex:1"></span>
        ${tabs}
      </div>
      ${body}
      ${actions}`;
  }

  function wire() {
    $stage.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'end' && !confirm(t('live.endConfirm'))) return;
        act(a);
      };
    });
    $stage.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => { tab = b.dataset.tab; stageKey = ''; apply(S); };
    });
    const chk = document.getElementById('gbChk');
    if (chk) chk.onchange = () => { gradebook = chk.checked; };
    const save = document.getElementById('saveBtn');
    if (save) save.onclick = saveScores;
  }

  async function saveScores() {
    const btn = document.getElementById('saveBtn');
    btn.disabled = true;
    try {
      const r = await API.post(`/api/teacher/live/games/${code}/save`, { gradebook });
      sfxPlay('coin');
      toast(t(r.column ? 'live.savedGb' : 'live.saved'), 'good');
      poll.now();
    } catch (e) {
      toast(e.message, 'bad');
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------ the clock */
  function clockTick() {
    if (!S) return;
    const g = S.game;
    const now = LIVE.clock.now();
    const readyOn = g.phase === 'question' && now < g.qOpenAt;
    if (readyOn) {
      const n = Math.max(1, Math.ceil((g.qOpenAt - now) / 1000));
      if ($ready.hidden || $ready.dataset.n !== String(n) || $ready.dataset.q !== String(g.q)) {
        $ready.dataset.n = n;
        $ready.dataset.q = g.q;
        $ready.innerHTML = `<div>
            <div class="q">${T('live.qOf', { n: g.q + 1, total: g.total })}</div>
            <div class="n" aria-live="assertive">${n}</div>
            <div class="t">${chem(S.question.question)}</div></div>`;
        $ready.hidden = false;
        sfxPlay('tick');
      }
    } else if (!$ready.hidden) {
      $ready.hidden = true;
      sfxPlay('nav');
    }
    if (g.phase !== 'question') return;
    const tiles = document.getElementById('tiles');
    if (tiles) tiles.classList.toggle('waiting', readyOn);
    const limit = S.question.timeLimit;
    const left = readyOn ? limit : LIVE.secondsLeft(g.qEndsAt);
    const secs = document.getElementById('secs');
    const arc = document.getElementById('arc');
    const timer = document.getElementById('timer');
    if (!secs || !arc) return;
    secs.textContent = left;
    const frac = readyOn ? 1 : Math.max(0, (g.qEndsAt - now) / (limit * 1000));
    const c = 2 * Math.PI * 46;
    arc.style.strokeDashoffset = String(c * (1 - frac));
    timer.classList.toggle('low', !readyOn && left <= 5);
    if (!readyOn && left <= 5 && left > 0 && left !== lastSecond) sfxPlay('tick');
    lastSecond = left;
  }
  setInterval(clockTick, 200);

  /* ------------------------------------------------------------ messages */
  function message(title, body) {
    $stage.innerHTML = `<div class="lv-msg lv-panel">
        <h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p>
        <a class="lv-btn" href="/teacher.html#live">${T('live.backConsole')}</a></div>`;
    $stats.innerHTML = '';
    hudKey = '';
    $ready.hidden = true;
  }

  window.addEventListener('beforeunload', (e) => {
    if (S && S.game.phase === 'ended' && !S.game.savedResultId && S.game.total && (S.perQuestion || []).length) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
})();
