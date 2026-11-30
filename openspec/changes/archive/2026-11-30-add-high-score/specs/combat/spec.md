## MODIFIED Requirements

### Requirement: Combat events
The Game scene SHALL emit these events on its event emitter, with names available as shared constants:
- `enemy-hit` when a bullet damages an enemy, with the enemy, its type, the damage, the HP left, and the hit position;
- `enemy-killed` when an enemy dies from damage, with its type, its position, the kill count so far, the points the kill was worth, and the score after it;
- `player-hit` when the player takes damage, with the damage, the HP left, and max HP;
- `player-died` once when the player dies, with the run stats (survival time in ms, kills, level, score, and whether a debug tool was used during the session).
A killing hit SHALL emit `enemy-hit` before `enemy-killed`. Recycled enemies SHALL NOT emit `enemy-killed`.

#### Scenario: Kill events
- **WHEN** a bullet kills a Runner at (300, 200) before overtime
- **THEN** `enemy-hit` is emitted with type runner and HP left 0 or less, then `enemy-killed` is emitted with type runner, position (300, 200), the new kill count, 10 points, and the new score

#### Scenario: Player hit event
- **WHEN** a Grunt deals contact damage to a player with 100 HP
- **THEN** `player-hit` is emitted with the Grunt's contact damage, the HP left, and max HP

#### Scenario: Player died event
- **WHEN** the player's HP reaches 0
- **THEN** `player-died` is emitted once with the run stats that GameOver later receives, and their score matches the score at the moment of death

#### Scenario: Debug use in run stats
- **WHEN** a debug key was pressed earlier in a development-build session and the player then dies
- **THEN** the `player-died` run stats mark the session as having used a debug tool, and a new session starts unmarked
