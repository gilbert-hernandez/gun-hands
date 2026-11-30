// Arcade Scores client, protocol v1.
// Source: arcade repo, resources/js/scores/client/arcade-scores.js. Copy unchanged; update from there.
// Contract: docs/high-scores.md in the same repo.
//
// Saves a game's high scores in the browser and hands each run to the Arcade page when the game
// is framed by it. Storage can be missing, full or blocked (private windows), so every access is
// guarded and a failure means "no best": the game keeps running. No imports, no dependencies.

export const PROTOCOL_VERSION = 1;

/** The most entries kept in `pending`; older ones are dropped first. */
export const PENDING_CAP = 20;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The localStorage key holding a game's scores. */
export function scoresKey(slug) {
  return `arcade.scores.v${PROTOCOL_VERSION}.${slug}`;
}

/**
 * @typedef {object} Best
 * @property {number} score
 * @property {string} at ISO 8601 UTC time the score was made
 * @property {string} gameVersion
 */

/**
 * @typedef {object} Entry
 * @property {1} v
 * @property {string} id
 * @property {string} game
 * @property {string} mode
 * @property {number} score
 * @property {string} gameVersion
 * @property {number} timeMs
 * @property {string} at
 * @property {Record<string, unknown>} [stats]
 */

// ---- Storage, guarded ----------------------------------------------------------------------

/** The browser's local storage, or null where it can't be reached. */
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Reads and parses a key. `ok` is false only when storage is missing or reading threw, so the
 * caller doesn't overwrite data it couldn't see. Unparseable JSON is ok with a null value.
 */
function read(storage, key) {
  if (!storage) return { ok: false, value: null };
  let text;
  try {
    text = storage.getItem(key);
  } catch {
    return { ok: false, value: null };
  }
  try {
    return { ok: true, value: text ? JSON.parse(text) : null };
  } catch {
    return { ok: true, value: null };
  }
}

function write(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---- Validation ----------------------------------------------------------------------------

const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
const isSlug = (s) => typeof s === 'string' && SLUG.test(s);
const isText = (s) => typeof s === 'string' && s.length > 0;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function check(ok, field, rule) {
  if (!ok) throw new TypeError(`arcade-scores: ${field} ${rule}`);
}

function checkSlugs(slug, mode) {
  check(isSlug(slug), 'game', 'must be lowercase letters, digits and single hyphens');
  check(isSlug(mode), 'mode', 'must be lowercase letters, digits and single hyphens');
}

function isBest(b) {
  return isPlainObject(b) && isCount(b.score) && isText(b.at) && isText(b.gameVersion);
}

function isEntry(e) {
  return (
    isPlainObject(e) &&
    e.v === PROTOCOL_VERSION &&
    isText(e.id) &&
    isSlug(e.game) &&
    isSlug(e.mode) &&
    isCount(e.score) &&
    isText(e.gameVersion) &&
    isCount(e.timeMs) &&
    isText(e.at) &&
    (e.stats === undefined || isPlainObject(e.stats))
  );
}

/** A valid `{ best, pending }` from whatever was stored, keeping only the well-formed parts. */
function sanitize(value) {
  const data = { best: {}, pending: [] };
  if (!isPlainObject(value)) return data;
  if (isPlainObject(value.best)) {
    for (const [mode, best] of Object.entries(value.best)) {
      if (isSlug(mode) && isBest(best)) {
        data.best[mode] = { score: best.score, at: best.at, gameVersion: best.gameVersion };
      }
    }
  }
  if (Array.isArray(value.pending)) data.pending = value.pending.filter(isEntry).slice(-PENDING_CAP);
  return data;
}

// ---- Defaults for ids and the parent window ------------------------------------------------

function defaultId() {
  try {
    const id = globalThis.crypto?.randomUUID?.();
    if (id) return id;
  } catch {
    // randomUUID needs a secure context; fall through.
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The parent window when this game is framed, else null (top-level window, or no window). */
function defaultTarget() {
  try {
    const win = globalThis.window;
    return win && win.parent && win.parent !== win ? win.parent : null;
  } catch {
    return null;
  }
}

function post(target, entry) {
  if (!target) return;
  try {
    const origin = globalThis.location?.origin;
    if (!origin || origin === 'null') return; // never post to an unknown parent with '*'
    target.postMessage({ type: 'arcade:score', ...entry }, origin);
  } catch {
    // Posting is best effort; the entry is still in `pending`.
  }
}

// ---- Public API ----------------------------------------------------------------------------

/**
 * The best score for a game's mode, or null.
 * @param {string} slug the game's catalog slug
 * @param {string} mode
 * @param {{storage?: Storage | null}} [options]
 * @returns {Best | null}
 */
export function loadBest(slug, mode, { storage = defaultStorage() } = {}) {
  checkSlugs(slug, mode);
  return sanitize(read(storage, scoresKey(slug)).value).best[mode] ?? null;
}

/**
 * Records a finished run: keeps it as the mode's best if it's higher, queues it in `pending` for
 * the Arcade page, and posts it to the parent window when the game is framed.
 * Throws a TypeError naming the field when the entry is invalid; never throws for storage or
 * posting failures.
 * @param {{game: string, mode: string, score: number, gameVersion: string, timeMs: number, stats?: object}} input
 * @param {{storage?: Storage | null, target?: {postMessage: Function} | null, now?: () => Date, makeId?: () => string}} [options]
 * @returns {{best: Best | null, isNew: boolean}} the mode's best after this run
 */
export function recordScore(
  input,
  { storage = defaultStorage(), target = defaultTarget(), now = () => new Date(), makeId = defaultId } = {},
) {
  check(isPlainObject(input), 'entry', 'must be an object');
  const { game, mode, score, gameVersion, timeMs, stats } = input;
  checkSlugs(game, mode);
  check(isCount(score), 'score', 'must be a non-negative safe integer');
  check(isText(gameVersion), 'gameVersion', 'must be a non-empty string');
  check(isCount(timeMs), 'timeMs', 'must be a non-negative safe integer');
  if (stats !== undefined) {
    check(isPlainObject(stats), 'stats', 'must be a plain object');
    let json;
    try {
      json = JSON.stringify(stats);
    } catch {
      json = undefined;
    }
    check(json !== undefined, 'stats', 'must be JSON-serializable');
  }

  /** @type {Entry} */
  const entry = { v: PROTOCOL_VERSION, id: String(makeId()), game, mode, score, gameVersion, timeMs, at: now().toISOString() };
  if (stats !== undefined) entry.stats = JSON.parse(JSON.stringify(stats));

  const key = scoresKey(game);
  const stored = read(storage, key);
  const data = sanitize(stored.value);
  const previous = data.best[mode] ?? null;
  let result = { best: previous, isNew: false };

  // Only write when the current value could be read, so a flaky read never wipes saved scores.
  if (stored.ok) {
    const beat = !previous || score > previous.score;
    if (beat) data.best[mode] = { score, at: entry.at, gameVersion };
    data.pending = [...data.pending, entry].slice(-PENDING_CAP);
    if (write(storage, key, data) && beat) result = { best: data.best[mode], isNew: true };
  }

  post(target, entry);
  return result;
}
