import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { AUDIO_KEYS, playSfx, sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import { CompanionController } from '@/ai/CompanionController';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { Dragon } from '@/entities/enemies/Dragon';
import { Hypnotist } from '@/entities/enemies/Hypnotist';
import type { DragonFireball } from '@/entities/projectiles/DragonFireball';
import type { FartCloud } from '@/entities/projectiles/FartCloud';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  enemyProjectiles: Phaser.Physics.Arcade.Group;
  playerAttacks: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  private dying = false;
  private loopTime = 0;
  private tuning?: TuningPanel;
  private companion?: CompanionController;
  private spottedDragons = new WeakSet<Enemy>();
  private ambientEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.loopTime = this.game?.loop?.time ?? this.time.now;
    this.platformPrev.clear();
    this.spottedDragons = new WeakSet<Enemy>();
    this.companion?.destroy();
    this.companion = new CompanionController();
    gameState.startLevel(def.id);
    input.clearTransient();
    sfx.init(this);

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(
      this,
      theme,
      (def.map[0]?.length ?? 0) * GAME.TILE_SIZE,
      def.theme ?? 'meadow',
    );
    this.setupAmbientEffects(def);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      enemyProjectiles: this.physics.add.group({ allowGravity: false }),
      playerAttacks: this.physics.add.group({ allowGravity: false }),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });
    this.time.delayedCall(80, () => {
      if (this.finished || this.dying) return;
      bus.emit('companion:event', {
        type: 'level_start',
        levelId: def.id,
        levelName: def.name,
        difficulty: def.difficulty,
        theme: def.theme,
        livesLeft: gameState.lives,
      });
    });

    this.bindKeys();

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.companion?.destroy();
      this.companion = undefined;
      this.player?.clearStatusEffects();
      sfx.stopTransientSfx(this);
      if (this.ambientEmitter?.scene) {
        this.ambientEmitter.destroy();
      }
      this.ambientEmitter = undefined;
      this.safeClearGroup(this.groups?.enemyProjectiles);
      this.safeClearGroup(this.groups?.playerAttacks);
      this.safeClearGroup(this.groups?.enemies);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  private safeClearGroup(group?: Phaser.Physics.Arcade.Group): void {
    // Phaser's scene shutdown may destroy Group.children before custom shutdown listeners run.
    if (group && (group as unknown as { children?: unknown }).children) {
      group.clear(true, true);
    }
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;
    this.loopTime = time;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    this.carryRiders();
    this.checkDragonSpotted();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(
      this.groups.enemies,
      this.level.oneways,
      undefined,
      (enemy) => !(enemy as Enemy).flying,
    );
    this.physics.add.collider(
      this.groups.enemies,
      this.groups.platforms,
      undefined,
      (enemy) => !(enemy as Enemy).flying,
    );
    this.physics.add.collider(
      this.groups.enemies,
      this.groups.enemies,
      undefined,
      (a, b) => !(a as Enemy).flying && !(b as Enemy).flying,
    );

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.enemyProjectiles, (_p, object) => {
      this.handleEnemyProjectile(object as DragonFireball);
    });

    this.physics.add.overlap(this.groups.playerAttacks, this.groups.enemies, (objA, objB) => {
      const isAProjectile = typeof (objA as FartCloud).hitEnemy === 'function';
      const cloud = (isAProjectile ? objA : objB) as FartCloud;
      const enemy = (isAProjectile ? objB : objA) as Enemy;
      this.handlePlayerAttackHit(cloud, enemy);
    });

    this.physics.add.collider(this.groups.enemyProjectiles, this.level.solids, (objA, objB) => {
      const projectile =
        typeof (objA as DragonFireball).impact === 'function'
          ? (objA as DragonFireball)
          : (objB as DragonFireball);
      this.handleProjectileTerrainHit(projectile);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.loopTime);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    playSfx(this, AUDIO_KEYS.coin, { volume: 0.45 });
    this.burst(coin.x, coin.y, 0xffd166, 8);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const topStompAttempt =
      player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (topStompAttempt && enemy.stompable) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      playSfx(this, AUDIO_KEYS.defeat, { volume: 0.55 });
      this.burst(enemy.x, enemy.y, 0x9a6cff, 10);
      this.cameras.main.shake(70, 0.0035);
      bus.emit('companion:event', {
        type: 'attack_ko',
        method: 'stomp',
        enemyType: enemy instanceof Dragon ? 'dragon' : 'walker',
        score: gameState.score,
      });
      return;
    }

    if (topStompAttempt && !enemy.stompable) {
      // Stomp-immune enemies (e.g., Hypnotist) survive and gently repel the player.
      player.bounce(260);
      const away = player.x < enemy.x ? -1 : 1;
      player.body.setVelocityX(away * 135);
      this.burst(enemy.x, enemy.body.top, 0xe0aaff, 6);
      return;
    }

    if (!player.hurt(enemy.x, this.loopTime)) return;
    this.burst(player.x, player.y, 0xff6b6b, 6);
    const stillAlive = gameState.loseLife();
    bus.emit('companion:event', {
      type: 'player_hurt',
      source: enemy instanceof Dragon ? 'dragon' : enemy instanceof Hypnotist ? 'hypnotist' : 'walker',
      severity: stillAlive ? 'minor' : 'major',
      livesLeft: gameState.lives,
    });
    if (!stillAlive) this.gameOver();
  }

  private handlePlayerAttackHit(cloud: FartCloud, enemy: Enemy): void {
    if (!enemy || !enemy.alive || typeof cloud?.hitEnemy !== 'function') return;
    if (!cloud.hitEnemy(enemy)) return;

    const ex = enemy.x;
    const ey = enemy.y;
    const tint = enemy instanceof Hypnotist ? 0xc77dff : 0x9be564;

    if (enemy instanceof Hypnotist) {
      const outcome = enemy.takeHit(cloud.x, this.loopTime, 1);
      if (outcome === 'defeated') {
        gameState.addScore(enemy.points);
        this.burst(ex, ey, tint, 14);
        this.cameras.main.shake(70, 0.003);
      } else if (outcome === 'damaged') {
        this.burst(ex, ey - 8, 0xbef264, 6);
        this.cameras.main.shake(30, 0.0012);
      }
      return;
    }

    enemy.kill();
    gameState.addScore(enemy.points);
    playSfx(this, AUDIO_KEYS.defeat, { volume: 0.55 });
    this.burst(ex, ey, tint, 12);
    this.cameras.main.shake(55, 0.0025);
    bus.emit('companion:event', {
      type: 'attack_ko',
      method: 'fart',
      enemyType: enemy instanceof Dragon ? 'dragon' : 'walker',
      score: gameState.score,
    });
  }

  private handleEnemyProjectile(projectile: DragonFireball): void {
    if (this.finished || this.dying) return;
    const px = projectile.x;
    const py = projectile.y;
    if (!projectile.impact()) return;

    playSfx(this, AUDIO_KEYS.fireHit, { volume: 0.48 });
    this.fireImpactEffect(px, py);
    if (!this.player.hurt(px, this.loopTime)) return;
    this.burst(this.player.x, this.player.y, 0xff6b6b, 6);
    const stillAlive = gameState.loseLife();
    bus.emit('companion:event', {
      type: 'fireball_hit',
      source: 'fireball',
      severity: stillAlive ? 'major' : 'critical',
      livesLeft: gameState.lives,
    });
    if (!stillAlive) this.gameOver();
  }

  private handleProjectileTerrainHit(projectile: DragonFireball): void {
    if (!projectile || typeof projectile.impact !== 'function') return;
    const px = projectile.x;
    const py = projectile.y;
    if (!projectile.impact()) return;
    playSfx(this, AUDIO_KEYS.fireHit, { volume: 0.35 });
    this.fireImpactEffect(px, py);
  }

  private fireImpactEffect(x: number, y: number): void {
    this.burst(x, y, 0xff7b3a, 8);
    const ring = this.add
      .circle(x, y, 6, 0xff9f1c, 0.55)
      .setStrokeStyle(2, 0xfff3b0, 0.9)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: ring,
      scale: 2.3,
      alpha: 0,
      duration: 180,
      onComplete: () => ring.destroy(),
    });
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 7);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    const cause = this.player.y > this.level.heightPx + 80 ? 'fall' : 'spike';
    this.player.kill();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);
    bus.emit('companion:event', {
      type: 'player_died',
      source: cause,
      severity: 'critical',
      livesLeft: gameState.lives,
    });

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.clearStatusEffects();
    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });
    bus.emit('companion:event', {
      type: 'level_complete',
      levelId: this.levelDef.id,
      levelName: this.levelDef.name,
      difficulty: this.levelDef.difficulty,
      coins: gameState.levelCoins,
      score: gameState.score,
      livesLeft: gameState.lives,
      severity: 'critical',
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    if (outcome === 'gameover') {
      bus.emit('companion:event', {
        type: 'game_over',
        levelId: this.levelDef.id,
        levelName: this.levelDef.name,
        coins: gameState.coins,
        score: gameState.score,
        livesLeft: 0,
        severity: 'critical',
      });
    }

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  private checkDragonSpotted(): void {
    if (!this.groups?.enemies || !this.player || this.player.dead) return;
    for (const child of this.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!(enemy instanceof Dragon) || !enemy.alive || this.spottedDragons.has(enemy)) continue;
      if (
        Math.abs(enemy.x - this.player.x) <= 360 &&
        Math.abs(enemy.y - this.player.y) <= 260
      ) {
        this.spottedDragons.add(enemy);
        bus.emit('companion:event', {
          type: 'dragon_spotted',
          levelId: this.levelDef.id,
          enemyType: 'dragon',
          severity: 'major',
        });
        break;
      }
    }
  }

  /* ------------------------------------------------------------ effects */

  private setupAmbientEffects(def: LevelDef): void {
    if (typeof this.add?.particles !== 'function') return;

    if (def.id === '1-3') {
      // Sparse distant skyfire embers for Level 1-3 atmosphere
      this.ambientEmitter = this.add
        .particles(0, 0, TEX.particle, {
          x: { min: 0, max: GAME.WIDTH },
          y: GAME.HEIGHT + 10,
          speedY: { min: -42, max: -22 },
          speedX: { min: -12, max: 12 },
          lifespan: 3600,
          frequency: 260,
          quantity: 1,
          scale: { start: 0.45, end: 0 },
          alpha: { start: 0.4, end: 0 },
          tint: [0xff9f1c, 0xff5900, 0xffd166],
        })
        .setScrollFactor(0)
        .setDepth(DEPTH.clouds + 1);
    } else if (def.theme === 'cave') {
      // Sparse floating purple magic motes for Hypnotic Ruins (1-4)
      this.ambientEmitter = this.add
        .particles(0, 0, TEX.particle, {
          x: { min: 0, max: GAME.WIDTH },
          y: { min: 70, max: GAME.HEIGHT - 30 },
          speedY: { min: -18, max: -6 },
          speedX: { min: -10, max: 10 },
          lifespan: 3400,
          frequency: 250,
          quantity: 1,
          scale: { start: 0.45, end: 0 },
          alpha: { start: 0.35, end: 0 },
          tint: [0xc77dff, 0xe0aaff, 0x9d4edd],
        })
        .setScrollFactor(0)
        .setDepth(DEPTH.clouds + 1);
    }
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
