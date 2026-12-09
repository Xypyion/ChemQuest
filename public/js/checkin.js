/**
 * Check in (เช็คชื่อ): the student types the 4-digit code the teacher shows,
 * or scans the QR code, which opens this page with ?code= and checks in at
 * once. Below: the student's own record, so "how many times have I been
 * late?" has an answer.
 */
(() => {
  const code0 = (new URLSearchParams(location.search).get('code') || '').replace(/\D/g, '').slice(0, 4);
  // Signed out (a QR scanned on a fresh phone): sign in, then come back here.
  if (!API.token() || !API.user()) {
    location.replace('/?next=' + encodeURIComponent('/checkin.html' + (code0 ? '?code=' + code0 : '')));
    return;
  }
  const user = guard('student');
  if (!user) return;
  mountLangSwitch();
  // The top bar's coins and points, fresh from the server (the cached user can be stale).
  API.get('/api/auth/me').then((me) => {
    API.updateUser(me.user);
    setNavCoins(me.user.coins || 0);
    const pts = document.getElementById('navPoints');
    if (pts) pts.textContent = me.user.points || 0;
  }).catch(() => { /* the pills stay at 0; never block a check-in over them */ });

  const T = (k, v) => escapeHtml(t(k, v));
  const $form = document.getElementById('ciForm');
  const $code = document.getElementById('ciCode');
  const $msg = document.getElementById('ciMsg');
  const $rec = document.getElementById('ciRecord');
  const $go = document.getElementById('ciGo');
  const STATUSES = ['present', 'late', 'absent', 'leave'];
  const fmtDay = (ymd) => {
    const [y, m, d] = String(ymd).split('-').map(Number);
    return y ? new Date(y, m - 1, d).toLocaleDateString(getLang() === 'th' ? 'th-TH' : undefined,
      { weekday: 'short', day: 'numeric', month: 'short' }) : ymd;
  };

  $code.value = code0;
  $code.addEventListener('input', () => { $code.value = $code.value.replace(/\D/g, '').slice(0, 4); });
  $form.addEventListener('submit', (e) => { e.preventDefault(); checkIn($code.value); });

  async function checkIn(code) {
    if (code.length !== 4) {
      say(t('ci.four'), 'bad');
      $code.focus();
      return;
    }
    $go.disabled = true;
    say(t('ci.sending'), '');
    try {
      const r = await API.post('/api/attendance/checkin', { code });
      const when = fmtDay(r.date) + (r.note ? ' · ' + r.note : '');
      if (r.already) say(t('ci.already', { status: t('ta.s.' + r.status), when }), r.status === 'late' ? 'late' : 'ok');
      else {
        window.sfx && sfx(r.status === 'late' ? 'notify' : 'success');
        say(t(r.status === 'late' ? 'ci.late' : 'ci.ok', { when }), r.status === 'late' ? 'late' : 'ok');
        if (r.status === 'present') confetti(50);
      }
      $code.value = '';
      history.replaceState(null, '', '/checkin.html');
      loadRecord();
    } catch (e) {
      window.sfx && sfx('error');
      say(e.message, 'bad');
    } finally {
      $go.disabled = false;
    }
  }

  function say(text, cls) {
    $msg.textContent = text;
    $msg.className = 'ci-msg' + (cls ? ' ' + cls : '');
  }

  async function loadRecord() {
    try {
      const r = await API.get('/api/attendance/me');
      const tt = r.totals;
      const low = tt.rate != null && tt.rate < r.minRate;
      const rows = r.sessions.filter((s) => s.status).slice(0, 20);
      $rec.innerHTML = `
        <h2 class="hud-head" style="font-size:1rem">${T('ci.record')}</h2>
        ${tt.marked ? `
          <div class="ci-rate${low ? ' low' : ''}"><b>${tt.rate}%</b>
            <span>${T('ci.rateLine', { min: r.minRate })}</span></div>
          <div class="ci-bar" role="img" aria-label="${T('ci.rateAria', { rate: tt.rate, min: r.minRate })}">
            <i style="width:${Math.min(100, tt.rate)}%"></i><s style="left:${r.minRate}%"></s></div>
          ${low ? `<p class="ci-msg bad">${T('ci.lowWarn', { min: r.minRate })}</p>` : ''}
          <div class="ci-stats">${STATUSES.map((k) => `<div class="${k}"><b>${tt[k]}</b><small>${T('ta.s.' + k)}</small></div>`).join('')}</div>
          <ul class="ci-list">${rows.map((s) => `<li><span>${escapeHtml(fmtDay(s.date))}${s.note ? ` · ${escapeHtml(s.note)}` : ''}</span>
            <span class="ci-tag ${s.status}">${T('ta.s.' + s.status)}</span></li>`).join('')}</ul>`
          : `<p class="muted">${T('ci.none')}</p>`}`;
      if (r.openNow && !$msg.textContent) say(t('ci.openNow'), 'late');
    } catch (e) {
      $rec.innerHTML = `<p class="muted">${escapeHtml(e.message)}</p>`;
    }
  }

  loadRecord();
  if (code0.length === 4) checkIn(code0);
  else $code.focus();
})();
