# Proposal

## Why

Vikunja: GH-32. Gun Hands tracks kills and survival time but has no score, so there's nothing to beat and nothing for the Arcade leaderboards (ARC-11 to ARC-15) to collect. This change adds the score itself. GH-33 (`add-high-score`) builds on it to save the local best and report it to Arcade.

The score rewards both killing and lasting:

- **Kills weighted by enemy type.** A Brute is worth more than a Runner.
- **A survival bonus** for every whole second alive.
- **An overtime multiplier** on kill points after 10:00, growing every minute, so pushing deeper into overtime pays off even though few runs get there.

## What Changes

- New `src/config/score.js` (`SCORE`, exported from `src/config/index.js`):
  - `points`: runner 10, grunt 15, brute 50,
  - `perSecond`: 5 survival points per whole second,
  - `overtime`: kill points are multiplied by `1 + perMinute × minutes past ENEMIES.scaling.overtime.startS` (fractional minutes), with `perMinute` 0.5. A Brute killed at 12:00 is worth 100.
- New `src/score/rules.js` (pure, no Phaser), with Vitest tests:
  - `pointsForKill(typeId, survivalMs)`: integer, floored after the multiplier; an unknown type is worth 0.
  - `survivalPoints(ms)`: `perSecond × floor(ms / 1000)`.
  - `totalScore(killPoints, survivalMs)`.
- `Combat` keeps `killPoints` and exposes `score` (kill points + survival points at the current survival time). Every kill path (bullets and Bomb) adds points.
  - `enemy-killed` gains `points` and `score`.
  - `RunStats` (`player-died` and GameOver data) gains `score`, frozen at the death time.
- HUD: `SCORE n` on the top row, right-aligned just left of `KILLS n`, drawn with `setTextIfChanged`. It stays clear of the centered timer and the touch pause button, which sits under KILLS. Font size and gap come from `HUD`, with touch overrides.
- GameOver: `Score` becomes the first stats line, above Time, Kills and Level, inside david's panel band.
- Dev run summary (`src/util/runLog.js`) gains `score`. `npm run balance` prints the median, min and max score and the highest score per second across the runs.
- After implementation, run `npm run balance -- 10` and post the median, max and highest score per second on GH-32. Those numbers set Arcade's `max_score` and `max_per_second` in GH-34.

## Capabilities

### New Capabilities

- `scoring`: the score rules (kill points per type, survival points, overtime multiplier), integer-only results, and their configuration.

### Modified Capabilities

- `combat`: `enemy-killed` carries points and score; the `player-died` run stats include the score.
- `hud`: a new Score requirement.
- `game-flow`: the GameOver screen shows the score first.
- `playtest-tools`: the run summary includes the score; the balance bot reports score statistics.

## Non-goals

- No saving of the score, no high score on the Title screen, no "NEW HIGH SCORE", and no Arcade messages. All of that is GH-33.
- No gameplay or balance change. Enemy stats, waves, drops and upgrades stay as v0.3.0 shipped them.
- No score popups in the arena (damage numbers already show there) and no combo or streak multipliers.
- No release. v0.4.0 is GH-34.

## Impact

- Code: new `src/config/score.js`, `src/score/rules.js`; changes to `src/config/index.js`, `src/config/hud.js`, `src/combat/Combat.js`, `src/combat/events.js` (typedefs), `src/scenes/UIScene.js`, `src/scenes/GameOverScene.js`, `src/config/flow.js` (if the stats line spacing needs it), `src/util/runLog.js`, `scripts/balance.js`, `scripts/bot.js` (if it builds its own summary).
- Tests: new `tests/scoreRules.test.js` and `tests/scoreConfig.test.js`; updates to `tests/runLog.test.js`, `tests/hudConfig.test.js`; e2e in `e2e/hud.spec.js`, `e2e/flow.spec.js` and `e2e/combat.spec.js`.
- Docs: CHANGELOG `Unreleased` entry under GH-32.
- Art: none. The GameOver panel has room for a fourth stats line; if it doesn't fit, the line spacing changes, not the art.
