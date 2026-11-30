import { COMBAT, ENEMIES } from '../config/index.js';
import FxPool from '../fx/FxPool.js';
import { ensureAnim } from '../fx/anims.js';
import { pointsForKill, totalScore } from '../score/rules.js';

import { ENEMY_DAMAGED, ENEMY_HIT, ENEMY_KILLED, PLAYER_DIED, PLAYER_HIT, SHIELD_BLOCKED } from './events.js';

const IMPACT_ANIM = 'fx_impact_spark';

/** @typedef {import('../enemy/Enemy.js').default} Enemy */
/** @typedef {import('../weapon/Bullets.js').Bullet} Bullet */
/** @typedef {import('./events.js').RunStats} RunStats */
/** @typedef {import('./events.js').DamageSource} DamageSource */

/** A zero count per enemy type. */
const perType = () =>
  /** @type {Record<string, number>} */ (Object.fromEntries(Object.keys(ENEMIES.types).map((k) => [k, 0])));

/**
 * Combat wiring for one Game session (GH-6): bullet hits on enemies, enemy contact with the
 * player, the kill count, death animations and impact sparks, the player's death sequence, and the
 * combat events.
 * The rules themselves live in `rules.js`, `Enemy`, and `Player`.
 */
export default class Combat {
  /**
   * @param {import('phaser').Scene} scene the Game scene (events are emitted on `scene.events`)
   * @param {object} parts
   * @param {import('../player/Player.js').default} parts.player
   * @param {import('../weapon/Bullets.js').default} parts.bullets
   * @param {import('../enemy/Enemies.js').default} parts.enemies
   * @param {() => number} parts.survivalMs current survival time in ms
   * @param {() => boolean} [parts.shielded] true while a Shield powerup blocks contact (GH-9)
   * @param {() => { upgrades?: Record<string, number>, powerups?: Record<string, number> }} [parts.runExtras]
   *   other systems' run tallies, merged into the run stats at death (GH-13)
   */
  constructor(scene, { player, bullets, enemies, survivalMs, shielded = () => false, runExtras = () => ({}) }) {
    this.scene = scene;
    this.runExtras = runExtras;
    /** Dev stress test (GH-13): contact never hurts the player while true. */
    this.godMode = false;
    /** Dev builds (GH-33): a debug tool was used this session, so the run isn't recorded as a score. */
    this.debugUsed = false;
    this.shielded = shielded;
    this.player = player;
    this.enemies = enemies;
    this.survivalMs = survivalMs;
    this.kills = 0;
    /** Points from kills this session (GH-32); `score` adds the survival points. */
    this.killPoints = 0;
    // Run-summary tallies (GH-13): kills per enemy type, and HP the player lost to each type.
    this.killsByType = perType();
    this.damageTaken = perType();
    // Depths: above enemies and bullets, below the player's guns.
    this.deaths = new FxPool(scene, { size: COMBAT.deathPoolSize, depth: 0.75 });
    ensureAnim(scene, IMPACT_ANIM, COMBAT.impactFrameMs, { loop: false, sheet: 'fx_impact' });
    this.impacts = new FxPool(scene, { size: COMBAT.impactPoolSize, depth: 0.8 });
    this.placeholders = new Set(scene.registry.get('placeholders') ?? []);
    /** @type {RunStats | null} set when the player dies */
    this.stats = null;

    this.bulletHits = scene.physics.add.overlap(
      bullets.group,
      enemies.group,
      (b, e) => this.onBulletHit(/** @type {Bullet} */ (b), /** @type {Enemy} */ (e)),
      (b, e) => this.canBulletHit(/** @type {Bullet} */ (b), /** @type {Enemy} */ (e)),
    );
    this.contacts = scene.physics.add.overlap(
      player,
      enemies.group,
      (_p, e) => this.onContact(/** @type {Enemy} */ (e)),
      (_p, e) => this.canContact(/** @type {Enemy} */ (e)),
    );
  }

  /** The session score (GH-32): kill points plus survival points at the current survival time. */
  get score() {
    return totalScore(this.killPoints, this.survivalMs());
  }

  /**
   * Overlap guard: Arcade keeps testing pairs in the same frame after a bullet despawns or an
   * enemy dies, so check both are still in play and this bullet hasn't hit this enemy yet.
   * @param {Bullet} bullet
   * @param {Enemy} enemy
   */
  canBulletHit(bullet, enemy) {
    return bullet.active && enemy.active && !this.player.dead && !bullet.hasHit(enemy);
  }

