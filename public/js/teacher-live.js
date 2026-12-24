/**
 * Teacher Console — Live Quiz.
 *
 * Driven by teacher.js like the other sections:
 *   TLive.render(hostEl)  paint the current sub-view
 *   TLive.reset()         leave the section
 *   TLive.isDirty()       an unsaved quiz set is on screen
 * Inline handlers call `window.TL`. Loaded before teacher.js.
 *
 * Three screens:
 *   home    games still running, the quiz sets, and finished games
 *   edit    build a quiz set (or bring questions in from a level or a battle bank)
 *   result  one finished game: who answered what, question by question
 *           (the answer matrix), CSV, and the gradebook column
 *
 * The game itself runs on its own page (live-host.html), opened in a new tab
 * so the console stays usable on the teacher's laptop while the projector
 * shows the game.
 */
const TLive = (() => {
  const esc = (s) => escapeHtml(s);
  const T = (k, v) => esc(t(k, v));
  const LETTERS = ['A', 'B', 'C', 'D'];
  const COLORS = ['#c92a3b', '#2462c8', '#e2a21c', '#13805e'];

  let host = null;
  let sub = 'home';
  let data = null;          // quizzes, limits, running, results
  let draft = null;         // the quiz set being edited
  let draftSnap = '';
  let problems = [];
  let result = null;        // the open finished game
  let lessons = null;       // for the import picker

  function reset() { sub = 'home'; draft = null; result = null; data = null; problems = []; }

  function isDirty() {
    if (sub !== 'edit' || !draft || !document.getElementById('tlTitle')) return false;
    sync();
    return JSON.stringify(draft) !== draftSnap;
  }

  async function render(el) {
    host = el || host;
    if (sub === 'edit' && draft) return paintEdit();
    if (sub === 'result' && result) return paintResult();
    host.innerHTML = `<div class="t-card empty">${T('common.loading')}</div>`;
    try {
      const [q, g] = await Promise.all([API.get('/api/teacher/live/quizzes'), API.get('/api/teacher/live/games')]);
      data = { ...q, ...g };
    } catch (e) {
      host.innerHTML = `<div class="t-card empty">${esc(e.message)}</div>`;
      return;
    }
    paintHome();
  }

  /* ============================== home ============================== */

  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(getLang() === 'th' ? 'th-TH' : undefined,
    { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const splitCode = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;

  function phaseLabel(g) {
    if (g.phase === 'lobby') return t('tl.phaseLobby');
    if (g.phase === 'ended') return t('tl.phaseEnded');
    return t('tl.phaseQ', { n: g.q + 1, total: g.total });
  }

  function paintHome() {
    const running = data.running || [];
    const quizzes = data.quizzes || [];
    const results = data.results || [];

    const runningCard = running.length ? `
      <div class="t-card tl-running">
        <h3 style="margin-top:0">${ICON.live(18)} ${T('tl.running')}</h3>
        ${running.map((g) => `
          <div class="tl-row">
            <span class="tl-code" aria-label="${T('live.pin')} ${g.code.split('').join(' ')}">${splitCode(g.code)}</span>
            <div class="tl-main"><b>${esc(g.title)}</b>
              <span class="sub">${esc(phaseLabel(g))} · ${T('tl.nPlayers', { n: g.players })}</span></div>
            <div class="tl-acts">
              <button class="tbtn" onclick="TL.openHost('${g.code}')">${T('tl.openHost')}</button>
              <button class="tbtn ghost" onclick="TL.discard('${g.code}')">${T('tl.discard')}</button>
            </div>
          </div>`).join('')}
      </div>` : '';

    const quizRows = quizzes.length ? quizzes.map((q) => `
      <article class="gcard gcard-dark">
        <header>
          <span class="hexa">${ICON.live(24)}</span>
          <div><h2>${esc(q.title)}</h2></div>
        </header>
        <div class="lr-meta">
          <i>${ICON.question(15)} ${T('tl.quizMeta', { n: q.count, min: Math.max(1, Math.round(q.seconds / 60)) })}</i>
          ${q.plays ? `<i>${ICON.play(15)} ${T('tl.played', { n: q.plays })}</i>` : ''}
        </div>
        <div class="gcard-acts">
          <button class="tbtn" onclick="TL.host('${esc(q.id)}')">${ICON.play(16)} ${T('tl.host')}</button>
          ${TMenu.html('live-' + q.id, [
            { label: t('t.edit'), action: `TL.edit('${esc(q.id)}')`, icon: 'pencil' },
            { label: t('tl.duplicate'), action: `TL.duplicate('${esc(q.id)}')`, icon: 'file' },
            { label: t('common.delete'), action: `TL.remove('${esc(q.id)}')`, icon: 'trash', danger: true },
          ], t('t.rowActions', { title: q.title }))}
        </div>
      </article>`).join('') : '';

    const resultRows = results.length ? `
      <div class="t-tablewrap"><table class="t-table tl-results">
        <thead><tr><th>${T('tl.colGame')}</th><th>${T('tl.colWhen')}</th><th class="num">${T('tl.colPlayers')}</th>
          <th class="num">${T('tl.colAccuracy')}</th><th>${T('tl.colWinner')}</th><th></th></tr></thead>
        <tbody>${results.map((r) => `
          <tr>
            <td><b>${esc(r.title)}</b>${r.gradebookColumnId ? ` <span class="t-pill pub">${T('tl.inGradebook')}</span>` : ''}
              <div class="sub">${T('tl.nQuestions', { n: r.questions })}</div></td>
            <td class="sub">${esc(fmtDate(r.endedAt || r.startedAt))}</td>
            <td class="num">${r.players}</td>
            <td class="num"><span class="tl-acc${r.accuracy < 50 ? ' low' : ''}">${r.accuracy}%</span></td>
            <td>${r.winner ? `<span class="tl-who">${avatarHtml(r.winner.avatar, 22)} ${esc(r.winner.name)}</span>` : '—'}</td>
            <td class="tl-td-act"><button class="tbtn sm ghost" onclick="TL.openResult('${esc(r.id)}')">${T('tl.answers')}</button></td>
          </tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${T('tl.noResults')}</div>`;

    host.innerHTML = `
      <div class="t-head">
        <div><h1>${T('tl.title')}</h1><div class="sub">${T('tl.sub')}</div></div>
        <div class="row" style="gap:8px"><button class="tbtn" onclick="TL.newQuiz()">${ICON.plus(16)} ${T('tl.newQuiz')}</button></div>
      </div>
      ${runningCard}
      <h2 class="t-h2">${T('tl.quizSets')}</h2>
      ${quizRows ? `<div class="gcards">${quizRows}</div>` : `<div class="t-card empty">${T('tl.noQuizzes')}</div>`}
      <div class="t-card">
        <h3 style="margin-top:0">${T('tl.results')}</h3>
        <p class="sub" style="margin-top:-4px">${T('tl.resultsHint')}</p>
        ${resultRows}
      </div>`;
  }

  /** Open the host screen in a new tab. The tab is opened at the click, before
      the request, so a popup blocker lets it through. */
  function openHostTab(code, tab) {
    const url = '/live-host.html?code=' + code;
    if (tab && !tab.closed) tab.location.href = url;
    else if (!window.open(url, '_blank')) location.href = url;
  }

  async function hostQuiz(id) {
    const tab = window.open('about:blank', '_blank');
    try {
      const r = await API.post('/api/teacher/live/games', { quizId: id });
      openHostTab(r.code, tab);
      toast(t('tl.started', { code: splitCode(r.code) }), 'good');
      render();
    } catch (e) {
      if (tab) tab.close();
      toast(e.message, 'bad');
    }
  }

  async function discard(code) {
    if (!confirm(t('tl.discardConfirm'))) return;
    try { await API.del('/api/teacher/live/games/' + code); render(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  async function removeQuiz(id) {
    const q = (data.quizzes || []).find((x) => x.id === id);
    if (!confirm(t('tl.deleteConfirm', { title: q ? q.title : '' }))) return;
    try { await API.del('/api/teacher/live/quizzes/' + id); toast(t('tl.deleted')); render(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  async function duplicate(id) {
    try { await API.post(`/api/teacher/live/quizzes/${id}/duplicate`); toast(t('tl.duplicated'), 'good'); render(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  /* ============================== edit ============================== */

  const blankQuestion = () => ({ question: '', image: '', choices: ['', '', '', ''], correctIndex: 0, timeLimit: 20, double: false });

  function newQuiz() {
    draft = { id: null, title: '', questions: [blankQuestion()] };
    problems = [];
    sub = 'edit';
    paintEdit(true);
  }

  async function edit(id) {
    try {
      const r = await API.get('/api/teacher/live/quizzes/' + id);
      draft = JSON.parse(JSON.stringify(r.quiz));
      problems = [];
      sub = 'edit';
      paintEdit(true);
    } catch (e) { toast(e.message, 'bad'); }
  }

  /** Read the form back into the draft. */
  function sync() {
    const title = document.getElementById('tlTitle');
    if (!title || !draft) return;
    draft.title = title.value;
    document.querySelectorAll('.tl-q').forEach((card) => {
      const i = Number(card.dataset.i);
      const q = draft.questions[i];
      if (!q) return;
      q.question = card.querySelector('.tl-qtext').value;
      q.image = card.querySelector('.tl-qimg').value.trim();
      q.timeLimit = Number(card.querySelector('.tl-qtime').value);
      q.double = card.querySelector('.tl-qdouble').checked;
      q.choices = [...card.querySelectorAll('.tl-choice')].map((c) => c.value);
      const picked = card.querySelector('.tl-correct:checked');
      q.correctIndex = picked ? Number(picked.value) : 0;
    });
  }

  function limitOptions(sel) {
    return (data && data.limits ? data.limits : [5, 10, 15, 20, 30, 45, 60, 90, 120])
      .map((s) => `<option value="${s}" ${s === sel ? 'selected' : ''}>${T('tl.seconds', { n: s })}</option>`).join('');
  }

  function questionCard(q, i, n) {
    const choices = q.choices.map((c, j) => `
      <div class="tl-choice-row">
        <label class="tl-correct-lbl" title="${T('tl.markCorrect')}">
          <input type="radio" class="tl-correct" name="tlc-${i}" value="${j}" ${q.correctIndex === j ? 'checked' : ''}
            aria-label="${T('tl.correctAria', { letter: LETTERS[j] })}">
          <span class="tl-swatch" style="background:${COLORS[j]}">${LETTERS[j]}</span>
        </label>
        <input class="t-input tl-choice" value="${esc(c)}" maxlength="200" placeholder="${T('tl.choicePh', { letter: LETTERS[j] })}">
        ${q.choices.length > 2 ? `<button type="button" class="iconbtn" onclick="TL.dropChoice(${i},${j})" aria-label="${T('tl.removeChoice', { letter: LETTERS[j] })}" title="${T('tl.removeChoice', { letter: LETTERS[j] })}">${ICON.close(13)}</button>` : '<span class="iconbtn-gap"></span>'}
      </div>`).join('');
    return `
      <div class="t-card tl-q" data-i="${i}">
        <div class="tl-q-head">
          <b class="tl-q-n">${T('tl.qN', { n: i + 1 })}</b>
          <span class="grow"></span>
          <label class="tl-inline">${ICON.timer(15)} <select class="t-input tl-qtime" aria-label="${T('tl.timeLimit')}">${limitOptions(q.timeLimit)}</select></label>
          <label class="tl-inline"><input type="checkbox" class="tl-qdouble" ${q.double ? 'checked' : ''}> ${T('tl.double')}</label>
          <button type="button" class="iconbtn" onclick="TL.moveQ(${i},-1)" ${i === 0 ? 'disabled' : ''} aria-label="${T('t.moveUp')}" title="${T('t.moveUp')}">${ICON.up(15)}</button>
          <button type="button" class="iconbtn" onclick="TL.moveQ(${i},1)" ${i === n - 1 ? 'disabled' : ''} aria-label="${T('t.moveDown')}" title="${T('t.moveDown')}">${ICON.down(15)}</button>
          <button type="button" class="iconbtn" onclick="TL.dropQ(${i})" aria-label="${T('tl.removeQ')}" title="${T('tl.removeQ')}">${ICON.trash(15)}</button>
        </div>
        <textarea class="t-input t-area tl-qtext" rows="2" maxlength="600" placeholder="${T('tl.questionPh')}">${esc(q.question)}</textarea>
        <div class="tl-choices">${choices}</div>
        <div class="tl-q-foot">
          ${q.choices.length < 4 ? `<button type="button" class="tbtn ghost sm" onclick="TL.addChoice(${i})">${ICON.plus(14)} ${T('tl.addChoice')}</button>` : ''}
          <input class="t-input tl-qimg" value="${esc(q.image || '')}" placeholder="${T('tl.imagePh')}" aria-label="${T('tl.imagePh')}">
        </div>
      </div>`;
  }

  function paintEdit(snap) {
    const qs = draft.questions;
    host.innerHTML = `
      <div class="t-head">
        <div><h1>${draft.id ? T('tl.editTitle') : T('tl.newQuiz')}</h1><div class="sub">${T('tl.editSub')}</div></div>
        <div class="row" style="gap:8px">
          <button class="tbtn ghost" onclick="TL.cancel()">${T('common.cancel')}</button>
          <button class="tbtn" onclick="TL.save()">${T('common.save')}</button>
        </div>
      </div>
      ${problems.length ? `<div class="t-card tl-problems" role="alert"><b>${T('tl.notReady')}</b>
        <ul>${problems.map((p) => `<li>${T(p.key, { n: p.n })}</li>`).join('')}</ul></div>` : ''}
      <div class="t-card">
        <label class="t-label" for="tlTitle">${T('tl.quizTitle')}</label>
        <input class="t-input" id="tlTitle" maxlength="80" value="${esc(draft.title)}" placeholder="${T('tl.quizTitlePh')}">
        <p class="sub" style="margin:8px 0 0">${T('tl.qCount', { n: qs.length, max: 60 })} · ${T('tl.scoringHint')}</p>
      </div>
      ${qs.map((q, i) => questionCard(q, i, qs.length)).join('')}
      <div class="row" style="gap:8px;margin:4px 0 30px">
        <button class="tbtn ghost" onclick="TL.addQ()" ${qs.length >= 60 ? 'disabled' : ''}>${ICON.plus(16)} ${T('tl.addQ')}</button>
        <button class="tbtn ghost" onclick="TL.openImport()">${ICON.book(16)} ${T('tl.import')}</button>
        <span style="flex:1"></span>
        <button class="tbtn" onclick="TL.save()">${T('common.save')}</button>
      </div>`;
    if (snap) draftSnap = JSON.stringify(draft);
  }

  function mutate(fn) { sync(); fn(); paintEdit(false); }
  const addQ = () => mutate(() => { if (draft.questions.length < 60) draft.questions.push(blankQuestion()); });
  const dropQ = (i) => mutate(() => { draft.questions.splice(i, 1); if (!draft.questions.length) draft.questions.push(blankQuestion()); });
  const moveQ = (i, d) => mutate(() => {
    const j = i + d;
    if (j < 0 || j >= draft.questions.length) return;
    [draft.questions[i], draft.questions[j]] = [draft.questions[j], draft.questions[i]];
  });
  const addChoice = (i) => mutate(() => { const q = draft.questions[i]; if (q.choices.length < 4) q.choices.push(''); });
  const dropChoice = (i, j) => mutate(() => {
    const q = draft.questions[i];
    if (q.choices.length <= 2) return;
    q.choices.splice(j, 1);
    if (q.correctIndex === j) q.correctIndex = 0;
    else if (q.correctIndex > j) q.correctIndex--;
  });

  function cancel() {
    if (isDirty() && !confirm(t('t.unsavedLeave'))) return;
    draft = null; sub = 'home'; render();
  }

  async function save() {
    sync();
    // Blank rows at the end of a choice list are left out, not an error.
    const body = {
      title: draft.title,
      questions: draft.questions.map((q) => {
        let choices = q.choices.slice();
        let correct = q.correctIndex;
        while (choices.length > 2 && !choices[choices.length - 1].trim() && correct < choices.length - 1) choices.pop();
        if (correct >= choices.length) correct = 0;
        return { ...q, choices, correctIndex: correct };
      }),
    };
    try {
      const r = draft.id
        ? await API.put('/api/teacher/live/quizzes/' + draft.id, body)
        : await API.post('/api/teacher/live/quizzes', body);
      draft = r.quiz;
      draftSnap = JSON.stringify(draft);
      problems = [];
      toast(t('tl.saved'), 'good');
      sub = 'home'; draft = null;
      render();
    } catch (e) {
      // The server lists what is missing; show the list, keep what was typed.
      problems = (e.data && e.data.problems) || [];
      toast(problems.length ? t('tl.notReady') : e.message, 'bad');
      paintEdit(false);
    }
  }

  /* ---- import from a level or a battle bank ---- */
  async function openImport() {
    sync();
    if (!lessons) {
      try { lessons = (await API.get('/api/teacher/lessons')).lessons; } catch { lessons = []; }
    }
    openModal(`
      <h2 style="margin-top:0">${T('tl.import')}</h2>
      <p class="sub">${T('tl.importHint')}</p>
      <label class="t-label" for="tlSrc">${T('tl.importFrom')}</label>
      <select class="t-input" id="tlSrc" onchange="TL.importSrc()">
        <option value="pre">${T('tl.srcPre')}</option>
        <option value="post">${T('tl.srcPost')}</option>
        <option value="battle">${T('tl.srcBattle')}</option>
      </select>
      <div id="tlSrcLevel" style="margin-top:10px">
        <label class="t-label" for="tlLevel">${T('tl.level')}</label>
        <select class="t-input" id="tlLevel">${lessons.map((l, i) => `<option value="${esc(l.id)}">${i + 1}. ${chem(l.title)}</option>`).join('')}</select>
      </div>
      <div id="tlSrcDiff" style="margin-top:10px" hidden>
        <label class="t-label" for="tlDiff">${T('tl.difficulty')}</label>
        <select class="t-input" id="tlDiff">
          <option value="">${T('tl.allDiff')}</option>
          ${['easy', 'medium', 'hard'].map((d) => `<option value="${d}">${esc(tDiff(d))}</option>`).join('')}
        </select>
      </div>
      <div class="editor-actions" style="margin-top:16px;display:flex;gap:8px;justify-content:flex-end">
        <button class="tbtn ghost" onclick="closeModal()">${T('common.cancel')}</button>
        <button class="tbtn" onclick="TL.runImport()">${T('tl.importGo')}</button>
      </div>`);
  }

  function importSrc() {
    const battle = document.getElementById('tlSrc').value === 'battle';
    document.getElementById('tlSrcLevel').hidden = battle;
    document.getElementById('tlSrcDiff').hidden = !battle;
  }

  async function runImport() {
    const source = document.getElementById('tlSrc').value;
    const body = source === 'battle'
      ? { source, difficulty: document.getElementById('tlDiff').value }
      : { source, lessonId: document.getElementById('tlLevel').value };
    try {
      const r = await API.post('/api/teacher/live/import', body);
      closeModal();
      // An untouched blank first question is replaced, not kept above the import.
      const blank = (q) => !q.question.trim() && q.choices.every((c) => !c.trim());
      draft.questions = draft.questions.filter((q) => !blank(q));
      const room = 60 - draft.questions.length;
      draft.questions.push(...r.questions.slice(0, room).map((q) => ({ ...q, id: undefined })));
      if (!draft.questions.length) draft.questions.push(blankQuestion());
      paintEdit(false);
      const added = Math.min(room, r.questions.length);
      toast(r.skipped ? t('tl.importedSkipped', { n: added, skipped: r.skipped }) : t('tl.imported', { n: added }), added ? 'good' : 'bad');
    } catch (e) { toast(e.message, 'bad'); }
  }

  /* ============================== result ============================== */

  async function openResult(id) {
    try {
      result = (await API.get('/api/teacher/live/results/' + id)).result;
      sub = 'result';
      paintResult();
    } catch (e) { toast(e.message, 'bad'); }
  }

  function paintResult() {
    const r = result;
    const qs = r.questions;
    const possible = r.players.length * qs.length;   // a blank counts against, as on the big screen
    const acc = possible ? Math.round((r.totals.correct / possible) * 100) : 0;
    const perQ = qs.map((q, i) => {
      let right = 0, total = 0;
      r.players.forEach((p) => { const a = p.answers[i]; if (a) { total++; if (a.correct) right++; } });
      return { right, total, pct: r.players.length ? Math.round((right / r.players.length) * 100) : 0 };
    });

    const head = `<tr>
        <th class="gb-sticky tl-mx-name">${T('tl.colStudent')}</th>
        <th class="num">${T('tl.colRank')}</th>
        <th class="num">${T('tl.colScore')}</th>
        ${qs.map((q, i) => `<th class="tl-mx-q" title="${esc(q.question)}">${i + 1}</th>`).join('')}
        <th class="num">${T('tl.colRight')}</th>
      </tr>
      <tr class="tl-mx-key">
        <th class="gb-sticky tl-mx-name">${T('tl.key')}</th><th></th><th></th>
        ${qs.map((q) => `<th><span class="tl-letter">${LETTERS[q.correctIndex]}</span></th>`).join('')}
        <th class="num">/${qs.length}</th>
      </tr>`;
    const body = r.players.map((p) => `
      <tr>
        <td class="gb-sticky tl-mx-name"><span class="tl-who">${avatarHtml(p.avatar, 22)} ${esc(p.name)}</span></td>
        <td class="num">${p.rank}</td>
        <td class="num">${p.score.toLocaleString()}</td>
        ${qs.map((q, i) => {
          const a = p.answers[i];
          if (!a) return `<td class="tl-cell none" title="${T('tl.noAnswerCell')}">–</td>`;
          const tip = `${LETTERS[a.choice]}: ${q.choices[a.choice] || ''} · ${(a.ms / 1000).toFixed(1)}s`;
          return `<td class="tl-cell ${a.correct ? 'ok' : 'no'}" title="${esc(tip)}">${LETTERS[a.choice]}</td>`;
        }).join('')}
        <td class="num"><b>${p.correct}</b>/${qs.length}</td>
      </tr>`).join('');
    const foot = `<tr class="tl-mx-foot">
        <td class="gb-sticky tl-mx-name">${T('tl.pctRight')}</td><td></td><td></td>
        ${perQ.map((x) => `<td class="${x.pct < 50 ? 'low' : ''}">${x.pct}%</td>`).join('')}
        <td></td></tr>`;

    host.innerHTML = `
      <div class="t-head">
        <div>
          <button class="tbtn ghost sm" onclick="TL.back()">${ICON.back(14)} ${T('tl.title')}</button>
          <h1 style="margin-top:8px">${esc(r.title)}</h1>
          <div class="sub">${esc(fmtDate(r.endedAt || r.startedAt))} · ${T('tl.nPlayers', { n: r.players.length })} · ${T('tl.nQuestions', { n: qs.length })}</div>
        </div>
        <div class="row" style="gap:8px">
          <button class="tbtn ghost" onclick="TL.csv()">${ICON.table(16)} ${T('tl.csv')}</button>
          <button class="tbtn" onclick="TL.toGradebook()">${ICON.table(16)} ${T(r.gradebookColumnId ? 'tl.gbUpdate' : 'tl.gbSend')}</button>
          ${TMenu.html('live-result', [
            { label: t('common.delete'), action: `TL.removeResult('${esc(r.id)}')`, icon: 'trash', danger: true },
          ])}
        </div>
      </div>
      <div class="tl-stats">
        <div class="t-card"><b>${r.players.length}</b><span>${T('tl.colPlayers')}</span></div>
        <div class="t-card"><b>${acc}%</b><span>${T('tl.colAccuracy')}</span></div>
        <div class="t-card ok"><b>${r.totals.correct}</b><span>${T('tl.totalRight')}</span></div>
        <div class="t-card no"><b>${r.totals.wrong}</b><span>${T('tl.totalWrong')}</span></div>
      </div>
      <div class="t-card">
        <h3 style="margin-top:0">${T('tl.matrix')}</h3>
        <p class="sub" style="margin-top:-4px">${T('tl.matrixHint')}</p>
        ${r.players.length
          ? `<div class="gb-wrap"><table class="gb-table tl-matrix"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>`
          : `<div class="empty">${T('tl.noPlayers')}</div>`}
      </div>
      <div class="t-card">
        <h3 style="margin-top:0">${T('tl.questions')}</h3>
        <ol class="tl-qlist">${qs.map((q, i) => {
          const counts = q.choices.map(() => 0);
          r.players.forEach((p) => { const a = p.answers[i]; if (a && counts[a.choice] != null) counts[a.choice]++; });
          return `<li>
            <div class="tl-qlist-q">${chem(q.question)} <span class="tl-acc${perQ[i].pct < 50 ? ' low' : ''}">${perQ[i].pct}%</span></div>
            <div class="tl-qlist-c">${q.choices.map((c, j) => `
              <span class="${j === q.correctIndex ? 'key' : ''}"><i style="background:${COLORS[j]}">${LETTERS[j]}</i> ${chem(c)} <b>${counts[j]}</b></span>`).join('')}</div>
          </li>`;
        }).join('')}</ol>
      </div>`;
  }

  function back() { result = null; sub = 'home'; render(); }

  async function toGradebook() {
    try {
      const r = await API.post(`/api/teacher/live/results/${result.id}/gradebook`);
      result.gradebookColumnId = r.column.id;
      toast(t('tl.gbDone', { name: r.column.name }), 'good');
      paintResult();
    } catch (e) { toast(e.message, 'bad'); }
  }

  async function removeResult(id) {
    if (!confirm(t('tl.deleteResultConfirm'))) return;
    try { await API.del('/api/teacher/live/results/' + id); back(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  function csv() {
    const r = result;
    const cell = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const rows = [
      [t('tl.colRank'), t('tl.colStudent'), t('tl.colScore'), t('tl.colRight'), t('tl.totalWrong'), ...r.questions.map((q, i) => 'Q' + (i + 1))],
      ['', t('tl.key'), '', '', '', ...r.questions.map((q) => LETTERS[q.correctIndex])],
      ...r.players.map((p) => [p.rank, p.name, p.score, p.correct, p.wrong,
        ...r.questions.map((q, i) => (p.answers[i] ? LETTERS[p.answers[i].choice] : ''))]),
    ];
    // A byte-order mark, so Excel opens Thai names as Thai.
    const blob = new Blob(['﻿' + rows.map((x) => x.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `live-${(r.title || 'quiz').replace(/[^\w฀-๿-]+/g, '_').slice(0, 40)}-${String(r.endedAt || '').slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  window.TL = {
    newQuiz, edit, duplicate, remove: removeQuiz, host: hostQuiz, openHost: (c) => openHostTab(c), discard,
    addQ, dropQ, moveQ, addChoice, dropChoice, cancel, save, openImport, importSrc, runImport,
    openResult, back, toGradebook, removeResult, csv,
  };
  return { render, reset, isDirty };
})();
