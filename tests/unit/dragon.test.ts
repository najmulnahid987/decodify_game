import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class MockSprite {
    scene: unknown;
    x: number;
    y: number;
    active = true;
    body = {
      setAllowGravity: vi.fn(),
      setSize: vi.fn(),
      setOffset: vi.fn(),
      setCircle: vi.fn(),
      setVelocity: vi.fn(),
      setVelocityX: vi.fn(),
      setVelocityY: vi.fn(),
      setCollideWorldBounds: vi.fn(),
      enable: true,
      blocked: { left: false, right: false, down: false, up: false },
      checkCollision: { none: false },
    };

    constructor(scene: unknown, x: number, y: number) {
      this.scene = scene;
      this.x = x;
      this.y = y;
    }

    setDepth() {
      return this;
    }
    setRotation() {
      return this;
    }
    setFlipX() {
      return this;
    }
    setTint() {
      return this;
    }
    clearTint() {
      return this;
    }
    play() {
      return this;
    }
    preUpdate() {}
    destroy = vi.fn(() => {
      this.active = false;
    });
  }

  return {
    default: {
      Physics: {
        Arcade: {
          Sprite: MockSprite,
        },
      },
    },
  };
});

import { Dragon } from '@/entities/enemies/Dragon';
import {
  DRAGON_CONFIG,
  computeAimVelocity,
  isProjectileExpired,
  shouldTriggerFire,
  stepDragonPatrol,
} from '@/entities/enemies/dragonBehavior';
import { DragonFireball } from '@/entities/projectiles/DragonFireball';
import type { GameScene } from '@/scenes/GameScene';

function createMockScene(playerX = 400, playerY = 400) {
  const callOrder: string[] = [];
  const projectiles: DragonFireball[] = [];
  const enemies: Dragon[] = [];

  const scene = {
    add: {
      existing: vi.fn(),
    },
    physics: {
      add: {
        existing: vi.fn(),
      },
    },
    anims: {
      exists: vi.fn(() => true),
    },
    tweens: {
      add: vi.fn((cfg: { onComplete?: () => void }) => {
        cfg.onComplete?.();
      }),
    },
    groups: {
      enemies: {
        add: vi.fn((entity: Dragon) => {
          callOrder.push('groups.enemies.add');
          enemies.push(entity);
        }),
      },
      enemyProjectiles: {
        add: vi.fn((proj: DragonFireball) => {
          callOrder.push('groups.enemyProjectiles.add');
          projectiles.push(proj);
        }),
      },
    },
    level: {
      widthPx: 3584,
      heightPx: 608,
    },
    player: {
      x: playerX,
      y: playerY,
      dead: false,
    },
  } as unknown as GameScene;

  return { scene, callOrder, projectiles, enemies };
}

describe('Dragon patrol and AI helpers', () => {
  it('reverses patrol direction at patrol bounds and walls', () => {
    expect(stepDragonPatrol(100, -1, 100, 276, false, false)).toBe(1);
    expect(stepDragonPatrol(276, 1, 100, 276, false, false)).toBe(-1);
    expect(stepDragonPatrol(180, -1, 100, 276, true, false)).toBe(1);
    expect(stepDragonPatrol(180, 1, 100, 276, false, true)).toBe(-1);
    expect(stepDragonPatrol(180, -1, 100, 276, false, false)).toBe(-1);
  });

  it('enforces detection range and attack cooldown', () => {
    expect(shouldTriggerFire(0, 0, 340, 0, 340, 1000, 0)).toBe(true);
    expect(shouldTriggerFire(0, 0, 341, 0, 340, 1000, 0)).toBe(false);
    expect(shouldTriggerFire(0, 0, 100, 0, 340, 1000, 2400)).toBe(false);
    expect(shouldTriggerFire(0, 0, 100, 0, 340, 2400, 2400)).toBe(true);
  });

  it('computes normalized fireball launch velocity and checks expiry', () => {
    const v = computeAimVelocity(0, 0, 300, 400, 220);
    expect(v.vx).toBeCloseTo(132);
    expect(v.vy).toBeCloseTo(176);

    expect(isProjectileExpired(2399, 2400, 200, 200, 1000, 600)).toBe(false);
    expect(isProjectileExpired(2400, 2400, 200, 200, 1000, 600)).toBe(true);
    expect(isProjectileExpired(100, 2400, -40, 200, 1000, 600)).toBe(true);
    expect(isProjectileExpired(100, 2400, 1040, 200, 1000, 600)).toBe(true);
  });
});

describe('Dragon entity', () => {
  it('joins enemies group BEFORE disabling gravity and enables stomping for 200 pts', () => {
    const { scene, callOrder } = createMockScene();
    const dragon = new Dragon(scene, 500, 250);

    expect(dragon.flying).toBe(true);
    expect(dragon.stompable).toBe(true);
    expect(dragon.points).toBe(200);
    expect(callOrder[0]).toBe('groups.enemies.add');
    expect(dragon.body.setAllowGravity).toHaveBeenCalledWith(false);
  });

  it('telegraphs for 650ms, fires a fireball, and respects 2400ms cooldown', () => {
    const { scene, projectiles } = createMockScene(580, 350);
    const dragon = new Dragon(scene, 500, 250);

    // Detection at t = 1000 -> enters prep
    dragon.preUpdate(1000, 16);
    expect(projectiles).toHaveLength(0);

    // Still preparing at t = 1600 (< 1650)
    dragon.preUpdate(1600, 16);
    expect(projectiles).toHaveLength(0);

    // Fires at t = 1650
    dragon.preUpdate(1650, 16);
    expect(projectiles).toHaveLength(1);

    // Finish shoot flash (1650 + 160 = 1810) and wait inside cooldown (1650 + 2400 = 4050)
    dragon.preUpdate(1850, 16);
    dragon.preUpdate(3900, 16);
    expect(projectiles).toHaveLength(1);

    // Cooldown elapsed at 4050 -> begins second prep, fires at 4700
    dragon.preUpdate(4050, 16);
    dragon.preUpdate(4700, 16);
    expect(projectiles).toHaveLength(2);
  });

  it('defeats cleanly once via kill()', () => {
    const { scene } = createMockScene();
    const dragon = new Dragon(scene, 500, 250);

    dragon.kill();
    dragon.kill();
    expect(dragon.alive).toBe(false);
    expect(dragon.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('DragonFireball entity', () => {
  it('prevents duplicate hits and expires after lifespan', () => {
    const { scene } = createMockScene();
    const fireball = new DragonFireball(scene, 100, 100, 300, 100);

    expect(fireball.body.setAllowGravity).toHaveBeenCalledWith(false);
    expect(fireball.impact()).toBe(true);
    expect(fireball.impact()).toBe(false);
    expect(fireball.destroy).toHaveBeenCalledTimes(1);

    const timed = new DragonFireball(scene, 100, 100, 300, 100);
    timed.preUpdate(1000, DRAGON_CONFIG.FIREBALL_LIFESPAN_MS - 10);
    expect(timed.active).toBe(true);
    timed.preUpdate(1020, 20);
    expect(timed.active).toBe(false);
    expect(timed.destroy).toHaveBeenCalledTimes(1);
  });
});