  /**
   * @param {Bullet} bullet
   * @param {Enemy} enemy
   */
  onBulletHit(bullet, enemy) {
    bullet.markHit(enemy);
    const { damage } = bullet;
    const { x: vx, y: vy } = bullet.body.velocity;
    this.spark(bullet.body.center.x, bullet.body.center.y);
    const { x, y, typeId } = enemy;
    const killed = enemy.takeHit(damage, vx, vy);
    this.scene.events.emit(ENEMY_HIT, { enemy, typeId, damage, hpLeft: enemy.hp, x, y });
    this.scene.events.emit(ENEMY_DAMAGED, { typeId, x, y, damage, killed, source: 'bullet' });
    bullet.hit();
    if (killed) this.killEnemy(enemy);
  }

  /**
   * Play an impact spark at a bullet hit (an enemy or a wall). Skipped when the pool is exhausted.
   * @param {number} x
   * @param {number} y
   */
  spark(x, y) {
    this.impacts.play(IMPACT_ANIM, x, y);
  }

  /**
   * Damage an enemy without a bullet (the Bomb, GH-9): flash and knockback along (dirX, dirY) if it
   * survives, the normal kill path if not. Emits no `enemy-hit` (that event is for bullet hits), but
   * does emit `enemy-damaged` with `source`.
   * @param {Enemy} enemy
   * @param {number} damage
   * @param {number} dirX push direction x (any length; 0,0 = no push)
   * @param {number} dirY push direction y
   * @param {DamageSource} [source]
   * @returns {boolean} true if it died
   */
  damageEnemy(enemy, damage, dirX, dirY, source = 'bomb') {
    if (!enemy.active) return false;
    const { x, y, typeId } = enemy;
    const killed = enemy.takeHit(damage, dirX, dirY);
    this.scene.events.emit(ENEMY_DAMAGED, { typeId, x, y, damage, killed, source });
    if (killed) this.killEnemy(enemy);
    return killed;
  }

  /**
   * Remove a dead enemy from play, play its type's death animation (facing the way it walked), count
   * it, add its points, and emit `enemy-killed`. The animation is only a look: it can't hit or hurt anything.
   * @param {Enemy} enemy
   */
  killEnemy(enemy) {
    const { x, y, typeId, flipX } = enemy;
    enemy.despawn();
    const type = ENEMIES.types[typeId];
    const tint = this.placeholders.has(type.death) ? type.placeholderTint : null;
    this.deaths.play(type.death, x, y, { flipX, tint });
    this.kills += 1;
    this.killsByType[typeId] = (this.killsByType[typeId] ?? 0) + 1;
    const survivalMs = this.survivalMs();
    const points = pointsForKill(typeId, survivalMs);
    this.killPoints += points;
    const score = totalScore(this.killPoints, survivalMs);
    this.scene.events.emit(ENEMY_KILLED, { typeId, x, y, kills: this.kills, points, score });
  }

  /**
   * Contact process callback: true when this contact should damage the player. A contact refused
   * only because of the Shield emits `shield-blocked` (every step it lasts).
   * @param {Enemy} enemy
   */
  canContact(enemy) {
    const p = this.player;
    if (!enemy.active || p.dead || p.invulnerableMs > 0 || this.godMode) return false;
    if (this.shielded()) {
      this.scene.events.emit(SHIELD_BLOCKED, { typeId: enemy.typeId });
      return false;
    }
    return true;
  }

  /** @param {Enemy} enemy */
  onContact(enemy) {
    this.damagePlayer(enemy.contactDamage, { typeId: enemy.typeId });
  }

  /**
   * Damage the player, emit `player-hit`, and start the death sequence at 0 HP.
   * @param {number} amount
   * @param {{ force?: boolean, typeId?: string }} [opts] force: ignore invulnerability (dev shortcuts);
   *   typeId: the enemy type that dealt it, for the run summary
   */
  damagePlayer(amount, { force = false, typeId } = {}) {
    const p = this.player;
    if (p.dead || (!force && p.invulnerableMs > 0)) return;
    const before = p.hp;
    const r = p.takeDamage(amount);
    if (typeId) this.damageTaken[typeId] = (this.damageTaken[typeId] ?? 0) + (before - r.hp);
    this.scene.events.emit(PLAYER_HIT, { damage: amount, hp: r.hp, maxHp: p.maxHp });
    if (r.dead) this.playerDied();
  }

  /** The player reached 0 HP: stop everything, emit `player-died` once, then go to GameOver. */
  playerDied() {
    if (this.stats) return;
    const timeMs = this.survivalMs();
    const stats = {
      timeMs,
      score: totalScore(this.killPoints, timeMs),
      kills: this.kills,
      level: this.player.level,
      killsByType: { ...this.killsByType },
      damageTaken: { ...this.damageTaken },
      debugUsed: this.debugUsed,
      ...this.runExtras(),
    };
    this.stats = stats;
    this.enemies.freeze();
    this.player.die(() => {
      this.scene.time.delayedCall(COMBAT.gameOverDelayMs, () => {
        this.scene.scene.stop('UI');
        this.scene.scene.start('GameOver', stats);
      });
    });
    this.scene.events.emit(PLAYER_DIED, stats);
  }
}
