/**
 * Teacher Console — 🤺 Coin Battles.
 *
 * Driven by teacher.js exactly like teacher-quests.js:
 *   TBattles.render(hostEl)  — paint the current sub-view
 *   TBattles.reset()         — leave the section (called when the nav changes)
 * Inline handlers call `window.TB`. Loaded before teacher.js.
 *
 * Two panes: the battle rules (stakes, limits, on/off) and a difficulty-tabbed
 * question bank. The question editor mirrors the one in teacher-quests.js — the
 * same four auto-markable types, because a battle pays out the instant a student
 * answers and nothing may wait for marking.
 */
const TBattles = (() => {
  const DIFFS = ['easy', 'medium', 'hard'];
  const TYPES = ['mcq', 'multi', 'short', 'table'];
  const TYPE_LABEL = {
    mcq: () => t('t.qTypeMcq'),
    multi: () => t('t.qTypeMulti'),
    short: () => t('t.qTypeShort'),
    table: () => t('t.qTypeTable'),
  };

  const esc = (s) => escapeHtml(s);
  const uid = () => 'b' + Math.random().toString(36).slice(2, 9);

  let host = null;
  let settings = null;
  let banks = {};        // difficulty -> count
  let recent = [];
  let tab = 'easy';
  let draft = [];        // the bank being edited, as editor questions
  let loaded = false;

  function reset() { loaded = false; draft = []; tab = 'easy'; }

  /* Unsaved-changes check (see "UNSAVED CHANGES" in teacher.js). The rules and
     the bank on screen are saved by different buttons, so each keeps its own
     snapshot, taken after it is painted. Switching Easy / Medium / Hard used to
     reload the bank from the server and silently drop what was typed. */
  let bankSnap = null, rulesSnap = null;
  let snapBank = false, snapRules = false;
  function takeSnaps() {
    if (snapRules) { snapRules = false; syncSettings(); rulesSnap = JSON.stringify(settings); }
    if (snapBank) { snapBank = false; syncDraft(); bankSnap = JSON.stringify(draft); }
  }
  function bankDirty() {
    if (!document.getElementById('bqList')) return false;
    syncDraft();
    return JSON.stringify(draft) !== bankSnap;
  }
  function isDirty() {
    if (!document.getElementById('b-enabled')) return false;
    syncSettings();
    return bankDirty() || JSON.stringify(settings) !== rulesSnap;
  }

  /* ------------------------------- loading ------------------------------ */

  async function load() {
    const data = await API.get('/api/teacher/battles');
    settings = data.settings;
    banks = data.banks || {};
    recent = data.recent || [];
    draft = (await API.get('/api/teacher/battles/bank/' + tab)).questions.map(mapInQuestion);
    loaded = true;
    snapBank = true; snapRules = true;
  }

  async function render(el) {
    host = el || host;
    if (!loaded) {
      host.innerHTML = `<div class="t-card empty">${t('common.loading')}</div>`;
      try { await load(); } catch (e) { host.innerHTML = `<div class="t-card empty">${esc(e.message)}</div>`; return; }
    }
    paint();
  }

  /* -------------------------------- paint ------------------------------- */

  function paint() {
    host.innerHTML = `
      <div class="t-head">
        <div><h1>${t('t.bTitle')}</h1><div class="sub">${t('t.bSub')}</div></div>
      </div>
      ${settingsCard()}
      ${bankCard()}
      ${logCard()}`;
    takeSnaps();
  }

  function settingsCard() {
    const cards = DIFFS.map((d, i) => `
      <article class="gcard b-diff b-${d}${d === tab ? ' on' : ''}">
        <header>
          <span class="hexa">${'<i></i>'.repeat(i + 1)}</span>
          <div><h2>${esc(tDiff(d))}</h2><span class="sub">${t('t.bBankCount', { n: banks[d] || 0 })}</span></div>
        </header>
        <div class="b-set">
          <label><span>${ICON.coin(16)} ${t('t.bStakeCol')}</span>
            <input class="t-input b-stake" data-d="${d}" type="number" min="1" value="${settings.stakes[d]}"></label>
          <label><span>${ICON.timer(16)} ${t('t.bTimeCol')}</span>
            <input class="t-input b-time" data-d="${d}" type="number" min="0" value="${settings.timeLimits[d]}"></label>
        </div>
        <div class="gcard-acts"><button class="tbtn ghost" onclick="TB.openBank('${d}')">${t('t.bOpenBank')}</button></div>
      </article>`).join('');
    const rule = (id, name, hint, value, attrs) => `
      <label class="b-rule"><span class="t-label">${t(name)}</span>
        <input class="t-input" id="${id}" type="number" ${attrs} value="${value}">
        <span class="sub">${t(hint)}</span></label>`;

    return `
      <div class="gcards gcards-3">${cards}</div>
      <p class="sub b-note">${t('t.bStakeHint')}</p>
      <div class="t-card b-rules">
        <label class="b-switch">
          <input type="checkbox" id="b-enabled" ${settings.enabled ? 'checked' : ''}><i aria-hidden="true"></i>
          <span><b>${t('t.bEnabled')}</b><small>${t('t.bEnabledHint')}</small></span>
        </label>
        <div class="b-ruleset">
          ${rule('b-per', 't.bPerBattle', 't.bPerBattleHint', settings.questionsPerBattle, 'min="1" max="5"')}
          ${rule('b-cooldown', 't.bCooldown', 't.bCooldownHint', settings.cooldownMinutes, 'min="0"')}
          ${rule('b-daily', 't.bDailyLimit', 't.bDailyLimitHint', settings.dailyLimit, 'min="0"')}
        </div>
        <button class="tbtn" onclick="TB.saveSettings()">${t('t.bSaveSettings')}</button>
      </div>`;
  }

  function bankCard() {
    const tabs = DIFFS.map((d) =>
      `<button class="tbtn sm ${d === tab ? 'indigo' : 'ghost'}" onclick="TB.setTab('${d}')">
         ${esc(tDiff(d))} <span class="t-count">${banks[d] || 0}</span>
       </button>`).join('');

    return `
      <div class="t-card" id="bBank">
        <div class="t-head" style="margin:0 0 8px;align-items:center">
          <h3 style="margin:0">${t('t.bBank')} — ${esc(tDiff(tab))}</h3>
          <div class="q-types">${tabs}</div>
        </div>
        <div class="sub" style="margin-bottom:10px">${t('t.bBankHint')}</div>
        ${draft.length ? '' : `<div class="empty">${t('t.bBankEmpty')}</div>`}
        <div id="bqList">${draft.map((q, i) => questionCard(q, i)).join('')}</div>
        <div class="editor-actions" style="margin-top:12px">
          <button class="tbtn ghost" onclick="TB.addQuestion()">${t('t.bAddQ')}</button>
          <button class="tbtn ghost" onclick="TB.aiGenerate()">${t('t.aiButton')}</button>
          <button class="tbtn indigo" onclick="TB.saveBank()">${t('t.bSaveBank')}</button>
        </div>
        <div class="sub" style="margin-top:8px">${t('t.bSaveBankHint')}</div>
      </div>`;
  }

  function logCard() {
    if (!recent.length) {
      return `<div class="t-card"><h3 style="margin-top:0">${t('t.bLog')}</h3><div class="empty">${t('t.bNoLog')}</div></div>`;
    }
    const rows = recent.map((b) => {
      const line = b.status === 'open'
        ? `${esc(b.attackerName)} → ${esc(b.defenderName)}`
        : b.status === 'won'
          ? t('t.bBeat', { a: esc(b.attackerName), b: esc(b.defenderName) })
          : t('t.bLostTo', { a: esc(b.attackerName), b: esc(b.defenderName) });
      const tag = b.status === 'open' ? t('t.bOpen') : b.status === 'won' ? t('t.bWon') : t('t.bLost');
      return `
        <tr>
          <td><span class="tl-who"><span class="av">${avatarHtml(b.attackerAvatar, 26)}</span> ${line}</span></td>
          <td>${esc(tDiff(b.difficulty))}</td>
          <td><span class="t-pill ${b.status === 'won' ? 'pub' : 'draft'}">${esc(tag)}</span></td>
          <td>${t('t.bCoinsMoved', { n: b.coinsMoved })}</td>
          <td class="sub">${esc(fmtWhen(b.startedAt))}</td>
        </tr>`;
    }).join('');
    return `
      <div class="t-card">
        <h3 style="margin-top:0">${t('t.bLog')}</h3>
        <div class="t-tablewrap"><table class="t-table"><tbody>${rows}</tbody></table></div>
      </div>`;
  }

  /* ------------------------------- editor ------------------------------- */

  function blankQuestion(type) {
    return {
      _id: uid(),
      type: type || 'mcq',
      question: '',
      points: 1,
      explanation: '',
      choices: ['', ''],
      correctIndex: 0,
      correctIndexes: [],
      accepted: [],
      caseSensitive: false,
      table: { columns: ['', ''], rows: [{ cells: [{ text: '', blank: false, answer: '' }, { text: '', blank: true, answer: '' }] }] },
    };
  }

  function mapInQuestion(q) {
    const b = blankQuestion(q.type);
    b._id = q.id || b._id;
    b.type = q.type;
    b.question = q.question || '';
    b.points = q.points == null ? 1 : q.points;
    b.explanation = q.explanation || '';
    if (q.choices) b.choices = q.choices.slice();
    if (q.correctIndex != null) b.correctIndex = q.correctIndex;
    if (q.correctIndexes) b.correctIndexes = q.correctIndexes.slice();
    if (q.accepted) b.accepted = q.accepted.slice();
    b.caseSensitive = !!q.caseSensitive;
    if (q.table) b.table = JSON.parse(JSON.stringify(q.table));
    return b;
  }

  /* Every question in the bank used to be fully expanded at once: three banks
     of six questions made a four-thousand-pixel page where a teacher scrolled
     past five editors to reach the sixth.

     The <details> element IS the .qcard, not a wrapper around it. That matters:
     `readBank` finds cards with `:scope > .qcard` and `readCard` reads their
     fields with `:scope > .q-text`, so a wrapper would silently break saving
     while looking perfectly fine. Collapsed content stays in the DOM, so every
     one of those reads still works whether a question is open or shut.

     A blank question opens automatically — that is one a teacher just added
     and is about to type into. */
  function questionCard(q, i) {
    const isNew = !String(q.question || '').trim();
    const label = isNew ? t('t.bNewQuestion') : q.question;
    return `
      <details class="qcard" data-qid="${esc(q._id)}" ${isNew ? 'open' : ''}>
        <summary class="qcard-sum">
          <span class="qcard-sum-n">${i + 1}</span>
          <span class="qcard-sum-q">${escapeHtml(label)}</span>
          <span class="qcard-sum-meta">${esc(TYPE_LABEL[q.type]())} · ${q.points}</span>
        </summary>
        <div class="qcard-head">
          <div class="q-types">
            ${TYPES.map((ty) => `<button class="tbtn sm ${q.type === ty ? 'indigo' : 'ghost'}" onclick="TB.setType('${esc(q._id)}','${ty}')">${esc(TYPE_LABEL[ty]())}</button>`).join('')}
          </div>
          <button class="tbtn sm danger" onclick="TB.removeQuestion('${esc(q._id)}')" aria-label="${esc(t('common.delete'))}">${ICON.trash(14)}</button>
        </div>
        <textarea class="t-area q-text" rows="2" placeholder="${esc(t('t.chQuestionPh'))}">${esc(q.question)}</textarea>
        ${questionBody(q)}
        <div class="t-grid-2">
          <div>
            <label class="t-label">${t('t.chPoints')}</label>
            <input class="t-input q-points" type="number" min="0" value="${q.points}">
          </div>
          <div>
            <label class="t-label">${t('t.chExplain')}</label>
            <input class="t-input q-explain" value="${esc(q.explanation)}">
          </div>
        </div>
      </details>`;
  }

  function questionBody(q) {
    if (q.type === 'mcq' || q.type === 'multi') {
      const multi = q.type === 'multi';
      return `
        <div class="q-choices">
          ${q.choices.map((c, i) => `
            <div class="q-choice">
              <input type="${multi ? 'checkbox' : 'radio'}" name="bok-${esc(q._id)}" class="q-ok" data-i="${i}"
                ${multi ? (q.correctIndexes.includes(i) ? 'checked' : '') : (q.correctIndex === i ? 'checked' : '')}>
              <input class="t-input q-choice-text" data-i="${i}" value="${esc(c)}" placeholder="${esc(t('t.choicePh', { n: i + 1 }))}">
              <button class="tbtn sm ghost" onclick="TB.removeChoice('${esc(q._id)}',${i})">${ICON.close(13)}</button>
            </div>`).join('')}
        </div>
        <button class="tbtn sm ghost" onclick="TB.addChoice('${esc(q._id)}')">${t('t.addChoice')}</button>`;
    }
    if (q.type === 'short') {
      return `
        <label class="t-label">${t('t.chAccepted')}</label>
        <input class="t-input q-accepted" value="${esc((q.accepted || []).join(', '))}" placeholder="${esc(t('t.chAcceptedPh'))}">
        <label class="t-check"><input type="checkbox" class="q-case" ${q.caseSensitive ? 'checked' : ''}> ${t('t.chCaseSensitive')}</label>`;
    }
    if (q.type === 'table') {
      const cols = q.table.columns || [];
      return `
        <label class="t-label">${t('t.chTableCols')}</label>
        <div class="q-cols">
          ${cols.map((c, i) => `<input class="t-input q-col" data-i="${i}" value="${esc(c)}">`).join('')}
          <button class="tbtn sm ghost" onclick="TB.addCol('${esc(q._id)}')">＋</button>
        </div>
        <div class="q-table-rows">
          ${(q.table.rows || []).map((r, ri) => `
            <div class="q-row" data-ri="${ri}">
              ${(r.cells || []).map((cell, ci) => `
                <div class="q-cell">
                  <input class="t-input q-cell-text" data-ri="${ri}" data-ci="${ci}" value="${esc(cell.text)}" placeholder="${esc(t('t.chCellTextPh'))}" ${cell.blank ? 'disabled' : ''}>
                  <label class="t-check"><input type="checkbox" class="q-cell-blank" data-ri="${ri}" data-ci="${ci}" ${cell.blank ? 'checked' : ''}> ${t('t.chCellBlank')}</label>
                  <input class="t-input q-cell-answer" data-ri="${ri}" data-ci="${ci}" value="${esc(cell.answer || '')}" placeholder="${esc(t('t.chCellAnswerPh'))}" ${cell.blank ? '' : 'disabled'}>
                </div>`).join('')}
              <button class="tbtn sm ghost" onclick="TB.removeRow('${esc(q._id)}',${ri})">${ICON.close(13)}</button>
            </div>`).join('')}
        </div>
        <button class="tbtn sm ghost" onclick="TB.addRow('${esc(q._id)}')">${t('t.chAddRow')}</button>`;
    }
    return '';
  }

  /* ---- reading the editor DOM back into the draft ---- */

  const findQ = (id) => draft.find((q) => q._id === id);

  function readCard(el) {
    const q = findQ(el.dataset.qid);
    if (!q) return;
    q.question = el.querySelector(':scope > .q-text').value;
    q.points = parseInt(el.querySelector(':scope > .t-grid-2 .q-points').value, 10) || 0;
    q.explanation = el.querySelector(':scope > .t-grid-2 .q-explain').value;

    if (q.type === 'mcq' || q.type === 'multi') {
      q.choices = [...el.querySelectorAll(':scope .q-choice-text')].map((i) => i.value);
      const oks = [...el.querySelectorAll(':scope .q-ok')];
      if (q.type === 'mcq') {
        const picked = oks.findIndex((i) => i.checked);
        q.correctIndex = picked === -1 ? 0 : picked;
      } else {
        q.correctIndexes = oks.map((i, idx) => (i.checked ? idx : -1)).filter((i) => i >= 0);
      }
    } else if (q.type === 'short') {
      q.accepted = el.querySelector(':scope .q-accepted').value.split(',').map((s) => s.trim()).filter(Boolean);
      q.caseSensitive = el.querySelector(':scope .q-case').checked;
    } else if (q.type === 'table') {
      q.table.columns = [...el.querySelectorAll(':scope .q-col')].map((i) => i.value);
      el.querySelectorAll(':scope .q-cell-text').forEach((inp) => {
        const { ri, ci } = inp.dataset;
        q.table.rows[ri].cells[ci].text = inp.value;
      });
      el.querySelectorAll(':scope .q-cell-blank').forEach((inp) => {
        const { ri, ci } = inp.dataset;
        q.table.rows[ri].cells[ci].blank = inp.checked;
      });
      el.querySelectorAll(':scope .q-cell-answer').forEach((inp) => {
        const { ri, ci } = inp.dataset;
        q.table.rows[ri].cells[ci].answer = inp.value;
      });
    }
  }

  /** The pane re-renders on every structural change, so read the DOM first. */
  function syncDraft() {
    const list = document.getElementById('bqList');
    if (list) list.querySelectorAll(':scope > .qcard').forEach(readCard);
  }

  /** Read the rules pane, so switching tabs never loses a typed stake. */
  function syncSettings() {
    if (!document.getElementById('b-enabled')) return;
    settings.enabled = document.getElementById('b-enabled').checked;
    document.querySelectorAll('.b-stake').forEach((i) => {
      settings.stakes[i.dataset.d] = parseInt(i.value, 10) || settings.stakes[i.dataset.d];
    });
    document.querySelectorAll('.b-time').forEach((i) => {
      settings.timeLimits[i.dataset.d] = Math.max(0, parseInt(i.value, 10) || 0);
    });
    settings.questionsPerBattle = parseInt(document.getElementById('b-per').value, 10) || 1;
    settings.cooldownMinutes = Math.max(0, parseInt(document.getElementById('b-cooldown').value, 10) || 0);
    settings.dailyLimit = Math.max(0, parseInt(document.getElementById('b-daily').value, 10) || 0);
  }

  const mutate = (fn) => { syncSettings(); syncDraft(); fn(); paint(); };

  const addQuestion = () => mutate(() => draft.push(blankQuestion('mcq')));
  const removeQuestion = (id) => mutate(() => { draft = draft.filter((q) => q._id !== id); });
  const setType = (id, ty) => mutate(() => { const q = findQ(id); if (q) q.type = ty; });
  const addChoice = (id) => mutate(() => { const q = findQ(id); if (q && q.choices.length < 8) q.choices.push(''); });
  const removeChoice = (id, i) => mutate(() => {
    const q = findQ(id);
    if (!q || q.choices.length <= 2) return;
    q.choices.splice(i, 1);
    if (q.correctIndex >= q.choices.length) q.correctIndex = 0;
    q.correctIndexes = (q.correctIndexes || []).filter((x) => x !== i).map((x) => (x > i ? x - 1 : x));
  });
  const addCol = (id) => mutate(() => {
    const q = findQ(id);
    if (!q || q.table.columns.length >= 8) return;
    q.table.columns.push('');
    q.table.rows.forEach((r) => r.cells.push({ text: '', blank: false, answer: '' }));
  });
  const addRow = (id) => mutate(() => {
    const q = findQ(id);
    if (!q || q.table.rows.length >= 20) return;
    q.table.rows.push({ cells: q.table.columns.map(() => ({ text: '', blank: false, answer: '' })) });
  });
  const removeRow = (id, ri) => mutate(() => {
    const q = findQ(id);
    if (q && q.table.rows.length > 1) q.table.rows.splice(ri, 1);
  });

  /** Draft question -> the payload the server expects (drops the private _id). */
  function outQuestion(q) {
    const out = { id: q._id, type: q.type, question: q.question, points: q.points, explanation: q.explanation };
    if (q.type === 'mcq') { out.choices = q.choices; out.correctIndex = q.correctIndex; }
    else if (q.type === 'multi') { out.choices = q.choices; out.correctIndexes = q.correctIndexes; }
    else if (q.type === 'short') { out.accepted = q.accepted; out.caseSensitive = q.caseSensitive; }
    else if (q.type === 'table') { out.table = q.table; }
    return out;
  }

  /* ------------------------------- actions ------------------------------ */

  /** Switching difficulty saves nothing — load that bank fresh. */
  /** From a difficulty card: that bank, brought into view. */
  async function openBank(d) {
    await setTab(d);
    if (tab === d) document.getElementById('bBank').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function setTab(d) {
    syncSettings();
    if (d === tab) return;
    if (bankDirty() && !window.confirm(t('t.unsavedBank'))) return;
    try {
      const qs = (await API.get('/api/teacher/battles/bank/' + d)).questions.map(mapInQuestion);
      tab = d;
      draft = qs;
      snapBank = true;
      paint();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function saveSettings() {
    syncSettings();
    syncDraft();
    try {
      const r = await API.post('/api/teacher/battles/settings', {
        enabled: settings.enabled,
        stakes: settings.stakes,
        timeLimits: settings.timeLimits,
        questionsPerBattle: settings.questionsPerBattle,
        cooldownMinutes: settings.cooldownMinutes,
        dailyLimit: settings.dailyLimit,
      });
      settings = r.settings;
      snapRules = true;
      toast(t('t.bSettingsSaved'), 'good');
      paint();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function saveBank() {
    syncSettings();
    syncDraft();
    try {
      const r = await API.post('/api/teacher/battles/bank/' + tab, { questions: draft.map(outQuestion) });
      draft = r.questions.map(mapInQuestion);
      banks[tab] = r.questions.length;
      snapBank = true;
      toast(t('t.bBankSaved'), 'good');
      if (r.dropped) toast(t('t.bDropped', { n: r.dropped }), 'bad');
      paint();
    } catch (e) { toast(e.message, 'bad'); }
  }

  /**
   * ✨ Have Kru CJ write questions for the difficulty currently on screen.
   *
   * They are appended to the draft, not saved: the teacher still has to read
   * them and press Save Bank, which is the only path that reaches students.
   */
  function aiGenerate() {
    syncSettings();
    syncDraft();
    TAI.open({
      target: 'battle',
      difficulty: tab,
      types: TYPES,
      onInsert: (questions) => {
        questions.forEach((q) => draft.push(mapInQuestion(q)));
        paint();
      },
    });
  }

  const api = {
    setTab, openBank, saveSettings, saveBank, aiGenerate,
    addQuestion, removeQuestion, setType, addChoice, removeChoice, addCol, addRow, removeRow,
  };
  window.TB = api;

  return { render, reset, isDirty };
})();
