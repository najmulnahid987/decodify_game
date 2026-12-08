import { DEPTH, GAME } from '@/config/game';
import { AUDIO_KEYS, playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import {
  DRAGON_CONFIG,
  shouldTriggerFire,
  stepDragonPatrol,
} from '@/entities/enemies/dragonBehavior';
import { DragonFireball } from '@/entities/projectiles/DragonFireball';
import type { GameScene } from '@/scenes/GameScene';

export interface DragonOptions {
  patrolTiles?: number;
  speed?: number;
}

type DragonAiState = 'patrol' | 'prep' | 'shoot';

/**
 * Flying Dragon enemy (`enemy.dragon`).
 *
 * Hovers in elevated aerial lanes with gravity disabled, patrols horizontally,
 * telegraphs fire preparation, and shoots non-homing fireballs toward the player.
 */
export class Dragon extends Enemy {
  private dir: 1 | -1 = -1;
  private aiState: DragonAiState = 'patrol';
  private readonly baseY: number;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly bobPhase: number;
  private prepUntil = 0;
  private shootUntil = 0;
  private nextAttackAt = 0;

  constructor(scene: GameScene, x: number, y: number, options: DragonOptions = {}) {
    super(scene, x, y, TEX.dragon, 0);

    this.flying = true;
    this.stompable = true;
    this.points = DRAGON_CONFIG.POINTS;
    this.speed = options.speed ?? DRAGON_CONFIG.SPEED;

    const patrolSpanPx =
      Math.max(2, options.patrolTiles ?? DRAGON_CONFIG.DEFAULT_PATROL_TILES) * GAME.TILE_SIZE;
    this.minX = x - patrolSpanPx / 2;
    this.maxX = x + patrolSpanPx / 2;
    this.baseY = y;
    this.bobPhase = (x % 180) * 0.03;

    // Join the physics group BEFORE disabling gravity so the group's defaults
    // do not re-enable gravity.
    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(32, 26);
    this.body.setOffset(8, 12);

    if (scene.anims.exists('dragon-fly')) {
      this.play('dragon-fly');
    }
  }

  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.clearTint();
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);

    if (typeof this.scene.add?.particles === 'function') {
      const emitter = this.scene.add.particles(this.x, this.y, TEX.particle, {
        speed: { min: 50, max: 160 },
        angle: { min: 0, max: 360 },
        lifespan: 360,
        scale: { start: 1, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xff9f1c, 0xd93b48, 0xfff3b0],
        emitting: false,
      });
      emitter.setDepth(DEPTH.effects);
      emitter.explode(10);
      this.scene.time?.delayedCall(420, () => emitter.destroy());
    }

    this.scene.tweens.add({
      targets: this,
      angle: 18,
      scaleY: 0.25,
      alpha: 0,
      y: this.y + 14,
      duration: 210,
      onComplete: () => this.destroy(),
    });
  }

  protected tick(time: number, _delta: number): void {
    const gameScene = this.scene as GameScene;
    const player = gameScene.player;

    // Gentle vertical sine-wave hover
    const targetY =
      this.baseY +
      Math.sin(time * DRAGON_CONFIG.BOB_FREQUENCY + this.bobPhase) * DRAGON_CONFIG.BOB_AMPLITUDE;
    this.body.setVelocityY((targetY - this.y) * 8);

    if (this.aiState === 'prep') {
      this.body.setVelocityX(0);
      if (player && !player.dead) {
        this.setFlipX(player.x < this.x);
      }
      if (time >= this.prepUntil) {
        this.fireAtPlayer(gameScene, time);
      }
      return;
    }

    if (this.aiState === 'shoot') {
      this.body.setVelocityX(0);
      if (time >= this.shootUntil) {
        this.aiState = 'patrol';
        if (this.scene.anims.exists('dragon-fly')) {
          this.play('dragon-fly', true);
        }
      }
      return;
    }

    // Patrol state
    this.dir = stepDragonPatrol(
      this.x,
      this.dir,
      this.minX,
      this.maxX,
      this.body.blocked.left,
      this.body.blocked.right,
    );
    this.body.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir < 0);

    if (
      player &&
      !player.dead &&
      shouldTriggerFire(
        this.x,
        this.y,
        player.x,
        player.y,
        DRAGON_CONFIG.DETECTION_RANGE,
        time,
        this.nextAttackAt,
      )
    ) {
      this.beginPrep(time, player.x);
    }
  }

  private beginPrep(time: number, playerX: number): void {
    this.aiState = 'prep';
    this.prepUntil = time + DRAGON_CONFIG.PREP_MS;
    this.body.setVelocityX(0);
    const facing = playerX < this.x ? -1 : 1;
    this.setFlipX(facing < 0);
    this.setTint(0xffd29d);
    if (this.scene.anims.exists('dragon-prep')) {
      this.play('dragon-prep', true);
    }

    playSfx(this.scene, AUDIO_KEYS.dragonPrep, { volume: 0.36 });

    if (typeof this.scene.add?.particles === 'function') {
      const emitter = this.scene.add.particles(this.x + facing * 18, this.y - 2, TEX.particle, {
        speed: { min: 20, max: 65 },
        angle: { min: 0, max: 360 },
        lifespan: 340,
        scale: { start: 0.85, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xff9f1c, 0xfff3b0],
        emitting: false,
      });
      emitter.setDepth(DEPTH.effects);
      emitter.explode(6);
      this.scene.time?.delayedCall(400, () => emitter.destroy());
    }
  }

  private fireAtPlayer(gameScene: GameScene, time: number): void {
    this.clearTint();
    this.aiState = 'shoot';
    this.shootUntil = time + DRAGON_CONFIG.SHOOT_FLASH_MS;
    this.nextAttackAt = time + DRAGON_CONFIG.COOLDOWN_MS;

    if (this.scene.anims.exists('dragon-shoot')) {
      this.play('dragon-shoot', true);
    }

    const player = gameScene.player;
    if (!player || player.dead) return;

    const facing = player.x < this.x ? -1 : 1;
    this.setFlipX(facing < 0);
    const mouthX = this.x + facing * 18;
    const mouthY = this.y - 2;

    new DragonFireball(gameScene, mouthX, mouthY, player.x, player.y);
    playSfx(gameScene, AUDIO_KEYS.fireball, { volume: 0.45 });
  }
}
