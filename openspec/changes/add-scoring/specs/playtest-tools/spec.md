## MODIFIED Requirements

### Requirement: Run summary
At the end of every run, the game SHALL build a run summary with the version, score, survival time, level reached, kills in total and by enemy type, upgrade ranks taken, damage taken by enemy type, and powerups collected by type. In development builds, GameOver SHALL log the summary to the console and keep the last 20 summaries in `localStorage`, ignoring storage failures. Production builds SHALL NOT log or store it.

#### Scenario: Dev run logged
- **WHEN** a run ends in a development build
- **THEN** the console shows one run summary, including the score, and `localStorage` holds it as the newest of at most 20 entries

#### Scenario: Storage fails
- **WHEN** `localStorage` throws on every call and a run ends
- **THEN** GameOver shows normally and no error escapes

### Requirement: Autoplay balance bot
`npm run balance [-- <runs>]` SHALL play the given number of complete runs one after another in headless Chromium against a running game. It SHALL steer away from nearby enemies and walls, aim at the nearest enemy and pick level-up cards by a fixed priority, and SHALL write each run's summary to a file under `balance/` (gitignored). A run that reaches a configurable cap (16 minutes by default) SHALL be ended through the normal death path and marked as capped. When all runs finish, it SHALL print the median, minimum and maximum survival time, level and score, the highest score per second of survival across the runs, the number of runs past 12:00, and the number that reached 15:00.

#### Scenario: Three runs
- **WHEN** `npm run balance -- 3` is run against a fresh dev server
- **THEN** three summary files appear in `balance/` and a table of median, min and max time, level and score is printed, with the highest score per second and the counts past 12:00 and at 15:00
