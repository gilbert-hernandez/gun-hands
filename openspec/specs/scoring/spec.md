# scoring Specification

## Purpose
Gives every Gun Hands run an integer score: points per kill by enemy type, a bonus that grows in overtime, and points for every second survived. The HUD, the GameOver screen, the run summary and later high scores all read the same number.

## Requirements

### Requirement: Score
Every game session SHALL keep a score equal to its kill points plus its survival points. Kill points SHALL be the sum of the points for every enemy killed by damage (bullets or a Bomb). Survival points SHALL be the configured points per second times the whole seconds survived. The score SHALL start at 0 in every new session and SHALL stop changing when the player dies.

#### Scenario: New session
- **WHEN** a game session starts
- **THEN** the score is 0

#### Scenario: Survival only
- **WHEN** the player has survived 12.9 seconds without killing anything, with 5 points per second
- **THEN** the score is 60

#### Scenario: Recycled enemies score nothing
- **WHEN** an enemy is removed by far-away recycling
- **THEN** the score does not change

#### Scenario: Frozen at death
- **WHEN** the player dies
- **THEN** the score stays the same for the rest of the session

### Requirement: Points per kill
A kill SHALL be worth the configured points for the enemy's type (starting values: Runner 10, Grunt 15, Brute 50). A kill made after overtime starts (`ENEMIES.scaling.overtime.startS`) SHALL be multiplied by 1 plus the configured overtime rate per minute times the minutes since overtime started, counting fractions of a minute. Each kill's points SHALL be rounded down to an integer. An unknown enemy type SHALL be worth 0.

#### Scenario: Before overtime
- **WHEN** a Brute is killed at 9:59
- **THEN** the kill is worth 50 points

#### Scenario: In overtime
- **WHEN** a Grunt is killed at 11:00 with an overtime rate of 0.5 per minute
- **THEN** the kill is worth 22 points (15 × 1.5, rounded down)

#### Scenario: Bomb kills count
- **WHEN** a Bomb kills 2 Runners before overtime
- **THEN** the score rises by 20

### Requirement: Integer score
The score, the points for each kill and the survival points SHALL always be non-negative integers.

#### Scenario: Fractional multiplier
- **WHEN** a Runner is killed 20 seconds into overtime with a rate of 0.5 per minute
- **THEN** the kill is worth 11 points, not 11.67

### Requirement: Score numbers from configuration
The points per enemy type, the survival points per second and the overtime rate SHALL come from a score configuration module, and the overtime start SHALL come from the enemy scaling configuration, so that the score, the HUD overtime cue and enemy scaling use the same start time. Every enemy type SHALL have a points value.

#### Scenario: Every type scored
- **WHEN** the configuration is loaded
- **THEN** every enemy type in the enemy configuration has a positive integer points value
