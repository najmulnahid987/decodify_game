import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { AUDIO_KEYS, playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { FartCloud } from '@/entities/projectiles/FartCloud';
import { FART_CONFIG } from '@/entities/projectiles/fartBehavior';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';
import type { GameScene } from '@/scenes/GameScene';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
  attackPrep: 'player-attack-prep',
  attack: 'player-attack',
} as const;

/**
 * The reference character controller.
 *
 * The feel comes from four things working together:
 *   1. acceleration toward a target speed (not instant velocity)
 *   2. a variable-height jump (release early to cut the jump)
 *   3. coyote time (jump shortly after leaving a ledge)
 *   4. a jump buffer (press slightly before landing)
 *
 * All numbers live in src/config/physics.ts and are live-editable with `~`.
 *
 * Want your own hero? Subclass this in src/content/player.ts and override
 * `update()` — see docs/EXTENDING.md.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  private hurtTintUntil = 0;
  private facing = 1;
  private wasOnGround = true;
  private prevVelocityY = 0;

  private nextAttackAt = 0;
  private attackPrepUntil = 0;
  private attackAnimUntil = 0;
  private attackFired = true;
  private lastCooldownEmitReady = true;
  private lastCooldownEmitAt = -1000;

  private hypnotizedUntil = 0;
  private wasHypnotized = false;
  private lastHypnosisEmitAt = -1000;
  private hypnoAura?: Phaser.GameObjects.Sprite;

  private jumpedSinceGround = false;
  private airOriginY = 0;
  private airborneSince = 0;
  private lastFailedJumpAt = -10_000;
  private escapeMoveEmitted = false;

  private static readonly FART_SFX_VARIANTS = [
    AUDIO_KEYS.fart,
    AUDIO_KEYS.fart2,
    AUDIO_KEYS.fart3,
  ] as const;
  private fartVariantIndex = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  isHypnotized(time: number): boolean {
    return !this.dead && time < this.hypnotizedUntil;
  }

  /** Apply or extend temporary Hypnosis status (inverts left/right controls). */
  applyHypnosis(durationMs: number, time: number): void {
    if (this.dead) return;
    const wasActive = this.isHypnotized(time);
    this.hypnotizedUntil = Math.max(this.hypnotizedUntil, time + durationMs);
    bus.emit('player:hypnosis', {
      active: true,
      remainingMs: Math.max(0, this.hypnotizedUntil - time),
    });
    if (!wasActive) {
      this.escapeMoveEmitted = false;
      bus.emit('companion:event', {
        type: 'hypnosis_start',
        durationMs,
        severity: 'critical',
      });
    }
  }

  /** Clear transient status effects, timers, and visual cues. */
  clearStatusEffects(): void {
    const hadHypnosis = this.wasHypnotized || this.hypnotizedUntil > 0;
    this.hypnotizedUntil = 0;
    this.invulnUntil = 0;
    this.hurtTintUntil = 0;
    this.wasHypnotized = false;
    this.attackPrepUntil = 0;
    this.attackAnimUntil = 0;
    this.attackFired = true;
    this.nextAttackAt = 0;
    this.lastCooldownEmitReady = true;
    this.clearTint();
    this.destroyHypnoAura();
    if (hadHypnosis) {
      bus.emit('player:hypnosis', { active: false, remainingMs: 0 });
    }
    bus.emit('player:attackCooldown', { ready: true, progress: 1, remainingMs: 0 });
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;
    const hypnotized = this.isHypnotized(time);

    // Subtle landing dust + meaningful failed-jump detection (edge-triggered, never per-frame)
    if (this.wasOnGround && !onGround) {
      this.airOriginY = this.y;
      this.airborneSince = time;
    } else if (!this.wasOnGround && onGround) {
      if (this.prevVelocityY > 180) {
        this.emitPuff(this.x, this.body.bottom - 2, [0xdbe7ff, 0xc9d6e8], 4, {
          min: -160,
          max: -20,
        });
      }
      if (
        (this.jumpedSinceGround || time - this.airborneSince > 350) &&
        this.y - this.airOriginY > 96 &&
        time - this.lastFailedJumpAt >= 6000
      ) {
        this.lastFailedJumpAt = time;
        bus.emit('companion:event', {
          type: 'failed_jump',
          severity: 'minor',
        });
      }
      this.jumpedSinceGround = false;
    }

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- horizontal movement (inverted while hypnotized) ---------------
    const rawDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const dir = hypnotized ? -rawDir : rawDir;
    const target = dir * TUNING.maxRun;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    // --- fart attack (one-shot F key, works in air and while hypnotized) -
    if (input.consumeAttack() && time >= this.nextAttackAt) {
      this.nextAttackAt = time + FART_CONFIG.COOLDOWN_MS;
      this.attackPrepUntil = time + FART_CONFIG.PREP_MS;
      this.attackAnimUntil = time + FART_CONFIG.PREP_MS + FART_CONFIG.ATTACK_ANIM_MS;
      this.attackFired = false;
      // Funny tiny preparation puff behind/beside player
      this.emitPuff(
        this.x - this.facing * 8,
        this.y + 4,
        [0xd9f99d, 0xbef264],
        3,
        { min: 0, max: 360 },
      );
    }

    if (!this.attackFired && time >= this.attackPrepUntil) {
      this.spawnFartCloud();
      this.attackFired = true;
    }

    if (hypnotized && !this.escapeMoveEmitted && (rawDir !== 0 || input.jumpHeld)) {
      this.escapeMoveEmitted = true;
      bus.emit('companion:event', {
        type: 'hypnosis_escape_move',
        severity: 'minor',
      });
    }

    // --- jump ------------------------------------------------------------
    // A grounded jump wins. If there is no coyote time left, the subclass gets
    // a chance to spend the press on an air jump instead.
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-TUNING.jumpVelocity);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
        this.jumpedSinceGround = true;
        this.airOriginY = this.y;
        this.airborneSince = time;
        playSfx(this.scene, AUDIO_KEYS.jump, { volume: 0.42 });
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
        this.jumpedSinceGround = true;
        this.airOriginY = this.y;
        this.airborneSince = time;
        playSfx(this.scene, AUDIO_KEYS.jump, { volume: 0.42 });
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation -------------------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    if (time < this.hurtTintUntil) {
      this.play(PLAYER_ANIM.hurt, true);
    } else if (time < this.attackPrepUntil && this.scene.anims?.exists(PLAYER_ANIM.attackPrep)) {
      this.play(PLAYER_ANIM.attackPrep, true);
    } else if (time < this.attackAnimUntil && this.scene.anims?.exists(PLAYER_ANIM.attack)) {
      this.play(PLAYER_ANIM.attack, true);
    } else if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (vx > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }

    // --- hypnosis visual cue, expiration sparkle & HUD updates -----------
    this.updateStatusVisuals(time, hypnotized);
    this.emitHudTelemetry(time, hypnotized);

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);

    this.wasOnGround = onGround;
    this.prevVelocityY = this.body.velocity.y;
  }

  private emitHudTelemetry(time: number, hypnotized: boolean): void {
    if (hypnotized) {
      if (time - this.lastHypnosisEmitAt >= 80 || !this.wasHypnotized) {
        this.lastHypnosisEmitAt = time;
        bus.emit('player:hypnosis', {
          active: true,
          remainingMs: Math.max(0, this.hypnotizedUntil - time),
        });
      }
    } else if (this.wasHypnotized || this.hypnotizedUntil > 0) {
      this.hypnotizedUntil = 0;
      bus.emit('player:hypnosis', { active: false, remainingMs: 0 });
    }

    const remainingCooldown = Math.max(0, this.nextAttackAt - time);
    const ready = remainingCooldown <= 0;
    if (!ready) {
      if (time - this.lastCooldownEmitAt >= 60 || this.lastCooldownEmitReady) {
        this.lastCooldownEmitAt = time;
        this.lastCooldownEmitReady = false;
        const progress = Math.max(0, Math.min(1, 1 - remainingCooldown / FART_CONFIG.COOLDOWN_MS));
        bus.emit('player:attackCooldown', {
          ready: false,
          progress,
          remainingMs: remainingCooldown,
        });
      }
    } else if (!this.lastCooldownEmitReady) {
      this.lastCooldownEmitReady = true;
      bus.emit('player:attackCooldown', { ready: true, progress: 1, remainingMs: 0 });
    }
  }

  private spawnFartCloud(): void {
    const dir: 1 | -1 = this.facing < 0 ? -1 : 1;
    const spawnX = this.x + dir * FART_CONFIG.SPAWN_OFFSET_X;
    const spawnY = this.y + FART_CONFIG.SPAWN_OFFSET_Y;
    const gameScene = this.scene as GameScene;

    new FartCloud(gameScene, spawnX, spawnY, dir);
    const fartKey = Player.FART_SFX_VARIANTS[this.fartVariantIndex % Player.FART_SFX_VARIANTS.length];
    this.fartVariantIndex += 1;
    if (!playSfx(this.scene, fartKey, { volume: 0.62 })) {
      playSfx(this.scene, AUDIO_KEYS.fart, { volume: 0.62 });
    }

    this.emitPuff(
      spawnX,
      spawnY,
      [0x9be564, 0xd9f99d, 0xbef264],
      7,
      dir > 0 ? { min: -40, max: 40 } : { min: 140, max: 220 },
    );

    const now = this.scene.time?.now ?? 0;
    if (!this.isHypnotized(now)) {
      bus.emit('companion:event', {
        type: 'fart_attack',
        source: 'player',
        severity: 'minor',
      });
    }
  }

  private emitPuff(
    x: number,
    y: number,
    tint: number[],
    quantity: number,
    angle: { min: number; max: number },
  ): void {
    if (typeof this.scene.add?.particles !== 'function') return;
    const emitter = this.scene.add.particles(x, y, TEX.particle, {
      speed: { min: 30, max: 95 },
      angle,
      lifespan: 280,
      scale: { start: 0.75, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.scene.time?.delayedCall(350, () => emitter.destroy());
  }

  private updateStatusVisuals(time: number, hypnotized: boolean): void {
    if (time < this.hurtTintUntil) {
      this.setTint(0xff8a8a);
    } else if (hypnotized) {
      this.setTint(0xd8a8ff);
    } else if (this.wasHypnotized || this.hurtTintUntil > 0) {
      this.clearTint();
      this.hurtTintUntil = 0;
    }

    if (hypnotized) {
      if (!this.hypnoAura && typeof this.scene.add?.sprite === 'function') {
        this.hypnoAura = this.scene.add
          .sprite(this.x, this.y - 22, TEX.hypnoRing, 0)
          .setDepth(DEPTH.player + 1)
          .setScale(0.55)
          .setAlpha(0.9);
        if (this.scene.anims?.exists('hypno-ring-pulse')) {
          this.hypnoAura.play('hypno-ring-pulse');
        }
      }
      if (this.hypnoAura) {
        this.hypnoAura.setPosition(this.x, this.y - 22 + Math.sin(time / 90) * 2);
        this.hypnoAura.setRotation(time * 0.005);
      }
    } else if (this.wasHypnotized) {
      this.destroyHypnoAura();
      // Subtle recovery sparkle burst when hypnosis wears off
      this.emitPuff(this.x, this.y - 12, [0xe0aaff, 0xffffff], 8, { min: 0, max: 360 });
    }

    this.wasHypnotized = hypnotized;
  }

  private destroyHypnoAura(): void {
    if (!this.hypnoAura) return;
    this.hypnoAura.destroy();
    this.hypnoAura = undefined;
  }

  /** A stomp bounce. Refills the jump so chaining feels good. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  /**
   * Extension hook for extra air jumps.
   *
   * The default does nothing. Override it in a `Player` subclass, apply your
   * own upward velocity, and return `true` when you have handled the press.
   * See docs/CHALLENGES.md, challenge 8.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
    playSfx(this.scene, AUDIO_KEYS.jump, { volume: 0.48, rate: 1.25 });
  }

  /**
   * Take a hit. Returns false when still invulnerable (nothing happened).
   */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    this.hurtTintUntil = time + 150;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);

    this.setTint(0xff8a8a);
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.clearStatusEffects();
    this.dead = true;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }

  override destroy(fromScene?: boolean): void {
    this.destroyHypnoAura();
    super.destroy(fromScene);
  }
}
