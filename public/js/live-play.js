/**
 * Live Quiz — the phone.
 *
 * A student opens live.html (or scans the QR code on the big screen, which
 * carries ?code=), types the game PIN and plays from their own account, so
 * the score lands on the right person. The phone only asks; it never moves
 * the game on. Answers are timed on the server.
 */
(() => {
  const params = new URLSearchParams(location.search);
  let code = (params.get('code') || '').replace(/\D/g, '').slice(0, 6);
  const here = '/live.html' + (code ? '?code=' + code : '');

  // Signed out: sign in first, then come straight back to this game.
  if (!API.token() || !API.user()) {
    location.replace('/?next=' + encodeURIComponent(here));
    return;
  }
  const user = API.user();
  const $stage = document.getElementById('stage');
  const $me = document.getElementById('me');
  const $pts = document.getElementById('pts');
  const T = (k, v) => escapeHtml(t(k, v));
  const sfxPlay = (n) => window.sfx && window.sfx(n);
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* not on this phone */ } };

  $me.innerHTML = `${avatarHtml(user.avatar, 28)}<span>${escapeHtml(user.name)}</span>`;

  if (user.role !== 'student') {
    center(`<h2>${T('live.teacherHere')}</h2><p>${T('live.teacherHereBody')}</p>
      <a class="lv-btn" href="/teacher.html#live">${T('live.backConsole')}</a>`);
    return;
  }

  let S = null;            // the last view from the server
  let key = '';            // what is on screen
  let mine = null;         // my answer to the current question
  let sending = false;
  let poll = null;
  let lastResultQ = -1;    // the reveal we already played a sound for

  if (code) join(code);
  else joinForm();

  /* ------------------------------------------------------------ joining */
  function joinForm(error) {
    key = 'join';
    $pts.textContent = '';
    center(`
      <h1>${T('live.joinTitle')}</h1>
      <p>${T('live.joinBody')}</p>
      <form class="lvp-join" id="joinForm" novalidate>
        <label class="lv-sr" for="codeIn">${T('live.pin')}</label>
        <input class="lvp-code" id="codeIn" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]*"
          placeholder="000000" value="${escapeHtml(code)}" aria-describedby="joinErr">
        <p class="lvp-err" id="joinErr" role="alert">${error ? escapeHtml(error) : ''}</p>
        <button class="lv-btn big" type="submit">${T('live.join')}</button>
      </form>
      <a class="lv-btn quiet" href="/dashboard.html">${T('live.backArena')}</a>`);
    const input = document.getElementById('codeIn');
    input.focus();
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 6); });
    document.getElementById('joinForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = input.value.replace(/\D/g, '');
      if (c.length !== 6) {
        document.getElementById('joinErr').textContent = t('live.pinSix');
        return;
      }
      join(c);
    });
  }

  async function join(c) {
    center(`<div class="lvp-wait" aria-hidden="true"><i></i><i></i><i></i></div><p>${T('live.joining')}</p>`);
    try {
      await LIVE.post('/api/live/join', { code: c });
      code = c;
      history.replaceState(null, '', '/live.html?code=' + c);
      sfxPlay('nav');
      startPolling();
    } catch (e) {
      if (e.status === 401) { location.replace('/?next=' + encodeURIComponent('/live.html?code=' + c)); return; }
      code = c;
      joinForm(e.message);
    }
  }

  /* ------------------------------------------------------------ polling */
  function startPolling() {
    if (poll) poll.stop();
    poll = LIVE.poller(async () => {
      try {
        apply(await LIVE.get('/api/live/play/' + code));
      } catch (e) {
        if (e.status === 401) { location.replace('/?next=' + encodeURIComponent('/live.html?code=' + code)); e.stopPolling = true; }
        else if (e.status === 403) { gone(t('live.kicked')); e.stopPolling = true; }
        else if (e.status === 404) {
          // The game record is gone. If we saw it end, the final screen stays.
          if (!S || S.phase !== 'ended') gone(t('live.over'));
          e.stopPolling = true;
        }
        throw e;
      }
      if (!S) return 1500;
      if (S.phase === 'ended') { poll.stop(); return 60000; }
      if (S.phase === 'question') return 700;
      return S.phase === 'lobby' ? 2000 : 1200;
    });
  }

  function apply(view) {
    const prev = S;
    S = view;
    if (!prev || prev.q !== S.q) mine = null;
    if (S.myAnswer) mine = S.myAnswer;
    $pts.textContent = S.standing ? S.standing.score.toLocaleString() : '';
    draw();
  }

  /* ------------------------------------------------------------ drawing */
  function screenKey() {
    if (S.phase === 'question') {
      const now = LIVE.clock.now();
      const stage = now < S.qOpenAt ? 'ready' : mine ? 'sent' : now > S.qEndsAt ? 'late' : 'open';
      return ['q', S.q, stage].join('|');
    }
    return [S.phase, S.q, S.phase === 'lobby' ? S.playerCount : S.version].join('|');
  }

  function draw() {
    if (!S) return;
    const k = screenKey();
    if (k === key) return;
    key = k;
    const stage = k.split('|')[2];
    if (S.phase === 'lobby') drawLobby();
    else if (S.phase === 'question') {
      if (stage === 'ready') drawReady();
      else if (stage === 'open') drawTiles();
      else if (stage === 'sent') drawSent();
      else drawLate();
    } else if (S.phase === 'ended') drawFinal();
    else drawResult();
  }

  function center(html) {
    $stage.innerHTML = `<div class="lvp-center">${html}</div>`;
  }

  function drawLobby() {
    center(`
      ${avatarHtml(user.avatar, 96)}
      <h1>${T('live.youreIn')}</h1>
      <p>${escapeHtml(S.title)}</p>
      <div class="lvp-wait" aria-hidden="true"><i></i><i></i><i></i></div>
      <p>${T('live.waitStart')}</p>
      <p>${T('live.inLobby', { n: S.playerCount || 1 })}</p>`);
  }

  function drawReady() {
    const n = Math.max(1, Math.ceil((S.qOpenAt - LIVE.clock.now()) / 1000));
    center(`
      <div class="lv-kicker">${T('live.qOf', { n: S.q + 1, total: S.total })}</div>
      ${S.question.double ? `<span class="lv-double">${T('live.double')}</span>` : ''}
      <div class="lvp-big" id="readyN" aria-live="assertive">${n}</div>
      <h2>${T('live.getReady')}</h2>
      <p class="lvp-q">${chem(S.question.question)}</p>`);
  }

  function drawTiles() {
    const q = S.question;
    $stage.innerHTML = `
      <div class="lvp-meter" id="meter" role="timer" aria-label="${T('live.timeLeft')}"><i style="width:100%"></i></div>
      <div class="lv-kicker">${T('live.qOf', { n: S.q + 1, total: S.total })}
        ${q.double ? `<span class="lv-double">${T('live.double')}</span>` : ''}</div>
      <p class="lvp-q">${chem(q.question)}</p>
      ${q.image ? `<img class="lvp-qimg" src="${escapeHtml(q.image)}" alt="" referrerpolicy="no-referrer">` : ''}
      <div class="lvp-tiles${q.choices.length === 2 ? ' n2' : ''}" id="tiles">
        ${q.choices.map((c, i) => `
          <button type="button" class="lv-tile" data-i="${i}" data-pick="${i}" aria-label="${escapeHtml(LIVE.LETTERS[i] + ': ' + c)}">
            ${LIVE.shape(i, 56)}<span class="txt">${chem(c)}</span>
          </button>`).join('')}
      </div>`;
    $stage.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => answer(Number(b.dataset.pick)); });
    clockTick();
  }

  async function answer(choice) {
    if (sending || mine) return;
    sending = true;
    buzz(25);
    sfxPlay('click');
    const q = S.q;
    mine = { choice, pending: true };
    draw();
    try {
      const r = await LIVE.post(`/api/live/play/${code}/answer`, { q, choice });
      if (S.q === q) mine = r.myAnswer || { choice };
    } catch (e) {
      if (S.q === q) mine = null;
      toast(e.message, 'bad');
      key = '';
      draw();
    } finally {
      sending = false;
    }
  }

  function keyTile(i, text, cls = '') {
    return `<div class="lvp-key ${cls}"><span style="color:var(--ans-${i})">${LIVE.shape(i, 30)}</span>
      <span><b>${LIVE.LETTERS[i]}</b> · ${chem(text)}</span></div>`;
  }

  function drawSent() {
    const q = S.question;
    center(`
      <div class="lv-kicker">${T('live.lockedIn')}</div>
      ${keyTile(mine.choice, q.choices[mine.choice] || '')}
      <div class="lvp-wait" aria-hidden="true"><i></i><i></i><i></i></div>
      <p>${T('live.waitOthers')}</p>`);
  }

  function drawLate() {
    center(`<h2>${T('live.timeUp')}</h2>
      <div class="lvp-wait" aria-hidden="true"><i></i><i></i><i></i></div>
      <p>${T('live.waitReveal')}</p>`);
  }

  function standingGrid(st) {
    return `<div class="lvp-stand">
        <div><b>#${st.rank || '–'}</b><small>${T('live.ofN', { n: st.players })}</small></div>
        <div><b>${st.score.toLocaleString()}</b><small>${T('live.pts')}</small></div>
        <div><b style="color:var(--gold-ink)">${LIVE.flame(22)}${st.streak}</b><small>${T('live.streakLabel')}</small></div>
      </div>`;
  }

  function drawResult() {
    const st = S.standing;
    const q = S.question;
    if (!st || !q) {
      center(`<h2>${T('live.lookUp')}</h2><p>${T('live.joinedLate')}</p>`);
      return;
    }
    const last = st.last || { choice: null, correct: false, points: 0 };
    const ok = !!last.correct;
    const none = last.choice == null;
    if (lastResultQ !== S.q) {
      lastResultQ = S.q;
      sfxPlay(ok ? 'correct' : 'wrong');
      buzz(ok ? [30, 60, 30] : 120);
    }
    const mv = LIVE.rankMove(st);
    center(`
      <div class="lvp-result ${ok ? 'ok' : 'no'}">
        <h1>${T(ok ? 'live.right' : none ? 'live.noAnswerMe' : 'live.wrongMe')}</h1>
        <div class="lvp-gain">+${(last.points || 0).toLocaleString()}</div>
        ${ok && st.streak > 1 ? `<p style="color:var(--gold-ink);font-weight:700">${LIVE.flame(18)} ${T('live.streak', { n: st.streak })}</p>` : ''}
      </div>
      ${ok ? '' : `<p>${T('live.answerWas')}</p>${keyTile(q.correctIndex, q.choices[q.correctIndex] || '')}`}
      ${standingGrid(st)}
      <p>${mv.cls === 'same' ? '' : `<span class="mv ${mv.cls}">${mv.text}</span> `}${S.phase === 'ranking' ? T('live.lookUp') : T('live.nextSoon')}</p>`);
  }

  function drawFinal() {
    const st = S.standing;
    if (!st) {
      center(`<h1>${T('live.matchDone')}</h1><p>${T('live.joinedLate')}</p>
        <a class="lv-btn" href="/dashboard.html">${T('live.backArena')}</a>`);
      return;
    }
    const podium = st.rank && st.rank <= 3;
    sfxPlay(podium ? 'celebrate' : 'success');
    if (podium) confetti(80);
    center(`
      <div class="lv-kicker">${T('live.matchDone')}</div>
      ${avatarHtml(user.avatar, 88)}
      <div class="lvp-big"${podium ? ' style="color:var(--gold-ink)"' : ''}>#${st.rank}</div>
      <h2>${T('live.ofPlayers', { n: st.players })}</h2>
      ${standingGrid(st)}
      <p>${T('live.finalLine', { right: st.correct, n: st.correct + st.wrong })}</p>
      <a class="lv-btn" href="/dashboard.html">${T('live.backArena')}</a>`);
  }

  function gone(msg) {
    $pts.textContent = '';
    center(`<h2>${escapeHtml(msg)}</h2>
      <button type="button" class="lv-btn" id="again">${T('live.joinAnother')}</button>
      <a class="lv-btn quiet" href="/dashboard.html">${T('live.backArena')}</a>`);
    document.getElementById('again').onclick = () => { code = ''; S = null; history.replaceState(null, '', '/live.html'); joinForm(); };
  }

  /* ------------------------------------------------------------ the clock */
  function clockTick() {
    if (!S || S.phase !== 'question') return;
    if (screenKey() !== key) { draw(); return; }
    const now = LIVE.clock.now();
    const readyN = document.getElementById('readyN');
    if (readyN) readyN.textContent = Math.max(1, Math.ceil((S.qOpenAt - now) / 1000));
    const meter = document.getElementById('meter');
    if (meter) {
      const frac = Math.max(0, Math.min(1, (S.qEndsAt - now) / (S.question.timeLimit * 1000)));
      meter.firstElementChild.style.width = (frac * 100) + '%';
      meter.classList.toggle('low', LIVE.secondsLeft(S.qEndsAt) <= 5);
    }
  }
  setInterval(clockTick, 200);
})();
