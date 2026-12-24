/* Avatars: the one place that turns an avatar's string into a picture.
 *
 * Four kinds (src/photos.js has the server's side of this):
 *   🦊          one of the original emoji
 *   s1 … s8     a drawn student          -> /assets/avatars/s1.png
 *   m:3.0.7.…   an avatar the student made, drawn here as an SVG
 *   p:key.v     a photo they uploaded    -> /photo/<key>?v=<v>
 *
 * Every page shows an avatar through avatarHtml(). Printing the raw value would
 * put the text "s3" on the leaderboard.
 *
 * Load BEFORE api.js: the top bar it builds has an avatar in it. */

const STUDENT_AVATARS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];
const isStudentAvatar = (v) => STUDENT_AVATARS.includes(v);
const isPhotoAvatar = (v) => /^p:[a-f0-9]{24}\.[a-z0-9]{1,12}$/.test(v || '');
const isMadeAvatar = (v) => /^m:\d{1,2}(\.\d{1,2}){8}$/.test(v || '');

/**
 * An avatar as markup, at a given pixel size.
 * @param {string} value  any of the four kinds
 * @param {number} size   rendered width and height in px
 * @param {string} [cls]  extra classes
 */
function avatarHtml(value, size = 40, cls = '') {
  const c = cls ? ' ' + cls : '';
  if (isPhotoAvatar(value)) {
    const [key, v] = value.slice(2).split('.');
    return `<img class="avatar-img avatar-photo${c}" src="/photo/${key}?v=${v}"
                 width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false" loading="lazy">`;
  }
  if (isMadeAvatar(value)) return AvatarArt.svg(value, size, c);
  if (isStudentAvatar(value)) {
    /* A square, cropped to the head. The art is a full-length figure at about
       1:2, so whole it would be mostly legs, and an avatar has to be a FACE at
       the sizes it is used. The map uses studentFigure() for the full body. */
    return `<img class="avatar-img${c}" src="/assets/avatars/${value}.png"
                 width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
  }
  return `<span class="avatar-emoji${c}" style="font-size:${Math.round(size * 0.8)}px">${escapeHtml(value || '')}</span>`;
}

/**
 * Who stands on the map and in the lobby: a drawn student at full length, or
 * the student's own picture in a hexagon when they have one.
 * An account still on an emoji has no body to show, so it borrows one.
 */
function studentFigure(value, size) {
  if (isPhotoAvatar(value) || isMadeAvatar(value)) {
    return `<span class="student-pic" style="--h:${size}px">${avatarHtml(value, size)}</span>`;
  }
  const id = isStudentAvatar(value) ? value : STUDENT_AVATARS[0];
  return `<img class="student-figure" src="/assets/avatars/${id}.png"
               height="${size}" alt="" aria-hidden="true" draggable="false">`;
}

/* =========================== the avatar maker ===========================
   Nine parts, one number each, in this order. The counts are checked on the
   server (MADE_PARTS in src/photos.js), so a new choice goes in both, and only
   ever at the END of its list: a stored avatar is just these numbers. */
const AvatarArt = (() => {
  const BG = ['#ffd3d7', '#c9f0e5', '#d5e3ff', '#ffedbf', '#e4d9fb', '#d6dee6', '#22313f', '#ff4655'];
  const SKIN = ['#ffe3cf', '#f8d0ad', '#ecb88c', '#d6986a', '#a66d45', '#70462c'];
  const HAIR = ['#1f1b21', '#3d2b25', '#6d4529', '#a7692f', '#dba845', '#b7323c', '#3f6fd1', '#8c56c9'];
  const TOP = ['#da3140', '#26384a', '#0f9d80', '#2f6fe0', '#f0b429', '#7a4fd0', '#ee7596', '#e9eef2'];

  const PARTS = [
    { id: 'bg', colors: BG }, { id: 'skin', colors: SKIN },
    { id: 'hair', n: 12 }, { id: 'hairColor', colors: HAIR },
    { id: 'eyes', n: 6 }, { id: 'mouth', n: 6 }, { id: 'extra', n: 7 },
    { id: 'top', n: 5 }, { id: 'topColor', colors: TOP },
  ];
  const count = (p) => (p.colors ? p.colors.length : p.n);

  const parse = (value) => value.slice(2).split('.').map((n, i) => Math.min(Number(n), count(PARTS[i]) - 1));
  const encode = (picks) => 'm:' + picks.join('.');
  const random = () => encode(PARTS.map((p) => Math.floor(Math.random() * count(p))));

  /** The same colour, darker (k < 1) or lighter (k > 1). */
  function tone(hex, k) {
    const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return '#' + ch.map((c) => Math.round(k < 1 ? c * k : c + (255 - c) * (k - 1)).toString(16).padStart(2, '0')).join('');
  }

  /* Each hair style: what hangs behind the head, and what lies over the face. */
  const CAP = 'M23.5 51C20 27 34 16.5 50 16.500S80 27 76.5 51';
  function hair(style, c) {
    const d = tone(c, 0.72), hi = tone(c, 1.22);
    const p = (path, fill = c) => `<path fill="${fill}" d="${path}"/>`;
    const shine = `<path d="M36 25.500C40 22.5 46 21.5 51 21.8" stroke="${hi}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
    const fringe = `${CAP}C74.5 45 72 42 70 40.500L62.5 44 56 39.5 49 44 42.5 39.5 36 44 30 40.500C27.5 42.5 25 46 23.5 51Z`;
    switch (style) {
      case 0: return ['', p(`${CAP}C75 42 71.5 37.5 66.5 35 57 39 43 39 33.5 35 28.5 37.5 25 42 23.5 51Z`) + shine];
      case 1: return ['', p(`${CAP}C75 43 72 38.5 68 35.5 58 36.5 47 33 40.5 27.5 38 35 30 38 27 42.5 25 45 24 48 23.5 51Z`) + shine];
      case 2: return ['', p('M23.5 51 17.5 39 26 38 20 25.5 32.5 28 32 14.5 43.5 22 51 9.5 58 21.5 69.5 14 68.5 27.5 80.5 25.5 74.5 38 83 40.5 76.5 51C75 44 73 40.5 69 38L62 44 55.5 36.5 48.5 44 42 36.5 34.5 43 30.5 38.500C27 41.5 24.5 45 23.5 51Z') + shine];
      case 3: return ['', p('M21.5 54C15.5 26 33 13.5 50 13.500S84.5 26 78.5 54C77.5 49.5 75.5 46 73.5 44.5 60 48.5 40 48.5 26.5 44.5 24.5 46 22.5 49.5 21.5 54Z') + shine];
      case 4: return [p('M18.5 48C16 21 35 12.5 50 12.500S84 21 81.5 48L82.5 69C82.5 76 72.5 77 70 72L30 72C27.5 77 17.5 76 17.5 69Z', d), p(fringe) + shine];
      case 5: return [p('M18.5 48C16 20 34 12 50 12S84 20 81.5 48L86 95C78 99 70 97 67 92L33 92C30 97 22 99 14 95Z', d), p(`${CAP}C75 43 71 37 62 31 55 39 40 41 31 41 27 43 24.5 46 23.5 51Z`) + shine];
      case 6: return [p('M66 22C88 15 98 36 93 60 91 72 84 78 80.5 72 86 57 84 43 70 36Z', d), p(`${CAP}C75 42 70 36 60 31 52 38 40 40 32 40 27.5 42 24.5 46 23.5 51Z`) + `<circle cx="72" cy="25" r="3.6" fill="#ff4655"/>` + shine];
      case 7: return [`<circle cx="25" cy="21" r="11" fill="${d}"/><circle cx="75" cy="21" r="11" fill="${d}"/><circle cx="25" cy="20" r="8.5" fill="${c}"/><circle cx="75" cy="20" r="8.5" fill="${c}"/>`, p(`${CAP}C73 40 62 37 50 27 38 37 27 40 23.5 51Z`) + shine];
      case 8: return [p('M24 54C12 56 9 70 13 86 15 92 22 91 22.5 85 23 74 27 66 30 60Z', d) + p('M76 54C88 56 91 70 87 86 85 92 78 91 77.5 85 77 74 73 66 70 60Z', d), p(fringe) + '<circle cx="22" cy="60" r="3.2" fill="#ff4655"/><circle cx="78" cy="60" r="3.2" fill="#ff4655"/>' + shine];
      case 9: {
        const puff = (pts, fill) => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
        return [puff([[24, 36, 12], [76, 36, 12], [21, 50, 8], [79, 50, 8], [36, 22, 13], [64, 22, 13], [50, 18, 13]], d),
          puff([[29, 36, 8.5], [37, 29, 9], [47, 25, 9.5], [58, 26, 9.5], [67, 31, 8.5], [73, 39, 6.5], [26, 43, 5.5]], c)];
      }
      case 10: return [p('M50 10.500C25 10.5 15.5 29 17 51 18.5 72 21 85 13 100L87 100C79 85 81.5 72 83 51 84.5 29 75 10.5 50 10.500Z', d),
        p('M22.5 56C18 26 34 13.5 50 13.500S82 26 77.5 56C76 39 64 30.5 50 30.500S24 39 22.5 56Z')];
      default: return [p('M23 46 21.5 62C24 66 28 66 29 62L29 46ZM77 46 78.5 62C76 66 72 66 71 62L71 46Z', d),
        '<path fill="#da3140" d="M22.5 42C20 21 35 12.5 50 12.500S80 21 77.5 42Z"/><path fill="#a8202d" d="M20.5 40.500C34 35.5 66 35.5 79.5 40.5 86 43 85 49 78.5 47.5 62 43.5 38 43.5 21.5 47.5 15 49 14 43 20.5 40.500Z"/><path fill="#fff" d="M46 21.5 54 21.5 57 27.5 50 33.5 43 27.500Z"/>'];
    }
  }

  function top(style, c) {
    const body = 'M8 100C9 87 24 81 38 79.500L62 79.500C76 81 91 87 92 100Z';
    const d = tone(c, 0.78);
    const white = '#fbfcfd', edge = '#cfd8e0';
    switch (style) {
      case 0: return `<path fill="${white}" d="${body}"/><path fill="${edge}" d="M39 78 50 92 38 96 30.5 81ZM61 78 50 92 62 96 69.5 81Z"/><path fill="${white}" d="M39 78 50 90 39 93 32 81ZM61 78 50 90 61 93 68 81Z"/><path fill="${c}" d="M47 88 53 88 55.5 100 44.5 100Z"/>`;
      case 1: return `<path fill="${c}" d="${body}"/><path fill="${white}" d="M8 100C9 87 24 81 36 79.500L44 100ZM92 100C91 87 76 81 64 79.500L56 100Z"/><path fill="${edge}" d="M36 79.5 44 100 40.5 100 31 88 35 86ZM64 79.5 56 100 59.5 100 69 88 65 86Z"/>`;
      case 2: return `<path fill="${c}" d="${body}"/><path fill="${d}" d="M31 81C34 92 66 92 69 81 64 77 58 77 58 78 54 84 46 84 42 78 42 77 36 77 31 81Z"/><path d="M44 88 43 97M56 88 57 97" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
      case 3: return `<path fill="${c}" d="${body}"/><path fill="#fff" d="M62 80 72 82 58 100 46 100Z" opacity=".9"/><path fill="${d}" d="M38 79 62 79C58 86 42 86 38 79Z"/>`;
      default: return `<path fill="${c}" d="${body}"/><path fill="${d}" d="M39 77.5 50 89 37 94 30 81ZM61 77.5 50 89 63 94 70 81Z"/><path d="M50 89 50 100" stroke="${d}" stroke-width="2"/>`;
    }
  }

  function eyes(style, brow) {
    const L = 40.5, R = 59.5, Y = 55, ink = '#1b2530';
    const dot = (x) => `<ellipse cx="${x}" cy="${Y}" rx="3.7" ry="4.7" fill="${ink}"/><circle cx="${x + 1.2}" cy="${Y - 1.8}" r="1.4" fill="#fff"/>`;
    const arc = (x) => `<path d="M${x - 4.2} ${Y + 1.5}Q${x} ${Y - 4.5} ${x + 4.2} ${Y + 1.5}" stroke="${ink}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;
    const brows = (a, b) => `<path d="M${L - 4} ${a}Q${L} ${b} ${L + 4} ${a}M${R - 4} ${a}Q${R} ${b} ${R + 4} ${a}" stroke="${brow}" stroke-width="1.7" stroke-linecap="round" fill="none"/>`;
    switch (style) {
      case 0: return dot(L) + dot(R) + brows(47.6, 45.6);
      case 1: return arc(L) + arc(R) + brows(47.2, 45);
      case 2: return dot(L) + arc(R) + brows(47.4, 45.2);
      case 3: return `<path d="M${L - 4} ${Y}h8a4 4.5 0 0 1-8 0ZM${R - 4} ${Y}h8a4 4.5 0 0 1-8 0Z" fill="${ink}"/>` + brows(49, 48);
      case 4: return dot(L) + dot(R) + `<path d="M${L - 4.5} 46.5 ${L + 4} 49.500M${R + 4.5} 46.5 ${R - 4} 49.5" stroke="${brow}" stroke-width="2.3" stroke-linecap="round"/>`;
      default: {
        const big = (x) => `<ellipse cx="${x}" cy="${Y}" rx="4.9" ry="5.8" fill="${ink}"/><path d="M${x} ${Y - 4.2}l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.100Z" fill="#fff"/>`;
        return big(L) + big(R) + brows(46.4, 44.2);
      }
    }
  }

  function mouth(style) {
    const ink = '#7c2f33';
    const line = (d) => `<path d="${d}" stroke="${ink}" stroke-width="2" stroke-linecap="round" fill="none"/>`;
    switch (style) {
      case 0: return line('M45 64Q50 68.5 55 64');
      case 1: return `<path d="M43 63.500h14c0 9-14 9-14 0Z" fill="${ink}"/><path d="M46.5 68.600c2-1.6 5-1.6 7 0-2 1.9-5 1.9-7 0Z" fill="#ff8a90"/>`;
      case 2: return `<ellipse cx="50" cy="65.5" rx="2.5" ry="3" fill="${ink}"/>`;
      case 3: return line('M46 66Q52 67 55.5 63');
      case 4: return line('M46 65.500h8');
      default: return line('M44 64Q47 68 50 64.5 53 68 56 64');
    }
  }

  function extra(style) {
    const g = 'stroke="#1b2530" stroke-width="1.9" fill="rgba(255,255,255,.28)"';
    switch (style) {
      case 1: return `<circle cx="40.5" cy="55" r="7.8" ${g}/><circle cx="59.5" cy="55" r="7.8" ${g}/><path d="M48.3 54q1.7-1.5 3.4 0M32.8 54l-6-1.500M67.2 54l6-1.5" ${g}/>`;
      case 2: return `<rect x="32" y="48.5" width="16" height="12.5" rx="2" ${g}/><rect x="52" y="48.5" width="16" height="12.5" rx="2" ${g}/><path d="M48 53h4M32 53l-6-1M68 53l6-1" ${g}/>`;
      case 3: return `<path d="M24 53.500h52" stroke="#26384a" stroke-width="4"/><rect x="29.5" y="46.5" width="41" height="16" rx="7" fill="rgba(28,199,160,.34)" stroke="#0b7d62" stroke-width="2.4"/><path d="M35 50.500l6 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
      case 4: return `<path d="M22.5 36C38 29 62 29 77.5 36" stroke="#26384a" stroke-width="4.5" fill="none"/><rect x="32" y="23.5" width="16" height="12.5" rx="5" fill="#a5ecdc" stroke="#0b7d62" stroke-width="2.2"/><rect x="52" y="23.5" width="16" height="12.5" rx="5" fill="#a5ecdc" stroke="#0b7d62" stroke-width="2.2"/>`;
      case 5: return `<path d="M22 52C18 20 38 11.5 50 11.500S82 20 78 52" stroke="#1b2530" stroke-width="4" fill="none"/><rect x="16.5" y="46" width="9.5" height="17" rx="4" fill="#da3140"/><rect x="74" y="46" width="9.5" height="17" rx="4" fill="#da3140"/><path d="M21 62C22 72 32 74 40 72" stroke="#1b2530" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="41" cy="71.7" r="2.2" fill="#1b2530"/>`;
      case 6: return `<g transform="rotate(-18 64 63)"><rect x="58.5" y="60.5" width="11" height="5.2" rx="2.3" fill="#f3d9b8" stroke="#c99f72" stroke-width=".8"/><path d="M62.3 61.600h3.400v3h-3.400z" fill="#e2bd92"/></g>`;
      default: return '';
    }
  }

  function svg(value, size, cls = '') {
    const [bg, skin, hs, hc, ey, mo, ex, ts, tc] = parse(value);
    const s = SKIN[skin], sd = tone(s, 0.84), h = HAIR[hc];
    const [back, front] = hair(hs, h);
    const wrap = hs === 10
      ? `<path fill="${h}" d="M25 60C31 78 69 78 75 60 82 76 80 90 72 95 60 101 40 101 28 95 20 90 18 76 25 60Z"/>` : '';
    return `<svg class="avatar-img avatar-made${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="${BG[bg]}"/>${back}
      <path fill="${sd}" d="M42.5 68h15v12.500q-7.5 6-15 0Z"/>${top(ts, TOP[tc])}${wrap}
      ${hs === 10 ? '' : `<circle cx="24.5" cy="55.5" r="5" fill="${s}"/><circle cx="75.5" cy="55.5" r="5" fill="${s}"/><circle cx="24.5" cy="55.5" r="2.3" fill="${sd}"/><circle cx="75.5" cy="55.5" r="2.3" fill="${sd}"/>`}
      <path fill="${s}" d="M50 26C32 26 24.5 37 24.5 50.5 24.5 66 37 74.5 50 74.500S75.5 66 75.5 50.500C75.5 37 68 26 50 26Z"/>
      <ellipse cx="33.5" cy="63" rx="4.2" ry="2.5" fill="#ff5f6d" opacity=".32"/><ellipse cx="66.5" cy="63" rx="4.2" ry="2.5" fill="#ff5f6d" opacity=".32"/>
      <path d="M49 60q1 .9 2 0" stroke="${tone(s, 0.68)}" stroke-width="1.5" stroke-linecap="round" fill="none"/>
      ${eyes(ey, tone(h, 0.85))}${mouth(mo)}${front}${extra(ex)}</svg>`;
  }

  return { PARTS, parse, encode, random, svg };
})();
