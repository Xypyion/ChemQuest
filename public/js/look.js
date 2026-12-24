/* "How you look": the profile-picture card in Settings.
 *
 * Three ways to get a face: upload a photo, make an avatar from parts, or take
 * a ready-made one. The big picture on the left always shows what you have
 * picked; nothing changes for anyone else until Save. The exception is a photo,
 * which is sent and saved in one step by its own button.
 *
 *   Look.mount(el, profile, onSaved)   profile = GET /api/auth/profile
 *
 * A photo is cropped to a square and re-drawn here before it is sent. That keeps
 * it small, and it also drops what a phone hides inside a picture file, such as
 * the place it was taken. */
const Look = (() => {
  const OUT = 400;                       // px, the square that is sent
  const VIEW = 560;                      // px, the drawing size of the crop window
  const TABS = [['photo', 'camera'], ['make', 'dice'], ['ready', 'people']];

  let host, profile, onSaved;
  let tab = 'photo';
  let picked = null;                     // the avatar string shown in the big picture
  let made = null;                       // the maker's nine numbers
  let part = 2;                          // the part whose choices are open (hair)
  let crop = null;                       // { img, base, zoom, x, y }
  let busy = false;

  const user = () => profile.user;
  const dirty = () => picked !== user().avatar || nameNow() !== user().name;
  const nameNow = () => { const i = host.querySelector('#nameInput'); return i ? i.value.trim() : user().name; };

  function mount(el, p, saved) {
    host = el; profile = p; onSaved = saved;
    picked = user().avatar;
    made = isMadeAvatar(picked) ? AvatarArt.parse(picked) : AvatarArt.parse(AvatarArt.random());
    tab = isMadeAvatar(picked) ? 'make' : 'photo';
    paint();
  }

  /* --------------------------------- paint --------------------------------- */

  function paint() {
    host.innerHTML = `
      <div class="look-me">
        <div class="look-face" id="lookFace"></div>
        <label class="set-label" for="nameInput">${escapeHtml(t('set.nameLabel'))}</label>
        <input id="nameInput" class="set-input" type="text" maxlength="40" value="${escapeHtml(user().name)}" autocomplete="nickname" />
        <button class="btn" id="saveLook">${escapeHtml(t('common.save'))}</button>
        <p class="set-note">${escapeHtml(t('set.lookNote'))}</p>
      </div>
      <div class="look-pick">
        <h2 class="set-h">${escapeHtml(t('look.title'))}</h2>
        <div class="look-tabs" role="tablist">
          ${TABS.map(([id, icon]) => `<button type="button" role="tab" id="lookTab-${id}" aria-selected="${id === tab}" aria-controls="lookPane" data-tab="${id}">${ICON[icon](20)}<span>${escapeHtml(t('look.tab.' + id))}</span></button>`).join('')}
        </div>
        <div class="look-pane" id="lookPane" role="tabpanel" aria-labelledby="lookTab-${tab}"></div>
      </div>`;
    host.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
    host.querySelector('#saveLook').addEventListener('click', save);
    host.querySelector('#nameInput').addEventListener('input', paintFace);
    paintPane();
    paintFace();
  }

  function paintFace() {
    host.querySelector('#lookFace').innerHTML = avatarHtml(picked, 220);
    host.querySelector('#saveLook').disabled = busy || !dirty();
  }

  function openTab(id) {
    tab = id; crop = null;
    host.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === id));
    host.querySelector('#lookPane').setAttribute('aria-labelledby', 'lookTab-' + id);
    // Opening the maker puts on what it is showing, so the big picture follows.
    if (id === 'make') pick(AvatarArt.encode(made));
    paintPane();
  }

  function pick(value) { picked = value; paintFace(); }

  function paintPane() {
    const pane = host.querySelector('#lookPane');
    if (tab === 'photo') paintPhoto(pane);
    else if (tab === 'make') paintMaker(pane);
    else paintReady(pane);
  }

  /* --------------------------------- photo --------------------------------- */

  function paintPhoto(pane) {
    if (crop) return paintCrop(pane);
    const mine = user().photo;
    pane.innerHTML = `
      <label class="look-drop" id="lookDrop">
        <input type="file" accept="image/*" class="sr-only" id="lookFile">
        ${ICON.camera(44)}
        <b>${escapeHtml(t(mine ? 'look.photoAnother' : 'look.photoChoose'))}</b>
        <span>${escapeHtml(t('look.photoHint'))}</span>
      </label>
      ${mine ? `
        <div class="look-mine">
          ${avatarHtml(mine, 64)}
          <button type="button" class="btn ghost" id="lookUseMine">${escapeHtml(t('look.photoUse'))}</button>
          <button type="button" class="btn ghost" id="lookRemove">${ICON.trash(16)} ${escapeHtml(t('look.photoRemove'))}</button>
        </div>` : ''}
      <p class="set-note">${escapeHtml(t('look.photoWho'))}</p>`;
    const file = pane.querySelector('#lookFile'), drop = pane.querySelector('#lookDrop');
    file.addEventListener('change', () => openFile(file.files[0]));
    ['dragover', 'dragenter'].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((e) => drop.addEventListener(e, () => drop.classList.remove('over')));
    drop.addEventListener('drop', (ev) => { ev.preventDefault(); openFile(ev.dataTransfer.files[0]); });
    if (mine) {
      pane.querySelector('#lookUseMine').addEventListener('click', () => pick(mine));
      pane.querySelector('#lookRemove').addEventListener('click', removePhoto);
    }
  }

  function openFile(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const base = VIEW / Math.min(img.naturalWidth, img.naturalHeight);
      crop = { img, url, base, zoom: 1, x: (VIEW - img.naturalWidth * base) / 2, y: (VIEW - img.naturalHeight * base) / 2 };
      paintPane();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast(t('look.photoBad'), 'bad'); };
    img.src = url;
  }

  function paintCrop(pane) {
    pane.innerHTML = `
      <div class="look-crop">
        <canvas id="lookCanvas" width="${VIEW}" height="${VIEW}" tabindex="0" aria-label="${escapeHtml(t('look.cropHint'))}"></canvas>
        <div class="look-crop-side">
          <p>${escapeHtml(t('look.cropHint'))}</p>
          <label class="set-label" for="lookZoom">${escapeHtml(t('look.zoom'))}</label>
          <input type="range" id="lookZoom" min="1" max="4" step="0.01" value="${crop.zoom}">
          <button type="button" class="btn" id="lookSend">${escapeHtml(t('look.photoSend'))}</button>
          <button type="button" class="btn ghost" id="lookBack">${escapeHtml(t('look.photoAnother'))}</button>
        </div>
      </div>`;
    const canvas = pane.querySelector('#lookCanvas'), zoom = pane.querySelector('#lookZoom');
    const ptrs = new Map();
    const scale = () => VIEW / canvas.getBoundingClientRect().width;
    const spread = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    canvas.addEventListener('pointermove', (e) => {
      const was = ptrs.get(e.pointerId);
      if (!was) return;
      const before = ptrs.size === 2 ? spread() : 0;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) { zoomTo(crop.zoom * (spread() / (before || 1))); return; }
      crop.x += (e.clientX - was.x) * scale(); crop.y += (e.clientY - was.y) * scale();
      drawCrop();
    });
    ['pointerup', 'pointercancel'].forEach((n) => canvas.addEventListener(n, (e) => ptrs.delete(e.pointerId)));
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(crop.zoom * (e.deltaY < 0 ? 1.08 : 0.93)); }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key];
      if (!step) return;
      e.preventDefault(); crop.x += step[0]; crop.y += step[1]; drawCrop();
    });
    zoom.addEventListener('input', () => zoomTo(Number(zoom.value)));
    pane.querySelector('#lookSend').addEventListener('click', sendPhoto);
    pane.querySelector('#lookBack').addEventListener('click', () => { URL.revokeObjectURL(crop.url); crop = null; paintPane(); });

    function zoomTo(z) {
      const next = Math.min(4, Math.max(1, z)), k = next / crop.zoom;
      crop.x = VIEW / 2 - (VIEW / 2 - crop.x) * k;      // the middle stays in the middle
      crop.y = VIEW / 2 - (VIEW / 2 - crop.y) * k;
      crop.zoom = next; zoom.value = next;
      drawCrop();
    }
    drawCrop();
  }

  /** Keep the picture covering the window, then draw it. */
  function drawCrop() {
    const { img, base, zoom } = crop, w = img.naturalWidth * base * zoom, h = img.naturalHeight * base * zoom;
    crop.x = Math.min(0, Math.max(VIEW - w, crop.x));
    crop.y = Math.min(0, Math.max(VIEW - h, crop.y));
    const c = host.querySelector('#lookCanvas').getContext('2d');
    c.clearRect(0, 0, VIEW, VIEW);
    c.drawImage(img, crop.x, crop.y, w, h);
    host.querySelector('#lookFace').innerHTML = `<img class="avatar-img" alt="" src="${cropped(220)}">`;
  }

  function cropped(size) {
    const { img, base, zoom, x, y } = crop, k = size / VIEW;
    const out = document.createElement('canvas');
    out.width = out.height = size;
    const c = out.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);   // a see-through picture gets a white back
    c.drawImage(img, x * k, y * k, img.naturalWidth * base * zoom * k, img.naturalHeight * base * zoom * k);
    return out.toDataURL('image/jpeg', 0.86);
  }

  async function sendPhoto() {
    if (busy) return;
    busy = true;
    const btn = host.querySelector('#lookSend');
    btn.disabled = true; btn.textContent = t('look.photoSending');
    try {
      const { user: u } = await API.put('/api/auth/photo', { image: cropped(OUT) });
      URL.revokeObjectURL(crop.url);
      crop = null;
      took(u);
    } catch (e) {
      toast(e.message === 'PHOTO_BAD' ? t('look.photoBad') : e.message, 'bad');
      btn.disabled = false; btn.textContent = t('look.photoSend');
    } finally { busy = false; if (!crop) paintFace(); }
  }

  async function removePhoto() {
    if (busy) return;
    busy = true;
    try { took((await API.del('/api/auth/photo')).user, 'look.photoRemoved'); }
    catch (e) { toast(e.message, 'bad'); }
    finally { busy = false; paintFace(); }
  }

  /* --------------------------------- maker --------------------------------- */

  const SECTIONS = [2, 3, 1, 4, 5, 6, 7, 8, 0];      // the order they are offered in

  function paintMaker(pane) {
    const p = AvatarArt.PARTS[part];
    const n = p.colors ? p.colors.length : p.n;
    const nameOf = (i) => t('look.part.' + AvatarArt.PARTS[i].id);
    const option = (k) => {
      const on = made[part] === k;
      const label = `${nameOf(part)} ${k + 1}`;
      if (p.colors) return `<button type="button" class="look-color" role="radio" aria-checked="${on}" aria-label="${escapeHtml(label)}" data-k="${k}" style="--c:${p.colors[k]}"></button>`;
      const next = made.slice(); next[part] = k;
      return `<button type="button" class="look-opt" role="radio" aria-checked="${on}" aria-label="${escapeHtml(label)}" data-k="${k}">${AvatarArt.svg(AvatarArt.encode(next), 84)}</button>`;
    };
    pane.innerHTML = `
      <div class="look-parts">
        ${SECTIONS.map((i) => `<button type="button" data-part="${i}" aria-pressed="${i === part}">${escapeHtml(nameOf(i))}</button>`).join('')}
        <button type="button" class="look-dice" id="lookDice">${ICON.dice(18)} ${escapeHtml(t('look.random'))}</button>
      </div>
      <div class="${p.colors ? 'look-colors' : 'look-opts'}" role="radiogroup" aria-label="${escapeHtml(nameOf(part))}">
        ${Array.from({ length: n }, (_, k) => option(k)).join('')}
      </div>`;
    pane.querySelectorAll('[data-part]').forEach((b) => b.addEventListener('click', () => { part = Number(b.dataset.part); paintMaker(pane); focusOn(pane, `[data-part="${part}"]`); }));
    pane.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
      made[part] = Number(b.dataset.k);
      pick(AvatarArt.encode(made)); paintMaker(pane); focusOn(pane, `[data-k="${made[part]}"]`);
    }));
    pane.querySelector('#lookDice').addEventListener('click', () => {
      made = AvatarArt.parse(AvatarArt.random());
      pick(AvatarArt.encode(made)); paintMaker(pane); focusOn(pane, '#lookDice');
    });
  }
  const focusOn = (root, sel) => root.querySelector(sel).focus({ preventScroll: true });

  /* --------------------------------- ready --------------------------------- */

  function paintReady(pane) {
    // The drawn students first; the emoji are still there for whoever likes theirs.
    const list = profile.avatars.slice().sort((a, b) => isStudentAvatar(b) - isStudentAvatar(a));
    pane.innerHTML = `
      <div class="set-avatars" role="radiogroup" aria-label="${escapeHtml(t('look.tab.ready'))}">
        ${list.map((a) => `<button type="button" class="set-av" role="radio" aria-checked="${a === picked}" data-a="${escapeHtml(a)}">${avatarHtml(a, 64)}</button>`).join('')}
      </div>`;
    pane.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
      pick(b.dataset.a);
      pane.querySelectorAll('[data-a]').forEach((x) => x.setAttribute('aria-checked', x === b));
    }));
  }

  /* ---------------------------------- save --------------------------------- */

  async function save() {
    if (busy) return;
    const name = nameNow();
    if (!name) { toast(t('set.nameEmpty'), 'bad'); return; }
    busy = true; paintFace();
    try { took((await API.patch('/api/auth/me', { name, avatar: picked })).user); }
    catch (e) { toast(e.message, 'bad'); }
    finally { busy = false; paintFace(); }
  }

  function took(u, message) {
    const typed = nameNow();
    profile.user = u;
    picked = u.avatar;
    API.updateUser(u);
    paintPane(); paintFace();
    if (typed) host.querySelector('#nameInput').value = typed;     // a photo saves only the photo
    toast(t(message || 'set.lookSaved'), 'good');
    onSaved(u);
  }

  return { mount };
})();
