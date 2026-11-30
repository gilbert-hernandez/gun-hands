import { test, expect } from '@playwright/test';
import { FLOW } from '../src/config/flow.js';
import { ignoreWindowBlur } from './support.js';

// High score (GH-33): the saved best on Title, NEW HIGH SCORE! on GameOver, the Arcade Scores v1
// hand-off when framed, debug runs skipped, and blocked storage tolerated.

const KEY = 'arcade.scores.v1.gun-hands';

let errors;

/** @param {import('@playwright/test').Page} page */
function watchErrors(page) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
}

test.beforeEach(async ({ page }) => {
  errors = [];
  watchErrors(page);
  await ignoreWindowBlur(page);
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------- helpers
// `target` is a Page or a Frame: both have evaluate and waitForFunction.

/** Wait for Title, start a session from it, and quiet the arena so nothing interrupts the run. */
async function startRun(target) {
  await target.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
  await target.evaluate(() => window.__GAME__.scene.getScene('Title').start());
  await target.waitForFunction(() => {
    const g = window.__GAME__.scene.getScene('Game');
    return window.__GAME__.scene.isActive('Game') && g?.combat && !g.player.dead;
  });
  await target.evaluate(() => {
    const scene = window.__GAME__.scene.getScene('Game');
    scene.enemies.director.enabled = false;
    scene.player.pickupRadius = 0;
  });
}

/**
 * Give the run `killPoints`, kill the player through the real death path (not a debug key), and
 * wait for GameOver. Returns the run's score and the GameOver high-score state. The GameOver scene
 * instance persists across sessions, so `ready` alone could still be last run's: check it's active.
 */
async function die(target, killPoints) {
  await target.evaluate((kp) => {
    const { combat, player } = window.__GAME__.scene.getScene('Game');
    combat.killPoints = kp;
    combat.damagePlayer(player.hp, { force: true });
  }, killPoints);
  await target.waitForFunction(
    () => window.__GAME__.scene.isActive('GameOver') && window.__GAME__.scene.getScene('GameOver').ready,
    null,
    { timeout: 10000 },
  );
  return target.evaluate(() => {
    const go = window.__GAME__.scene.getScene('GameOver');
    return { score: go.stats.score, highScore: go.highScore, banner: go.newBestText?.text ?? null };
  });
}

/** From GameOver back to Title; returns the Title's high-score text, or null when not shown. */
async function toTitle(target) {
  await target.evaluate(() => window.__GAME__.scene.getScene('GameOver').toTitle());
  await target.waitForFunction(() => window.__GAME__.scene.isActive('Title'));
  return target.evaluate(() => window.__GAME__.scene.getScene('Title').highScoreText?.text ?? null);
}

function stored(target) {
  return target.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), KEY);
}

// ---------------------------------------------------------------- tests

test('a first run sets the best, Title shows it, and a lower run is not a new best', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
  expect(await page.evaluate(() => window.__GAME__.scene.getScene('Title').highScoreText)).toBeNull();

  await startRun(page);
  const first = await die(page, 100_000);
  expect(first.score).toBeGreaterThanOrEqual(100_000);
  expect(first.highScore).toMatchObject({ isNew: true, best: { score: first.score } });
  expect(first.banner).toBe('NEW HIGH SCORE!');
  // The banner (at its largest pulse) sits below the stats and inside the panel's stats band.
  const layout = await page.evaluate(
    ({ panelY, panelKey }) => {
      const go = window.__GAME__.scene.getScene('GameOver');
      const stats = go.statsText.getBounds();
      const banner = go.newBestText.getBounds();
      const top = panelY - go.textures.getFrame(panelKey).height / 2;
      return { statsBottom: stats.bottom, bannerTop: banner.top, bannerBottom: banner.bottom, bandBottom: top + 214 };
    },
    { panelY: FLOW.gameOver.panelY, panelKey: FLOW.keys.gameOverPanel },
  );
  expect(layout.bannerTop).toBeGreaterThan(layout.statsBottom);
  expect(layout.bannerBottom).toBeLessThanOrEqual(layout.bandBottom);
  expect(await toTitle(page)).toBe(`HIGH SCORE ${first.score}`);

  await startRun(page);
  const second = await die(page, 0);
  expect(second.score).toBeLessThan(first.score);
  expect(second.highScore).toMatchObject({ isNew: false, best: { score: first.score } });
  expect(second.banner).toBeNull();
  expect(await toTitle(page)).toBe(`HIGH SCORE ${first.score}`);

  // Both runs are queued for Arcade, newest last; the best is kept under mode `default`.
  const data = await stored(page);
  expect(data.best.default.score).toBe(first.score);
  expect(data.pending.map((e) => e.score)).toEqual([first.score, second.score]);
  expect(data.pending[0]).toMatchObject({ game: 'gun-hands', mode: 'default', stats: { level: 1 } });

  // The best survives a reload.
  await page.reload();
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
  expect(await page.evaluate(() => window.__GAME__.scene.getScene('Title').highScoreText?.text)).toBe(
    `HIGH SCORE ${first.score}`,
  );
});

