import { describe, expect, it, vi } from 'vitest';
import { loadHighScore, recordRun } from '../src/score/highScore.js';

const KEY = 'arcade.scores.v1.gun-hands';

/** A Map-backed Storage stand-in. */
function memoryStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
  };
}

function blockedStorage() {
  const fail = () => {
    throw new DOMException('blocked', 'SecurityError');
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
}

const run = (over = {}) => ({ timeMs: 95_432.7, score: 1480, kills: 57, level: 6, debugUsed: false, ...over });

function opts(over = {}) {
  return { storage: memoryStorage(), target: null, gameVersion: '0.4.0', warn: vi.fn(), ...over };
}

describe('high score', () => {
  it('has no best in fresh storage', () => {
    expect(loadHighScore(opts())).toBeNull();
  });

  it('saves the first run as a new best under gun-hands / default', () => {
    const o = opts();
    const result = recordRun(run(), o);
    expect(result.isNew).toBe(true);
    expect(result.best.score).toBe(1480);
    expect(loadHighScore(o)).toBe(1480);
    const saved = JSON.parse(o.storage.map.get(KEY));
    expect(saved.best.default).toMatchObject({ score: 1480, gameVersion: '0.4.0' });
    expect(saved.pending).toHaveLength(1);
    expect(saved.pending[0]).toMatchObject({
      game: 'gun-hands',
      mode: 'default',
      score: 1480,
      timeMs: 95_432,
      stats: { kills: 57, level: 6 },
    });
  });

  it('keeps the best for a lower or equal run but still queues it', () => {
    const o = opts();
    recordRun(run(), o);
    expect(recordRun(run({ score: 900 }), o)).toMatchObject({ isNew: false, best: { score: 1480 } });
    expect(recordRun(run({ score: 1480 }), o).isNew).toBe(false);
    expect(loadHighScore(o)).toBe(1480);
    expect(JSON.parse(o.storage.map.get(KEY)).pending).toHaveLength(3);
  });

  it('skips runs that used a debug tool, and missing stats', () => {
    const o = opts();
    expect(recordRun(run({ debugUsed: true }), o)).toBeNull();
    expect(recordRun(null, o)).toBeNull();
    expect(o.storage.map.size).toBe(0);
  });

  it('copes with blocked storage', () => {
    const o = opts({ storage: blockedStorage() });
    expect(loadHighScore(o)).toBeNull();
    expect(recordRun(run(), o)).toEqual({ isNew: false, best: null });
  });

  it('treats a corrupt key as empty and saves over it', () => {
    const o = opts();
    o.storage.setItem(KEY, '{not json');
    expect(loadHighScore(o)).toBeNull();
    expect(recordRun(run(), o).isNew).toBe(true);
    expect(loadHighScore(o)).toBe(1480);
  });

  it('posts the entry to the parent when framed', () => {
    vi.stubGlobal('location', { origin: 'http://localhost:5173' });
    const target = { postMessage: vi.fn() };
    const o = opts({ target });
    recordRun(run(), o);
    vi.unstubAllGlobals();
    expect(target.postMessage).toHaveBeenCalledTimes(1);
    const [message] = target.postMessage.mock.calls[0];
    const pendingId = JSON.parse(o.storage.map.get(KEY)).pending[0].id;
    expect(message).toMatchObject({
      type: 'arcade:score',
      v: 1,
      game: 'gun-hands',
      mode: 'default',
      score: 1480,
      id: pendingId,
    });
    expect(target.postMessage.mock.calls[0][1]).toBe('http://localhost:5173');
  });

  it('posts nothing standalone', () => {
    const o = opts({ target: null });
    expect(recordRun(run(), o).isNew).toBe(true);
  });

  it('does not throw for an invalid entry', () => {
    const o = opts();
    expect(recordRun(run({ score: 12.5 }), o)).toBeNull();
    expect(recordRun(run({ score: undefined }), o)).toBeNull();
    expect(o.warn).toHaveBeenCalledTimes(2);
    expect(o.storage.map.size).toBe(0);
  });
});
