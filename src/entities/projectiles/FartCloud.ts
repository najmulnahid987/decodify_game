import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { Enemy } from '@/entities/Enemy';
import {
  FART_CONFIG,
  computeFartAlpha,
  computeFartScale,
  isFartCloudExpired,
} from '@/entities/projectiles/fartBehavior';
import type { GameScene } from '@/scenes/GameScene';

export interface FartCloudOptions {
  speed?: number;
  maxRangePx?: number;
  lifespanMs?: number;
}

/**
 * Short-range cartoon fart cloud launched by the player with `F`.
 * Travels horizontally in `player.direction`, defeats enemies in 1 hit,
 * and dissipates cleanly after ~4–5 tiles.
 */
export class FartCloud extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly direction: 1 | -1;
  private readonly startX: number;
  private readonly maxRangePx: number;
  private readonly lifespanMs: number;
  private ageMs = 0;
  private expired = false;
  private hitEnemies = new Set<Enemy>();

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    direction: 1 | -1,
    options: FartCloudOptions = {},
  ) {
    super(scene, x, y, TEX.fartCloud, 0);

    this.direction = direction >= 0 ? 1 : -1;
    this.startX = x;
    this.maxRangePx = options.maxRangePx ?? FART_CONFIG.MAX_RANGE;
    this.lifespanMs = options.lifespanMs ?? FART_CONFIG.LIFESPAN_MS;
    const speed = options.speed ?? FART_CONFIG.SPEED;

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.effects);
    this.setScale(0.75);
    this.setFlipX(this.direction < 0);

    // Join the playerAttacks group BEFORE disabling gravity so group defaults
    // do not override body settings.
    scene.groups.playerAttacks.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(FART_CONFIG.BODY_WIDTH, FART_CONFIG.BODY_HEIGHT);
    this.body.setOffset(4, 6);
    this.body.setVelocity(this.direction * speed, 0);

    if (scene.anims.exists('fart-puff')) {
      this.play('fart-puff');
    }
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.expired || !this.active) return;

    this.ageMs += delta;
    this.setScale(computeFartScale(this.ageMs, this.lifespanMs));
    this.setAlpha(computeFartAlpha(this.ageMs, this.lifespanMs));

    const traveledPx = Math.abs(this.x - this.startX);
    const widthPx = (this.scene as GameScene).level?.widthPx ?? 0;
    if (
      isFartCloudExpired(
        this.ageMs,
        this.lifespanMs,
        traveledPx,
        this.maxRangePx,
        this.x,
        widthPx,
      )
    ) {
      this.expire();
    }
  }

  /**
   * Registers an enemy impact once. Guards against multi-frame overlap hits
   * awarding duplicate points or re-killing already defeated enemies.
   */
  hitEnemy(enemy: Enemy): boolean {
    if (this.expired || !this.active || !enemy.alive || this.hitEnemies.has(enemy)) {
      return false;
    }
    this.hitEnemies.add(enemy);
    return true;
  }

  expire(): void {
    if (this.expired || !this.active) return;
    this.expired = true;
    if (this.body) {
      this.body.setVelocity(0, 0);
      this.body.enable = false;
    }
    this.destroy();
  }
}
