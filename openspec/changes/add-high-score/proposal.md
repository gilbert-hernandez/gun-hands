# Proposal

## Why

Vikunja: GH-33. GH-32 gave every run a score, but nothing keeps it: close the GameOver screen and the number is gone, and the Arcade leaderboards (ARC-11 to ARC-15, done) have nothing to collect. This change saves the player's best score in the browser, shows it on the Title screen, celebrates a new best on GameOver, and hands every finished run to the Arcade page through **Arcade Scores v1** (ARC-11, `~/Arcade/docs/high-scores.md`).

The game stays server-free: it only writes its own localStorage key and, when framed by Arcade, posts the run to its parent page. Arcade adds the player name and talks to the server.

## What Changes

- New `src/score/arcadeScores.js`: Arcade's reference client (`resources/js/scores/client/arcade-scores.js`, ARC-11, commit 39f61a8) copied **unchanged**. Its header already names the source repo and protocol v1. It is added to `.prettierignore` so formatting never edits the copy.
- New `src/score/highScore.js` (Phaser-free, Vitest): the game's thin wrapper around the client.
  - `loadHighScore()` returns the best score as a number or `null`.
  - `recordRun(stats)` skips runs that used debug tools, builds the entry (score, `timeMs`, `__APP_VERSION__`, `stats: { kills, level }`), calls `recordScore`, and returns `{ isNew, best }`, or `null` when skipped. It never throws: a `TypeError` from the client becomes a dev console warning and `null`.
- `SCORE.arcade` in `src/config/score.js`: `game: 'gun-hands'`, `mode: 'default'`.
  - **Mode differs from the ticket.** The ticket says `standard`, but the v1 contract says "Games with one mode use `default`" and its examples use `gun-hands`/`default`. Following the contract keeps GH-34's catalog block and SA-32/SS-29 consistent. (Easy to flip before apply if you prefer `standard`.)
- GameOver: records the run once in `create()` and shows **NEW HIGH SCORE!** (yellow, below the stats, inside the panel) when `isNew`. Position and size in `FLOW.gameOver` with a touch override.
- Title: shows `HIGH SCORE n` between Start and the controls hint, hidden when there is no best (including blocked storage). Position and size in `FLOW.title`, desktop and touch.
- Debug runs aren't recorded (dev builds only): every debug key (L, G, H, J, P, K) sets `combat.debugUsed` for the session through one `markDebugUsed()` helper, `scripts/record.js` calls it when it installs its damage cap, and `RunStats` carries `debugUsed`. GameOver opened without stats records nothing.
- Framed by Arcade, the client posts `{ type: 'arcade:score', v: 1, … }` to `window.parent`. Standalone, the run is only stored (plus the client's `pending` queue, which Arcade drains on its next visit).

## Capabilities

### New Capabilities

- `high-score`: the saved best, the Title and GameOver displays, the Arcade hand-off, skipping debug runs, and tolerance of missing or blocked storage.

### Modified Capabilities

- `combat`: `RunStats` gains `debugUsed`.

## Non-goals

- No network code, server URL or player name in the game. Arcade's page owns those (ARC-14).
- No global or top-10 board in the game; leaderboards live on the Arcade page (ARC-15).
- No changes to the score rules, gameplay or balance.
- No "reset high score" option, no per-version or per-difficulty modes.
- No new sound for a new best (no slug exists for it in the GH-28 pack).
- No release and no Arcade catalog `scores` block. Both are GH-34.

## Impact

- Code: new `src/score/arcadeScores.js`, `src/score/highScore.js`; changes to `src/config/score.js`, `src/config/flow.js`, `src/combat/Combat.js`, `src/combat/events.js` (typedef), `src/scenes/GameScene.js`, `src/scenes/GameOverScene.js`, `src/scenes/TitleScene.js`, `scripts/record.js`, `.prettierignore`, and `eslint.config.js` only if the copied client trips a rule.
- Tests: new `tests/highScore.test.js` (Map-backed storage, stub target), `tests/flowConfig` checks if a flow-config test exists; new `e2e/highscore.spec.js`.
- Docs: CHANGELOG `Unreleased` entry under GH-33; a line in README on the localStorage key, if README lists storage.
- Art: none.
