// Pure score rules (GH-32, no Phaser), so they can be unit-tested. Every result is an integer.
import { ENEMIES, SCORE } from '../config/index.js';

/**
 * @typedef {object} ScoreConfig
 * @property {Record<string, number>} points points per enemy type
 * @property {number} perSecond survival points per whole second
 * @property {{ perMinute: number }} overtime kill multiplier growth per minute of overtime
 * @property {number} overtimeStartS survival seconds at which overtime starts
 */

/** @type {ScoreConfig} */
export const DEFAULT_SCORE_CONFIG = { ...SCORE, overtimeStartS: ENEMIES.scaling.overtime.startS };

// Guards against float error in the multiplier (e.g. 12.999999… flooring to 12).
const EPSILON = 1e-9;

/**
 * Points for killing one enemy of `typeId` at `survivalMs`: its type's points, times the overtime
 * multiplier once overtime has started, rounded down. Unknown types are worth 0.
 * @param {string} typeId
 * @param {number} survivalMs
 * @param {ScoreConfig} [cfg]
 */
export function pointsForKill(typeId, survivalMs, cfg = DEFAULT_SCORE_CONFIG) {
  const base = cfg.points[typeId] ?? 0;
  const minutes = Math.max(0, survivalMs / 1000 - cfg.overtimeStartS) / 60;
  return Math.max(0, Math.floor(base * (1 + cfg.overtime.perMinute * minutes) + EPSILON));
}

/**
 * Survival points for `survivalMs`: points per second times the whole seconds survived.
 * @param {number} survivalMs
 * @param {ScoreConfig} [cfg]
 */
export function survivalPoints(survivalMs, cfg = DEFAULT_SCORE_CONFIG) {
  return cfg.perSecond * Math.floor(Math.max(0, survivalMs) / 1000);
}

/**
 * The session score: kill points plus survival points.
 * @param {number} killPoints
 * @param {number} survivalMs
 * @param {ScoreConfig} [cfg]
 */
export function totalScore(killPoints, survivalMs, cfg = DEFAULT_SCORE_CONFIG) {
  return killPoints + survivalPoints(survivalMs, cfg);
}
