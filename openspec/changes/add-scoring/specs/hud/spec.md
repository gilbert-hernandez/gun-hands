## ADDED Requirements

### Requirement: Score
The HUD SHALL show the session's current score as `SCORE n` on the top row, right-aligned just left of the kill count with a configured gap, and SHALL update it as kills and survival seconds add points. It SHALL redraw the text only when the value changes. On touch devices it SHALL use the touch font size and SHALL NOT overlap the timer or the pause button.

#### Scenario: Starts at zero
- **WHEN** a session starts
- **THEN** the HUD reads `SCORE 0`

#### Scenario: Kill adds points
- **WHEN** the player kills a Brute before overtime
- **THEN** the HUD score rises by 50 plus any survival points gained meanwhile, and matches the session's score

#### Scenario: Matches GameOver
- **WHEN** the player dies
- **THEN** the last score the HUD showed equals the score on the GameOver screen

#### Scenario: Touch layout
- **WHEN** the HUD runs on a touch device with a 6-digit score
- **THEN** the score text doesn't overlap the timer, the kill count or the pause button
