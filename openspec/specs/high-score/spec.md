# high-score Specification

## Purpose
Keeps the player's best score in the browser, shows it on the title screen, celebrates a new best on GameOver, and hands every legitimate run to the Arcade page through Arcade Scores v1 (GH-33). The game never contacts a server.

## Requirements

### Requirement: Saved high score
The game SHALL keep the player's best score in the browser using the Arcade Scores v1 client, copied unchanged from Arcade, under the game slug `gun-hands` and the mode `default`. Every finished run that has run stats and used no debug tool SHALL be recorded once, when the GameOver screen opens, with its score, its survival time in whole milliseconds, the game version, and its kills and level. A run SHALL become the new best only when its score is higher than the saved best; a tie SHALL NOT replace it.

#### Scenario: First run
- **WHEN** a run ends with a score of 1480 and no best is saved
- **THEN** 1480 is saved as the best and the run is reported as a new high score

#### Scenario: Lower run
- **WHEN** a run ends with a score of 900 and the saved best is 1480
- **THEN** the best stays 1480 and the run is not reported as a new high score, but it is still recorded for Arcade

#### Scenario: Survives reload
- **WHEN** the page is reloaded after a best of 1480 was saved
- **THEN** the title screen shows HIGH SCORE 1480

#### Scenario: GameOver without stats
- **WHEN** the GameOver screen is opened without run stats
- **THEN** nothing is recorded

### Requirement: High score on the title screen
The title screen SHALL show `HIGH SCORE n` with the saved best between the Start button and the controls hint, at a position and size from the game flow configuration, with separate values for touch layouts. When no best is saved, or storage cannot be read, the line SHALL NOT be shown.

#### Scenario: No best yet
- **WHEN** the title screen shows in a browser with no saved best
- **THEN** no high score line is shown

#### Scenario: Best shown
- **WHEN** the title screen shows after a run with a score of 1480 set the best
- **THEN** it shows HIGH SCORE 1480, clear of the Start button and the hint on both desktop and touch layouts

### Requirement: New high score on GameOver
When the recorded run set a new best that was saved, the GameOver screen SHALL show "NEW HIGH SCORE!" inside the GameOver panel, below the run stats, at a position and size from the game flow configuration. Otherwise it SHALL NOT show it.

#### Scenario: New best
- **WHEN** a run beats the saved best
- **THEN** GameOver shows NEW HIGH SCORE! below the stats, inside the panel

#### Scenario: Not a best
- **WHEN** a run scores at or below the saved best
- **THEN** GameOver does not show NEW HIGH SCORE!

### Requirement: Arcade hand-off
When the game runs inside a parent window on the same origin, each recorded run SHALL be posted to the parent as an Arcade Scores v1 `arcade:score` message, and SHALL also be queued in the game's pending list. When the game runs as the top-level window, nothing SHALL be posted. The game SHALL NOT contact any server and SHALL NOT read or write the Arcade player record.

#### Scenario: Framed by Arcade
- **WHEN** the game runs in a same-origin iframe and a run ends with a score of 1480
- **THEN** the parent window receives one message of type `arcade:score` with protocol version 1, game `gun-hands`, mode `default`, score 1480, and the same id as the newest pending entry

#### Scenario: Standalone
- **WHEN** the game runs as the top-level page and a run ends
- **THEN** the run is stored locally and no message is posted

### Requirement: Debug runs not recorded
In development builds, a session in which any debug key was pressed, or in which the recording script changed how the player takes damage, SHALL NOT be recorded or posted, and GameOver SHALL NOT show NEW HIGH SCORE! for it.

#### Scenario: Debug drop used
- **WHEN** the player presses P during a run in a development build and then dies with a score above the saved best
- **THEN** the best is unchanged, nothing is queued or posted, and GameOver shows no NEW HIGH SCORE!

### Requirement: Storage failures tolerated
If browser storage is missing, blocked, full or holds a corrupt value, the title screen, play, GameOver and restarting SHALL work normally with no uncaught error. With unreadable storage, no high score line and no NEW HIGH SCORE! SHALL be shown. An invalid run entry SHALL NOT stop the GameOver screen from working.

#### Scenario: Blocked storage
- **WHEN** every `localStorage` access throws and the player starts a run, dies and returns to the title screen
- **THEN** every screen works, no page error occurs, and neither the high score line nor NEW HIGH SCORE! appears

#### Scenario: Corrupt value
- **WHEN** the game's score key holds text that isn't valid JSON
- **THEN** the title screen shows no high score line, and the next run is saved as the new best
