import { describe, expect, it } from 'vitest';
import { ENEMIES, SCORE } from '../src/config/index.js';

describe('SCORE config', () => {
  it('has a positive integer points value for every enemy type', () => {
    for (const id of Object.keys(ENEMIES.types)) {
      expect(Number.isInteger(SCORE.points[id]), id).toBe(true);
      expect(SCORE.points[id], id).toBeGreaterThan(0);
    }
  });

  it('has no points for unknown types', () => {
    for (const id of Object.keys(SCORE.points)) expect(ENEMIES.types[id], id).toBeDefined();
  });

  it('has a non-negative integer perSecond and a non-negative overtime rate', () => {
    expect(Number.isInteger(SCORE.perSecond)).toBe(true);
    expect(SCORE.perSecond).toBeGreaterThanOrEqual(0);
    expect(SCORE.overtime.perMinute).toBeGreaterThanOrEqual(0);
  });

  it('names the Arcade game and mode as protocol slugs', () => {
    const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    expect(SCORE.arcade.game).toBe('gun-hands');
    expect(SCORE.arcade.mode).toMatch(slug);
  });
});
