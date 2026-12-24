/**
 * Teacher Console — Attendance (the register, เช็คชื่อ).
 *
 * Driven by teacher.js like the other sections:
 *   TAttend.render(hostEl)   TAttend.reset()
 * Inline handlers call `window.TA`. Loaded before teacher.js.
 *
 *   home      the class record (each student's rate, and who is below the
 *             minimum to sit the final, "มส"), and every register
 *   session   one register: mark by hand, or open a check-in code that
 *             students type on their phones; the list refreshes while the
 *             code is open, so the teacher watches the class arrive
 */
const TAttend = (() => {
  const esc = (s) => escapeHtml(s);
  const T = (k, v) => esc(t(k, v));
  const STATUSES = ['present', 'late', 'absent', 'leave'];

  let host = null;
  let sub = 'home';
  let data = null;        // { sessions, students, minRate }
  let session = null;     // the open register, with marks
  let roster = [];        // students, for the register
  let timer = null;

  function reset() { sub = 'home'; data = null; session = null; stopRefresh(); }
  function stopRefresh() { clearInterval(timer); timer = null; }

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fmtDay = (ymd) => {
    const [y, m, d] = String(ymd).split('-').map(Number);
    if (!y) return ymd;
    return new Date(y, m - 1, d).toLocaleDateString(getLang() === 'th' ? 'th-TH' : undefined,
      { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };
  /* a register's day as a calendar leaf: weekday, number, month */
  const dayTile = (ymd) => {
    const [y, m, d] = String(ymd).split('-').map(Number);
    if (!y) return '';
    const on = new Date(y, m - 1, d);
    const part = (o) => esc(on.toLocaleDateString(getLang() === 'th' ? 'th-TH' : undefined, o));
    return `<span class="ta-day" aria-hidden="true"><i>${part({ weekday: 'short' })}</i><b>${d}</b><i>${part({ month: 'short' })}</i></span>`;
  };
  const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString(getLang() === 'th' ? 'th-TH' : undefined,
    { hour: '2-digit', minute: '2-digit' }) : '');

  async function render(el) {
    host = el || host;
    stopRefresh();
    if (sub === 'session' && session) return openSession(session.id);
    host.innerHTML = `<div class="t-card empty">${T('common.loading')}</div>`;
    try { data = await API.get('/api/teacher/attendance'); }
    catch (e) { host.innerHTML = `<div class="t-card empty">${esc(e.message)}</div>`; return; }
    roster = data.students;
    paintHome();
  }

  /* ============================== home ============================== */

  function countChips(c, unmarked) {
    return `<span class="ta-counts">
      ${STATUSES.map((s) => `<span class="ta-chip ${s}" title="${T('ta.s.' + s)}"><b>${c[s] || 0}</b> ${T('ta.short.' + s)}</span>`).join('')}
      ${unmarked ? `<span class="ta-chip none" title="${T('ta.unmarked')}"><b>${unmarked}</b> ${T('ta.short.none')}</span>` : ''}
    </span>`;
  }

  function paintHome() {
    const min = data.minRate;
    const total = data.students.length;
    const sessions = data.sessions;
    const below = data.students.filter((s) => s.rate != null && s.rate < min).length;

    const regRows = sessions.length ? sessions.map((s) => {
      const marked = STATUSES.reduce((n, k) => n + (s.counts[k] || 0), 0);
      return `
      <div class="tl-row ta-reg">
        ${dayTile(s.date)}
        <div class="tl-main"><b>${esc(fmtDay(s.date))}${s.note ? ` · ${esc(s.note)}` : ''}
          ${s.check && s.check.open ? ` <span class="t-pill pub">${T('ta.checkOpen', { code: s.check.code })}</span>` : ''}</b>
          ${countChips(s.counts, Math.max(0, total - marked))}</div>
        <span class="ta-bar" aria-hidden="true">${STATUSES.map((k) => (s.counts[k] ? `<i class="${k}" style="flex:${s.counts[k]}"></i>` : '')).join('')}${total > marked ? `<i style="flex:${total - marked}"></i>` : ''}</span>
        <div class="tl-acts">
          <button class="tbtn sm ghost" onclick="TA.open('${esc(s.id)}')">${T('ta.openRegister')}</button>
          ${TMenu.html('att-' + s.id, [
            { label: t('ta.editDay'), action: `TA.editDay('${esc(s.id)}')`, icon: 'pencil' },
            { label: t('common.delete'), action: `TA.remove('${esc(s.id)}')`, icon: 'trash', danger: true },
          ])}
        </div>
      </div>`;
    }).join('') : `<div class="empty">${T('ta.noSessions')}</div>`;

    const studRows = data.students.map((s) => {
      const low = s.rate != null && s.rate < min;
      return `<tr class="${low ? 'ta-low' : ''}">
        <td><span class="tl-who">${avatarHtml(s.avatar, 24)} ${esc(s.name)}</span></td>
        ${STATUSES.map((k) => `<td class="num">${s[k]}</td>`).join('')}
        <td class="num">${s.unmarked || ''}</td>
        <td class="num"><b class="ta-rate${low ? ' low' : ''}">${s.rate == null ? '—' : s.rate + '%'}</b></td>
        <td>${low ? `<span class="ta-ms" title="${T('ta.msTitle', { min })}">${T('ta.ms')}</span>` : ''}</td>
      </tr>`;
    }).join('');

    host.innerHTML = `
      <div class="t-head">
        <div><h1>${T('ta.title')}</h1><div class="sub">${T('ta.sub')}</div></div>
        <div class="row" style="gap:8px">
          <button class="tbtn ghost" onclick="TA.toGradebook()" ${sessions.length ? '' : 'disabled'}>${ICON.table(16)} ${T('ta.toGradebook')}</button>
          <button class="tbtn" onclick="TA.newDay()">${ICON.plus(16)} ${T('ta.newDay')}</button>
        </div>
      </div>
      <div class="t-card">
        <h3 style="margin-top:0">${T('ta.registers')}</h3>
        ${regRows}
      </div>
      <div class="t-card">
        <div class="ta-rec-head">
          <h3 style="margin:0">${T('ta.record')}</h3>
          <span class="sub">${T('ta.minLine', { min })}${below ? ` · <b class="ta-rate low">${T('ta.belowN', { n: below })}</b>` : ''}</span>
        </div>
        ${data.students.length ? `<div class="t-tablewrap"><table class="t-table ta-record">
          <thead><tr><th>${T('tl.colStudent')}</th>${STATUSES.map((k) => `<th class="num">${T('ta.s.' + k)}</th>`).join('')}
            <th class="num">${T('ta.unmarked')}</th><th class="num">${T('ta.rate')}</th><th></th></tr></thead>
          <tbody>${studRows}</tbody></table></div>` : `<div class="empty">${T('t.gbNoStudents')}</div>`}
        <p class="sub" style="margin:10px 0 0">${T('ta.rateHint')}</p>
      </div>`;
  }

  function newDay() {
    openModal(`
      <h2 style="margin-top:0">${T('ta.newDay')}</h2>
      <label class="t-label" for="taDate">${T('ta.date')}</label>
      <input class="t-input" type="date" id="taDate" value="${today()}">
      <label class="t-label" for="taNote" style="margin-top:10px">${T('ta.note')}</label>
      <input class="t-input" id="taNote" maxlength="60" placeholder="${T('ta.notePh')}">
      <div style="margin-top:16px;display:flex;gap:8px;justify-content:flex-end">
        <button class="tbtn ghost" onclick="closeModal()">${T('common.cancel')}</button>
        <button class="tbtn" onclick="TA.createDay()">${T('ta.create')}</button>
      </div>`);
  }

  async function createDay() {
    try {
      const r = await API.post('/api/teacher/attendance/sessions', {
        date: document.getElementById('taDate').value, note: document.getElementById('taNote').value,
      });
      closeModal();
      openSession(r.session.id);
    } catch (e) { toast(e.message, 'bad'); }
  }

  function editDay(id) {
    const s = (data && data.sessions.find((x) => x.id === id)) || session;
    if (!s) return;
    openModal(`
      <h2 style="margin-top:0">${T('ta.editDay')}</h2>
      <label class="t-label" for="taDate">${T('ta.date')}</label>
      <input class="t-input" type="date" id="taDate" value="${esc(s.date)}">
      <label class="t-label" for="taNote" style="margin-top:10px">${T('ta.note')}</label>
      <input class="t-input" id="taNote" maxlength="60" value="${esc(s.note || '')}" placeholder="${T('ta.notePh')}">
      <div style="margin-top:16px;display:flex;gap:8px;justify-content:flex-end">
        <button class="tbtn ghost" onclick="closeModal()">${T('common.cancel')}</button>
        <button class="tbtn" onclick="TA.saveDay('${esc(id)}')">${T('common.save')}</button>
      </div>`);
  }

  async function saveDay(id) {
    try {
      await API.put('/api/teacher/attendance/sessions/' + id, {
        date: document.getElementById('taDate').value, note: document.getElementById('taNote').value,
      });
      closeModal();
      render();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function remove(id) {
    if (!confirm(t('ta.deleteConfirm'))) return;
    try { await API.del('/api/teacher/attendance/sessions/' + id); sub = 'home'; session = null; render(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  function toGradebook() {
    openModal(`
      <h2 style="margin-top:0">${T('ta.toGradebook')}</h2>
      <p class="sub">${T('ta.gbHint')}</p>
      <label class="t-label" for="taMax">${T('ta.gbMax')}</label>
      <input class="t-input" type="number" id="taMax" min="1" max="1000" value="10" style="max-width:140px">
      <div style="margin-top:16px;display:flex;gap:8px;justify-content:flex-end">
        <button class="tbtn ghost" onclick="closeModal()">${T('common.cancel')}</button>
        <button class="tbtn" onclick="TA.sendGradebook()">${T('ta.gbGo')}</button>
      </div>`);
  }

  async function sendGradebook() {
    try {
      const r = await API.post('/api/teacher/attendance/gradebook', { max: Number(document.getElementById('taMax').value) });
      closeModal();
      toast(t('tl.gbDone', { name: r.column.name }), 'good');
    } catch (e) { toast(e.message, 'bad'); }
  }

  /* ============================== one register ============================== */

  async function openSession(id) {
    stopRefresh();
    try {
      const r = await API.get('/api/teacher/attendance/sessions/' + id);
      session = r.session;
      if (!roster.length) roster = (await API.get('/api/teacher/attendance')).students;
      sub = 'session';
      paintSession();
      if (session.check && session.check.open) startRefresh();
    } catch (e) { toast(e.message, 'bad'); sub = 'home'; session = null; render(); }
  }

  /** While the code is open, check-ins arrive: refresh the marks every few seconds. */
  function startRefresh() {
    stopRefresh();
    timer = setInterval(async () => {
      if (sub !== 'session' || !session || !document.getElementById('taRoster')) { stopRefresh(); return; }
      try {
        const r = await API.get('/api/teacher/attendance/sessions/' + session.id);
        const before = JSON.stringify(session.marks);
        session = r.session;
        if (JSON.stringify(session.marks) !== before) paintRoster();
        if (!session.check || !session.check.open) { stopRefresh(); paintSession(); }
      } catch { /* try again on the next beat */ }
    }, 4000);
  }

  function checkinUrl(code) { return `${location.origin}/checkin.html?code=${code}`; }

  function qrSvg(url, cell) {
    try {
      const q = qrcode(0, 'M');
      q.addData(url);
      q.make();
      return q.createSvgTag({ cellSize: cell || 5, margin: 2, scalable: true, alt: t('ta.qrAlt') });
    } catch { return ''; }
  }

  function checkPanel() {
    const c = session.check;
    if (!c || !c.open) {
      return `<div class="t-card ta-check off">
        <div><b>${T('ta.checkTitle')}</b><div class="sub">${T('ta.checkHint')}</div>
          ${c && c.closedAt ? `<div class="sub">${T('ta.closedAt', { time: fmtTime(c.closedAt) })}</div>` : ''}</div>
        <div class="ta-check-form">
          <label class="tl-inline">${T('ta.lateAfter')} <input class="t-input" type="number" id="taLate" min="0" max="180"
            value="${c ? c.lateAfterMin : 15}" style="width:80px"> ${T('ta.minutes')}</label>
          <button class="tbtn" onclick="TA.openCheck()">${T(c ? 'ta.reopen' : 'ta.openCheck')}</button>
        </div>
      </div>`;
    }
    const lateAt = new Date(Date.parse(c.openedAt) + c.lateAfterMin * 60000).toISOString();
    return `<div class="t-card ta-check on">
        <div class="ta-code-wrap">
          <div class="ta-code-label">${T('ta.codeLabel')}</div>
          <div class="ta-code" aria-label="${T('ta.codeLabel')} ${c.code.split('').join(' ')}">${c.code.split('').map((d) => `<span aria-hidden="true">${d}</span>`).join('')}</div>
          <div class="sub">${esc(location.host)}/checkin.html</div>
          <div class="sub">${T('ta.openedAt', { time: fmtTime(c.openedAt) })} · ${T('ta.lateFrom', { time: fmtTime(lateAt) })}</div>
        </div>
        <div class="ta-qr">${qrSvg(checkinUrl(c.code), 4)}</div>
        <div class="ta-check-acts">
          <button class="tbtn" onclick="TA.project()">${T('ta.project')}</button>
          <button class="tbtn ghost" onclick="TA.closeCheck()">${T('ta.closeCheck')}</button>
        </div>
      </div>`;
  }

  function paintSession() {
    const s = session;
    host.innerHTML = `
      <div class="t-head">
        <div>
          <button class="tbtn ghost sm" onclick="TA.back()">${ICON.back(14)} ${T('ta.title')}</button>
          <h1 style="margin-top:8px">${esc(fmtDay(s.date))}${s.note ? ` · ${esc(s.note)}` : ''}</h1>
          <div class="sub" id="taCounts"></div>
        </div>
        <div class="row" style="gap:8px">
          <button class="tbtn ghost" onclick="TA.editDay('${esc(s.id)}')">${ICON.pencil(15)} ${T('ta.editDay')}</button>
          ${TMenu.html('att-open', [
            { label: t('common.delete'), action: `TA.remove('${esc(s.id)}')`, icon: 'trash', danger: true },
          ])}
        </div>
      </div>
      ${checkPanel()}
      <div class="t-card">
        <div class="ta-rec-head">
          <h3 style="margin:0">${T('ta.register')}</h3>
          <span style="flex:1"></span>
          <button class="tbtn ghost sm" onclick="TA.markRest('present')">${T('ta.restPresent')}</button>
          <button class="tbtn ghost sm" onclick="TA.markRest('absent')">${T('ta.restAbsent')}</button>
        </div>
        <div id="taRoster"></div>
      </div>`;
    paintRoster();
  }

  function paintRoster() {
    const el = document.getElementById('taRoster');
    if (!el) return;
    const marks = session.marks || {};
    const c = { present: 0, late: 0, absent: 0, leave: 0 };
    Object.values(marks).forEach((m) => { if (c[m.status] != null) c[m.status]++; });
    const marked = STATUSES.reduce((n, k) => n + c[k], 0);
    const counts = document.getElementById('taCounts');
    if (counts) counts.innerHTML = countChips(c, Math.max(0, roster.length - marked));
    el.innerHTML = roster.length ? `<div class="ta-roster">${roster.map((st) => {
      const m = marks[st.id];
      return `<div class="ta-row${m ? ' ' + m.status : ''}">
        <span class="tl-who">${avatarHtml(st.avatar, 28)} <span>${esc(st.name)}</span></span>
        <span class="ta-when">${m && m.by === 'self' ? `${ICON.check(12)} ${T('ta.selfAt', { time: fmtTime(m.at) })}` : ''}</span>
        <div class="ta-seg" role="group" aria-label="${T('ta.markFor', { name: st.name })}">
          ${STATUSES.map((k) => `<button type="button" class="${k}${m && m.status === k ? ' on' : ''}" aria-pressed="${!!(m && m.status === k)}"
            onclick="TA.mark('${esc(st.id)}','${k}')" title="${T('ta.s.' + k)}">${T('ta.short.' + k)}</button>`).join('')}
        </div>
      </div>`;
    }).join('')}</div>` : `<div class="empty">${T('t.gbNoStudents')}</div>`;
  }

  async function mark(studentId, status) {
    const cur = (session.marks || {})[studentId];
    const next = cur && cur.status === status ? null : status;   // a second click clears
    try {
      const r = await API.post(`/api/teacher/attendance/sessions/${session.id}/mark`, { studentId, status: next });
      session.marks = session.marks || {};
      if (r.mark) session.marks[studentId] = r.mark; else delete session.marks[studentId];
      paintRoster();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function markRest(status) {
    try {
      const r = await API.post(`/api/teacher/attendance/sessions/${session.id}/mark-all`, { status, onlyUnmarked: true });
      session = r.session;
      paintRoster();
      toast(t('ta.markedN', { n: r.changed }), 'good');
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function openCheck() {
    const late = Number((document.getElementById('taLate') || {}).value || 15);
    try {
      const r = await API.post(`/api/teacher/attendance/sessions/${session.id}/open`, { lateAfterMin: late });
      session = r.session;
      paintSession();
      startRefresh();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function closeCheck() {
    try {
      const r = await API.post(`/api/teacher/attendance/sessions/${session.id}/close`);
      session = r.session;
      stopRefresh();
      closeModal();
      paintSession();
    } catch (e) { toast(e.message, 'bad'); }
  }

  /** The code, big, for the projector. */
  function project() {
    const c = session.check;
    if (!c) return;
    openModal(`
      <div class="ta-project">
        <div class="ta-code-label">${T('ta.projectTitle')}</div>
        <div class="ta-project-row">
          <div>
            <div class="ta-code big">${c.code.split('').map((d) => `<span>${d}</span>`).join('')}</div>
            <p class="ta-project-url">${esc(location.host)}/checkin.html</p>
            <p class="sub">${T('ta.projectHint')}</p>
          </div>
          <div class="ta-qr big">${qrSvg(checkinUrl(c.code), 8)}</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px">
          <button class="tbtn ghost" onclick="closeModal()">${T('ta.hide')}</button>
          <button class="tbtn" onclick="TA.closeCheck()">${T('ta.closeCheck')}</button>
        </div>
      </div>`, 'ta-project-modal');
  }

  function back() { stopRefresh(); sub = 'home'; session = null; render(); }

  window.TA = {
    open: openSession, newDay, createDay, editDay, saveDay, remove, toGradebook, sendGradebook,
    mark, markRest, openCheck, closeCheck, project, back,
  };
  return { render, reset };
})();
