# Design

## Context

Second Gun Hands step of "Arcade Scores v1" (plan approved 2026-11-29). GH-32 added `combat.score` and froze `score` into `RunStats`. On the Arcade side, ARC-11 to ARC-15 are done on Arcade's `release/high-scores` branch: the protocol doc, the reference client, storage, the API, the game-page bridge (player name, live messages, draining `pending`) and leaderboards. GH-34 will release v0.4.0 and add Gun Hands' catalog `scores` block.

What the contract fixes for us:
- Key `arcade.scores.v1.gun-hands` → `{ best: { <mode>: { score, at, gameVersion } }, pending: [entry…] }`, written only through the client.
- Entry fields: `game`, `mode`, `score` (safe integer ≥ 0, higher wins), `gameVersion`, `timeMs` (safe integer ≥ 0), optional `stats`.
- Post to `window.parent` with the game's own origin, only when framed.
- Copy the client unchanged; don't record debug runs.

## Goals / Non-Goals

**Goals:** a local best that survives reloads, visible on Title, a clear "new best" moment on GameOver, every legitimate run handed to Arcade, and no way for storage trouble to break the game.

**Non-Goals:** network code, names, leaderboards in-game (ARC-14/15); release and catalog (GH-34).

## Decisions

### 1. Client copied unchanged, game logic in a wrapper

`src/score/arcadeScores.js` is a byte-for-byte copy, listed in `.prettierignore`. Everything Gun Hands-specific (slug, mode, entry shape, debug skip, error swallowing) lives in `src/score/highScore.js`, so updating the client is "copy again" with no merge. If ESLint or `tsc --checkJs` complains about the copy, the fix goes in config (an override for that one file), never in the file.

`highScore.js` passes through the client's `storage`/`target` options so Vitest can use a `Map`-backed storage and a stub target, the same way Arcade's own tests do.

### 2. Mode `default`

The contract says single-mode games use `default`, and its worked examples are literally `gun-hands` / `default`. The ticket's `standard` predates that wording. Using `default` means GH-34's catalog block is `modes: ['default']`. If scoring rules ever change incompatibly, the contract's answer is a new mode name (e.g. `default-r2`), not a migration.

### 3. Recording happens once, in GameOver

`GameOverScene.create()` calls `recordRun(this.stats)` when it has stats. GameOver is the one place every death passes through, and Combat's `player-died` already freezes score and time from the same read. Restart and Title don't record again because they start new scenes.

Entry built from `RunStats`:

| Field | From |
|---|---|
| `score` | `stats.score` |
| `timeMs` | `Math.floor(stats.timeMs)` (the client requires an integer) |
| `gameVersion` | `__APP_VERSION__` (package version; dev builds too, so dev scores look like that version) |
| `stats` | `{ kills: stats.kills, level: stats.level }` |

The result is kept on the scene (`this.highScore = { isNew, best } | null`) for e2e tests.

Rejected: recording from a `player-died` listener in Game. It would add a listener the "clean new session" checks must track, and GameOver needs the result anyway.

### 4. Debug runs

Dev builds bind L, G, H, J, P and K. Several inflate a score (L levels, J heals, P drops powerups, K turns on god mode). The rule is simple: **any** debug key marks the session. `GameScene.markDebugUsed()` sets `combat.debugUsed = true`; each key handler calls it first. `Combat` resets it per session and copies it into `RunStats.debugUsed` in `playerDied()`. `scripts/record.js` calls `markDebugUsed()` when it installs its damage cap.

Production builds bind no debug keys, so `debugUsed` is always false there. Direct state edits from e2e tests or the console can't be detected; the contract accepts that ("the client can't tell them apart"), and the server's plausibility limits cover the rest.

The balance bot plays without debug keys, so its runs would be recorded; that's harmless (its browser profile is thrown away) and keeps the bot honest as a "real run" stand-in.

### 5. Displays

- **Title:** `HIGH SCORE n` in `#facc15`, centered at `FLOW.title.highScoreY` (desktop 350, between Start at 286 and the hint at 400; touch 360, above the touch hint at 412), size `highScoreSize` (18, touch 22). Hidden (not created) when `loadHighScore()` is null. Exact y values are checked against screenshots on both layouts at implementation and may move a few px.
- **GameOver:** `NEW HIGH SCORE!` in `#facc15`, bold, at `FLOW.gameOver.newBest.y` (322), size 16. Measured at implementation, the four stats lines are 126 px tall (192–318 at the old `statsY` 255), so there was no room below them; `statsY` moved up to 241 (stats 178–304, still below the title and inside the band, which starts at 176) and the banner sits at 313–331 at its largest pulse, above the band's bottom at 334. An e2e check compares the real text bounds. A short scale pulse tween so it reads as an event. Shown only when `isNew`. On touch the buttons are already below the panel, so the same y works.
- Numbers are plain integers, matching the HUD's `SCORE n` and GameOver's `Score` line.

### 6. Failure handling

- Storage missing/blocked/full: the client returns null / `isNew: false`; the Title hides the line and GameOver shows no banner. The run is still posted when framed.
- Corrupt key: the client keeps the valid parts.
- Invalid entry (a bug, e.g. a missing score): `recordRun` catches the `TypeError`, warns in dev builds, returns null. The game keeps going.

## Testing

- **Vitest** `tests/highScore.test.js`: no best → null; a run sets the best and `isNew`; a lower or equal run isn't new; `debugUsed` → null and nothing written; blocked storage (throwing getItem/setItem) → null/`isNew: false` with no throw; a stub target receives `{ type: 'arcade:score', game: 'gun-hands', mode: 'default', score, timeMs, stats }`; a `null` target posts nothing; an invalid score → null, no throw.
- **E2E** `e2e/highscore.spec.js`:
  1. Fresh storage: Title has no high-score text. Set a known score, die → GameOver shows NEW HIGH SCORE!, Title shows `HIGH SCORE <that score>`. A second, lower run shows no banner and Title is unchanged.
  2. Blocked storage (init script making `localStorage` throw): Title, a run, GameOver and back to Title all work with no page errors, no banner, no high-score text.
  3. Framed: a same-origin page served with `page.route` (`/__frame.html` containing `<iframe src="/">`) collects `message` events. A run in the frame delivers one `arcade:score` message whose `id` matches the newest `pending` entry. Standalone runs post nothing (checked by the client's top-level guard; the Vitest null-target case covers it).
  4. Debug run: press P during a run, die → no banner and the key holds no new entry.
- Desktop and touch screenshots of Title and GameOver checked by eye.

## Risks / Trade-offs

- **Dev scores share the key with production in the same browser** only when dev and prod share an origin, which they don't (localhost vs arcade.hernandez.solutions). Fine.
- **Scores from older builds**: the `gameVersion` is stored with each best, and Arcade rejects version mismatches server-side, so a stale `pending` entry from 0.3.x can't land on a 0.4.0 board.
- **Copy drift**: nothing checks the copy against Arcade automatically (CI doesn't have the Arcade repo). The header plus "copy unchanged" is the contract's own answer.
