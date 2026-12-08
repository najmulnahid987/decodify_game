import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import {
  DRAGON_CONFIG,
  computeAimVelocity,
  isProjectileExpired,
} from '@/entities/enemies/dragonBehavior';
import type { GameScene } from '@/scenes/GameScene';

export interface DragonFireballOptions {
  speed?: number;
  lifespanMs?: number;
}

/**
 * Non-homing fireball launched by the flying Dragon toward the player's
 * position at launch time.
 */
export class DragonFireball extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  hit = false;
  private ageMs = 0;
  private readonly lifespanMs: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    targetX: number,
    targetY: number,
    options: DragonFireballOptions = {},
  ) {
    super(scene, x, y, TEX.fireball, 0);
    this.lifespanMs = options.lifespanMs ?? DRAGON_CONFIG.FIREBALL_LIFESPAN_MS;
    const speed = options.speed ?? DRAGON_CONFIG.FIREBALL_SPEED;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies + 2);

    // Join the projectile group before configuring gravity/velocity so group defaults
    // do not override body properties.
    scene.groups.enemyProjectiles.add(this);
    this.body.setAllowGravity(false);
    this.body.setCircle(6, 2, 2);

    const { vx, vy } = computeAimVelocity(x, y, targetX, targetY, speed);
    this.body.setVelocity(vx, vy);
    this.setRotation(Math.atan2(vy, vx));

    if (scene.anims.exists('fireball-spin')) {
      this.play('fireball-spin');
    }
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.hit || !this.active) return;

    this.ageMs += delta;
    const gameScene = this.scene as GameScene;
    const widthPx = gameScene.level?.widthPx ?? 0;
    const heightPx = gameScene.level?.heightPx ?? 0;

    if (isProjectileExpired(this.ageMs, this.lifespanMs, this.x, this.y, widthPx, heightPx)) {
      this.expire();
    }
  }

  /** Called once on player or terrain collision. Returns false if already resolved. */
  impact(): boolean {
    if (this.hit || !this.active) return false;
    this.hit = true;
    if (this.body) {
      this.body.setVelocity(0, 0);
      this.body.enable = false;
    }
    this.destroy();
    return true;
  }

  private expire(): void {
    if (this.hit || !this.active) return;
    this.hit = true;
    if (this.body) this.body.enable = false;
    this.destroy();
  }
}
