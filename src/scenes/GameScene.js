import Phaser from 'phaser';
import { DEBUG, DISPLAY, FLOW, JUICE, WEAPON, WORLD, XP } from '../config/index.js';
import Player, { PLAYER_FIRED } from '../player/Player.js';
import { isPortraitPhone } from '../input/orientation.js';
import PlayerInput from '../input/PlayerInput.js';
import Enemies from '../enemy/Enemies.js';
import Bullets from '../weapon/Bullets.js';
import { gunsFlipY } from '../weapon/aim.js';
import Arena from '../world/Arena.js';
import Combat from '../combat/Combat.js';
import { BULLET_WALL } from '../combat/events.js';
import GameAudio from '../audio/GameAudio.js';
import { getSfx } from '../audio/Sfx.js';
import Xp from '../xp/Xp.js';
import Upgrades from '../upgrades/Upgrades.js';
import Powerups from '../powerups/Powerups.js';
import { formatTime } from '../util/format.js';
import { addSceneLabel } from './sceneLabel.js';
import { bindMuteKey, oncePerKeyEvent } from '../audio/muteKey.js';
import { PLAYER_LEVELED } from '../xp/events.js';
import { ensureAnim } from '../fx/anims.js';
import Juice from '../fx/Juice.js';

const MUZZLE_ANIM = 'fx_muzzle_flash';
/** Stress-test mix (dev K key): mostly Grunts, like a late wave. */
const STRESS_TYPES = /** @type {const} */ (['grunt', 'grunt', 'runner', 'grunt', 'brute', 'runner']);
const LEVELUP_ANIM = 'fx_levelup_burst';

