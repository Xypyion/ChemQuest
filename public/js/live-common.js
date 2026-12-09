/**
 * Live Quiz — pieces the host screen (live-host.js) and the phone
 * (live-play.js) share.
 *
 *   LIVE.SHAPES        one shape per answer, so colour is never the only cue
 *   LIVE.clock         the server's clock: every reply carries `now`, and the
 *                      countdowns run on it, not on a phone's own clock
 *   LIVE.poller(fn)    ask the server again and again; slower when the tab is
 *                      hidden, backing off when the network drops
 *   LIVE.get / post    fetch with the session; errors carry their HTTP status
 */
const LIVE = (() => {
  const LETTERS = ['A', 'B', 'C', 'D'];
  /* Shapes in a 24-unit box. Triangle, diamond, circle, square: the four are
     told apart by outline alone, which also works in greyscale and for
     colour-blind players. */
  const SHAPE_PATHS = [
    '<path d="M12 3.5 22 20.5H2L12 3.5Z"/>',
    '<path d="M12 2 22 12 12 22 2 12 12 2Z"/>',
    '<circle cx="12" cy="12" r="9.5"/>',
    '<rect x="3.5" y="3.5" width="17" height="17"/>',
  ];
  const shape = (i, size = 28) => `<svg class="lv-shape" width="${size}" height="${size}" viewBox="0 0 24 24"
    fill="currentColor" aria-hidden="true" focusable="false">${SHAPE_PATHS[i % 4]}</svg>`;

  /* ---- the server's clock ---- */
  const clock = {
    offset: 0,          // server - local, in ms
    sync(serverNow, sentAt) {
      if (!serverNow) return;
      const now = Date.now();
      const rtt = sentAt ? now - sentAt : 0;
      const sample = serverNow + rtt / 2 - now;
      // Smooth it: one slow reply must not make the timer jump.
      clock.offset = clock.ready ? clock.offset * 0.7 + sample * 0.3 : sample;
      clock.ready = true;
    },
    now() { return Date.now() + clock.offset; },
    ready: false,
  };

  /** Whole seconds left until a server time, never below 0. */
  const secondsLeft = (until) => Math.max(0, Math.ceil((until - clock.now()) / 1000));

  /**
   * Keep calling `tick()` (an async function returning the next delay in ms).
   * A failure waits longer each time, up to 8 s, so a dropped school Wi-Fi
   * does not hammer the server; a hidden tab polls at most every 5 s.
   */
  function poller(tick) {
    let timer = null, fails = 0, stopped = false;
    async function run() {
      if (stopped) return;
      let delay = 1000;
      try {
        delay = (await tick()) || 1000;
        fails = 0;
      } catch (e) {
        fails++;
        delay = Math.min(8000, 1000 * 2 ** Math.min(fails, 3));
        if (e && e.stopPolling) stopped = true;
      }
      if (document.hidden) delay = Math.max(delay, 5000);
      if (!stopped) timer = setTimeout(run, delay);
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !stopped) { clearTimeout(timer); run(); }
    });
    run();
    return {
      now() { clearTimeout(timer); run(); },
      stop() { stopped = true; clearTimeout(timer); },
      get fails() { return fails; },
    };
  }

  /**
   * A request with the session. Unlike API.call it keeps the HTTP status on
   * the error (`e.status`), because a 404 here means "the game is over", not
   * a fault, and each screen decides what a 401 should do.
   */
  async function request(method, path, body) {
    const sent = Date.now();
    let res;
    try {
      res = await fetch(path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(API.token() ? { Authorization: 'Bearer ' + API.token() } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch {
      const e = new Error(t('live.offline'));
      e.status = 0;
      throw e;
    }
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const e = new Error((json && json.error) || t('live.offline'));
      e.status = res.status;
      throw e;
    }
    if (json && json.now) clock.sync(json.now, sent);
    return json || {};
  }
  const get = (path) => request('GET', path);
  const post = (path, body) => request('POST', path, body || {});

  /** A small flame, for an answer streak. */
  const flame = (size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"
    aria-hidden="true" focusable="false"><path d="M12 1.8c.9 4.2 5.8 6.4 5.8 12.4a5.8 5.8 0 0 1-11.6 0c0-2.7 1.3-4.6 2.8-5.9 0 1.9.8 3.1 1.9 3.7-.4-3.4 0-7 1.1-10.2Z"/></svg>`;

  /** A check or a cross, for right and wrong. */
  const mark = (ok, size = 22) => ok
    ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"
        stroke-linecap="square" aria-hidden="true" focusable="false"><path d="M4.5 12.5 9.5 17.5 19.5 6.5"/></svg>`
    : `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"
        stroke-linecap="square" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>`;

  /** "+1", "−2" or "" for a change in rank (lower is better). */
  function rankMove(row) {
    if (!row.prevRank || !row.rank || row.prevRank === row.rank) return { cls: 'same', text: '–' };
    const d = row.prevRank - row.rank;
    return d > 0 ? { cls: 'up', text: '▲' + d } : { cls: 'down', text: '▼' + -d };
  }

  return { LETTERS, shape, flame, mark, clock, secondsLeft, poller, get, post, rankMove };
})();