test('a run that used a debug key is not recorded', async ({ page }) => {
  await page.goto('/');
  await startRun(page);
  await page.keyboard.press('KeyP');
  const run = await die(page, 100_000);
  expect(run.highScore).toBeNull();
  expect(run.banner).toBeNull();
  expect(await stored(page)).toBeNull();
  expect(await toTitle(page)).toBeNull();
});

test('with blocked storage the game plays end to end with no high score shown', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
  expect(await page.evaluate(() => window.__GAME__.scene.getScene('Title').highScoreText)).toBeNull();
  await startRun(page);
  const run = await die(page, 100_000);
  expect(run.highScore).toEqual({ isNew: false, best: null });
  expect(run.banner).toBeNull();
  expect(await toTitle(page)).toBeNull();
  await startRun(page);
});

test('a corrupt score key is treated as empty', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '{not json'), KEY);
  await page.goto('/');
  await page.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
  expect(await page.evaluate(() => window.__GAME__.scene.getScene('Title').highScoreText)).toBeNull();
  await startRun(page);
  expect((await die(page, 500)).highScore.isNew).toBe(true);
});

test('framed by a same-origin page, the run is posted to the parent as arcade:score', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.route('**/__frame.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><body style="margin:0">
        <iframe id="game" src="/" width="960" height="540" style="border:0"></iframe>
        <script>
          window.__msgs = [];
          addEventListener('message', (e) => {
            if (e.source === document.getElementById('game').contentWindow && e.origin === location.origin)
              window.__msgs.push(e.data);
          });
        </script></body></html>`,
    }),
  );
  await page.goto('/__frame.html');
  await expect.poll(() => page.frames().length).toBe(2);
  const frame = page.frames().find((f) => f !== page.mainFrame());

  await startRun(frame);
  const run = await die(frame, 2_000);
  expect(run.highScore.isNew).toBe(true);

  await expect.poll(() => page.evaluate(() => window.__msgs.length)).toBe(1);
  const [msg] = await page.evaluate(() => window.__msgs);
  const pending = (await stored(frame)).pending;
  expect(msg).toMatchObject({
    type: 'arcade:score',
    v: 1,
    game: 'gun-hands',
    mode: 'default',
    score: run.score,
    id: pending.at(-1).id,
  });
  expect(Number.isInteger(msg.timeMs)).toBe(true);
});

test.describe('touch layout', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1200, height: 540 } });

  test('the Title high score sits clear of Start and the hint', async ({ page }) => {
    await page.addInitScript(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify({
            best: { default: { score: 123456, at: '2026-11-29T00:00:00.000Z', gameVersion: '0.4.0' } },
          }),
        ),
      KEY,
    );
    // Phaser calls preventDefault on every touchcancel, which Chromium reports as an error.
    page.removeAllListeners('console');
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('cancel a touchcancel event')) errors.push(m.text());
    });
    await page.goto('/');
    await page.waitForFunction(() => window.__GAME__?.scene.isActive('Title'));
    const boxes = await page.evaluate(() => {
      const t = window.__GAME__.scene.getScene('Title');
      const box = (o) => {
        const b = o.getBounds();
        return { top: b.top, bottom: b.bottom };
      };
      return {
        text: t.highScoreText.text,
        score: box(t.highScoreText),
        start: box(t.startButton),
        hint: box(t.hintText),
      };
    });
    expect(boxes.text).toBe('HIGH SCORE 123456');
    expect(boxes.score.top).toBeGreaterThan(boxes.start.bottom);
    expect(boxes.score.bottom).toBeLessThan(boxes.hint.top);
  });
});
