/**
 * The lesson player as a live preview for the teacher's level studio.
 *
 * The studio (teacher-studio.js) frames /lesson.html?preview=1 and posts the
 * draft it is editing. This file turns the real student player into a mirror
 * of that draft: same markup, same styles, same buttons, so what the teacher
 * sees is what the class gets — and there is no second renderer to keep in step.
 *
 * Nothing leaves the page. API.call is replaced, so answering a question,
 * sending a whiteboard or finishing a test in here saves nothing anywhere.
 *
 * Messages, same origin only:
 *   in   { target:'lesson-preview', level, mode, index, reset }
 *   out  { source:'lesson-preview', type:'ready' }
 *        { source:'lesson-preview', type:'step', mode, index }   the teacher pressed Next in here
 *        { source:'lesson-preview', type:'exit' }                they pressed a link that leaves the level
 *
 * `level` is { title, icon, storyboard, pre:{questions,timeLimit},
 * post:{questions,timeLimit} }. Questions carry their correctIndex: this is
 * the teacher's own draft, never something a student page receives.
 *
 * Load after lesson.js. Does nothing unless the page is a framed preview.
 */
(() => {
  if (!PREVIEW) return;

  const PASS_RATIO = 0.6;      // the same pass mark as src/game.js
  document.body.classList.add('is-preview');

  let level = null;
  let quiet = false;           // true while the studio, not the teacher in here, is moving

  const tell = (msg) => window.parent.postMessage({ source: 'lesson-preview', ...msg }, location.origin);
  const setOf = (mode) => (level && level[mode === 'post' ? 'post' : 'pre']) || { questions: [], timeLimit: 0 };

  /* ------------------------- a server that is not there ------------------------- */

  API.updateUser = () => {};
  API.call = async (method, path, body) => {
    if (method === 'GET') return { lessons: [], answers: {}, boards: {} };
    if (path.endsWith('/story-complete')) {
      return { activities: { hasPre: setOf('pre').questions.length > 0, preLocked: false } };
    }
    if (path.endsWith('/check')) {
      const q = lesson.questions[body.questionIndex] || {};
      return { correct: body.answer === q.correctIndex, correctIndex: q.correctIndex, explanation: q.explanation || '' };
    }
    if (path.endsWith('/complete')) return grade(body.answers || []);
    return { id: 'preview', updatedAt: new Date().toISOString(), needsAnalysis: false };
  };

  function grade(given) {
    const qs = lesson.questions;
    const worth = (q) => (MODE === 'post' ? q.points || 1 : 1);
    const mcq = qs.map((q, i) => ({ q, right: given[i] === q.correctIndex })).filter((x) => x.q.type !== 'written');
    const written = qs.length - mcq.length;
    if (written) {
      return { pending: true, writtenPending: written, mcqTotal: mcq.length,
        mcqCorrect: mcq.filter((x) => x.right).length, pointsTotal: 0 };
    }
    const total = mcq.reduce((n, x) => n + worth(x.q), 0);
    const correct = mcq.reduce((n, x) => n + (x.right ? worth(x.q) : 0), 0);
    const passed = total === 0 || correct / total >= PASS_RATIO;
    const score = total ? Math.round((correct / total) * 100) : 100;
    return {
      passed, score, correct, total, pointsTotal: score, newCertificate: false,
      certificate: passed ? { icon: level.icon, title: level.title, score, dateEarned: new Date().toISOString() } : null,
    };
  }

  /* ----------------------------- drawing the draft ------------------------------ */

  function nothingYet(text) {
    phases = [];
    document.getElementById('steps').innerHTML = '';
    removeQuizRuby();
    Whiteboard.dock(null);
    card.innerHTML = `<div class="center stack">
      <div>${renderRuby('read', { size: 150 })}</div>
      <p class="muted">${escapeHtml(text)}</p></div>`;
  }

  /** Point the player at one part of the level, at one step of it. */
  function show(mode, index, restart) {
    const moved = restart || mode !== MODE || !lesson;
    MODE = mode;
    const set = setOf(mode);
    lesson = {
      title: level.title, icon: level.icon,
      storyboard: level.storyboard || [],
      questions: mode === 'story' ? [] : set.questions || [],
      timeLimit: mode === 'story' ? 0 : set.timeLimit || 0,
      activities: { hasPre: setOf('pre').questions.length > 0, preLocked: false },
    };
    document.getElementById('lessonTitlePill').textContent =
      level.icon + ' ' + level.title + (mode === 'post' ? ' · ' + t('board.postTest') : '');

    const list = mode === 'story' ? lesson.storyboard : lesson.questions;
    if (!list.length) return nothingYet(mode === 'story' ? t('lesson.noStoryYet') : t('lesson.noQuestionsYet'));

    const at = Math.min(Math.max(index || 0, 0), list.length - 1);
    phases = mode === 'story' ? ['story', 'storyDone'] : ['quiz', 'result'];
    cur = 0;
    submitted = null;
    timeExpired = false;
    if (mode === 'story') storyIndex = at; else quizIndex = at;
    if (moved || answers.length !== lesson.questions.length) answers = new Array(lesson.questions.length).fill(null);

    renderSteps();
    removeQuizRuby();
    if (mode === 'story') showStory();
    else { startQuizTimer(); showQuiz(); }
  }

  /* The clock shows the time the student will get, but it does not run: a
     teacher writing question 4 should not be thrown to "time's up". */
  startQuizTimer = () => { stopQuizTimer(); quizDeadline = Date.now() + (lesson.timeLimit || 0) * 1000; };

  /* Tell the studio when the TEACHER moves (Next, Back, Skip), so the scene
     being edited follows the preview. Moves the studio asked for stay quiet. */
  const drawStory = showStory;
  showStory = () => { drawStory(); if (!quiet) tell({ type: 'step', mode: 'story', index: storyIndex }); };
  const drawQuiz = showQuiz;
  showQuiz = () => { startQuizTimer(); drawQuiz(); if (!quiet) tell({ type: 'step', mode: MODE, index: quizIndex }); };

  let lastKey = '';
  function receive(msg) {
    const old = level;
    level = msg.level;
    const mode = ['story', 'pre', 'post'].includes(msg.mode) ? msg.mode : 'story';
    const key = mode + ':' + msg.index;
    const same = key === lastKey && !msg.reset;
    lastKey = key;

    /* Typing a video's title must not reload the video on every letter. */
    const a = same && mode === 'story' && old && old.storyboard[msg.index];
    const b = level.storyboard[msg.index];
    if (a && b && a.type === 'video' && b.type === 'video' && a.url === b.url && a.title && b.title
        && document.querySelector('.video-title')) {
      lesson.storyboard = level.storyboard;
      document.querySelector('.video-title').innerHTML = `${ICON.video(18)} ${escapeHtml(b.title)}`;
      return;
    }

    // Only a new step gets the entrance; redrawing the same one while the
    // teacher types would otherwise bounce on every letter.
    document.body.classList.toggle('is-still', same);
    const y = window.scrollY;
    quiet = true;
    try { show(mode, msg.index, msg.reset); } finally { quiet = false; }
    window.scrollTo(0, same ? y : 0);
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    if (!e.data || e.data.target !== 'lesson-preview' || !e.data.level) return;
    receive(e.data);
  });

  /* Links inside the level. "Go to the pre-test" moves the preview; the rest
     would leave the page, so they only tell the studio. A web address the
     teacher wrote into a scene still opens, in its own tab. */
  // After a click in here the keyboard is ours: pass Save on to the studio.
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); tell({ type: 'save' }); }
  });

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank') return;
    e.preventDefault();
    e.stopPropagation();
    if (/mode=pre/.test(a.getAttribute('href'))) {
      show('pre', 0, true);
      tell({ type: 'step', mode: 'pre', index: 0 });
    } else tell({ type: 'exit' });
  }, true);

  tell({ type: 'ready' });
})();
