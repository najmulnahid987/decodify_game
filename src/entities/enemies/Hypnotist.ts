import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { AUDIO_KEYS, playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import {
  HYPNOTIST_CONFIG,
  canDetectPlayerForHypnosis,
  isInApproachZone,
  shouldMaintainHypnosisCast,
  shouldPlayApproachSfx,
  stepHypnotistPatrol,
} from '@/entities/enemies/hypnotistBehavior';
import type { GameScene } from '@/scenes/GameScene';

export interface HypnotistOptions {
  patrolTiles?: number;
  stationary?: boolean;
  speed?: number;
  maxHp?: number;
}

export type HypnotistHitOutcome = 'ignored' | 'damaged' | 'defeated';

type HypnotistAiState = 'patrol' | 'prep' | 'cast' | 'hurt';

const HIT_BAR_WIDTH = 34;
const HIT_BAR_HEIGHT = 4;

/**
 * Hypnotist Girl (`enemy.hypnotist`).
 *
 * Tall, glamorous enchantress (40×56) inspired by the custom character design.
 * - Stomp-immune enemy with 5 HP (requires 5 FartCloud hits to defeat).
 * - Plays a playful, flirty cartoon greeting & expression on player approach.
 * - Telegraphs a glowing hypnosis cast (900 ms) that inverts horizontal controls.
 * - Reacts to FartCloud hits with shock/anger animations, knockback, and floating damage/HP cues.
 */
export class Hypnotist extends Enemy {
  readonly maxHp: number;
  hp: number;

  private dir: 1 | -1 = -1;
  private aiState: HypnotistAiState = 'patrol';
  private readonly minX: number;
  private readonly maxX: number;
  private readonly stationary: boolean;
  private prepUntil = 0;
  private castUntil = 0;
  private nextCastAt = 0;
  private hurtUntil = 0;
  private flirtUntil = 0;
  private hitCount = 0;
  private wasInApproach = false;
  private lastApproachSfxAt = -1;
  private telegraphRing?: Phaser.GameObjects.Sprite;
  private hpBarBg?: Phaser.GameObjects.Rectangle;
  private hpBarFill?: Phaser.GameObjects.Rectangle;

  constructor(scene: GameScene, x: number, y: number, options: HypnotistOptions = {}) {
    super(scene, x, y + HYPNOTIST_CONFIG.SPAWN_Y_OFFSET, TEX.hypnotist, 0);

    this.stompable = false;
    this.flying = false;
    this.points = HYPNOTIST_CONFIG.POINTS;
    this.speed = options.speed ?? HYPNOTIST_CONFIG.SPEED;
    this.stationary = options.stationary ?? false;
    this.maxHp = Math.max(1, Math.round(options.maxHp ?? HYPNOTIST_CONFIG.MAX_HP));
    this.hp = this.maxHp;

    const patrolSpanPx =
      Math.max(2, options.patrolTiles ?? HYPNOTIST_CONFIG.DEFAULT_PATROL_TILES) * GAME.TILE_SIZE;
    this.minX = x - patrolSpanPx / 2;
    this.maxX = x + patrolSpanPx / 2;

    scene.groups.enemies.add(this);
    this.body.setSize(HYPNOTIST_CONFIG.BODY_WIDTH, HYPNOTIST_CONFIG.BODY_HEIGHT);
    this.body.setOffset(HYPNOTIST_CONFIG.BODY_OFFSET_X, HYPNOTIST_CONFIG.BODY_OFFSET_Y);

    this.createHealthBar(scene);
    this.playPatrolAnim();
  }

  /**
   * Apply damage from a player FartCloud attack.
   * Returns whether this hit was ignored, damaged her, or defeated her.
   */
  takeHit(fromX: number, time: number, damage = 1): HypnotistHitOutcome {
    if (!this.alive || damage <= 0) return 'ignored';

    this.hp = Math.max(0, this.hp - damage);
    this.hitCount += 1;
    this.cancelTelegraph();
    this.updateHealthBar();

    const away = this.x < fromX ? -1 : 1;

    if (this.hp <= 0) {
      this.spawnComicCallout('KO!', '#ffd166');
      playSfx(this.scene, AUDIO_KEYS.hypnotistDefeat, { volume: 0.62 });
      this.kill();
      bus.emit('companion:event', {
        type: 'hypnotist_defeated',
        hpRemaining: 0,
        maxHp: this.maxHp,
        enemyType: 'hypnotist',
        severity: 'critical',
      });
      return 'defeated';
    }

    // Enter comedic reaction state (shocked on hit 1, furious/dizzy on repeat hits)
    this.aiState = 'hurt';
    this.hurtUntil = time + HYPNOTIST_CONFIG.HIT_STUN_MS;
    this.body.setVelocityX(away * HYPNOTIST_CONFIG.HIT_KNOCKBACK_X);
    this.setFlipX(fromX < this.x);
    this.setTint(this.hitCount === 1 ? 0xd9f99d : 0xffb3c6);

    const animKey = this.hitCount === 1 ? 'hypnotist-shock' : 'hypnotist-angry';
    if (this.scene.anims?.exists(animKey)) {
      this.play(animKey, true);
    }

    playSfx(this.scene, AUDIO_KEYS.hypnotistHit, { volume: 0.58 });

    const quips = ['Ew?!', 'Hey!', 'Gross!', 'Rude!'];
    const quip = quips[Math.min(quips.length - 1, this.hitCount - 1)];
    this.spawnComicCallout(`-${damage} ${quip}`, this.hitCount === 1 ? '#bef264' : '#ff8fa3');
    this.emitReactionPuff([0xbef264, 0xff9bd5, 0xc084fc], 7);
    bus.emit('companion:event', {
      type: 'hypnotist_hit',
      hpRemaining: this.hp,
      maxHp: this.maxHp,
      enemyType: 'hypnotist',
      severity: 'minor',
    });

    return 'damaged';
  }

  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.cancelTelegraph();
    this.destroyHealthBar();
    this.clearTint();
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);

    if (this.scene.anims?.exists('hypnotist-defeat')) {
      this.play('hypnotist-defeat', true);
    } else if (this.scene.anims?.exists('hypnotist-shock')) {
      this.play('hypnotist-shock', true);
    }

    this.emitReactionPuff([0xffd166, 0xff5eb8, 0x9be564, 0x38e8ff], 14);

    this.scene.tweens.add({
      targets: this,
      angle: 360,
      alpha: 0,
      y: this.y - 28,
      duration: 360,
      onComplete: () => this.destroy(),
    });
  }

  override destroy(fromScene?: boolean): void {
    this.cancelTelegraph();
    this.destroyHealthBar();
    super.destroy(fromScene);
  }

  protected tick(time: number, _delta: number): void {
    const gameScene = this.scene as GameScene;
    const player = gameScene.player;
    const isSolidAt = (px: number, py: number): boolean =>
      gameScene.level ? gameScene.level.isSolidAt(px, py) : false;

    this.updateHealthBarPosition();

    // Check player approach zone for playful greeting SFX & flirty expression
    if (player && !player.dead) {
      const inApproach = isInApproachZone(this.x, this.y, player.x, player.y, isSolidAt);
      if (inApproach && !this.wasInApproach) {
        bus.emit('companion:event', {
          type: 'hypnotist_approach',
          hpRemaining: this.hp,
          maxHp: this.maxHp,
          enemyType: 'hypnotist',
          severity: 'major',
        });
      } else if (!inApproach && this.wasInApproach) {
        bus.emit('companion:event', {
          type: 'hypnotist_leave',
          enemyType: 'hypnotist',
        });
      }
      if (shouldPlayApproachSfx(inApproach, this.wasInApproach, time, this.lastApproachSfxAt)) {
        this.lastApproachSfxAt = time;
        this.flirtUntil = time + 650;
        playSfx(gameScene, AUDIO_KEYS.hypnotistApproach, { volume: 0.56 });
      }
      this.wasInApproach = inApproach;
    } else {
      if (this.wasInApproach) {
        bus.emit('companion:event', {
          type: 'hypnotist_leave',
          enemyType: 'hypnotist',
        });
      }
      this.wasInApproach = false;
    }

    if (this.aiState === 'hurt') {
      this.body.setVelocityX(this.body.velocity.x * 0.85);
      // Subtle hit blink
      this.setAlpha(Math.floor(time / 45) % 2 === 0 ? 0.72 : 1);
      if (time >= this.hurtUntil) {
        this.setAlpha(1);
        this.clearTint();
        this.aiState = 'patrol';
        this.playPatrolAnim();
      }
      return;
    }

    if (this.aiState === 'prep') {
      this.body.setVelocityX(0);

      if (
        !player ||
        player.dead ||
        !shouldMaintainHypnosisCast(this.x, this.y, player.x, player.y, isSolidAt)
      ) {
        this.cancelTelegraph();
        this.clearTint();
        this.aiState = 'patrol';
        this.playPatrolAnim();
        return;
      }

      this.setFlipX(player.x < this.x);
      this.updateTelegraphVisual(time);

      if (time >= this.prepUntil) {
        this.activateHypnosis(gameScene, time);
      }
      return;
    }

    if (this.aiState === 'cast') {
      this.body.setVelocityX(0);
      if (time >= this.castUntil) {
        this.aiState = 'patrol';
        this.playPatrolAnim();
      }
      return;
    }

    // Patrol / Guard / Playful Approach state
    if (this.stationary || (player && !player.dead && time < this.flirtUntil)) {
      this.body.setVelocityX(0);
      if (player && !player.dead && this.wasInApproach) {
        this.setFlipX(player.x < this.x);
      }
      this.playPatrolAnim(time);
    } else {
      const hasFloorAhead = gameScene.level
        ? gameScene.level.isSolidAt(
            this.x + this.dir * (this.body.halfWidth + 4),
            this.body.bottom + 4,
          )
        : true;

      this.dir = stepHypnotistPatrol(
        this.x,
        this.dir,
        this.minX,
        this.maxX,
        this.body.blocked.left,
        this.body.blocked.right,
        hasFloorAhead,
      );
      this.body.setVelocityX(this.dir * this.speed);
      this.setFlipX(this.dir < 0);
      this.playPatrolAnim(time);
    }

    if (
      player &&
      !player.dead &&
      canDetectPlayerForHypnosis(
        this.x,
        this.y,
        player.x,
        player.y,
        time,
        this.nextCastAt,
        isSolidAt,
      )
    ) {
      this.beginTelegraph(gameScene, time, player.x);
    }
  }

  private playPatrolAnim(time = 0): void {
    const flirting = (this.stationary && this.wasInApproach) || time < this.flirtUntil;
    const key = flirting
      ? 'hypnotist-flirt'
      : this.stationary
        ? 'hypnotist-idle'
        : 'hypnotist-walk';
    if (this.scene.anims?.exists(key)) {
      this.play(key, true);
    } else if (this.scene.anims?.exists('hypnotist-idle')) {
      this.play('hypnotist-idle', true);
    }
  }

  private createHealthBar(scene: GameScene): void {
    if (typeof scene.add?.rectangle !== 'function') return;
    const barY = this.y - 34;
    this.hpBarBg = scene.add
      .rectangle(this.x, barY, HIT_BAR_WIDTH + 2, HIT_BAR_HEIGHT + 2, 0x160a24, 0.85)
      .setDepth(DEPTH.enemies + 2);
    this.hpBarFill = scene.add
      .rectangle(this.x, barY, HIT_BAR_WIDTH, HIT_BAR_HEIGHT, 0xff5eb8, 1)
      .setDepth(DEPTH.enemies + 3);
    this.updateHealthBar();
  }

  private updateHealthBar(): void {
    if (!this.hpBarBg || !this.hpBarFill) return;
    const ratio = Math.max(0, Math.min(1, this.hp / this.maxHp));
    this.hpBarFill.width = Math.max(0, Math.round(HIT_BAR_WIDTH * ratio));
    const fillColor = ratio > 0.6 ? 0xff5eb8 : ratio > 0.3 ? 0xf59e0b : 0xef4444;
    if (typeof this.hpBarFill.setFillStyle === 'function') {
      this.hpBarFill.setFillStyle(fillColor, 1);
    }
    this.updateHealthBarPosition();
  }

  private updateHealthBarPosition(): void {
    if (!this.hpBarBg || !this.hpBarFill) return;
    const barY = this.y - 34;
    this.hpBarBg.setPosition(this.x, barY);
    const leftEdge = this.x - HIT_BAR_WIDTH / 2;
    this.hpBarFill.setPosition(leftEdge + this.hpBarFill.width / 2, barY);
  }

  private destroyHealthBar(): void {
    this.hpBarBg?.destroy();
    this.hpBarFill?.destroy();
    this.hpBarBg = undefined;
    this.hpBarFill = undefined;
  }

  private spawnComicCallout(label: string, color: string): void {
    if (typeof this.scene.add?.text !== 'function' || typeof this.scene.tweens?.add !== 'function') {
      return;
    }
    const text = this.scene.add
      .text(this.x, this.y - 42, label, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color,
        stroke: '#1b0b2e',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 1);

    this.scene.tweens.add({
      targets: text,
      y: text.y - 20,
      alpha: 0,
      duration: 520,
      onComplete: () => text.destroy(),
    });
  }

  private emitReactionPuff(tint: number[], count: number): void {
    if (typeof this.scene.add?.particles !== 'function') return;
    const emitter = this.scene.add.particles(this.x, this.y - 8, TEX.particle, {
      speed: { min: 45, max: 130 },
      angle: { min: 190, max: 350 },
      lifespan: 360,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(count);
    this.scene.time?.delayedCall(420, () => emitter.destroy());
  }

  private beginTelegraph(gameScene: GameScene, time: number, playerX: number): void {
    this.aiState = 'prep';
    this.prepUntil = time + HYPNOTIST_CONFIG.TELEGRAPH_MS;
    this.body.setVelocityX(0);
    this.setFlipX(playerX < this.x);
    this.setTint(0xe5b8ff);

    if (this.scene.anims?.exists('hypnotist-prep')) {
      this.play('hypnotist-prep', true);
    }

    bus.emit('companion:event', {
      type: 'hypnosis_prep',
      hpRemaining: this.hp,
      maxHp: this.maxHp,
      enemyType: 'hypnotist',
      severity: 'major',
    });

    if (typeof gameScene.add?.sprite === 'function' && !this.telegraphRing) {
      this.telegraphRing = gameScene.add
        .sprite(this.x, this.y - 8, TEX.hypnoRing, 0)
        .setDepth(DEPTH.enemies + 1)
        .setScale(0.75)
        .setAlpha(0.85);
      if (this.scene.anims?.exists('hypno-ring-pulse')) {
        this.telegraphRing.play('hypno-ring-pulse');
      }
    }
  }

  private updateTelegraphVisual(time: number): void {
    if (!this.telegraphRing) return;
    const elapsed = Math.max(0, HYPNOTIST_CONFIG.TELEGRAPH_MS - (this.prepUntil - time));
    const t = Math.min(1, elapsed / HYPNOTIST_CONFIG.TELEGRAPH_MS);
    this.telegraphRing.setPosition(this.x, this.y - 8);
    this.telegraphRing.setScale(0.75 + 0.55 * t);
    this.telegraphRing.setRotation(time * 0.004);
  }

  private cancelTelegraph(): void {
    if (!this.telegraphRing) return;
    this.telegraphRing.destroy();
    this.telegraphRing = undefined;
  }

  private activateHypnosis(gameScene: GameScene, time: number): void {
    this.cancelTelegraph();
    this.clearTint();
    this.aiState = 'cast';
    this.castUntil = time + HYPNOTIST_CONFIG.CAST_FLASH_MS;
    this.nextCastAt = time + HYPNOTIST_CONFIG.COOLDOWN_MS;

    if (this.scene.anims?.exists('hypnotist-cast')) {
      this.play('hypnotist-cast', true);
    }

    const player = gameScene.player;
    if (!player || player.dead) return;

    player.applyHypnosis(HYPNOTIST_CONFIG.HYPNOSIS_DURATION_MS, time);
    playSfx(gameScene, AUDIO_KEYS.hypnosis, { volume: 0.5 });

    if (typeof gameScene.add?.sprite === 'function' && typeof gameScene.tweens?.add === 'function') {
      const wave = gameScene.add
        .sprite(this.x, this.y - 8, TEX.hypnoRing, 1)
        .setDepth(DEPTH.effects)
        .setScale(0.85)
        .setAlpha(0.95);
      gameScene.tweens.add({
        targets: wave,
        x: player.x,
        y: player.y - 6,
        scale: 1.5,
        alpha: 0,
        duration: 240,
        onComplete: () => wave.destroy(),
      });
    }
  }
}
