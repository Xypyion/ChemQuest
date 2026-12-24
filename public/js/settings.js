/* Settings — the one page a student owns.
 *
 * Four cards: who they are (a read-only summary), how they appear, their
 * password, and this device. Everything editable here is editable because the
 * SERVER lets it be. Difficulty is shown with no control, because it picks the
 * question bank a graded quiz draws from and belongs to the teacher — see the
 * comment above the routes in src/routes/auth.routes.js.
 *
 * Each card saves on its own. One page-wide Save would mean a student who only
 * wanted a new picture still has to look at the password fields first. The
 * picture card is its own file, js/look.js.
 */

const me = guard('student');
addClouds();
mountLangSwitch();

let profile = null;      // { user, avatars, stats }

(async () => {
  try {
    profile = await API.get('/api/auth/profile');
    API.updateUser(profile.user);
    render();
  } catch (e) {
    document.getElementById('content').innerHTML =
      '<div class="empty-state"><p>' + escapeHtml(e.message) + '</p></div>';
  }
})();

function render() {
  const u = profile.user;
  const s = profile.stats;
  const pct = s.levelsTotal ? Math.round((s.levelsDone / s.levelsTotal) * 100) : 0;

  document.getElementById('content').innerHTML = `
    <div class="set-grid">

      <section class="set-card set-hero pop-in">
        <div class="set-hero-face" id="heroFace">${avatarHtml(u.avatar, 92)}</div>
        <div class="set-hero-body">
          <h2 class="set-hero-name" id="heroName">${escapeHtml(u.name)}</h2>
          <p class="set-hero-mail">${escapeHtml(u.email)}</p>
          <div class="set-chips">
            <span class="pill points">${ICON.star(14)} ${s.points} ${escapeHtml(t('nav.pts'))}</span>
            <span class="pill">${ICON.coin(14)} ${s.coins} ${escapeHtml(t('nav.coins'))}</span>
            <span class="pill" title="${escapeHtml(t('nav.certificates'))}">${ICON.certificates(14)} ${s.certificates} ${escapeHtml(t('nav.certificates'))}</span>
          </div>
          <div class="set-progress">
            <div class="set-progress-bar"><span style="width:${pct}%"></span></div>
            <span class="set-progress-txt">${escapeHtml(t('set.progress', { done: s.levelsDone, total: s.levelsTotal }))}</span>
          </div>
          ${s.joinedAt ? `<p class="set-joined">${escapeHtml(t('set.joined', { date: fmtDate(s.joinedAt) }))}</p>` : ''}
          <a class="btn ghost" style="margin-top:10px" href="/profile.html">${ICON.people(16)} ${escapeHtml(t('prof.viewMine'))}</a>
        </div>
      </section>

      <section class="set-card set-look" id="look"></section>

      <section class="set-card pop-in" id="soundCard"></section>

      <section class="set-card pop-in">
        <h2 class="set-h">${ICON.lock(19)} <span data-i18n="set.pwTitle">Password</span></h2>
        <p class="set-note" data-i18n="set.pwNote">Choose something only you know. If you forget it, your teacher can set a new one for you.</p>

        <label class="set-label" for="pwCur" data-i18n="set.pwCurrent">Current password</label>
        <input id="pwCur" class="set-input" type="password" autocomplete="current-password" />

        <label class="set-label" for="pwNew" data-i18n="set.pwNew">New password</label>
        <input id="pwNew" class="set-input" type="password" autocomplete="new-password" />

        <label class="set-label" for="pwConfirm" data-i18n="set.pwConfirm">Repeat new password</label>
        <input id="pwConfirm" class="set-input" type="password" autocomplete="new-password" />
        <p class="set-hint" data-i18n="set.pwHint">At least 6 characters.</p>

        <div class="set-actions">
          <button class="btn" id="savePw" onclick="savePassword()" data-i18n="set.pwSave">Change password</button>
        </div>
      </section>

      <section class="set-card pop-in">
        <h2 class="set-h">${ICON.logout(19)} <span data-i18n="set.sessionTitle">This device</span></h2>
        <p class="set-note" data-i18n="set.sessionNote">Logging out clears your account from this computer. Always do this on a shared school machine.</p>
        <div class="set-actions">
          <button class="btn danger" onclick="logout()" data-i18n="nav.logout">Log out</button>
        </div>
      </section>

    </div>`;

  applyI18n();
  Look.mount(document.getElementById('look'), profile, lookSaved);
  // "Change my picture" links from the lobby and the profile land on the card.
  if (location.hash === '#look') document.getElementById('look').scrollIntoView({ block: 'start' });

  // The sound card fills itself (js/sound.js); without that file it is removed.
  const sound = document.getElementById('soundCard');
  if (typeof SFX !== 'undefined') SFX.mountSettings(sound); else if (sound) sound.remove();

  /* mountNav() renders the coin and point pills at 0 and leaves each page to
     fill them. This page already holds both numbers from /profile, so it
     writes them straight in rather than making refreshNavCoins() ask again. */
  setNavCoins(s.coins);
  const pts = document.getElementById('navPoints');
  if (pts) pts.textContent = s.points;
}

/** Look (js/look.js) saved a new name or picture: show it everywhere on this page. */
function lookSaved(u) {
  profile.user = u;
  document.getElementById('heroName').textContent = u.name;
  document.getElementById('heroFace').innerHTML = avatarHtml(u.avatar, 92);
  /* The top bar shows the same pair and would keep the old one until the next page. */
  const navAv = document.querySelector('.nav-av'), sheetAv = document.querySelector('.sheet-av');
  const navName = document.getElementById('navUser');
  if (navAv) navAv.innerHTML = avatarHtml(u.avatar, 26);
  if (sheetAv) sheetAv.innerHTML = avatarHtml(u.avatar, 44);
  if (navName) navName.textContent = u.name;
}

/* ---- the password ---- */

async function savePassword() {
  const btn = document.getElementById('savePw');
  const cur = document.getElementById('pwCur');
  const next = document.getElementById('pwNew');
  const again = document.getElementById('pwConfirm');

  if (!cur.value) { toast(t('set.pwNeedCurrent'), 'bad'); return; }
  if (next.value.length < 6) { toast(t('set.pwTooShort'), 'bad'); return; }
  /* Checked here and nowhere else: the repeat field is never sent, it exists
     only to catch a typo before it becomes the password. */
  if (next.value !== again.value) { toast(t('set.pwMismatch'), 'bad'); return; }

  btn.disabled = true;
  try {
    const { token } = await API.post('/api/auth/password', {
      currentPassword: cur.value,
      newPassword: next.value,
    });
    /* Take the fresh token, or this tab carries on with the old one. */
    if (token) API.setSession(token, profile.user);
    cur.value = '';
    next.value = '';
    again.value = '';
    toast(t('set.pwSaved'), 'good');
  } catch (e) {
    toast(e.message, 'bad');
  } finally {
    btn.disabled = false;
  }
}

/* ---- helpers ---- */

function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(getLang() === 'th' ? 'th-TH' : 'en-GB',
    { year: 'numeric', month: 'long', day: 'numeric' });
}
