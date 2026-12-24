/**
 * The live preview: the real student page, framed, showing a draft.
 *
 *   const pv = TPreview.mount(el, { device, onStep, onExit, onSave });
 *   pv.send({ level, mode:'story'|'pre'|'post', index, reset })
 *
 * The frame is /lesson.html?preview=1 (js/lesson-preview.js), at a phone's or
 * a laptop's real size and scaled to fit, so text wraps where it will wrap
 * for the student. The frame is kept while the studio repaints around it:
 * reloading it for every edit would flash.
 *
 * Also here: levelOf(), which turns a stored level or a studio draft into what
 * the frame draws. Loaded before teacher-studio.js and teacher.js.
 */
const TPreview = (() => {
  const SRC = '/lesson.html?preview=1&id=preview';
  const SIZE = { phone: { w: 390, h: 760 }, desktop: { w: 1180, h: 760 } };
  const KEY = 'cq_preview_device';

  const savedDevice = () => { try { return localStorage.getItem(KEY) === 'desktop' ? 'desktop' : 'phone'; } catch { return 'phone'; } };

  function mount(host, opts = {}) {
    let device = opts.device || savedDevice();
    let ready = false;
    let last = null;

    host.innerHTML = `
      <div class="pv">
        <div class="pv-bar">
          <span class="pv-live"><i></i>${escapeHtml(t('st.live'))}</span>
          <div class="pv-devs" role="group" aria-label="${escapeHtml(t('st.screen'))}">
            <button type="button" data-dev="phone">${ICON.phone(16)}<span>${escapeHtml(t('st.phone'))}</span></button>
            <button type="button" data-dev="desktop">${ICON.laptop(16)}<span>${escapeHtml(t('st.desktop'))}</span></button>
          </div>
        </div>
        <div class="pv-stage"><div class="pv-screen"><iframe title="${escapeHtml(t('st.frameTitle'))}" src="${SRC}"></iframe></div></div>
      </div>`;
    const stage = host.querySelector('.pv-stage');
    const screen = host.querySelector('.pv-screen');
    const frame = host.querySelector('iframe');

    function fit() {
      const { w, h } = SIZE[device];
      const room = stage.clientWidth;
      if (!room) return;
      // A phone fits by height, a laptop by width. The stage says how tall it may
      // be, and the whole phone has to be in the window without scrolling: what is
      // typed at the top of the editor shows at the bottom of the phone too.
      const cap = parseFloat(getComputedStyle(stage).getPropertyValue('--pv-h')) || 640;
      const tall = Math.max(400, Math.min(cap, window.innerHeight - 275));
      const k = Math.min(1, room / w, device === 'phone' ? tall / h : 9);
      screen.style.width = Math.round(w * k) + 'px';
      screen.style.height = Math.round(h * k) + 'px';
      frame.style.cssText = `width:${w}px;height:${h}px;transform:scale(${k})`;
    }
    function paintDevice() {
      screen.dataset.device = device;
      host.querySelectorAll('[data-dev]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.dev === device)));
      fit();
    }
    host.querySelectorAll('[data-dev]').forEach((b) => b.addEventListener('click', () => {
      device = b.dataset.dev;
      try { localStorage.setItem(KEY, device); } catch { /* private mode */ }
      paintDevice();
    }));

    const post = () => frame.contentWindow.postMessage({ target: 'lesson-preview', ...last }, location.origin);
    function onMessage(e) {
      if (!frame.isConnected) { window.removeEventListener('message', onMessage); return; }
      if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
      const m = e.data || {};
      if (m.source !== 'lesson-preview') return;
      if (m.type === 'ready') { ready = true; if (last) post(); }
      else if (m.type === 'step' && opts.onStep) opts.onStep(m);
      else if (m.type === 'exit' && opts.onExit) opts.onExit();
      else if (m.type === 'save' && opts.onSave) opts.onSave();
    }
    window.addEventListener('message', onMessage);
    new ResizeObserver(fit).observe(stage);
    const onSize = () => { if (frame.isConnected) fit(); else window.removeEventListener('resize', onSize); };
    window.addEventListener('resize', onSize);
    paintDevice();

    return { send(msg) { last = msg; if (ready) post(); }, fit };
  }

  /* ---------------------- a level, as the frame needs it ---------------------- */

  /* What a student would get from this question once it is saved: empty choices
     are dropped then, so they are not shown now, and the right answer follows
     its choice. A question still being written keeps two boxes to look at. */
  function questionOf(q) {
    const out = {
      id: q._id || q.id, type: q.type === 'written' ? 'written' : 'mcq',
      question: q.question || '…', points: q.points || 1,
      explanation: q.explanation || '', whiteboard: !!q.whiteboard,
    };
    if (out.type === 'written') return out;
    const kept = (q.choices || []).map((c, i) => ({ c: String(c), i })).filter((x) => x.c.trim());
    const correct = kept.findIndex((x) => x.i === q.correctIndex);
    out.choices = kept.map((x) => x.c);
    while (out.choices.length < 2) out.choices.push('…');
    out.correctIndex = Math.max(0, correct);
    return out;
  }
  function sceneOf(s) {
    if (s.type === 'video') return { type: 'video', url: s.url || '', title: s.title || '' };
    if (s.type === 'question') return { type: 'question', id: s.id, question: s.question || '…', image: s.image || '', whiteboard: !!s.whiteboard };
    return { type: 'line', character: s.character, mood: s.mood || 'happy', text: s.text || '…', image: s.image || '' };
  }
  function levelOf(l, listOf) {
    const pt = l.postTest || {};
    return {
      title: (l.title || '').trim() || t('st.untitled'), icon: l.icon || '🧪',
      storyboard: (l.storyboard || []).map(sceneOf),
      pre: { questions: listOf(l.quizzes).map(questionOf), timeLimit: l.timeLimit || 0 },
      post: { questions: listOf(pt.quizzes).map(questionOf), timeLimit: pt.timeLimit || 0 },
    };
  }

  return { mount, levelOf };
})();
