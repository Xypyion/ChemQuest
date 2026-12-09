/**
 * Grade cutting: turning a gradebook total into a term grade.
 *
 * The default is the Thai secondary scale, 0-4 in half steps, cut at the
 * percentages most schools use (80 / 75 / 70 / 65 / 60 / 55 / 50). The teacher
 * can move every cut-off. The total itself is worked out in the console
 * (public/js/teacher.js, gbFinal) from the columns:
 *
 *   no column has a weight   total% = sum of scores / sum of maximums
 *   some columns have one    total% = sum of (score / max x weight) / sum of weights
 *                            (a column with no weight then counts for nothing)
 *
 * An empty cell counts as 0 in the final grade: at the end of term, work not
 * handed in is work not done. The console still marks how many are empty.
 *
 * With the attendance rule on, a student whose attendance is below
 * `minAttendance` percent is "มส" (not eligible for the final exam) whatever
 * their score.
 *
 * Stored as the document `grading` in the `settings` collection.
 */
const DEFAULT_SCALE = [
  { grade: '4', min: 80 },
  { grade: '3.5', min: 75 },
  { grade: '3', min: 70 },
  { grade: '2.5', min: 65 },
  { grade: '2', min: 60 },
  { grade: '1.5', min: 55 },
  { grade: '1', min: 50 },
  { grade: '0', min: 0 },
];

const DEFAULTS = { id: 'grading', scale: DEFAULT_SCALE, attendanceRule: true, minAttendance: 80 };

function normalizeScale(arr) {
  const rows = (Array.isArray(arr) ? arr : [])
    .slice(0, 12)
    .map((r) => ({
      grade: String((r && r.grade) || '').trim().slice(0, 6),
      min: Math.max(0, Math.min(100, Math.round(Number(r && r.min) * 10) / 10)),
    }))
    .filter((r) => r.grade && Number.isFinite(r.min));
  if (!rows.length) return DEFAULT_SCALE.map((r) => ({ ...r }));
  rows.sort((a, b) => b.min - a.min);
  // The lowest band always starts at 0, so every total gets a grade.
  rows[rows.length - 1].min = 0;
  return rows;
}

function normalizeSettings(body) {
  body = body || {};
  let min = Number(body.minAttendance);
  if (!Number.isFinite(min)) min = 80;
  return {
    id: 'grading',
    scale: normalizeScale(body.scale),
    attendanceRule: body.attendanceRule !== false,
    minAttendance: Math.max(0, Math.min(100, Math.round(min))),
  };
}

/** The stored settings, or the defaults when the teacher never changed them. */
function getSettings(db) {
  const s = db.findById('settings', 'grading');
  return s ? normalizeSettings(s) : JSON.parse(JSON.stringify(DEFAULTS));
}

module.exports = { DEFAULT_SCALE, DEFAULTS, normalizeScale, normalizeSettings, getSettings };