// The play session: the Tiled arena, the player, enemies, and a camera that follows the player.
// The player auto-fires from a bullet pool; walls stop the player, bullets, and enemies.
// Enemies spawn off-screen and chase the player (GH-5); bullets hurt enemies, enemies hurt the
// player, and the player's death ends the session in GameOver (GH-6, see Combat). Kills drop XP
// gems that level the player up and open LevelUp (GH-7, see Xp), where the player picks an
// upgrade (GH-8, see Upgrades). Kills also drop loot powerups now and then (GH-9, see Powerups).
export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    // M toggles sound effects (GH-29).
    bindMuteKey(this);
    // Debug label bottom-right, clear of the HUD (GH-10) and the debug readout.
    addSceneLabel(this)
      ?.setOrigin(1, 1)
      .setPosition(DISPLAY.width - 4, DISPLAY.height - 4);
    /** Survival time in ms: counted in update(), so it stops while the scene is paused. */
    this.survivalMs = 0;
    /** Dev stress test on (K key, GH-13). */
    this.stress = false;

    this.arena = new Arena(this);
    const { width, height, spawn } = this.arena;
    this.physics.world.setBounds(0, 0, width, height);

    this.bullets = new Bullets(this);
    this.player = new Player(this, spawn.x, spawn.y, this.bullets, new PlayerInput(this));
    this.arena.collide(this.player);
    this.player.isSolidAt = (x, y) => this.arena.isSolidAt(x, y);
    // Walls always stop bullets, whatever pierce they have left.
    this.bulletWalls = this.arena.collide(this.bullets.group, (bullet) => {
      const b = /** @type {any} */ (bullet);
      // body.center is where the bullet met the wall this step (the sprite lags one step).
      this.combat.spark(b.body.center.x, b.body.center.y);
      this.events.emit(BULLET_WALL, { x: b.x, y: b.y });
      b.despawn();
    });
    this.createMuzzleFlash();
    this.createLevelUpBurst();

    const cam = this.cameras.main;
    cam.setBounds(0, 0, width, height);
    cam.setRoundPixels(true);
    cam.startFollow(this.player, true, WORLD.cameraLerp, WORLD.cameraLerp);

    this.enemies = new Enemies(this, this.player, (x, y) => this.arena.isSolidAt(x, y), { width, height });
    this.arena.collide(this.enemies.group);

    this.combat = new Combat(this, {
      player: this.player,
      bullets: this.bullets,
      enemies: this.enemies,
      survivalMs: () => this.survivalMs,
      shielded: () => this.powerups?.isShielded() ?? false,
      runExtras: () => ({ upgrades: { ...this.upgrades.ranks }, powerups: { ...this.powerups.collected } }),
    });
    this.xp = new Xp(this, this.player);
    // Upgrade ranks for this session; the LevelUp screen draws and applies cards through it (GH-8).
    this.upgrades = new Upgrades(this, this.player);
    // Loot powerups: drops, pickups, timed and instant effects (GH-9). Created after Xp, so a kill
    // drops its gem before its powerup.
    this.powerups = new Powerups(this, {
      player: this.player,
      combat: this.combat,
      enemies: this.enemies,
      gems: this.xp.gems,
    });

    // Game feel (GH-13): shake, hit-stop. Listens to the events above, removed on shutdown.
    this.juice = new Juice(this, { player: this.player, bullets: this.bullets });

    // Sound effects for this session (GH-29): listens to the events above, removed on shutdown.
    this.audio = new GameAudio(this, getSfx(this));

    // HUD overlay runs in parallel on top of Game.
    this.scene.launch('UI');

    // Pause menu (GH-11). `pauseOpen` is a flag, not the scene state, for the same reason as
    // `xp.levelUpOpen`: Phaser queues pause/launch, and a doubled keydown must not open it twice.
    this.pauseOpen = false;
    this.input.keyboard.on('keydown-ESC', () => this.openPause());
    if (FLOW.pauseOnBlur) {
      // The one listener on a game-wide emitter: it must go with the session.
      const onBlur = () => this.openPause();
      this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));
    }

    if (DEBUG.enabled) {
      // Tuning aid, not the HUD (see UIScene): survival time, live enemies / cap, HP, kills.
      this.debugText = this.add
        .text(8, DISPLAY.height - 8, '', { fontFamily: 'monospace', fontSize: '12px', color: '#ffffff' })
        .setOrigin(0, 1)
        .setScrollFactor(0)
        .setDepth(100);
      // L: gain exactly the XP for the next level, through the real level-up path.
      this.input.keyboard.on('keydown-L', () => this.markDebugUsed() && this.xp.grantLevel());
      // G: die through the real death path. H: take 10 damage (ignores i-frames). J: full HP.
      this.input.keyboard.on(
        'keydown-G',
        () => this.markDebugUsed() && this.combat.damagePlayer(this.player.hp, { force: true }),
      );
      this.input.keyboard.on('keydown-H', () => this.markDebugUsed() && this.combat.damagePlayer(10, { force: true }));
      this.input.keyboard.on('keydown-J', () => this.markDebugUsed() && this.player.heal());
      // P: drop the next powerup (cycling through all six) in front of the player.
      this.input.keyboard.on('keydown-P', () => this.markDebugUsed() && this.powerups.debugDrop());
      // K: stress test (GH-13): fill the arena to JUICE.debug.stressCount enemies and keep it full,
      // with contact damage off so the run lasts. K again goes back to the wave cap.
      // Same double-handling guard as the M key (GH-9 note): one toggle per DOM event.
      this.input.keyboard.on(
        'keydown-K',
        oncePerKeyEvent(() => this.markDebugUsed() && this.toggleStress()),
      );
    }
  }

  /**
   * Pause Game and open the Pause menu, unless the player is dead, LevelUp is open (or about to
   * open), or Pause already is.
   */
  openPause() {
    if (this.player.dead || this.xp.levelUpOpen || this.pauseOpen) return;
    this.pauseOpen = true;
    this.scene.pause();
    this.scene.launch('Pause');
  }

  /**
   * Dev builds (GH-33): note that a debug tool was used this session, so its score isn't recorded.
   * Returns true so key handlers can chain `this.markDebugUsed() && action()`.
   */
  markDebugUsed() {
    this.combat.debugUsed = true;
    return true;
  }

  /** Dev K key (GH-13): turn the stress test on or off. */
  toggleStress() {
    this.stress = !this.stress;
    this.enemies.director.capOverride = this.stress ? JUICE.debug.stressCount : null;
    this.combat.godMode = this.stress;
  }

  /** Stress test: top the arena up toward the cap, a batch per frame, so the spawn spike stays short. */
  fillStress() {
    const missing = this.enemies.cap - this.enemies.liveCount;
    for (let i = 0; i < Math.min(missing, 40); i++) this.enemies.spawnRing(STRESS_TYPES[i % STRESS_TYPES.length]);
  }

  update(time, delta) {
    // The rotate prompt covers the page in portrait (GH-26). Checked every frame, so nothing that
    // resumes or starts Game behind it can let the run go on.
    if (isPortraitPhone()) {
      this.openPause();
      if (this.pauseOpen) return;
    }
    // A hit-stop (GH-13) freezes everything below, survival time included.
    if (this.juice.tick(delta)) return;
    // Survival time stops at death, so run stats report the time the player died.
    if (!this.player.dead) this.survivalMs += delta;
    this.player.update(time, delta);
    this.enemies.update(delta, this.survivalMs);
    this.xp.update(delta);
    this.powerups.update(delta);
    if (this.stress) this.fillStress();
    const p = this.player;
    const xp = this.xp.progression;
    const w = p.weapon;
    this.debugText?.setText(
      `fps ${this.game.loop.actualFps.toFixed(0)}  fx ${this.juice.particles.getAliveParticleCount()}` +
        `  nums ${this.juice.numbers.showing}${this.stress ? '  STRESS' : ''}\n` +
        `t ${formatTime(this.survivalMs)}  enemies ${this.enemies.liveCount}/${this.enemies.cap}` +
        `  hp ${p.hp}/${p.maxHp}  kills ${this.combat.kills}  lv ${xp.level}  xp ${xp.xpInto}/${xp.xpNeeded}` +
        `\nspd ${p.speed}  dmg ${w.bullet.damage}  rate ${w.fireRate}  n ${w.bullet.count}` +
        `  pierce ${w.bullet.pierce}  pickup ${p.pickupRadius}` +
        `\npw ${this.powerups.debugText()}  pickups ${this.powerups.pickups.liveCount}`,
    );
  }

  /**
   * Muzzle flash: one reused sprite that plays `fx_muzzle` once at the gun tip on every
   * `player-fired` event and hides when the animation ends (GH-12). A new shot restarts it.
   */
  createMuzzleFlash() {
    ensureAnim(this, MUZZLE_ANIM, WEAPON.frameMs.muzzle, { loop: false, sheet: 'fx_muzzle' });
    // fx_muzzle's pivot is its left-center, so the flash extends forward from the tip.
    this.muzzle = this.add.sprite(0, 0, 'fx_muzzle').setOrigin(0, 0.5).setDepth(1.5).setVisible(false);
    this.muzzle.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.muzzle.setVisible(false));
    const onFired = ({ x, y, angle }) => {
      this.muzzle.setPosition(x, y).setRotation(angle).setFlipY(gunsFlipY(angle)).setVisible(true);
      this.muzzle.play(MUZZLE_ANIM);
    };
    this.events.on(PLAYER_FIRED, onFired);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(PLAYER_FIRED, onFired));
  }

  /**
   * Level-up burst (GH-12): one reused sprite that plays `fx_levelup` once, centered on the player
   * and following them, on every `player-leveled`. It runs on game time, so it holds while Game is
   * paused for the LevelUp screen and plays out on resume. A new level-up restarts it.
   */
  createLevelUpBurst() {
    ensureAnim(this, LEVELUP_ANIM, XP.levelUpFrameMs, { loop: false, sheet: 'fx_levelup' });
    // Above the body and guns, below the bomb blast (1.6); the HUD is its own scene on top.
    this.levelUpBurst = this.add.sprite(0, 0, 'fx_levelup').setDepth(1.2).setVisible(false);
    this.levelUpBurst.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.levelUpBurst.setVisible(false));
    const onLeveled = () => {
      this.levelUpBurst.setPosition(this.player.x, this.player.y).setVisible(true).play(LEVELUP_ANIM);
    };
    const follow = () => {
      if (this.levelUpBurst.visible) this.levelUpBurst.setPosition(this.player.x, this.player.y);
    };
    this.events.on(PLAYER_LEVELED, onLeveled);
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, follow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(PLAYER_LEVELED, onLeveled);
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, follow);
    });
  }
}
