/**
 * Profile pictures.
 *
 * An avatar is one short string on the user (`user.avatar`), copied into every
 * post, battle and submission. There are four kinds:
 *
 *   🦊            one of the original emoji
 *   s1 … s8       a drawn student
 *   m:3.0.7.…     an avatar the student made: one number per part, drawn as an
 *                 SVG by public/js/avatar.js. Nothing is stored but the string.
 *   p:<key>.<v>   a photo they uploaded
 *
 * A photo's KEY never changes for a student; <v> only changes the address so a
 * new picture is fetched. That is what makes the copies safe: a battle fought
 * last month points at the same key, so it shows the picture they have now, and
 * when a teacher takes a picture down it disappears from every old post at once.
 *
 * The bytes are NOT in the document store. On Postgres that store is re-read in
 * full before every request, so a class of photos in there would be downloaded
 * on every click. They live in a table of their own (or, with file storage, in
 * data/photos/) and are read only when a browser asks for one.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const MAX_BYTES = 400 * 1024;           // the page sends about 40 KB
const KEY_RE = /^[a-f0-9]{24}$/;
const VALUE_RE = /^p:([a-f0-9]{24})\.([a-z0-9]{1,12})$/;

/* How many choices each part of a made avatar has, in order. The browser's
   list (PARTS in public/js/avatar.js) must match: background, skin, hair, hair
   colour, eyes, mouth, extra, top, top colour. */
const MADE_PARTS = [8, 6, 12, 8, 6, 6, 7, 5, 8];
const MADE_RE = /^m:\d{1,2}(?:\.\d{1,2}){8}$/;

/** Is this a made avatar whose every part exists? */
function isMade(value) {
  if (typeof value !== 'string' || !MADE_RE.test(value)) return false;
  return value.slice(2).split('.').every((n, i) => Number(n) < MADE_PARTS[i] && String(Number(n)) === n);
}

/** What the bytes really are. The label a browser sends is not evidence. */
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** A data URL -> { type, buf }, or null when it is not a small JPEG, PNG or WebP. */
function decode(dataUrl) {
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec((dataUrl || '').toString());
  if (!m || m[1].length > Math.ceil(MAX_BYTES / 3) * 4) return null;
  const buf = Buffer.from(m[1], 'base64');
  const type = sniff(buf);
  return type ? { type, buf } : null;
}

/* ------------------------------- storage ------------------------------- */

const DIR = path.join(db.dataDir, 'photos');

const fileStore = {
  async put(key, type, buf) {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(path.join(DIR, key), buf);
  },
  async get(key) {
    try {
      const buf = fs.readFileSync(path.join(DIR, key));
      return { type: sniff(buf) || 'application/octet-stream', buf };
    } catch { return null; }
  },
  async remove(key) {
    try { fs.unlinkSync(path.join(DIR, key)); } catch { /* already gone */ }
  },
};

function pgStore() {
  let ready = null;
  const init = () => {
    if (!ready) {
      ready = db.query(`CREATE TABLE IF NOT EXISTS profile_photos (
        key         text PRIMARY KEY,
        type        text NOT NULL,
        data        bytea NOT NULL,
        updated_at  timestamptz NOT NULL DEFAULT now())`).catch((err) => { ready = null; throw err; });
    }
    return ready;
  };
  return {
    async put(key, type, buf) {
      await init();
      await db.query(
        `INSERT INTO profile_photos (key, type, data) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET type = EXCLUDED.type, data = EXCLUDED.data, updated_at = now()`,
        [key, type, buf]
      );
    },
    async get(key) {
      await init();
      const { rows } = await db.query('SELECT type, data FROM profile_photos WHERE key = $1', [key]);
      return rows.length ? { type: rows[0].type, buf: rows[0].data } : null;
    },
    async remove(key) {
      await init();
      await db.query('DELETE FROM profile_photos WHERE key = $1', [key]);
    },
  };
}

const store = db.backend === 'postgres' ? pgStore() : fileStore;

/* ------------------------- on a user's account ------------------------- */

/* Both take the id's owner, wait for the storage, and only then look the user
   up again: on Postgres another request may have re-read the database while
   this one waited, and a change to the old copy would be lost. */

/** Store a new photo and make it this user's avatar. Returns the saved user. */
async function setPhoto(owner, { type, buf }) {
  const key = owner.photoKey || crypto.randomBytes(12).toString('hex');
  await store.put(key, type, buf);
  const user = db.findById('users', owner.id);
  user.photoKey = key;
  user.photo = `p:${key}.${Date.now().toString(36)}`;
  user.avatar = user.photo;
  db.save();
  return user;
}

/** Take the photo down. `fallback` is the avatar to wear if they were wearing it. */
async function clearPhoto(owner, fallback) {
  if (owner.photoKey) await store.remove(owner.photoKey);
  const user = db.findById('users', owner.id);
  if (!user) return null;
  if (VALUE_RE.test(user.avatar || '')) user.avatar = fallback;
  delete user.photo;                    // photoKey stays: old posts still point at it
  db.save();
  return user;
}

/** GET /photo/:key — the picture, or a drawn student when there is none now. */
async function serve(req, res, next) {
  try {
    const photo = KEY_RE.test(req.params.key) ? await store.get(req.params.key) : null;
    if (!photo) {
      res.setHeader('Cache-Control', 'no-store');
      return res.redirect('/assets/avatars/s1.png');
    }
    res.setHeader('Content-Type', photo.type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    /* An hour, not a year: a picture a teacher takes down must really go. */
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(photo.buf);
  } catch (err) { next(err); }
}

module.exports = { MAX_BYTES, isMade, decode, setPhoto, clearPhoto, serve };
