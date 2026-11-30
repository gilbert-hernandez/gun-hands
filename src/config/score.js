// Score tunables (GH-32). The rules in src/score/rules.js read these. Overtime starts at
// ENEMIES.scaling.overtime.startS (not copied here), so the HUD cue, enemy scaling and the score agree.

export const SCORE = {
  // Points for one kill, per enemy type (every ENEMIES.types key needs one).
  points: { runner: 10, grunt: 15, brute: 50 },
  // Survival points per whole second alive.
  perSecond: 5,
  // In overtime, kill points are multiplied by 1 + perMinute × minutes past the overtime start
  // (fractional minutes), then rounded down.
  overtime: { perMinute: 0.5 },
  // Arcade Scores v1 (GH-33): the catalog slug and the mode the best is kept under. The contract
  // says one-mode games use `default`; a scoring change that makes old scores incomparable gets a
  // new mode name rather than reusing this one.
  arcade: { game: 'gun-hands', mode: 'default' },
};
