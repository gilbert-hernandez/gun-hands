## MODIFIED Requirements

### Requirement: GameOver screen
When a session ends in death, the GameOver screen SHALL show "GAME OVER" on the GameOver panel together with the run stats it was started with: the score first, then time survived as m:ss, kills, and level reached, plus a Restart button and a Title button. Restart (the button, or Enter) SHALL start a new game session directly. Title (the button, or Esc) SHALL show the title screen. All GameOver input SHALL be ignored until a configured input delay has passed since the screen appeared.

#### Scenario: Stats shown
- **WHEN** the player dies at 2:07 survival time with a score of 1,480, 57 kills, at level 6
- **THEN** the GameOver screen shows score 1480 above time 2:07, kills 57 and level 6

#### Scenario: Opened without stats
- **WHEN** the GameOver screen is opened without run stats
- **THEN** the score, time, kills and level lines each show a dash

#### Scenario: Restart
- **WHEN** the player clicks Restart or presses Enter on the GameOver screen after the input delay
- **THEN** a new game session starts with the HUD, without passing through the title screen

#### Scenario: Back to title
- **WHEN** the player clicks Title or presses Esc on the GameOver screen after the input delay
- **THEN** the title screen shows

#### Scenario: Input delay
- **WHEN** the player presses Enter or clicks Restart before the input delay has passed
- **THEN** the GameOver screen stays
