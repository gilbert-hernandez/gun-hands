import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORE_CONFIG, pointsForKill, survivalPoints, totalScore } from '../src/score/rules.js';

const cfg = {
  points: { runner: 10, grunt: 15, brute: 50 },
  perSecond: 5,
  overtime: { perMinute: 0.5 },
  overtimeStartS: 600,
};
const at = (/** @type {number} */ m, s = 0) => (m * 60 + s) * 1000;

describe('pointsForKill', () => {
  it('uses the type points before overtime', () => {
    expect(pointsForKill('runner', 0, cfg)).toBe(10);
    expect(pointsForKill('grunt', at(5), cfg)).toBe(15);
    expect(pointsForKill('brute', at(9, 59), cfg)).toBe(50);
  });

  it('starts the multiplier at the overtime start', () => {
    expect(pointsForKill('brute', at(10), cfg)).toBe(50);
    expect(pointsForKill('brute', at(10, 6), cfg)).toBe(52); // 50 × 1.05 = 52.5
  });

  it('grows by perMinute each minute of overtime', () => {
    expect(pointsForKill('grunt', at(11), cfg)).toBe(22); // 15 × 1.5 = 22.5
    expect(pointsForKill('brute', at(12), cfg)).toBe(100);
    expect(pointsForKill('runner', at(15), cfg)).toBe(35);
  });

  it('counts fractional minutes and rounds down', () => {
    expect(pointsForKill('runner', at(10, 20), cfg)).toBe(11); // 11.67
  });

  it('is not hurt by float error', () => {
    // 10 × (1 + 0.5 × 0.6) = 13, which floats can produce as 12.999…
    expect(pointsForKill('runner', at(10, 36), cfg)).toBe(13);
  });

  it('is 0 for unknown types', () => {
    expect(pointsForKill('ghost', at(12), cfg)).toBe(0);
  });

  it('always returns integers', () => {
    for (let ms = 0; ms < at(16); ms += 7919)
      for (const t of ['runner', 'grunt', 'brute']) expect(Number.isInteger(pointsForKill(t, ms, cfg))).toBe(true);
  });

  it('uses the game config by default', () => {
    expect(DEFAULT_SCORE_CONFIG.overtimeStartS).toBe(600);
    expect(pointsForKill('brute', 0)).toBe(DEFAULT_SCORE_CONFIG.points.brute);
  });
});

describe('survivalPoints', () => {
  it('counts whole seconds only', () => {
    expect(survivalPoints(0, cfg)).toBe(0);
    expect(survivalPoints(999, cfg)).toBe(0);
    expect(survivalPoints(12900, cfg)).toBe(60);
    expect(survivalPoints(at(10), cfg)).toBe(3000);
  });

  it('is 0 for negative time', () => {
    expect(survivalPoints(-5000, cfg)).toBe(0);
  });
});

describe('totalScore', () => {
  it('adds kill points and survival points', () => {
    expect(totalScore(120, 12900, cfg)).toBe(180);
  });
});
