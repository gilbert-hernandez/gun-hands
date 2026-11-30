// High score (GH-33): Gun Hands' side of Arcade Scores v1. The protocol client in
// ./arcadeScores.js is a verbatim copy from the Arcade repo; everything game-specific (slug, mode,
// entry shape, skipping debug runs, never throwing) lives here. Phaser-free, so Vitest runs it.

import { SCORE } from '../config/index.js';
import { loadBest, recordScore } from './arcadeScores.js';

/** @typedef {import('../combat/events.js').RunStats} RunStats */
/** @typedef {import('./arcadeScores.js').Best} Best */

/**
 * Test seams, passed through to the client: `storage` replaces localStorage, `target` replaces
 * window.parent (null = not framed). `gameVersion` defaults to the build's version.
 * @typedef {{ storage?: Pick<Storage, 'getItem' | 'setItem'> | null, target?: { postMessage: Function } | null, gameVersion?: string, warn?: (msg: string, err: unknown) => void }} HighScoreOptions
 */

function clientOptions(options) {
  /** @type {Record<string, unknown>} */
  const out = {};
  if ('storage' in options) out.storage = options.storage;
  if ('target' in options) out.target = options.target;
  return out;
}

function defaultWarn(msg, err) {
  if (import.meta.env?.DEV) console.warn(msg, err);
}

/**
 * The saved best score, or null when there is none or storage can't be read.
 * @param {HighScoreOptions} [options]
 * @returns {number | null}
 */
export function loadHighScore(options = {}) {
  const { game, mode } = SCORE.arcade;
  try {
    return loadBest(game, mode, clientOptions(options))?.score ?? null;
  } catch (err) {
    (options.warn ?? defaultWarn)('[high-score] could not load the best', err);
    return null;
  }
}

/**
 * Records a finished run: saves it as the best if higher, queues it for Arcade and posts it to the
 * parent page when framed. Returns null, without recording, for missing stats or a run that used a
 * debug tool. Never throws: an invalid entry (a bug) is warned about in dev builds and skipped.
 * @param {Partial<RunStats> | null | undefined} stats
 * @param {HighScoreOptions} [options]
 * @returns {{ isNew: boolean, best: Best | null } | null}
 */
export function recordRun(stats, options = {}) {
  if (!stats || stats.debugUsed) return null;
  const { game, mode } = SCORE.arcade;
  try {
    const { best, isNew } = recordScore(
      {
        game,
        mode,
        score: stats.score,
        gameVersion: options.gameVersion ?? __APP_VERSION__,
        timeMs: Math.floor(stats.timeMs),
        stats: { kills: stats.kills, level: stats.level },
      },
      clientOptions(options),
    );
    return { best, isNew };
  } catch (err) {
    (options.warn ?? defaultWarn)('[high-score] run not recorded', err);
    return null;
  }
}
