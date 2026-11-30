# Tasks

## 1. Config and pure rules

- [ ] 1.1 Add `src/config/score.js` (`SCORE`: `points` runner 10 / grunt 15 / brute 50, `perSecond` 5, `overtime.perMinute` 0.5) and export it from `src/config/index.js`. Add `tests/scoreConfig.test.js`: every `ENEMIES.types` key has a positive integer points value, `perSecond` is a non-negative integer, `perMinute` ≥ 0. Verify `npm test`.
- [ ] 1.2 Add `src/score/rules.js` (`pointsForKill`, `survivalPoints`, `totalScore`, design §1/§3, Phaser-free, optional config arguments) and `tests/scoreRules.test.js`: each type before overtime, 9:59 vs 10:00, 11:00 and 12:00 multipliers, the fractional case (Runner at 10:20 → 11), unknown type → 0, `survivalPoints` floors whole seconds (12.9 s → 60), results are always integers. Verify `npm test`.

## 2. Combat

- [ ] 2.1 `Combat`: add `killPoints` (reset per session), add points in `killEnemy` from `this.survivalMs()`, add the `score` getter, put `points` and `score` on `enemy-killed`, and freeze `score` into `RunStats` in `playerDied()` from the same `survivalMs()` read as `timeMs`. Update the typedefs in `src/combat/events.js`. Extend `e2e/combat.spec.js`: a scripted Runner kill emits `points` 10 and the matching `score`; a Bomb kill adds points; `player-died` stats carry the score. Run the combat and powerups specs.

## 3. HUD and GameOver

- [ ] 3.1 Add `HUD.fontSize.score` (16, touch 20) and `HUD.scoreGap` (24) to `src/config/hud.js`; extend `tests/hudConfig.test.js`. `UIScene`: `score` in `snapshot()`, a `scoreText` drawn with `setTextIfChanged`, positioned left of `killsText` and re-positioned when either changes. Extend `e2e/hud.spec.js`: `SCORE 0` at start, a scripted Brute kill raises it by 50 (plus survival points), it doesn't overlap the timer or kills, and the touch project's layout keeps it clear of the pause button. Run the hud and mobile specs.
- [ ] 3.2 GameOver: add the `Score` line above Time / Kills / Level (dash without stats); adjust `FLOW.gameOver.statsY` only if needed to stay inside the panel's stats band. Extend `e2e/flow.spec.js`: GameOver opened with known stats shows the score first; opened without stats shows dashes; after a real death, the GameOver score equals the last HUD score. Check desktop and touch screenshots by eye.

## 4. Playtest tools

- [ ] 4.1 `buildRunSummary` copies `score`; extend `tests/runLog.test.js`. `scripts/balance.js` prints a `score` row (median, min, max) and `best score/s`. Smoke test: `npm run balance -- 1` against a fresh server on 5175 (temp Playwright config, deleted afterwards).

## 5. Measure and finish

- [ ] 5.1 Run `npm run balance -- 10` and post the median, max and best score per second on GH-32 (these set GH-34's Arcade `max_score` / `max_per_second`). Don't edit `src/` during the run.
- [ ] 5.2 Add a CHANGELOG `Unreleased` entry under GH-32. Run `npm run check`, `npx vite build` and the full e2e suite (re-run any known load flakes before treating them as failures). Run `openspec validate add-scoring --strict`.
