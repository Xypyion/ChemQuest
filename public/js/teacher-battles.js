/**
 * Teacher Console — 🤺 Coin Battles.
 *
 * Driven by teacher.js exactly like teacher-quests.js:
 *   TBattles.render(hostEl)  — paint the page that is open
 *   TBattles.reset(page)     — forget everything (called when the nav changes)
 *   TBattles.hash()          — this page's address, for syncHash()
 * Inline handlers call `window.TB`. Loaded before teacher.js.
 *
 * A menu, and one page for each thing behind it, every one with its own address:
 *   #battles            the three fights, and the way to everything else
 *   #battles/easy       that fight: its stake, its clock, its questions
 *   #battles/rules      limits that hold for all three
 *   #battles/written    questions students wrote for each other
 *   #battles/log        who fought whom
 *
 * The question editor has the same four auto-markable types as teacher-quests.js,
 * because a battle pays out the instant a student answers and nothing may wait
 * for marking.
 */
const TBattles = (() => {
  const DIFFS = ['easy', 'medium', 'hard'];
  const PAGES = [...DIFFS, 'rules', 'written', 'log'];
  const TYPES = ['mcq', 'multi', 'short', 'table'];
  const LETTERS = 'ABCDEFGH';
  const TYPE_LABEL = {
    mcq: () => t('t.qTypeMcq'),
    multi: () => t('t.qTypeMulti'),
    short: () => t('t.qTypeShort'),
    table: () => t('t.qTypeTable'),
  };

  const esc = (s) => escapeHtml(s);
  const uid = () => 'b' + Math.random().toString(36).slice(2, 9);

  let host = null;
  let page = '';         // '' is the menu
  let settings = null;
  let banks = {};        // difficulty -> count
  let recent = [];
  let duels = [];        // questions students wrote
  let draft = [];        // the bank being edited, as editor questions
  let at = 0;            // the question on screen
  let loaded = false;
  let removing = null;   // the student question whose Delete was pressed once
  let shown = 20;        // student questions on screen

  const isDiff = () => DIFFS.includes(page);
  const hash = () => '#battles' + (page ? '/' + page : '');

  function reset(to) {
    loaded = false; draft = []; at = 0; snap = null; removing = null; shown = 20;
    page = PAGES.includes(to) ? to : '';
  }

  /* Unsaved-changes check (see "UNSAVED CHANGES" in teacher.js): what the page
     holds now against what it held when it was painted from the server. */
  let snap = null;
  const state = () => { sync(); return JSON.stringify([settings, draft]); };
  const isDirty = () => loaded && (isDiff() || page === 'rules') && !!host && !!host.querySelector('[data-tb]') && state() !== snap;

  /* ------------------------------- loading ------------------------------ */

  async function load() {
    const [data, d, bank] = await Promise.all([
      API.get('/api/teacher/battles'),
      page && page !== 'written' ? { duels } : API.get('/api/teacher/battles/duels'),
      isDiff() ? API.get('/api/teacher/battles/bank/' + page) : { questions: [] },
    ]);
    settings = data.settings;
    banks = data.banks || {};
    recent = data.recent || [];
    duels = d.duels || [];
    draft = bank.questions.map(mapInQuestion);
    at = 0;
    loaded = true;
  }

  async function render(el) {
    host = el || host;
    if (!loaded) {
      const want = page;
      host.innerHTML = `<div class="t-card empty">${t('common.loading')}</div>`;
      try { await load(); } catch (e) { host.innerHTML = `<div class="t-card empty">${esc(e.message)}</div>`; return; }
      if (want !== page || !host.isConnected) return;      // moved on while it loaded
      paint();
      snap = state();
      return;
    }
    paint();
  }

  /** Open one of the pages, leaving the last one in the browser's history. */
  function go(to) {
    if (isDirty() && !window.confirm(t('t.unsavedLeave'))) return;
    reset(to);
    history.pushState(null, '', location.pathname + location.search + hash());
    syncHash();                                            // teacher.js keeps note of where we are
    render();
    window.scrollTo({ top: 0 });
  }

  /* -------------------------------- paint ------------------------------- */

  function paint() {
    if (isDiff()) return paintFight();
    if (page === 'rules') return paintRules();
    if (page === 'written') return paintWritten();
    if (page === 'log') return paintLog();
    paintMenu();
  }

  const top = (title, sub, extra = '') => `
    <div class="t-head">
      <div>
        <button class="tbtn ghost tb-back" onclick="TB.go('')">${ICON.left(16)} ${t('t.bTitle')}</button>
        <h1>${esc(title)}</h1>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}
      </div>${extra}
    </div>`;

  const clock = (d) => (settings.timeLimits[d] ? t('t.bSecs', { n: settings.timeLimits[d] }) : t('battle.noTimer'));

  function paintMenu() {
    const waiting = duels.filter((d) => d.status === 'pending').length;
    const way = (to, icon, title, sub) => `
      <button class="mode" onclick="TB.go('${to}')"><span class="hexa">${ICON[icon](22)}</span>
        <span class="mode-words"><b>${esc(title)}</b><span>${esc(sub)}</span></span></button>`;
    host.innerHTML = `
      <div class="t-head">
        <div><h1>${t('t.bTitle')}</h1><div class="sub">${t('t.bMenuSub')}</div></div>
        <label class="b-switch">
          <input type="checkbox" id="b-enabled" ${settings.enabled ? 'checked' : ''}><i aria-hidden="true"></i>
          <span><b id="bOn">${t(settings.enabled ? 't.bIsOn' : 't.bIsOff')}</b><small>${t('t.bEnabledHint')}</small></span>
        </label>
      </div>
      <div class="tb-fights">
        ${DIFFS.map((d, i) => `
          <button class="tb-fight b-${d}" onclick="TB.go('${d}')">
            ${ICON.rings(i + 1)}
            <span class="tb-fight-name">${esc(tDiff(d))}</span>
            <span class="tb-fight-facts">
              <span>${ICON.coin(20)} ${esc(t('battle.stakeLabel', { n: settings.stakes[d] }))}</span>
              <span>${ICON.timer(20)} ${esc(clock(d))}</span>
              <span>${ICON.question(20)} ${esc(banks[d] ? t('t.bQCount', { n: banks[d] }) : t('t.bQNone'))}</span>
            </span>
            <span class="tb-fight-go">${t('t.bOpenFight')}</span>
          </button>`).join('')}
      </div>
      <div class="tb-ways">
        ${way('rules', 'sliders', t('t.bRules'), t('t.bRulesSub'))}
        ${way('written', 'pen', t('t.bWritten'), duels.length ? t('t.bWrittenSub', { n: duels.length, w: waiting }) : t('t.bWrittenNone'))}
        ${way('log', 'battle', t('t.bLog'), recent.length ? t('t.bLogSub', { n: recent.length }) : t('t.bNoLog'))}
      </div>`;
    host.querySelector('#b-enabled').addEventListener('change', flip);
  }

  /** The switch on the menu works at once: there is no Save next to it. */
  async function flip(e) {
    const box = e.target;
    box.disabled = true;
    try {
      settings = (await API.post('/api/teacher/battles/settings', { enabled: box.checked })).settings;
      toast(t(settings.enabled ? 't.bIsOn' : 't.bIsOff'), 'good');
    } catch (err) { toast(err.message, 'bad'); }
    box.disabled = false; box.checked = settings.enabled;
    const says = document.getElementById('bOn');
    if (says) says.textContent = t(settings.enabled ? 't.bIsOn' : 't.bIsOff');
  }

  /* ---- one fight: the stake, the clock and the questions ---- */

  function paintFight() {
    const d = page, q = draft[at];
    host.innerHTML = `
      ${top(tDiff(d), t('t.bFightSub'))}
      <div class="tb-page b-${d}" data-tb>
        <div class="tb-set">
          <label><span>${ICON.coin(18)} ${t('t.bStakeCol')}</span>
            <input class="t-input" id="b-stake" type="number" min="1" value="${settings.stakes[d]}"></label>
          <label><span>${ICON.timer(18)} ${t('t.bTimeCol')}</span>
            <input class="t-input" id="b-time" type="number" min="0" value="${settings.timeLimits[d]}"></label>
          <p>${t('t.bStakeHint')} ${t('t.bTimeHint')}</p>
        </div>
        <div class="tb-strip" role="group" aria-label="${esc(t('t.bBank'))}">
          ${draft.map((x, i) => `<button class="qt" data-i="${i}" ${i === at ? 'aria-current="true"' : ''} onclick="TB.show(${i})" aria-label="${esc(t('ch.qLabel', { n: i + 1 }))}">${i + 1}</button>`).join('')}
          <button class="qt qt-add" onclick="TB.addQuestion()">${ICON.plus(14)} ${t('t.bAddOne')}</button>
          <button class="qt qt-add" onclick="TB.aiGenerate()">${t('t.aiButton')}</button>
        </div>
        ${q ? `
          <div class="tb-desk">
            <div id="bqList">${questionCard(q, at)}</div>
            <aside class="tb-see"><h2>${t('t.bSee')}</h2><div class="tb-see-card" id="bSee"></div></aside>
          </div>`
          : `<div class="t-card empty">${t('t.bBankEmpty2')}</div>`}
        <div class="tb-save">
          <span class="sub">${t('t.bBankHint2', { n: settings.questionsPerBattle })}</span>
          <button class="tbtn" id="bSave" onclick="TB.saveFight()">${t('t.bSaveFight')}</button>
        </div>
      </div>`;
    markGaps();
    paintSee();
    const list = host.querySelector('#bqList');
    if (list) list.addEventListener('input', () => { syncDraft(); markGaps(); paintSee(); });
    if (list) list.addEventListener('change', () => { syncDraft(); paintSee(); });
    const now = host.querySelector('.tb-strip [aria-current]');
    if (now) now.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** What still stops a question from being used in a fight, or ''. */
  function gap(q) {
    if (!q.question.trim() && !q.image) return 'bt.missQuestion';
    if (q.type === 'mcq' || q.type === 'multi') {
      if (q.choices.filter((c) => c.trim()).length < 2) return 'bt.missChoices';
      const right = q.type === 'mcq' ? [q.correctIndex] : q.correctIndexes;
      return right.length && right.every((i) => (q.choices[i] || '').trim()) ? '' : 't.bMissRight';
    }
    if (q.type === 'short') return q.accepted.length ? '' : 't.bMissAnswer';
    const blanks = q.table.rows.flatMap((r) => r.cells).filter((c) => c.blank);
    return blanks.length && blanks.every((c) => (c.answer || '').trim()) ? '' : 't.bMissBlank';
  }
  /** Added and never touched: dropped on save without a word. */
  const untouched = (q) => !q.question.trim() && !q.image && !q.choices.some((c) => c.trim()) && !q.accepted.length
    && !q.table.rows.some((r) => r.cells.some((c) => (c.text || c.answer || '').trim()));

  function markGaps() {
    host.querySelectorAll('.tb-strip [data-i]').forEach((b) => {
      const q = draft[b.dataset.i], bad = gap(q);
      b.classList.toggle('is-empty', !!bad);
      b.title = bad ? t(bad) : q.question;
    });
  }

  /** The question as a student gets it in the fight, following every keystroke. */
  function paintSee() {
    const el = host.querySelector('#bSee'), q = draft[at];
    if (!el || !q) return;
    const right = (i) => (q.type === 'multi' ? q.correctIndexes.includes(i) : q.correctIndex === i);
    let body = '';
    if (q.type === 'mcq' || q.type === 'multi') {
      body = `<ul>${q.choices.map((c, i) => (c.trim() ? `<li class="${right(i) ? 'right' : ''}"><span>${LETTERS[i]}</span>${chem(c)}${right(i) ? ICON.check(18) : ''}</li>` : '')).join('')}</ul>`;
    } else if (q.type === 'short') {
      body = `<p class="tb-see-line">${q.accepted.length ? `${ICON.check(18)} ${q.accepted.map(chem).join(' · ')}` : esc(t('ch.shortPh'))}</p>`;
    } else {
      body = `<div class="t-tablewrap"><table><thead><tr>${q.table.columns.map((c) => `<th>${chem(c)}</th>`).join('')}</tr></thead><tbody>
        ${q.table.rows.map((r) => `<tr>${r.cells.map((c) => (c.blank ? `<td class="right">${chem(c.answer || '…')}</td>` : `<td>${chem(c.text)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    el.innerHTML = `
      <div class="tb-see-top"><b>${esc(tDiff(page))}</b><span>${ICON.coin(18)} ${esc(host.querySelector('#b-stake').value)}</span></div>
      ${q.image ? `<img src="${esc(q.image)}" alt="">` : ''}
      <p class="tb-see-q">${q.question.trim() ? chem(q.question) : `<span class="sub">${esc(t('bt.previewEmpty'))}</span>`}</p>${body}
      <p class="sub">${t('t.bSeeHint')}</p>`;
  }

  /* ---- rules for all three ---- */

  function paintRules() {
    const rule = (id, icon, name, hint, value, attrs) => `
      <label class="gcard tb-rule"><header><span class="hexa">${ICON[icon](22)}</span><h2>${t(name)}</h2></header>
        <input class="t-input" id="${id}" type="number" ${attrs} value="${value}">
        <span class="sub">${t(hint)}</span></label>`;
    host.innerHTML = `
      ${top(t('t.bRules'), t('t.bRulesSub'))}
      <div data-tb>
        <div class="gcards gcards-3">
          ${rule('b-per', 'question', 't.bPerBattle', 't.bPerBattleHint', settings.questionsPerBattle, 'min="1" max="5"')}
          ${rule('b-cooldown', 'timer', 't.bCooldown', 't.bCooldownHint', settings.cooldownMinutes, 'min="0"')}
          ${rule('b-daily', 'battle', 't.bDailyLimit', 't.bDailyLimitHint', settings.dailyLimit, 'min="0"')}
        </div>
        <button class="tbtn" onclick="TB.saveRules()">${t('t.bSaveSettings')}</button>
      </div>`;
  }

  /* ---- questions students wrote for each other ---- */

  /* The only place where something a student wrote is put in front of another
     student. Kru CJ filters it; the teacher is the one who can read it all and
     take one down. */
  function paintWritten() {
    const state = (d) => (d.status !== 'answered' ? t('t.bDuel.' + d.status)
      : t(d.defenderWon ? 't.bDuelRight' : 't.bDuelWrong', { name: d.defenderName, n: d.coinsMoved }));
    host.innerHTML = `
      ${top(t('t.bWritten'), t('t.bWrittenHint'))}
      ${duels.length ? `<div class="tb-duels">
        ${duels.slice(0, shown).map((d) => `
          <article class="gcard b-${d.difficulty}">
            <header>
              <span class="tb-pair">${avatarHtml(d.challengerAvatar, 44)}${avatarHtml(d.defenderAvatar, 44)}</span>
              <div><h2>${esc(d.challengerName)} → ${esc(d.defenderName)}</h2>
                <span class="sub">${esc(tDiff(d.difficulty))} · ${ICON.coin(14)} ${d.stake} · ${esc(fmtWhen(d.createdAt))}</span></div>
            </header>
            <p class="tb-duel-q">${chem(d.question)}</p>
            <p><b>${t('t.bAnswerIs')}</b> ${chem(d.expected || '—')}</p>
            ${d.review && d.review.feedback ? `<p class="sub"><b>${t('t.bCjSaid')}</b> ${esc(d.review.feedback)}</p>` : ''}
            <div class="tb-duel-foot"><span class="t-pill ${d.status === 'answered' ? 'pub' : 'draft'}">${esc(state(d))}</span>
              <button class="tbtn sm ${removing === d.id ? 'danger' : 'ghost'}" onclick="TB.removeDuel('${esc(d.id)}')">${ICON.trash(14)} ${t(removing === d.id ? 't.bDeleteSure' : 'common.delete')}</button></div>
          </article>`).join('')}</div>
        ${duels.length > shown ? `<button class="tbtn ghost tb-more" onclick="TB.more()">${t('t.bMore', { n: duels.length - shown })}</button>` : ''}`
        : `<div class="t-card empty">${t('t.bWrittenNone')}</div>`}`;
  }

  const more = () => { shown += 20; paint(); };

  /** First press asks, second deletes. */
  async function removeDuel(id) {
    if (removing !== id) { removing = id; paint(); return; }
    removing = null;
    try {
      await API.del('/api/teacher/battles/duels/' + id);
      duels = duels.filter((d) => d.id !== id);
      toast(t('t.bDuelGone'), 'good');
    } catch (e) { toast(e.message, 'bad'); }
    if (page === 'written') paint();
  }

  /* ---- the log ---- */

  function paintLog() {
    const rows = recent.map((b) => {
      const line = b.status === 'open' ? `${esc(b.attackerName)} → ${esc(b.defenderName)}`
        : t(b.status === 'won' ? 't.bBeat' : 't.bLostTo', { a: esc(b.attackerName), b: esc(b.defenderName) });
      const tag = t(b.status === 'open' ? 't.bOpen' : b.status === 'won' ? 't.bWon' : 't.bLost');
      return `
        <li class="gcard b-${b.difficulty}">
          <span class="tb-pair">${avatarHtml(b.attackerAvatar, 40)}${avatarHtml(b.defenderAvatar, 40)}</span>
          <div><b>${line}</b><span class="sub">${esc(tDiff(b.difficulty))} · ${esc(fmtWhen(b.startedAt))}</span></div>
          <span class="t-pill ${b.status === 'won' ? 'pub' : 'draft'}">${esc(tag)}</span>
          <span class="tb-moved">${ICON.coin(18)} ${b.coinsMoved}</span>
        </li>`;
    }).join('');
    host.innerHTML = `${top(t('t.bLog'), t('t.bLogHint'))}
      ${rows ? `<ul class="tb-log">${rows}</ul>` : `<div class="t-card empty">${t('t.bNoLog')}</div>`}`;
  }

  /* ------------------------------- editor ------------------------------- */

  function blankQuestion(type) {
    return {
      _id: uid(),
      type: type || 'mcq',
      question: '',
      points: 1,
      explanation: '',
      image: '',
      choices: ['', '', '', ''],
      correctIndex: -1,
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
    b.image = q.image || '';
    if (q.choices) b.choices = q.choices.slice();
    if (q.correctIndex != null) b.correctIndex = q.correctIndex;
    if (q.correctIndexes) b.correctIndexes = q.correctIndexes.slice();
    if (q.accepted) b.accepted = q.accepted.slice();
    b.caseSensitive = !!q.caseSensitive;
    if (q.table) b.table = JSON.parse(JSON.stringify(q.table));
    return b;
  }

  /* One question on screen at a time, picked on the numbered strip. The others
     wait in `draft`, so only the card on screen is ever read back. */
  function questionCard(q, i) {
    return `
      <section class="qcard" data-qid="${esc(q._id)}">
        <div class="qcard-head">
          <h2 class="tb-qn">${t('ch.qLabel', { n: i + 1 })}</h2>
          <div class="q-types">
            ${TYPES.map((ty) => `<button class="tbtn sm ${q.type === ty ? 'indigo' : 'ghost'}" aria-pressed="${q.type === ty}" onclick="TB.setType('${esc(q._id)}','${ty}')">${esc(TYPE_LABEL[ty]())}</button>`).join('')}
          </div>
          <button class="tbtn sm danger" onclick="TB.removeQuestion('${esc(q._id)}')" aria-label="${esc(t('common.delete'))}">${ICON.trash(14)}</button>
        </div>
        <textarea class="t-area q-text" rows="3" aria-label="${esc(t('t.chQuestionPh'))}" placeholder="${esc(t('t.chQuestionPh'))}">${esc(q.question)}</textarea>
        ${questionBody(q)}
        <div class="t-grid-2">
          <div>
            <label class="t-label" for="bqPts">${t('t.chPoints')}</label>
            <input class="t-input q-points" id="bqPts" type="number" min="0" value="${q.points}">
          </div>
          <div>
            <label class="t-label" for="bqWhy">${t('t.chExplain')}</label>
            <input class="t-input q-explain" id="bqWhy" value="${esc(q.explanation)}">
          </div>
        </div>
      </section>`;
  }

  function questionBody(q) {
    if (q.type === 'mcq' || q.type === 'multi') {
      const multi = q.type === 'multi';
      return `
        <div class="q-choices">
          ${q.choices.map((c, i) => `
            <div class="q-choice">
              <input type="${multi ? 'checkbox' : 'radio'}" name="bok-${esc(q._id)}" class="q-ok" data-i="${i}" aria-label="${esc(t('bt.markRight', { l: LETTERS[i] }))}"
                ${multi ? (q.correctIndexes.includes(i) ? 'checked' : '') : (q.correctIndex === i ? 'checked' : '')}>
              <input class="t-input q-choice-text" data-i="${i}" value="${esc(c)}" placeholder="${esc(t('t.choicePh', { n: i + 1 }))}">
              <button class="tbtn sm ghost" onclick="TB.removeChoice('${esc(q._id)}',${i})" aria-label="${esc(t('common.delete'))} ${LETTERS[i]}">${ICON.close(13)}</button>
            </div>`).join('')}
        </div>
        <button class="tbtn sm ghost" onclick="TB.addChoice('${esc(q._id)}')">${t('t.addChoice')}</button>`;
    }
    if (q.type === 'short') {
      return `
        <label class="t-label">${t('t.chAccepted')}</label>
        <textarea class="t-area q-accepted" rows="3" placeholder="${esc(t('t.chAcceptedPh'))}">${esc((q.accepted || []).join('\n'))}</textarea>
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
        q.correctIndex = picked;
      } else {
        q.correctIndexes = oks.map((i, idx) => (i.checked ? idx : -1)).filter((i) => i >= 0);
      }
    } else if (q.type === 'short') {
      q.accepted = el.querySelector(':scope .q-accepted').value.split('\n').map((s) => s.trim()).filter(Boolean);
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

  /** The page re-renders on every structural change, so read it first. */
  function syncDraft() {
    const card = host && host.querySelector('#bqList > .qcard');
    if (card) readCard(card);
  }
  const num = (id, low, was) => {
    const n = parseInt(document.getElementById(id).value, 10);
    return Number.isFinite(n) ? Math.max(low, n) : was;
  };
  function sync() {
    if (isDiff() && document.getElementById('b-stake')) {
      settings.stakes[page] = num('b-stake', 1, settings.stakes[page]);
      settings.timeLimits[page] = num('b-time', 0, settings.timeLimits[page]);
      syncDraft();
    } else if (page === 'rules' && document.getElementById('b-per')) {
      settings.questionsPerBattle = num('b-per', 1, settings.questionsPerBattle);
      settings.cooldownMinutes = num('b-cooldown', 0, settings.cooldownMinutes);
      settings.dailyLimit = num('b-daily', 0, settings.dailyLimit);
    }
  }

  const mutate = (fn) => { sync(); fn(); paint(); };

  const show = (i) => mutate(() => { at = i; });
  const addQuestion = () => {
    mutate(() => { draft.push(blankQuestion('mcq')); at = draft.length - 1; });
    host.querySelector('.q-text').focus();
  };
  const removeQuestion = (id) => mutate(() => {
    draft = draft.filter((q) => q._id !== id);
    at = Math.max(0, Math.min(at, draft.length - 1));
  });
  const setType = (id, ty) => mutate(() => { const q = findQ(id); if (q) q.type = ty; });
  const addChoice = (id) => mutate(() => { const q = findQ(id); if (q && q.choices.length < 8) q.choices.push(''); });
  const removeChoice = (id, i) => mutate(() => {
    const q = findQ(id);
    if (!q || q.choices.length <= 2) return;
    q.choices.splice(i, 1);
    if (q.correctIndex === i) q.correctIndex = -1;                 // the right one is gone: say so, never guess
    else if (q.correctIndex > i) q.correctIndex -= 1;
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
    const out = { id: q._id, type: q.type, question: q.question, points: q.points, explanation: q.explanation, image: q.image };
    if (q.type === 'mcq') { out.choices = q.choices; out.correctIndex = q.correctIndex; }
    else if (q.type === 'multi') { out.choices = q.choices; out.correctIndexes = q.correctIndexes; }
    else if (q.type === 'short') { out.accepted = q.accepted; out.caseSensitive = q.caseSensitive; }
    else if (q.type === 'table') { out.table = q.table; }
    return out;
  }

  /* ------------------------------- actions ------------------------------ */

  async function saveRules() {
    sync();
    try {
      settings = (await API.post('/api/teacher/battles/settings', {
        questionsPerBattle: settings.questionsPerBattle,
        cooldownMinutes: settings.cooldownMinutes,
        dailyLimit: settings.dailyLimit,
      })).settings;
      toast(t('t.bSettingsSaved'), 'good');
      paint(); snap = state();
    } catch (e) { toast(e.message, 'bad'); }
  }

  /** One Save for everything on a fight's page: stake, clock and questions. */
  async function saveFight() {
    sync();
    draft = draft.filter((q) => !untouched(q));
    at = Math.max(0, Math.min(at, draft.length - 1));
    /* The server drops a question it cannot mark. Dropping work a teacher typed
       is the wrong way to say so: stop here and show the one that needs a hand. */
    const stuck = draft.findIndex(gap);
    if (stuck >= 0) {
      at = stuck; paint();
      toast(t('t.bStuck', { n: stuck + 1, why: t(gap(draft[stuck])) }), 'bad');
      return;
    }
    const d = page, btn = document.getElementById('bSave');
    btn.disabled = true;
    try {
      const r = await API.post('/api/teacher/battles/bank/' + d, { questions: draft.map(outQuestion) });
      const s = await API.post('/api/teacher/battles/settings', { stakes: settings.stakes, timeLimits: settings.timeLimits });
      if (page !== d) return;
      settings = s.settings;
      draft = r.questions.map(mapInQuestion);
      banks[d] = r.questions.length;
      at = Math.max(0, Math.min(at, draft.length - 1));
      toast(t('t.bFightSaved'), 'good');
      if (r.dropped) toast(t('t.bDropped', { n: r.dropped }), 'bad');
      paint(); snap = state();
    } catch (e) { toast(e.message, 'bad'); btn.disabled = false; }
  }

  /**
   * ✨ Have Kru CJ write questions for this fight.
   *
   * They are appended to the draft, not saved: the teacher still has to read
   * them and press Save, which is the only path that reaches students.
   */
  function aiGenerate() {
    sync();
    TAI.open({
      target: 'battle',
      difficulty: page,
      types: TYPES,
      onInsert: (questions) => {
        sync();
        draft = draft.filter((q) => !untouched(q));
        at = draft.length;
        questions.forEach((q) => draft.push(mapInQuestion(q)));
        paint();
      },
    });
  }

  window.TB = {
    go, show, more, saveRules, saveFight, aiGenerate, removeDuel,
    addQuestion, removeQuestion, setType, addChoice, removeChoice, addCol, addRow, removeRow,
  };

  return { render, reset, isDirty, hash };
})();
