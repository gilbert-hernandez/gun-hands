# Design

## Context

GH-32 adds a score to Gun Hands. It is the first step of "Arcade Scores v1" (plan approved 2026-11-29): GH-33 saves the local best and posts it to Arcade, and GH-34 releases v0.4.0 with an Arcade `scores` block whose `max_score` / `max_per_second` limits come from this change's balance numbers.

Today:
- `Combat` (`src/combat/Combat.js`) counts `kills` and `killsByType` in `killEnemy`, which both bullet kills and Bomb kills go through. Recycled enemies don't.
- `RunStats` is built once in `Combat.playerDied()` and passed to `player-died` listeners and to GameOver.
- The HUD reads Game state every frame through `UIScene.snapshot()` and redraws text with `setTextIfChanged`.
- Overtime starts at `ENEMIES.scaling.overtime.startS` (600 s). Enemy HP, speed and damage grow every minute after it.
- The last 10 balance runs (2026-11-28) ended between 8:06 and 11:54 with 608 to 1470 kills, roughly 45% Grunts, 50% Runners and 5–10% Brutes.

## Goals / Non-Goals

**Goals:** an integer score that's easy to read and explain, computed by pure tested rules, live in the HUD, final on GameOver, and in the run summary and balance output.

**Non-Goals:** persistence, high scores, Arcade messages (GH-33); balance changes; anti-cheat (Arcade's plausibility checks are server-side, ARC-13).

## Decisions

### 1. Formula

```
score       = killPoints + survivalPoints(survivalMs)
killPoints  = Σ pointsForKill(typeId, survivalMs at the kill)
pointsForKill(type, ms) = floor(points[type] × (1 + perMinute × max(0, ms/60000 − startS/60)))
survivalPoints(ms)      = perSecond × floor(ms / 1000)
```

Starting values: runner 10, grunt 15, brute 50; `perSecond` 5; `overtime.perMinute` 0.5.

- **Points follow toughness.** Runner HP 12, Grunt 30, Brute 120. Runners are worth less than Grunts even though they're dangerous, because they come in large numbers. Brutes are worth enough to be worth chasing.
- **Survival bonus at 5/s.** At 10:00 that's 3,000 points. A typical 10-minute run kills about 1,100 enemies for roughly 16,000 kill points, so survival is about 15% of the score: noticeable, but killing stays the main driver.
- **The overtime multiplier uses fractional minutes**, so it grows smoothly and there's no "wait for the next minute" moment. At 11:00 kills are worth 1.5×, at 12:00 2×. It applies only to kills: overtime enemies are much tougher, and the survival points already grow with time.
- **Integers only.** Each kill is floored on its own, so the total is a sum of integers and the HUD, GameOver and the summary always agree. JavaScript numbers are safe far beyond any reachable score.
- **The overtime start is read from `ENEMIES.scaling.overtime.startS`**, not copied into `SCORE`, so the HUD's red timer, enemy scaling and the score multiplier can't drift apart.

Alternatives considered:
- *Multiplier by whole minutes* (×1.5 at 11:00, ×2 at 12:00): simpler to explain but creates steps. Rejected.
- *Score = kills only*: ignores survival; a player who kites well but kills less gets nothing. Rejected.
- *Survival points multiplied too*: double counts the reward for lasting. Rejected.

### 2. Where the score lives

`Combat` owns `killPoints` (added in `killEnemy`, using `this.survivalMs()` at the kill) and a `score` getter returning `totalScore(killPoints, survivalMs())`. The getter means the HUD sees survival points tick up with no extra event. The `survivalMs` callback already stops at death, so the live score stops with it.

`playerDied()` freezes `score` into `RunStats` together with `timeMs`, from the same `survivalMs()` read, so GameOver's score and time match.

`enemy-killed` gains `points` (this kill) and `score` (the total after it). Nothing consumes them yet; they're for tests and later features (GH-33, popups if ever wanted).

Rejected: a separate `Score` system listening to `enemy-killed`. It would duplicate Combat's kill tally and add a listener that the "clean new session" checks must account for, for no gain.

### 3. Pure rules module

`src/score/rules.js` imports only `src/config/index.js` (no Phaser), like `src/enemy/scaling.js`, so it runs under Vitest. Functions accept an optional config argument defaulting to `SCORE` / `ENEMIES.scaling.overtime`, so tests can pin values.

### 4. HUD placement

The top row is HP and XP bars on the left, the timer centered, and `KILLS n` right-aligned. On touch, the pause button sits under KILLS (`TOUCH.pause`, center y 76), so a second row on the right would collide with it. `SCORE n` therefore goes on the **same row as KILLS, to its left**, separated by `HUD.scoreGap` (24 px), and is re-positioned whenever either text changes.

Width check at the largest touch size (20 px monospace, about 12 px per character): `SCORE 999999` + gap + `KILLS 9999` is about 290 px, so it starts at about x 660, well clear of the centered timer (about 450–510). Desktop is smaller.

`HUD.fontSize.score` 16 (touch 20) matches `kills`. `tests/hudConfig.test.js` checks it's present in both blocks.

### 5. GameOver

The stats block becomes four lines: `Score  n`, `Time   m:ss`, `Kills  n`, `Level  n`, keeping the existing two-space alignment. david's panel stats band is 56–214 (158 px). Four lines at 22 px with 6 px spacing are about 120 px, so `FLOW.gameOver.statsY` may shift a few pixels to stay centered in the band; no art change. When GameOver is opened without stats, every line shows `—` as it does today.

### 6. Run summary and balance

`buildRunSummary` copies `score`. `scripts/balance.js` adds a `score` row (median, min, max) to its table, plus `best score/s` = max of `score / (timeMs / 1000)`, which is what Arcade's `max_per_second` check needs. `scripts/bot.js` doesn't change: it already returns GameOver's `summary`.

## Risks / Trade-offs

- **Weights may feel off once played.** All numbers are in `SCORE`, and GH-34 sets the Arcade limits from measured runs, so tuning stays cheap until then. Changing them after scores are on the leaderboard would make old and new scores incomparable; that's a GH-33/34 concern (the entry carries `gameVersion`).
- **HUD crowding on the top-right** if scores reach 7 digits. Overtime makes that very unlikely (the bot's best run is about 25k), and the width check leaves room for 6 digits on touch.
- **`score` getter cost.** It's called once per HUD frame and does a few multiplications. Negligible.

## Migration Plan

None. No saved data exists yet; GH-33 introduces storage.

## Open Questions

None blocking. The starting weights are a proposal; Gilbert can change them at review or after the balance run.
