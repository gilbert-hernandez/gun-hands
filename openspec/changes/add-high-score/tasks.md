# Tasks

## 1. Client and wrapper

- [x] 1.1 Copy `~/Arcade/resources/js/scores/client/arcade-scores.js` (ARC-11, 39f61a8) unchanged to `src/score/arcadeScores.js` and add it to `.prettierignore`. Run `npm run check`; if ESLint or the type check flags the copy, add a config override for that file only (never edit it). Confirm with `cmp` that the copy is identical.
- [x] 1.2 Add `SCORE.arcade` (`game: 'gun-hands'`, `mode: 'default'`) to `src/config/score.js` and extend `tests/scoreConfig.test.js` (slug pattern). Add `src/score/highScore.js` (`loadHighScore`, `recordRun`, design §1/§3/§6) and `tests/highScore.test.js` with the cases in design "Testing". Verify `npm test`.

## 2. Debug marking

- [x] 2.1 `Combat`: `debugUsed` (reset per session), copied into `RunStats.debugUsed` in `playerDied()`; update the typedef in `src/combat/events.js`. `GameScene.markDebugUsed()`, called first by the L, G, H, J, P and K handlers. `scripts/record.js` calls it when installing the damage cap. Extend `e2e/combat.spec.js`: `player-died` stats have `debugUsed: false` normally and `true` after pressing P; a restarted session is unmarked. Run the combat spec.

## 3. Screens

- [x] 3.1 Title: `FLOW.title.highScoreY` / `highScoreSize` (desktop 350 / 18, touch 360 / 22); `TitleScene` shows `HIGH SCORE n` (`this.highScoreText`, absent when there's no best). Check desktop and touch screenshots by eye.
- [x] 3.2 GameOver: `FLOW.gameOver.newBestY` / `newBestSize` (321 / 16); `create()` calls `recordRun(this.stats)`, keeps the result as `this.highScore`, and shows `NEW HIGH SCORE!` (`this.newBestText`, short pulse) when `isNew`. Check desktop and touch screenshots by eye; adjust y only within the panel's stats band. (Done: the stats were taller than estimated, so `statsY` moved 255 → 241 and the banner is at 322; see design §5.)

## 4. E2E

- [x] 4.1 New `e2e/highscore.spec.js` covering design "Testing" 1–4: fresh → new best → Title shows it → lower run shows no banner; blocked storage plays end to end with no page errors; framed via a `page.route` same-origin `/__frame.html` receives one `arcade:score` message matching the newest pending id; a P-key run records nothing. Use `ignoreWindowBlur(page)` and set an exact score inside one `page.evaluate` before forcing death. Run it under the touch project too.

## 5. Finish

- [x] 5.1 CHANGELOG `Unreleased` entry under GH-33. Run `npm run check`, `npx vite build` and the full e2e suite on a fresh server on 5175 (temp config, deleted afterwards; re-run known load flakes before treating them as failures). Run `openspec validate add-high-score --strict`.
- [x] 5.2 Manual check: `npm run dev`, play a run to death → NEW HIGH SCORE! on GameOver, Title shows HIGH SCORE n; reload → still shown; play a lower run → no banner; press P in a run → not recorded. In DevTools, inspect `localStorage['arcade.scores.v1.gun-hands']` (`best.default` and `pending`). Optionally load the dev build inside Arcade's local game page (ARC-14 bridge) and confirm the run arrives.
