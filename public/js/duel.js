/**
 * Duels: write your own question and send it to a classmate.
 *
 * The other half of js/battle.js, which owns the page and the arena. A raid has
 * you answering the teacher's questions; a duel has you WRITING one, getting it
 * past Kru CJ, and making a classmate answer it. If they get it right they take
 * your stake; if they get it wrong you take theirs. Declining costs nothing.
 *
 *   Duel.paintWrite(host, { foe, level, stake })   the writing screen
 *   Duel.paintInbox(host)                          questions for me, and mine still waiting
 *
 * The opponent and the stake are already chosen by the time the writing screen
 * opens, so it asks for one thing only: the question.
 *
 * The form's fields reuse `.ch-input` / `.ch-area`: that is what the chemistry
 * key bar (js/chemkey.js) hooks onto, so a student writing "Fe2(SO4)3" gets the
 * subscript pad here for free.
 *
 * Load AFTER i18n.js, avatar.js, api.js, character.js and qrender.js, BEFORE battle.js.
 */
const Duel = (() => {
  const TYPES = ['mcq', 'multi', 'short'];
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];
  const MAX_CHOICES = 5;

  let data = { duels: [], openSent: 0, maxOpen: 3 };
  let host = null;
  let target = null;      // { foe, level, stake }
  let draft = null;       // the question being written
  let review = null;      // Kru CJ's verdict on it
  let draftId = null;     // set once approved, and what /duels is sent
  let busy = false;

  async function load() { data = await API.get('/api/battles/duels'); return data; }

  const incoming = () => data.duels.filter((d) => d.direction === 'received' && d.status === 'pending');
  const sent = () => data.duels.filter((d) => d.direction === 'sent' && d.status === 'pending');

  /** Finished duels, as rows for the history screen. */
  function settledRows() {
    return data.duels.filter((d) => d.status !== 'pending').map((d) => ({
      at: d.createdAt, face: d.opponentAvatar, coins: d.coinsMoved, text: duelLine(d),
      win: d.outcome ? d.outcome === 'win' : null,
    }));
  }

  /** One line of history, written from this student's side. */
  function duelLine(d) {
    const name = d.opponentName, mine = d.direction === 'sent';
    if (d.status === 'declined') return t(mine ? 'duel.logTheyDeclined' : 'duel.logIDeclined', { name });
    if (d.status === 'cancelled') return t('duel.logCancelled', { name });
    if (d.status === 'expired') return t('duel.logExpired', { name });
    return t(`duel.log${mine ? 'Sent' : 'Got'}${d.outcome === 'win' ? 'Win' : 'Loss'}`, { name });
  }

  /* --------------------------------- inbox --------------------------------- */

  function paintInbox(el) {
    host = el;
    const forMe = incoming(), mine = sent();
    host.innerHTML = `
      <div class="bt bt-list">
        <div class="bt-top">${Battle.backLink('#', t('bt.toArena'))}</div>
        <h1 class="bt-title">${escapeHtml(t('bt.inbox'))}</h1>
        ${forMe.length ? `
          <div class="bt-calls">${forMe.map((d) => `
            <article class="bt-callcard is-${d.difficulty}">
              <span class="bt-portrait">${avatarHtml(d.opponentAvatar, 120)}</span>
              <h2>${escapeHtml(t('duel.fromName', { name: d.opponentName }))}</h2>
              <p class="bt-callcard-stake">${escapeHtml(tDiff(d.difficulty))} · ${ICON.coin(18)} ${d.stake}</p>
              <p>${escapeHtml(t('bt.clockStarts'))}</p>
              <div class="bt-callcard-do">
                <button class="btn" data-open="${escapeHtml(d.id)}">${escapeHtml(t('duel.answerIt'))}</button>
                ${twoTap('decline', d.id, 'duel.decline')}
              </div>
            </article>`).join('')}</div>`
          : `<div class="q-empty"><div class="q-empty-ruby">${renderRuby('happy', { size: 120, float: true })}</div><p>${escapeHtml(t('duel.noneIncoming'))}</p></div>`}
        ${mine.length ? `
          <h2 class="bt-sub">${escapeHtml(t('duel.waitingTitle'))}</h2>
          <ul class="bt-rows">${mine.map((d) => `
            <li>
              <span class="bt-row-face">${avatarHtml(d.opponentAvatar, 46)}</span>
              <span class="bt-row-main"><b>${escapeHtml(t('duel.toName', { name: d.opponentName }))}</b><small>${chem(d.question)}</small></span>
              <span class="bt-row-coins">${d.stake} ${ICON.coin(18)}</span>
              ${twoTap('cancel', d.id, 'duel.cancel')}
            </li>`).join('')}</ul>` : ''}
      </div>`;
    host.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => open(b.dataset.open, b)));
    host.querySelectorAll('[data-reply]').forEach((b) => b.addEventListener('click', () => {
      // First tap asks, second does it. No browser box in the middle of a game.
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = t('bt.sure'); return; }
      reply(b.dataset.id, b.dataset.reply);
    }));
  }

  const twoTap = (kind, id, label) =>
    `<button class="btn ghost" data-reply="${kind}" data-id="${escapeHtml(id)}">${escapeHtml(t(label))}</button>`;

  async function open(id, btn) {
    if (busy) return;
    busy = true; btn.disabled = true;
    try {
      const { duel: d } = await API.post(`/api/battles/duels/${id}/open`, {});
      Fight.set({
        foe: { name: d.challengerName, avatar: d.challengerAvatar },
        stake: d.stake,
        deadline: d.answerBy ? Date.parse(d.answerBy) : null,
        line: t('duel.answerSub', { name: d.challengerName, n: d.stake }),
        questions: [d.question],
        send: (answers) => API.post(`/api/battles/duels/${id}/answer`, { answers }),
      });
      Battle.go('#fight');
    } catch (e) {
      toast(Battle.reasonText(e.message), 'bad');
      await Battle.refresh();
      Battle.go('#inbox');
    } finally { busy = false; }
  }

  async function reply(id, kind) {
    if (busy) return;
    busy = true;
    try {
      await API.post(`/api/battles/duels/${id}/${kind}`, {});
      toast(t(kind === 'decline' ? 'duel.declined' : 'duel.cancelled'), 'good');
    } catch (e) { toast(Battle.reasonText(e.message), 'bad'); }
    finally { busy = false; await Battle.refresh(); Battle.go('#inbox'); }
  }

  /* --------------------------------- writing -------------------------------- */

  const blank = () => ({ type: 'mcq', question: '', choices: ['', '', '', ''], correctIndex: -1, correctIndexes: [], accepted: '' });

  /* The words survive a refresh, or going back to pick someone else. Kept for
     this tab and this student only. */
  const KEY = () => 'cq_duel_' + (API.user() || {}).id;
  const keep = () => { try { sessionStorage.setItem(KEY(), JSON.stringify({ draft, review, draftId })); } catch { /* private mode */ } };
  function recall() {
    try { ({ draft, review, draftId } = JSON.parse(sessionStorage.getItem(KEY())) || {}); } catch { draft = null; }
    if (!draft) reset();
  }
  function reset() { draft = blank(); review = null; draftId = null; sessionStorage.removeItem(KEY()); }

  /** Once Kru CJ has approved it the question is frozen: change it and it is checked again. */
  const locked = () => !!(review && review.ok);

  function paintWrite(el, to) {
    host = el; target = to;
    if (!draft) recall();
    const { foe, level, stake } = target;
    const why = foe.can[level].duel;
    const lock = locked() || busy ? 'disabled' : '';
    host.innerHTML = `
      <div class="bt bt-write is-${level}">
        <div class="bt-top">${Battle.backLink('#' + level, t('bt.changeFoe'))}
          <span class="bt-chip">${escapeHtml(tDiff(level))} · ${ICON.coin(17)} ${stake}</span></div>
        <h1 class="bt-title">${escapeHtml(t('duel.writeTitle'))}</h1>
        <div class="bt-desk">
          <form class="bt-form" id="btForm" autocomplete="off">
            <p class="bt-topic">${escapeHtml(t('duel.topicNote'))}</p>
            <fieldset class="bt-types">
              <legend>${escapeHtml(t('duel.typeLabel'))}</legend>
              ${TYPES.map((ty) => `<label><input type="radio" name="dtype" value="${ty}" ${draft.type === ty ? 'checked' : ''} ${lock}><span>${escapeHtml(t('duel.type.' + ty))}</span></label>`).join('')}
            </fieldset>
            <label class="bt-label" for="dq">${escapeHtml(t('duel.questionLabel'))}</label>
            <textarea class="ch-area" id="dq" rows="4" placeholder="${escapeHtml(t('duel.questionPh'))}" ${lock}>${escapeHtml(draft.question)}</textarea>
            ${answerFields(lock)}
          </form>
          <aside class="bt-see">
            <h2 class="bt-label">${escapeHtml(t('bt.theySee', { name: foe.name }))}</h2>
            <div class="bt-card">
              <div class="bt-card-top"><span class="bt-vsface">${avatarHtml((API.user() || {}).avatar, 46)}<i>VS</i>${avatarHtml(foe.avatar, 46)}</span>
                <span class="bt-pot-coins">${ICON.coin(20)} ${stake}</span></div>
              <div id="btPreview"></div>
            </div>
            <div id="btVerdict">${verdictHtml()}</div>
            <div class="bt-send">
              ${why ? `<p class="bt-no">${escapeHtml(Battle.reasonText(why, foe, level))}</p>`
                : locked()
                  ? `<button class="btn bt-go" id="dSend" ${busy ? 'disabled' : ''}>${escapeHtml(t('bt.sendTo', { name: foe.name }))}</button>
                     <button class="btn ghost" id="dEdit" ${busy ? 'disabled' : ''}>${escapeHtml(t('duel.editAgain'))}</button>`
                  : `<button class="btn bt-go" id="dCheck" ${busy ? 'disabled' : ''}>${escapeHtml(t(busy ? 'duel.checking' : 'duel.check'))}</button>`}
            </div>
          </aside>
        </div>
      </div>`;
    paintPreview();

    const form = host.querySelector('#btForm');
    form.addEventListener('submit', (e) => e.preventDefault());
    form.addEventListener('input', () => { read(); keep(); paintPreview(); });
    host.querySelectorAll('[name=dtype]').forEach((r) => r.addEventListener('change', () => {
      read(); draft.type = r.value; keep(); repaint();
      host.querySelector(`[name=dtype][value=${r.value}]`).focus({ preventScroll: true });
    }));
    on('#dAdd', () => { read(); draft.choices.push(''); keep(); repaint(); host.querySelector(`.bt-choice:last-child .ch-input`).focus(); });
    on('#dCheck', check); on('#dSend', send);
    on('#dEdit', () => { review = null; draftId = null; keep(); repaint(); host.querySelector('#dq').focus(); });
  }
  const repaint = () => paintWrite(host, target);
  const on = (sel, fn) => { const el = host.querySelector(sel); if (el) el.addEventListener('click', fn); };

  function answerFields(lock) {
    if (draft.type === 'short') {
      return `
        <label class="bt-label" for="da">${escapeHtml(t('duel.acceptedLabel'))}</label>
        <input class="ch-input" id="da" value="${escapeHtml(draft.accepted)}" placeholder="${escapeHtml(t('duel.acceptedPh'))}" ${lock}>
        <p class="bt-help">${escapeHtml(t('duel.acceptedHint'))}</p>`;
    }
    const multi = draft.type === 'multi';
    const right = (i) => (multi ? draft.correctIndexes.includes(i) : draft.correctIndex === i);
    return `
      <fieldset class="bt-choices">
        <legend>${escapeHtml(t('duel.choicesLabel'))}</legend>
        <p class="bt-help">${escapeHtml(t(multi ? 'duel.choicesHintMulti' : 'duel.choicesHint'))}</p>
        ${draft.choices.map((c, i) => `
          <div class="bt-choice">
            <label class="bt-right"><input type="${multi ? 'checkbox' : 'radio'}" name="dok" data-i="${i}" ${right(i) ? 'checked' : ''} ${lock}
              aria-label="${escapeHtml(t('bt.markRight', { l: LETTERS[i] }))}"><span>${LETTERS[i]}</span></label>
            <input class="ch-input" data-choice="${i}" value="${escapeHtml(c)}" placeholder="${escapeHtml(t('duel.choicePh', { n: i + 1 }))}"
              aria-label="${escapeHtml(t('duel.choicePh', { n: i + 1 }))}" ${lock}>
          </div>`).join('')}
      </fieldset>
      ${lock || draft.choices.length >= MAX_CHOICES ? '' : `<button type="button" class="btn ghost" id="dAdd">${escapeHtml(t('duel.addChoice'))}</button>`}`;
  }

  /** The card as the classmate will get it, following every keystroke. */
  function paintPreview() {
    const filled = draft.choices.map((c, i) => ({ c, i })).filter((x) => x.c.trim());
    const right = (i) => (draft.type === 'multi' ? draft.correctIndexes.includes(i) : draft.correctIndex === i);
    host.querySelector('#btPreview').innerHTML = `
      <p class="bt-card-q ${draft.question.trim() ? '' : 'empty'}">${draft.question.trim() ? chem(draft.question) : escapeHtml(t('bt.previewEmpty'))}</p>
      ${draft.type === 'short' ? `<p class="bt-card-line">${escapeHtml(t('ch.shortPh'))}</p>`
        : `<ul>${filled.map(({ c, i }) => `<li><span>${LETTERS[i]}</span>${chem(c)}${right(i) ? `<em>${ICON.check(16)} ${escapeHtml(t('bt.onlyYou'))}</em>` : ''}</li>`).join('')}</ul>`}`;
  }

  function verdictHtml() {
    if (busy && !locked()) {
      return `<div class="bt-verdict">${renderRuby('happy', { size: 70 })}<p>${escapeHtml(t('duel.checking'))}</p></div>`;
    }
    if (!review) return '';
    const wrong = [['onTopic', review.onTopic], ['solvable', review.solvable], ['keyCorrect', review.keyCorrect], ['appropriate', review.appropriate]]
      .filter(([, ok]) => !ok).map(([k]) => `<li>${escapeHtml(t('duel.flag.' + k))}</li>`).join('');
    return `
      <div class="bt-verdict ${review.ok ? 'ok' : 'no'}" role="status">
        ${renderRuby(review.ok ? 'cheer' : 'shrug', { size: 70 })}
        <div><b>${escapeHtml(t(review.ok ? 'duel.approved' : 'duel.rejected'))}</b>
          <p>${escapeHtml(review.feedback || '')}</p>${review.ok || !wrong ? '' : `<ul>${wrong}</ul>`}</div>
      </div>`;
  }

  /** Read the form back into the draft: it repaints, so the page is read first. */
  function read() {
    if (locked()) return;
    draft.question = host.querySelector('#dq').value;
    const acc = host.querySelector('#da');
    if (acc) draft.accepted = acc.value;
    const texts = [...host.querySelectorAll('[data-choice]')];
    if (texts.length) {
      draft.choices = texts.map((i) => i.value);
      const ticked = [...host.querySelectorAll('[name=dok]:checked')].map((i) => Number(i.dataset.i));
      if (draft.type === 'multi') draft.correctIndexes = ticked;
      else draft.correctIndex = ticked.length ? ticked[0] : -1;
    }
  }

  /** The draft in the shape the server's question normaliser expects. */
  function payload() {
    const out = { type: draft.type, question: draft.question, points: 1 };
    if (draft.type === 'mcq') Object.assign(out, { choices: draft.choices, correctIndex: draft.correctIndex });
    else if (draft.type === 'multi') Object.assign(out, { choices: draft.choices, correctIndexes: draft.correctIndexes });
    else out.accepted = draft.accepted.split(',').map((s) => s.trim()).filter(Boolean);
    return out;
  }

  /** What is still missing, said before Kru CJ is asked: a check is worth something. */
  function missing() {
    if (!draft.question.trim()) return 'bt.missQuestion';
    if (draft.type === 'short') return draft.accepted.trim() ? '' : 'bt.missAnswer';
    if (draft.choices.filter((c) => c.trim()).length < 2) return 'bt.missChoices';
    const marked = draft.type === 'multi' ? draft.correctIndexes : draft.correctIndex >= 0 ? [draft.correctIndex] : [];
    return marked.length && marked.every((i) => (draft.choices[i] || '').trim()) ? '' : 'bt.missRight';
  }

  async function check() {
    if (busy) return;
    read();
    const gap = missing();
    if (gap) { toast(t(gap), 'bad'); return; }
    busy = true; review = null;
    repaint();
    try {
      const r = await API.post('/api/battles/duels/check', { question: payload(), lang: getLang() });
      review = r.review;
      draftId = r.ok ? r.draftId : null;
    } catch (e) { toast(Battle.reasonText(e.message), 'bad'); }
    finally { busy = false; keep(); repaintIfHere(); }
  }

  /** The student may have gone to another screen while Kru CJ was reading. */
  const repaintIfHere = () => { if (host.querySelector('.bt-write')) repaint(); };

  async function send() {
    if (busy || !draftId) return;
    busy = true; repaint();
    try {
      await API.post('/api/battles/duels', { draftId, opponentId: target.foe.id, difficulty: target.level });
      busy = false;
      reset();
      await Battle.refresh();
      paintSent();
    } catch (e) {
      busy = false;
      // The approved copy is gone from the server: it has to be checked again.
      if (e.message === 'DUEL_NOT_CHECKED') { review = null; draftId = null; keep(); }
      toast(Battle.reasonText(e.message, target.foe, target.level), 'bad');
      repaintIfHere();
    }
  }

  function paintSent() {
    const { foe, stake } = target;
    window.sfx && sfx('correct');
    host.innerHTML = `
      <div class="bt bt-end sent">
        <div class="bt-end-top">
          <span class="bt-portrait">${avatarHtml(foe.avatar, 170)}</span>
          <h1>${escapeHtml(t('bt.sentTitle'))}</h1>
          <p>${escapeHtml(t('bt.sentSub', { name: foe.name, n: stake }))}</p>
        </div>
        <div class="bt-do"><a class="btn ghost" href="#inbox">${escapeHtml(t('bt.sentSee'))}</a>
          <a class="btn bt-go" href="#">${escapeHtml(t('battle.again'))}</a></div>
      </div>`;
    window.scrollTo(0, 0);
  }

  return { load, incoming, settledRows, paintInbox, paintWrite };
})();
