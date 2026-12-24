/**
 * The level studio: where a teacher builds one level and watches it appear.
 *
 *   TStudio.create()            a new level
 *   TStudio.edit(id, tab, at)   an existing one; tab 'basics' | 'story' | 'pre' | 'post'
 *   TStudio.render(host)        paint (teacher.js calls it while isOpen())
 *   TStudio.isDirty()           something is not saved
 *   TStudio.close()             drop the draft
 *
 * The editor used to be one long form: every storyboard line, every video and
 * every question of both tests open at once, one under the other. Now one
 * thing is on screen at a time:
 *
 *   strip     every scene (or question) of this part, in order, like the
 *             frames under a video editor; drag to reorder
 *   editor    the one that is selected
 *   preview   the real student page showing that scene, redrawn as the teacher
 *             types (teacher-preview.js)
 *
 * The draft is the only state. Every field carries data-f, and one listener on
 * the studio writes it into the draft on input, so there is no "read the form
 * back" step and nothing to lose when a tab is switched. Fields are repainted
 * only when the selection changes, never while typing.
 *
 * Inline handlers call window.TS. Loaded before teacher.js, whose helpers
 * (LESSONS, reload, openModal, me…) it uses at run time.
 */
const TStudio = (() => {
  const esc = (s) => escapeHtml(s);
  const T = (k, v) => esc(t(k, v));

  const MOODS = ['wave', 'happy', 'excited', 'thinking', 'cheer', 'sad'];
  const TABS = ['basics', 'story', 'pre', 'post'];
  const TAB_ICON = { basics: 'pencil', story: 'book', pre: 'question', post: 'pen' };
  const TAB_KEY = { basics: 't.basics', story: 't.storyboard', pre: 't.lvPre', post: 't.lvPost' };
  const EMOJI = ['🧪', '⚗️', '🔬', '⚛️', '🧬', '🌡️', '💧', '🔥', '🧊', '💨', '🌱', '🧂', '🪨', '⚡', '🧮', '🍋'];
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const MAX_CHOICES = 6;
  /* What the server keeps of a picture, in characters of data URL
     (MAX_IMAGE_CHARS in teacher.routes.js). Anything longer it drops. */
  const MAX_IMG_CHARS = 800 * 1024;

  let host = null;
  let draft = null;
  let snap = '';               // the draft as opened / last saved
  let tab = 'story';
  let at = { story: 0, pre: 0, post: 0 };
  let pv = null;
  let checked = false;         // a save was refused: mark what is wrong until it is fixed
  let saving = false;
  let pushTimer = null;
  let dragFrom = -1;

  /* ------------------------------- the draft ------------------------------- */

  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'q' + Math.random().toString(36).slice(2));
  const blankQuestion = () => ({ _id: newId(), type: 'mcq', question: '', choices: ['', ''], correctIndex: 0, points: 1, explanation: '', whiteboard: false });
  const blankLine = (mood) => ({ type: 'line', character: mascotName(), mood: mood || 'happy', text: '', image: '' });
  const blankVideo = () => ({ type: 'video', url: '', title: '' });
  /* The id is kept across saves: each student's answer is stored against it. */
  const blankAsk = () => ({ type: 'question', id: newId(), question: '', image: '', expected: '', aiNote: '', whiteboard: false });

  /** A test's one question list: easy + medium + hard, as src/game.js questionSet does. */
  function oneSet(quizzes) {
    const q = quizzes || {};
    const seen = new Set();
    return ['easy', 'medium', 'hard'].flatMap((k) => q[k] || []).filter((x) => {
      const id = x.id || x._id;
      if (id && seen.has(id)) return false;
      if (id) seen.add(id);
      return true;
    });
  }
  const mapInQ = (arr) => (arr || []).map((q) => ({
    _id: q.id || newId(),
    type: q.type === 'written' ? 'written' : 'mcq',
    question: q.question || '',
    choices: (q.choices && q.choices.length ? q.choices : ['', '']).slice(),
    correctIndex: q.correctIndex || 0,
    points: q.points || 1,
    explanation: q.explanation || '',
    whiteboard: !!q.whiteboard,
  }));
  function mapInScene(it) {
    if (it.type === 'video') return { type: 'video', url: it.url || '', title: it.title || '' };
    if (it.type === 'question') {
      return { type: 'question', id: it.id || newId(), question: it.question || '', image: it.image || '',
        expected: it.expected || '', aiNote: it.aiNote || '', whiteboard: !!it.whiteboard };
    }
    return { type: 'line', character: it.character || mascotName(), mood: it.mood || 'happy', text: it.text || '', image: it.image || '' };
  }

  function start(d, openTab, index) {
    draft = d;
    snap = JSON.stringify(draft);
    tab = TABS.includes(openTab) ? openTab : 'story';
    at = { story: 0, pre: 0, post: 0 };
    if (Number.isInteger(index) && tab !== 'basics') at[tab] = index;
    checked = false; saving = false; pv = null;
  }

  function create() {
    start({
      /* `terrain` has no picker: the map stopped painting ground. It is still
         carried so that saving a level never blanks the stored value. */
      id: null, title: '', description: '', terrain: 'plain', icon: '🧪', timeLimit: 0, flow: 'story-first',
      storyboard: [blankLine('wave')],
      quizzes: { easy: [], medium: [], hard: [] },
      postTest: { open: false, timeLimit: 0, quizzes: { easy: [], medium: [], hard: [] } },
    }, 'basics');
    render();
    window.scrollTo({ top: 0 });
  }

  async function edit(id, openTab, index) {
    try {
      const { lesson } = await API.get('/api/teacher/lessons/' + encodeURIComponent(id));
      const pt = lesson.postTest || {};
      start({
        id: lesson.id, title: lesson.title, description: lesson.description || '',
        terrain: lesson.terrain || 'plain', icon: lesson.icon || '🧪', order: lesson.order,
        timeLimit: lesson.timeLimit || 0,
        flow: lesson.flow === 'test-first' ? 'test-first' : 'story-first',
        storyboard: (lesson.storyboard || []).map(mapInScene),
        quizzes: { easy: mapInQ(oneSet(lesson.quizzes)), medium: [], hard: [] },
        postTest: { open: !!pt.open, timeLimit: pt.timeLimit || 0, quizzes: { easy: mapInQ(oneSet(pt.quizzes)), medium: [], hard: [] } },
      }, openTab, index);
      render();
      window.scrollTo({ top: 0 });
    } catch (e) { toast(e.message, 'bad'); }
  }

  const isOpen = () => !!draft;
  const isDirty = () => !!draft && JSON.stringify(draft) !== snap;
  const openId = () => (draft ? draft.id : null);
  function close() { draft = null; pv = null; clearTimeout(pushTimer); }

  const isTest = () => tab === 'pre' || tab === 'post';
  const questions = (zone) => (zone === 'post' ? draft.postTest.quizzes : draft.quizzes).easy;
  const listOfTab = () => (tab === 'story' ? draft.storyboard : isTest() ? questions(tab) : []);
  const current = () => listOfTab()[at[tab]];

  /* --------------------------- what stops a save --------------------------- */

  /* A question that is completely blank is an unused card and is left out.
     One that is half-written stops the save, and says which and why: saving
     used to drop it without a word. */
  const isBlankQ = (q) => !q.question.trim() && !(q.explanation || '').trim()
    && (q.type === 'written' || !(q.choices || []).some((c) => c.trim()));
  function problemOf(q) {
    if (isBlankQ(q)) return null;
    if (!q.question.trim()) return 't.qProbText';
    if (q.type === 'written') return null;
    if ((q.choices || []).filter((c) => c.trim()).length < 2) return 't.qProbChoices';
    if (!(q.choices[q.correctIndex] || '').trim()) return 't.qProbKey';
    return null;
  }
  const sceneIsEmpty = (it) => (it.type === 'video' ? !it.url.trim()
    : it.type === 'question' ? !it.question.trim() && !it.image : !it.text.trim() && !it.image);

  /* --------------------------------- shell --------------------------------- */

  function render(el) {
    host = el || host || document.getElementById('view');
    if (!draft) return;
    const n = draft.id ? LESSONS.findIndex((l) => l.id === draft.id) + 1 : LESSONS.length + 1;
    host.innerHTML = `
      <div class="st" id="studio">
        <header class="st-head">
          <button type="button" class="st-back" onclick="TS.leave()" aria-label="${T('common.back')}" title="${T('common.back')}">${ICON.left(20)}</button>
          <span class="hexa" id="stIcon" aria-hidden="true"></span>
          <div class="st-name">
            <span class="st-where">${T('st.studio')} · ${T('st.levelN', { n })}</span>
            <h1 id="stTitle"></h1>
          </div>
          <div class="st-save">
            <span id="stDirty" role="status"></span>
            <button type="button" class="tbtn" id="stSave" onclick="TS.save()">${ICON.check(16)} ${T('t.saveLevel')}</button>
          </div>
        </header>
        <div class="st-tabs" role="tablist" id="stTabs"></div>
        <div class="st-strip" id="stStrip"></div>
        <div class="st-side" role="group" aria-label="${T('st.screen')}">
          <button type="button" data-side="edit" aria-pressed="true" onclick="TS.side('edit')">${ICON.pencil(16)} ${T('st.sideEdit')}</button>
          <button type="button" data-side="view" aria-pressed="false" onclick="TS.side('view')">${ICON.play(16)} ${T('st.sideView')}</button>
        </div>
        <div class="st-body">
          <section class="st-edit" id="stEdit"></section>
          <aside class="st-view" id="stView" aria-label="${T('st.live')}"></aside>
        </div>
      </div>`;
    const root = document.getElementById('studio');
    root.addEventListener('input', onField);
    root.addEventListener('change', onField);
    pv = TPreview.mount(document.getElementById('stView'), {
      onStep: follow,
      onExit: () => toast(t('st.leaves')),
      onSave: () => save(),
    });
    paint(true);
  }

  /** Everything but the shell and the preview frame. */
  function paint(reset) {
    paintTabs();
    paintStrip();
    paintEditor();
    paintHead();
    push(reset, 0);
  }

  function paintHead() {
    const title = document.getElementById('stTitle');
    if (!title) return;
    title.innerHTML = draft.title.trim() ? chem(draft.title) : `<span class="st-dim">${T('st.untitled')}</span>`;
    document.getElementById('stIcon').textContent = draft.icon || '🧪';
    const dirty = isDirty();
    const el = document.getElementById('stDirty');
    el.className = dirty ? 'is-dirty' : '';
    el.textContent = dirty ? t('st.unsaved') : draft.id ? t('st.saved') : '';
    const btn = document.getElementById('stSave');
    btn.disabled = saving;
  }

  function paintTabs() {
    document.getElementById('stTabs').innerHTML = TABS.map((k) => {
      const n = k === 'story' ? draft.storyboard.length : k === 'basics' ? null : questions(k).length;
      const bad = checked && (k === 'pre' || k === 'post') && questions(k).some(problemOf);
      return `<button type="button" role="tab" aria-selected="${k === tab}" class="${bad ? 'is-bad' : ''}" onclick="TS.tab('${k}')">
        ${ICON[TAB_ICON[k]](17)}<span>${T(TAB_KEY[k])}</span>${n == null ? '' : `<b>${n}</b>`}</button>`;
    }).join('');
  }

  /* --------------------------------- strip --------------------------------- */

  function sceneThumb(it) {
    if (it.type === 'video') {
      return `<span class="th-art th-video">${ICON.play(20)}</span>`;
    }
    if (it.image) return `<span class="th-art"><img src="${esc(it.image)}" alt="" loading="lazy"></span>`;
    return `<span class="th-art">${renderRuby(it.type === 'question' ? 'thinking' : it.mood, { size: 58 })}</span>`;
  }
  const sceneWords = (it) => (it.type === 'video' ? it.title || it.url : it.type === 'question' ? it.question : it.text).trim();
  const SCENE_KEY = { line: 'st.kLine', video: 'st.kVideo', question: 'st.kAsk' };

  function tile(it, i) {
    const on = i === at[tab];
    if (tab === 'story') {
      const kind = t(SCENE_KEY[it.type]);
      const words = sceneWords(it);
      return `
        <button type="button" class="th th-${it.type}${sceneIsEmpty(it) ? ' is-empty' : ''}" data-i="${i}" draggable="true"
                ${on ? 'aria-current="true"' : ''} aria-label="${esc(`${i + 1}. ${kind}: ${words || t('st.emptyScene')}`)}">
          ${sceneThumb(it)}
          <span class="th-n">${i + 1}</span><span class="th-kind">${esc(kind)}</span>
          <span class="th-text">${words ? chem(words) : T('st.emptyScene')}</span>
        </button>`;
    }
    const bad = checked && problemOf(it);
    return `
      <button type="button" class="qt${bad ? ' is-bad' : ''}${isBlankQ(it) ? ' is-empty' : ''}" data-i="${i}" draggable="true"
              ${on ? 'aria-current="true"' : ''} aria-label="${esc(t('t.question', { n: i + 1 }) + ': ' + (it.question || t('st.emptyQ')))}"
              title="${esc(it.question || t('st.emptyQ'))}">
        <span>${i + 1}</span>${it.type === 'written' ? ICON.pen(12) : ''}</button>`;
  }

  function paintStrip() {
    const el = document.getElementById('stStrip');
    el.hidden = tab === 'basics';
    if (tab === 'basics') { el.innerHTML = ''; return; }
    const items = listOfTab().map(tile).join('');
    const left = el.firstElementChild ? el.firstElementChild.scrollLeft : 0;
    el.innerHTML = tab === 'story' ? `
      <div class="st-film" role="group" aria-label="${T('st.scenes')}">${items}</div>
      <div class="st-add">
        <button type="button" onclick="TS.addScene('line')">${ICON.chat(18)}<span>${T('st.addLine')}</span></button>
        <button type="button" onclick="TS.addScene('question')">${ICON.question(18)}<span>${T('st.addAsk')}</span></button>
        <button type="button" onclick="TS.addScene('video')">${ICON.video(18)}<span>${T('st.addVideo')}</span></button>
      </div>` : `
      <div class="st-qs" role="group" aria-label="${T('st.questions')}">${items}
        <button type="button" class="qt qt-add" onclick="TS.addQuestion()">${ICON.plus(14)} ${T('st.addQ')}</button></div>
      ${testSettings()}`;
    const film = el.firstElementChild;
    film.scrollLeft = left;
    film.querySelectorAll('[data-i]').forEach((b) => wireTile(b));
    const cur = film.querySelector('[aria-current]');
    if (cur) {   // bring it into view sideways only: scrollIntoView would move the page too
      const a = cur.offsetLeft - film.offsetLeft;
      if (a < film.scrollLeft || a + cur.offsetWidth > film.scrollLeft + film.clientWidth) {
        film.scrollLeft = a - (film.clientWidth - cur.offsetWidth) / 2;
      }
    }
  }

  function wireTile(b) {
    const i = Number(b.dataset.i);
    b.addEventListener('click', () => select(i));
    b.addEventListener('dragstart', (e) => { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); b.classList.add('is-drag'); });
    b.addEventListener('dragend', () => { dragFrom = -1; b.classList.remove('is-drag'); });
    b.addEventListener('dragover', (e) => { if (dragFrom >= 0 && dragFrom !== i) { e.preventDefault(); b.classList.add(dragFrom < i ? 'drop-after' : 'drop-before'); } });
    b.addEventListener('dragleave', () => b.classList.remove('drop-after', 'drop-before'));
    b.addEventListener('drop', (e) => { e.preventDefault(); if (dragFrom >= 0) moveTo(dragFrom, i); });
  }

  /** Redraw only the tile of the item being typed in. */
  function refreshTile() {
    const film = document.querySelector('#stStrip > :first-child');
    const old = film && film.querySelector(`[data-i="${at[tab]}"]`);
    if (!old || !current()) return;
    const box = document.createElement('div');
    box.innerHTML = tile(current(), at[tab]).trim();
    const next = box.firstElementChild;
    old.replaceWith(next);
    wireTile(next);
  }

  function testSettings() {
    const post = tab === 'post';
    const secs = post ? draft.postTest.timeLimit : draft.timeLimit;
    const saved = post && draft.id ? LESSONS.find((x) => x.id === draft.id) : null;
    const canOpen = saved && (draft.postTest.open || oneSet((saved.postTest || {}).quizzes).length);
    return `
      <div class="st-test">
        <label class="st-time">${ICON.timer(17)}<span>${T('st.time')}</span>
          <input type="number" class="t-input" data-f="time" min="0" max="3600" step="15" value="${secs || 0}">
          <span class="st-dim" id="stTimeSays">${esc(timeSays(secs))}</span></label>
        ${!post ? '' : canOpen ? `
          <button type="button" class="st-lock${draft.postTest.open ? ' is-open' : ''}" onclick="TS.togglePost()">
            ${ICON[draft.postTest.open ? 'unlock' : 'lock'](16)} ${T(draft.postTest.open ? 'st.postOpen' : 'st.postShut')}</button>`
          : `<span class="st-dim">${T('t.postTestNeedsQs')}</span>`}
      </div>`;
  }
  const timeSays = (s) => (!s ? t('t.noTimer') : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

  /* --------------------------------- editor -------------------------------- */

  function paintEditor() {
    const el = document.getElementById('stEdit');
    if (tab === 'basics') { el.innerHTML = basicsHtml(); return; }
    const it = current();
    if (!it) { el.innerHTML = emptyHtml(); return; }
    el.innerHTML = tab === 'story' ? sceneHtml(it) : questionHtml(it);
    const drop = el.querySelector('.st-drop');
    if (drop) wireDrop(drop);
  }

  function emptyHtml() {
    const story = tab === 'story';
    return `
      <div class="st-empty">
        ${renderRuby('read', { size: 130 })}
        <p>${T(story ? 'st.noScenes' : tab === 'post' ? 'st.noPostQs' : 'st.noPreQs')}</p>
        <button type="button" class="tbtn" onclick="${story ? "TS.addScene('line')" : 'TS.addQuestion()'}">${ICON.plus(16)} ${T(story ? 'st.addLine' : 'st.addQ')}</button>
      </div>`;
  }

  function basicsHtml() {
    const flow = (value, first, second) => `
      <label class="st-flow${draft.flow === value ? ' on' : ''}">
        <input type="radio" name="stFlow" data-f="flow" value="${value}" ${draft.flow === value ? 'checked' : ''}>
        <span class="st-flow-path"><i>${ICON[first](18)}</i><u></u><i>${ICON[second](18)}</i></span>
        <span><b>${T(value === 'test-first' ? 't.flowTestFirst' : 't.flowStoryFirst')}</b>
          <span class="st-dim">${T(value === 'test-first' ? 't.flowTestFirstDesc' : 't.flowStoryFirstDesc')}</span></span>
      </label>`;
    return `
      <label class="t-label" for="stF-title">${T('t.title')}</label>
      <input id="stF-title" class="t-input st-big" data-f="title" data-chem value="${esc(draft.title)}" placeholder="${T('t.titlePh')}">
      <label class="t-label" for="stF-desc">${T('t.shortDesc')}</label>
      <textarea id="stF-desc" class="t-area" rows="2" data-f="description" data-chem placeholder="${T('t.shortDescPh')}">${esc(draft.description)}</textarea>
      <div class="t-label" id="stIconL">${T('t.icon')}</div>
      <div class="st-icons" role="group" aria-labelledby="stIconL">
        ${EMOJI.map((e) => `<button type="button" data-e="${e}" aria-pressed="${e === draft.icon}" onclick="TS.icon('${e}')">${e}</button>`).join('')}
        <input class="t-input" data-f="icon" maxlength="8" value="${esc(draft.icon)}" aria-label="${T('st.ownIcon')}" title="${T('st.ownIcon')}">
      </div>
      <div class="t-label">${T('t.flow')}</div>
      <div class="st-flows">${flow('story-first', 'book', 'question')}${flow('test-first', 'question', 'book')}</div>`;
  }

  /** The bar over the editor: what is selected, and what can be done to it whole. */
  function itemBar(icon, title, n) {
    const i = at[tab];
    return `
      <div class="st-bar">
        <h2>${ICON[icon](18)} ${esc(title)}</h2>
        <div class="st-bar-acts">
          <button type="button" class="iconbtn" onclick="TS.move(-1)" ${i === 0 ? 'disabled' : ''} aria-label="${T('st.earlier')}" title="${T('st.earlier')}">${ICON.left(16)}</button>
          <span class="st-dim">${i + 1} / ${n}</span>
          <button type="button" class="iconbtn" onclick="TS.move(1)" ${i === n - 1 ? 'disabled' : ''} aria-label="${T('st.later')}" title="${T('st.later')}">${ICON.right(16)}</button>
          <button type="button" class="iconbtn" onclick="TS.copy()" aria-label="${T('tl.duplicate')}" title="${T('tl.duplicate')}">${ICON.copy(16)}</button>
          <button type="button" class="iconbtn danger" onclick="TS.remove()" aria-label="${T('common.delete')}" title="${T('common.delete')}">${ICON.trash(16)}</button>
        </div>
      </div>`;
  }

  function imageField(it) {
    const isData = (it.image || '').startsWith('data:');
    return `
      <div class="t-label">${T('t.image')}</div>
      <div class="st-drop${it.image ? ' has-img' : ''}">
        ${it.image ? `<img src="${esc(it.image)}" alt="">
          <button type="button" class="tbtn ghost sm" onclick="TS.noImage()">${ICON.trash(14)} ${T('t.removeImage')}</button>` : `
        <label class="tbtn ghost sm">${ICON.image(15)} ${T('t.upload')}<input type="file" accept="image/*" onchange="TS.pick(this)"></label>
        <span class="st-dim">${T('st.dropHere')}</span>`}
        ${isData ? '' : `<input class="t-input" data-f="s.image" value="${esc(it.image)}" placeholder="${T('t.imageUrlPh')}" aria-label="${T('t.imageUrlPh')}">`}
      </div>`;
  }

  function sceneHtml(it) {
    const n = draft.storyboard.length;
    if (it.type === 'video') {
      const ok = !it.url.trim() || youtubeEmbed(it.url);
      return `${itemBar('video', t('st.kVideo'), n)}
        <label class="t-label" for="stF-url">${T('t.videoUrl')}</label>
        <input id="stF-url" class="t-input" data-f="s.url" value="${esc(it.url)}" placeholder="https://www.youtube.com/watch?v=…" inputmode="url">
        <div class="q-problem" id="stUrlBad" ${ok ? 'hidden' : ''}>${T('st.notYoutube')}</div>
        <label class="t-label" for="stF-vt">${T('t.videoTitle')}</label>
        <input id="stF-vt" class="t-input" data-f="s.title" data-chem value="${esc(it.title)}">`;
    }
    if (it.type === 'question') {
      return `${itemBar('question', t('st.kAsk'), n)}
        <p class="t-hint">${T('t.storyQHint')}</p>
        <label class="t-label" for="stF-q">${T('t.storyQText')}</label>
        <textarea id="stF-q" class="t-area" rows="3" data-f="s.question" data-chem placeholder="${T('t.storyQTextPh')}">${esc(it.question)}</textarea>
        <label class="check-row"><input type="checkbox" data-f="s.whiteboard" ${it.whiteboard ? 'checked' : ''}>
          <span>${ICON.board(15)} ${T('t.wbToggle')} <span class="st-dim">${T('t.storyQBoardHint')}</span></span></label>
        ${imageField(it)}
        <label class="t-label" for="stF-ex">${T('t.storyQExpected')}</label>
        <textarea id="stF-ex" class="t-area" rows="3" data-f="s.expected" data-chem placeholder="${T('t.chRubricPh')}">${esc(it.expected)}</textarea>
        <p class="t-hint">${T('t.storyQExpectedHint')}</p>
        <label class="t-label" for="stF-ai">${T('t.chAiNote')}</label>
        <textarea id="stF-ai" class="t-area" rows="2" data-f="s.aiNote" placeholder="${T('t.chAiNotePh')}">${esc(it.aiNote)}</textarea>`;
    }
    const mood = MOODS.includes(it.mood) ? it.mood : 'happy';
    return `${itemBar('chat', t('st.kLine'), n)}
      <div class="t-label" id="stMoodL">${T('st.moodPick')}</div>
      <div class="st-moods" role="group" aria-labelledby="stMoodL">
        ${MOODS.map((m) => `<button type="button" data-m="${m}" aria-pressed="${m === mood}" onclick="TS.mood('${m}')">
          ${renderRuby(m, { size: 78 })}<span>${T('st.mood.' + m)}</span></button>`).join('')}
      </div>
      <label class="t-label" for="stF-say">${T('t.says')}</label>
      <textarea id="stF-say" class="t-area st-say" rows="4" data-f="s.text" data-chem placeholder="${T('t.saysPh')}">${esc(it.text)}</textarea>
      <label class="t-label" for="stF-who">${T('st.speaker')}</label>
      <input id="stF-who" class="t-input" data-f="s.character" value="${esc(it.character)}">
      ${imageField(it)}`;
  }

  function questionHtml(q) {
    const written = q.type === 'written';
    const zone = tab;
    const problem = checked && problemOf(q);
    const type = (v, icon, key) => `<button type="button" aria-pressed="${(v === 'written') === written}" onclick="TS.type('${v}')">${ICON[icon](16)} ${T(key)}</button>`;
    return `${itemBar(written ? 'pen' : 'question', t('t.question', { n: at[tab] + 1 }), questions(zone).length)}
      <div class="q-problem" id="stProblem" ${problem ? '' : 'hidden'}>${problem ? T(problem) : ''}</div>
      <div class="st-types" role="group" aria-label="${T('st.qType')}">${type('mcq', 'check', 't.qTypeMcq')}${type('written', 'pen', 't.qTypeWritten')}</div>
      <label class="t-label" for="stF-qt">${T('st.qText')}</label>
      <textarea id="stF-qt" class="t-area st-say" rows="3" data-f="q.question" data-chem placeholder="${T('t.questionPh')}">${esc(q.question)}</textarea>
      ${written ? `
        <p class="t-hint">${ICON.pen(14)} ${T('t.writtenHint')}</p>
        <label class="t-label" for="stF-g">${T('t.answerGuide')}</label>
        <textarea id="stF-g" class="t-area" rows="3" data-f="q.explanation" data-chem placeholder="${T('t.answerGuideInputPh')}">${esc(q.explanation)}</textarea>` : `
        <div class="t-label" id="stChL">${T('st.choices')}</div>
        <div class="st-choices" role="group" aria-labelledby="stChL">
          ${q.choices.map((c, i) => `
            <div class="st-choice${i === q.correctIndex ? ' is-right' : ''}">
              <label title="${T('st.markRight')}"><input type="radio" name="stRight" data-f="q.correct" value="${i}" ${i === q.correctIndex ? 'checked' : ''} aria-label="${esc(t('st.markRightN', { l: LETTERS[i] }))}">
                <b>${LETTERS[i]}</b>${ICON.check(15)}</label>
              <input class="t-input" data-f="q.choice" data-c="${i}" data-chem value="${esc(c)}" placeholder="${T('t.choicePh', { n: i + 1 })}" aria-label="${T('t.choicePh', { n: i + 1 })}">
              ${q.choices.length > 2 ? `<button type="button" class="iconbtn" onclick="TS.dropChoice(${i})" aria-label="${T('common.delete')}">${ICON.close(14)}</button>` : ''}
            </div>`).join('')}
        </div>
        ${q.choices.length < MAX_CHOICES ? `<button type="button" class="tbtn ghost sm" onclick="TS.addChoice()">${ICON.plus(14)} ${T('st.addChoice')}</button>` : ''}
        <label class="t-label" for="stF-e">${T('t.explanation')}</label>
        <textarea id="stF-e" class="t-area" rows="2" data-f="q.explanation" data-chem placeholder="${T('t.explanationPh')}">${esc(q.explanation)}</textarea>`}
      <div class="st-row">
        ${zone === 'post' ? `<label class="st-pts">${ICON.star(16)} ${T('t.points')}
          <input type="number" class="t-input" min="1" max="100" data-f="q.points" value="${q.points || 1}"></label>` : ''}
        <label class="check-row"><input type="checkbox" data-f="q.whiteboard" ${q.whiteboard ? 'checked' : ''}>
          <span>${ICON.board(15)} ${T('t.wbToggle')}</span></label>
      </div>`;
  }

  /* ------------------------------ typing → draft ----------------------------- */

  const clampInt = (v, min, max) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

  function onField(e) {
    const el = e.target.closest('[data-f]');
    if (!el || !draft) return;
    // a radio or a box says 'change'; everything typed says 'input'
    const isBox = el.type === 'checkbox' || el.type === 'radio';
    if (isBox ? e.type !== 'change' : e.type !== 'input') return;
    const f = el.dataset.f;
    const v = el.value;
    const it = current();
    if (f === 'title' || f === 'description' || f === 'icon') {
      draft[f] = v;
      if (f === 'icon') paintIconPicks();
    } else if (f === 'flow') {
      draft.flow = v;
      document.querySelectorAll('.st-flow').forEach((x) => x.classList.toggle('on', x.querySelector('input').checked));
    } else if (f === 'time') {
      const secs = clampInt(v, 0, 3600);
      if (tab === 'post') draft.postTest.timeLimit = secs; else draft.timeLimit = secs;
      document.getElementById('stTimeSays').textContent = timeSays(secs);
    } else if (f.startsWith('s.') && it) {
      it[f.slice(2)] = el.type === 'checkbox' ? el.checked : v;
      if (f === 's.url') document.getElementById('stUrlBad').hidden = !v.trim() || !!youtubeEmbed(v);
    } else if (f === 'q.choice' && it) it.choices[Number(el.dataset.c)] = v;
    else if (f === 'q.correct' && it) {
      it.correctIndex = Number(v);
      document.querySelectorAll('.st-choice').forEach((row, i) => row.classList.toggle('is-right', i === it.correctIndex));
    } else if (f === 'q.points' && it) it.points = clampInt(v, 1, 100);
    else if (f.startsWith('q.') && it) it[f.slice(2)] = el.type === 'checkbox' ? el.checked : v;
    else return;

    if (tab !== 'basics' && f !== 'time') refreshTile();
    if (checked && isTest()) {
      const p = it && problemOf(it);
      const note = document.getElementById('stProblem');
      if (note) { note.hidden = !p; note.textContent = p ? t(p) : ''; }
      paintTabs();
    }
    paintHead();
    push(false, 160);
  }

  /* -------------------------------- preview --------------------------------- */

  function push(reset, wait) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      if (!pv || !draft) return;
      const mode = tab === 'basics' ? (draft.flow === 'test-first' && questions('pre').length ? 'pre' : 'story') : tab;
      pv.send({ level: TPreview.levelOf(draft, oneSet), mode, index: tab === 'basics' ? 0 : at[tab], reset: !!reset });
    }, wait);
  }

  /** The teacher pressed Next inside the preview: bring the editor along. */
  function follow({ mode, index }) {
    if (!draft || tab === 'basics' || !TABS.includes(mode)) return;
    if (mode === tab && index === at[tab]) return;
    tab = mode; at[mode] = index;
    paintTabs(); paintStrip(); paintEditor();
  }

  /** Phones have room for one side at a time. */
  function side(which) {
    document.getElementById('studio').classList.toggle('show-view', which === 'view');
    document.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === which)));
    if (which === 'view' && pv) pv.fit();
  }

  /* -------------------------------- actions --------------------------------- */

  function setTab(k) { if (k === tab) return; tab = k; side('edit'); paint(true); }
  function select(i) { if (i === at[tab]) return; at[tab] = i; paintStrip(); paintEditor(); push(true, 0); }
  function changed() { paintTabs(); paintStrip(); paintEditor(); paintHead(); push(true, 0); }
  function focusFirst() { const el = document.querySelector('#stEdit textarea, #stEdit input.t-input'); if (el) el.focus({ preventScroll: true }); }

  function insert(it) {
    const list = listOfTab();
    const i = list.length ? at[tab] + 1 : 0;      // after the one that is open
    list.splice(i, 0, it);
    at[tab] = i;
    changed();
    focusFirst();
  }
  function addScene(kind) { insert(kind === 'video' ? blankVideo() : kind === 'question' ? blankAsk() : blankLine()); }
  function addQuestion() { at[tab] = Math.max(0, questions(tab).length - 1); insert(blankQuestion()); }
  function copy() {
    const it = JSON.parse(JSON.stringify(current()));
    if (it._id) it._id = newId();
    if (it.type === 'question' && it.id) it.id = newId();   // a copy collects its own answers
    insert(it);
  }
  function remove() {
    const list = listOfTab();
    const i = at[tab];
    const [gone] = list.splice(i, 1);
    at[tab] = Math.max(0, Math.min(i, list.length - 1));
    changed();
    undoToast(t('st.removed'), () => { list.splice(i, 0, gone); at[tab] = i; changed(); });
  }
  function moveTo(from, to) {
    dragFrom = -1;
    const list = listOfTab();
    if (from === to || !list[from] || to < 0 || to >= list.length) return;
    list.splice(to, 0, list.splice(from, 1)[0]);
    at[tab] = to;
    changed();
  }
  const move = (by) => moveTo(at[tab], at[tab] + by);

  /** A notice with an Undo button, for the one action that throws work away. */
  function undoToast(text, undo) {
    const old = document.querySelector('.st-undo');
    if (old) old.remove();
    const el = document.createElement('div');
    el.className = 'st-undo';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(text)}</span><button type="button">${ICON.undo(15)} ${T('st.undo')}</button>`;
    const forTab = tab;
    const forDraft = draft;
    el.querySelector('button').onclick = () => { el.remove(); if (draft === forDraft) { tab = forTab; undo(); } };
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }

  function setMood(m) {
    current().mood = m;
    document.querySelectorAll('.st-moods button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
    refreshTile(); paintHead(); push(true, 0);
  }
  function paintIconPicks() { document.querySelectorAll('.st-icons button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.e === draft.icon))); }
  function setIcon(e) {
    draft.icon = e;
    document.querySelector('.st-icons input').value = e;
    paintIconPicks(); paintHead(); push(false, 0);
  }

  function setType(v) {
    const q = current();
    if (q.type === v) return;
    q.type = v;
    if (v === 'mcq' && q.choices.length < 2) q.choices = ['', ''];
    changed();
  }
  function addChoice() {
    current().choices.push('');
    changed();
    const boxes = document.querySelectorAll('.st-choice .t-input');
    boxes[boxes.length - 1].focus();
  }
  function dropChoice(i) {
    const q = current();
    q.choices.splice(i, 1);
    if (q.correctIndex > i) q.correctIndex -= 1;
    else if (q.correctIndex === i) q.correctIndex = 0;
    changed();
  }

  /* ---- pictures ---- */
  const readFile = (file) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result); r.onerror = () => no(new Error('read'));
    r.readAsDataURL(file);
  });
  /* A phone photo is several megabytes and the server keeps 800 KB, so a large
     picture is made smaller here instead of being refused. */
  async function shrink(dataUrl) {
    if (dataUrl.length <= MAX_IMG_CHARS) return dataUrl;
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('image')); i.src = dataUrl; });
    for (const side of [1400, 1000, 700]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', 0.82);
      if (out.length <= MAX_IMG_CHARS) return out;
    }
    throw new Error('big');
  }
  async function takeFile(file) {
    const it = current();
    if (!file || !it) return;
    if (!/^image\//.test(file.type)) { toast(t('st.notImage'), 'bad'); return; }
    try {
      it.image = await shrink(await readFile(file));
      changed();
      toast(t('t.imgAdded'), 'good');
    } catch { toast(t('t.imgTooBig'), 'bad'); }
  }
  function wireDrop(el) {
    const over = (on) => (e) => { if (dragFrom >= 0) return; e.preventDefault(); el.classList.toggle('is-over', on); };
    el.addEventListener('dragover', over(true));
    el.addEventListener('dragleave', over(false));
    el.addEventListener('drop', (e) => { over(false)(e); takeFile(e.dataTransfer.files && e.dataTransfer.files[0]); });
  }

  /* ---------------------------------- save ---------------------------------- */

  function payload() {
    /* Empty choices are dropped (a student would see a blank option), and the
       right answer follows its choice to the new position. */
    const out = (arr) => arr.filter((q) => !isBlankQ(q)).map((q) => {
      const base = { id: q._id, type: q.type, question: q.question, points: q.points || 1, explanation: q.explanation, whiteboard: !!q.whiteboard };
      if (q.type === 'written') return base;
      const kept = q.choices.map((c, i) => ({ c, i })).filter((x) => x.c.trim());
      return { ...base, choices: kept.map((x) => x.c), correctIndex: Math.max(0, kept.findIndex((x) => x.i === q.correctIndex)) };
    });
    const body = {
      title: draft.title, description: draft.description, terrain: draft.terrain, icon: draft.icon,
      timeLimit: draft.timeLimit || 0, flow: draft.flow,
      storyboard: draft.storyboard.filter((it) => !sceneIsEmpty(it)),
      quizzes: { easy: out(questions('pre')), medium: [], hard: [] },
      postTest: { timeLimit: draft.postTest.timeLimit || 0, quizzes: { easy: out(questions('post')), medium: [], hard: [] } },
    };
    if (draft.order !== undefined) body.order = draft.order;
    return body;
  }

  async function save() {
    if (!draft || saving) return;
    if (!draft.title.trim()) {
      if (tab !== 'basics') setTab('basics');
      toast(t('t.needTitle'), 'bad');
      document.getElementById('stF-title').focus();
      return;
    }
    checked = true;
    for (const zone of ['pre', 'post']) {
      const i = questions(zone).findIndex(problemOf);
      if (i < 0) continue;
      tab = zone; at[zone] = i;
      side('edit');
      paint(true);
      const more = questions('pre').concat(questions('post')).filter(problemOf).length - 1;
      toast(t('t.qProbWhere', { test: t(TAB_KEY[zone]), n: i + 1 }) + ' ' + t(problemOf(questions(zone)[i]))
        + (more ? ' ' + t('t.qProbMore', { n: more }) : ''), 'bad');
      return;
    }
    checked = false;
    saving = true; paintHead();
    const mine = draft;
    const sentAs = JSON.stringify(mine);
    try {
      const r = mine.id
        ? await API.put('/api/teacher/lessons/' + encodeURIComponent(mine.id), payload())
        : await API.post('/api/teacher/lessons', payload());
      const wasNew = !mine.id;
      // Anything typed while the save was on its way is still unsaved.
      snap = sentAs;
      if (wasNew) {
        mine.id = r.lesson.id; mine.order = r.lesson.order;
        const s = JSON.parse(snap); s.id = mine.id; s.order = mine.order; snap = JSON.stringify(s);
      }
      toast(t('t.levelSaved'), 'good');
      try { await reload(); } catch { /* the save itself went through */ }
      if (draft === mine) { if (wasNew) onSaved(mine.id); paintTabs(); paintStrip(); }
    } catch (e) { toast(e.message, 'bad'); }
    saving = false;
    if (draft === mine) paintHead();
  }
  let onSaved = () => {};

  async function togglePost() {
    try {
      const r = await API.post(`/api/teacher/lessons/${encodeURIComponent(draft.id)}/posttest-open`, { open: !draft.postTest.open });
      const clean = !isDirty();
      draft.postTest.open = r.open;
      if (clean) snap = JSON.stringify(draft);
      else { const s = JSON.parse(snap); s.postTest.open = r.open; snap = JSON.stringify(s); }
      toast(r.open ? t('t.postTestNowOpen') : t('t.postTestNowClosed'), 'good');
      try { await reload(); } catch { /* shown on the next load */ }
      paintStrip();
    } catch (e) { toast(e.message, 'bad'); }
  }

  window.TS = {
    tab: setTab, side, save, addScene, addQuestion, move, copy, remove, mood: setMood, icon: setIcon,
    type: setType, addChoice, dropChoice, togglePost, pick: (input) => takeFile(input.files && input.files[0]),
    noImage: () => { current().image = ''; changed(); },
    leave: () => leaveStudio(),          // teacher.js: asks about unsaved work, then goes back
  };
  window.addEventListener('keydown', (e) => {
    if (draft && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
  });

  return { create, edit, render, isOpen, isDirty, close, openId, oneSet, currentTab: () => tab, whenSaved: (fn) => { onSaved = fn; } };
})();
