import { describe, expect, it } from 'vitest';
import { DISPLAY, FLOW } from '../src/config/index.js';
import { asset } from '../src/assets/manifest.js';

describe('FLOW config', () => {
  it('uses menu art that exists in the manifest', () => {
    const button = asset(FLOW.keys.button);
    expect(button.type).toBe('spritesheet');
    expect(button.frames).toBe(3);
    for (const key of [FLOW.keys.logo, FLOW.keys.titleBg, FLOW.keys.gameOverPanel]) expect(asset(key)).toBeTruthy();
  });

  it('has positive input delays, the GameOver one at least as long as Pause', () => {
    expect(FLOW.pause.inputDelayMs).toBeGreaterThan(0);
    expect(FLOW.gameOver.inputDelayMs).toBeGreaterThanOrEqual(FLOW.pause.inputDelayMs);
  });

  it('dims the pause overlay with an opacity between 0 and 1', () => {
    expect(FLOW.pause.dimAlpha).toBeGreaterThan(0);
    expect(FLOW.pause.dimAlpha).toBeLessThanOrEqual(1);
  });

  it('lays each screen out on screen, top to bottom, in whole pixels', () => {
    const { title, pause, gameOver } = FLOW;
    for (const ys of [
      [title.logoY, title.startY, title.highScoreY, title.hintY],
      [title.touch.highScoreY, title.touch.hintY],
      [pause.titleY, pause.resumeY, pause.quitY],
      [gameOver.titleY, gameOver.statsY, gameOver.buttonsY],
    ]) {
      for (const y of ys) {
        expect(Number.isInteger(y)).toBe(true);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(DISPLAY.height);
      }
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    }
  });

  it('fits the GameOver title, stats and both buttons inside the panel', () => {
    const panel = asset(FLOW.keys.gameOverPanel);
    const button = asset(FLOW.keys.button);
    const { panelY, titleY, buttonsY, buttonGap } = FLOW.gameOver;
    expect(2 * button.frameWidth + buttonGap).toBeLessThanOrEqual(panel.frameWidth);
    expect(titleY).toBeGreaterThan(panelY - panel.frameHeight / 2);
    expect(buttonsY + button.frameHeight / 2).toBeLessThanOrEqual(panelY + panel.frameHeight / 2);
  });

  it("keeps the GameOver title and buttons in the panel art's bands (GH-22)", () => {
    const panel = asset(FLOW.keys.gameOverPanel);
    const button = asset(FLOW.keys.button);
    const { panelY, titleY, titleSize, statsY, buttonsY } = FLOW.gameOver;
    const top = panelY - panel.frameHeight / 2;
    // Title band 16-56, stats band 56-214, buttons below the divider at 214.
    expect(titleY - titleSize / 2).toBeGreaterThanOrEqual(top + 16);
    expect(titleY + titleSize / 2).toBeLessThanOrEqual(top + 56);
    expect(statsY).toBeGreaterThan(top + 56);
    expect(statsY).toBeLessThan(top + 214);
    expect(buttonsY - button.frameHeight / 2).toBeGreaterThanOrEqual(top + 214);
  });

  it('keeps the high score line clear of Start and the hint on both layouts (GH-33)', () => {
    const button = asset(FLOW.keys.button);
    for (const touch of [false, true]) {
      const t = touch ? { ...FLOW.title, ...FLOW.title.touch } : FLOW.title;
      const scale = touch ? FLOW.button.touch.scale : FLOW.button.scale;
      expect(t.highScoreY - t.highScoreSize / 2, `touch ${touch}`).toBeGreaterThan(
        t.startY + (button.frameHeight * scale) / 2,
      );
      expect(t.highScoreY + t.highScoreSize / 2, `touch ${touch}`).toBeLessThan(t.hintY - t.hintSize / 2);
    }
  });

  it('puts NEW HIGH SCORE! below the stats, inside the stats band (GH-33)', () => {
    const panel = asset(FLOW.keys.gameOverPanel);
    const { panelY, statsY, newBest } = FLOW.gameOver;
    const top = panelY - panel.frameHeight / 2;
    expect(newBest.y).toBeGreaterThan(statsY);
    expect(newBest.y + (newBest.size * newBest.pulseScale) / 2).toBeLessThanOrEqual(top + 214);
  });

  it('keeps the Pause buttons from overlapping', () => {
    const button = asset(FLOW.keys.button);
    expect(FLOW.pause.quitY - FLOW.pause.resumeY).toBeGreaterThanOrEqual(button.frameHeight);
  });

  it('puts the version label on screen, below the controls hint', () => {
    const { x, y } = FLOW.title.version;
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(DISPLAY.width);
    expect(y).toBeGreaterThan(FLOW.title.hintY);
    expect(y).toBeLessThanOrEqual(DISPLAY.height);
  });
});
