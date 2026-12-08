import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class MockSprite {
    scene: unknown;
    x: number;
    y: number;
    active = true;
    alpha = 1;
    flipX = false;
    tint: number | null = null;
    scale = 1;
    rotation = 0;
    body = {
      setAllowGravity: vi.fn(),
      setSize: vi.fn(),
      setOffset: vi.fn(),
      setCircle: vi.fn(),
      setMaxVelocity: vi.fn(),
      setVelocity: vi.fn((vx: number, vy: number) => {
        this.body.velocity.x = vx;
        this.body.velocity.y = vy;
      }),
      setVelocityX: vi.fn((vx: number) => {
        this.body.velocity.x = vx;
      }),
      setVelocityY: vi.fn((vy: number) => {
        this.body.velocity.y = vy;
      }),
      setCollideWorldBounds: vi.fn(),
      velocity: { x: 0, y: 0 },
      halfWidth: 12,
      bottom: 400,
      top: 374,
      enable: true,
      blocked: { left: false, right: false, down: true, up: false },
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
    setPosition(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    }
    setRotation(r: number) {
      this.rotation = r;
      return this;
    }
    setScale(s: number) {
      this.scale = s;
      return this;
    }
    setAlpha(a: number) {
      this.alpha = a;
      return this;
    }
    setFlipX(f: boolean) {
      this.flipX = f;
      return this;
    }
    setTint(t: number) {
      this.tint = t;
      return this;
    }
    clearTint() {
      this.tint = null;
      return this;
    }
    play = vi.fn(() => {
      return this;
    });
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

import { PLAYER_SPEC } from '@/content/player';
import { AUDIO_KEYS } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { Dragon } from '@/entities/enemies/Dragon';
import { Hypnotist } from '@/entities/enemies/Hypnotist';
import { Walker } from '@/entities/enemies/Walker';
import { FartCloud } from '@/entities/projectiles/FartCloud';
import { FART_CONFIG, isFartCloudExpired } from '@/entities/projectiles/fartBehavior';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

function createMockScene() {
  const playerAttacks: FartCloud[] = [];
  const enemies: Array<Walker | Dragon | Hypnotist> = [];
  const sprites: Array<{ destroy: ReturnType<typeof vi.fn> }> = [];
  const soundPlay = vi.fn((_key: string, _config?: unknown) => true);

  const scene = {
    sound: {
      mute: false,
      play: soundPlay,
      get: vi.fn(() => null),
    },
    cache: {
      audio: {
        exists: vi.fn(() => true),
      },
    },
    add: {
      existing: vi.fn(),
      sprite: vi.fn(() => {
        const s = {
          setDepth: vi.fn().mockReturnThis(),
          setScale: vi.fn().mockReturnThis(),
          setAlpha: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setRotation: vi.fn().mockReturnThis(),
          play: vi.fn().mockReturnThis(),
          destroy: vi.fn(),
        };
        sprites.push(s);
        return s;
      }),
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
    time: {
      now: 0,
      delayedCall: vi.fn(),
    },
    groups: {
      playerAttacks: {
        add: vi.fn((cloud: FartCloud) => {
          playerAttacks.push(cloud);
        }),
      },
      enemies: {
        add: vi.fn((enemy: Walker | Dragon | Hypnotist) => {
          enemies.push(enemy);
        }),
      },
    },
    level: {
      widthPx: 4096,
      heightPx: 608,
      isSolidAt: vi.fn(() => true),
    },
    player: null as unknown as Player,
  } as unknown as GameScene;

  return { scene, playerAttacks, enemies, sprites, soundPlay };
}

describe('FartCloud projectile & Player Fart Attack', () => {
  beforeEach(() => {
    input.clearTransient();
    input.handleKeyUp('ArrowLeft');
    input.handleKeyUp('ArrowRight');
    input.handleKeyUp('KeyF');
    input.handleKeyUp('Space');
  });

  it('launches a FartCloud in player direction and enforces 850ms cooldown', () => {
    const { scene, playerAttacks } = createMockScene();
    const player = new Player(scene, 200, 300, PLAYER_SPEC);

    // Face left, then press F -> prep then launch facing -1
    input.handleKeyDown('ArrowLeft');
    player.update(100, 16);
    input.handleKeyUp('ArrowLeft');

    input.handleKeyDown('KeyF');
    player.update(200, 16); // Prep frame (80ms window)
    expect(playerAttacks).toHaveLength(0);

    player.update(200 + FART_CONFIG.PREP_MS, 16); // Emission
    expect(playerAttacks).toHaveLength(1);
    expect(playerAttacks[0].direction).toBe(-1);
    expect(playerAttacks[0].body.setAllowGravity).toHaveBeenCalledWith(false);
    expect(playerAttacks[0].body.velocity.x).toBe(-FART_CONFIG.SPEED);

    // Pressing F again before 850ms cooldown expires must NOT fire
    input.handleKeyUp('KeyF');
    input.handleKeyDown('KeyF');
    player.update(600, 16);
    player.update(700, 16);
    expect(playerAttacks).toHaveLength(1);

    // Once cooldown (200 + 850 = 1050) has passed, F works again (facing right)
    input.handleKeyDown('ArrowRight');
    player.update(1050, 16);
    input.handleKeyUp('ArrowRight');

    input.handleKeyUp('KeyF');
    input.handleKeyDown('KeyF');
    player.update(1060, 16);
    player.update(1060 + FART_CONFIG.PREP_MS, 16);
    expect(playerAttacks).toHaveLength(2);
    expect(playerAttacks[1].direction).toBe(1);
  });

  it('allows normal movement, jumping, and attacking while hypnotized, with inverted horizontal controls', () => {
    const { scene, playerAttacks } = createMockScene();
    const player = new Player(scene, 200, 300, PLAYER_SPEC);

    player.applyHypnosis(2200, 1000);
    expect(player.isHypnotized(1000)).toBe(true);
    expect(player.isHypnotized(3199)).toBe(true);
    expect(player.isHypnotized(3200)).toBe(false);

    // Hold RIGHT while hypnotized -> moves LEFT (-direction)
    input.handleKeyDown('ArrowRight');
    player.update(1500, 16);
    expect(player.body.velocity.x).toBeLessThan(0);

    // Jump still works normally while hypnotized
    input.handleKeyDown('Space');
    player.update(1520, 16);
    expect(player.body.velocity.y).toBeLessThan(0);
    input.handleKeyUp('Space');
    input.handleKeyUp('ArrowRight');

    // Fart attack still works while hypnotized
    input.handleKeyDown('KeyF');
    player.update(1540, 16);
    player.update(1540 + FART_CONFIG.PREP_MS, 16);
    expect(playerAttacks).toHaveLength(1);

    // Expiry restores normal right movement and clears tint
    input.handleKeyDown('ArrowRight');
    player.update(3250, 16);
    expect(player.isHypnotized(3250)).toBe(false);
    expect(player.body.velocity.x).toBeGreaterThan(0);
    expect(player.tint).toBeNull();
  });

  it('clears hypnosis and timers cleanly on clearStatusEffects() and kill()', () => {
    const { scene } = createMockScene();
    const player = new Player(scene, 200, 300, PLAYER_SPEC);

    player.applyHypnosis(2200, 1000);
    expect(player.isHypnotized(1200)).toBe(true);
    player.clearStatusEffects();
    expect(player.isHypnotized(1200)).toBe(false);

    player.applyHypnosis(2200, 1500);
    expect(player.isHypnotized(1600)).toBe(true);
    player.kill();
    expect(player.isHypnotized(1600)).toBe(false);
  });

  it('cycles fart SFX variations across launches', () => {
    const { scene, soundPlay } = createMockScene();
    const player = new Player(scene, 200, 300, PLAYER_SPEC);

    const times = [1000, 2000, 3000];
    for (const t of times) {
      (scene.time as { now: number }).now = t;
      input.handleKeyUp('KeyF');
      input.handleKeyDown('KeyF');
      player.update(t, 16);
      player.update(t + FART_CONFIG.PREP_MS, 16);
    }

    const fartCalls = soundPlay.mock.calls.map(([key]) => key);
    expect(fartCalls).toEqual([AUDIO_KEYS.fart, AUDIO_KEYS.fart2, AUDIO_KEYS.fart3]);
  });

  it('expires FartCloud cleanly, keeps Walker & Dragon at 1-hit kill, and limits one damage per cloud on Hypnotist', () => {
    const { scene } = createMockScene();
    const cloud = new FartCloud(scene, 100, 200, 1);

    expect(isFartCloudExpired(100, 550, 143, 144, 243, 4096)).toBe(false);
    expect(isFartCloudExpired(100, 550, 144, 144, 244, 4096)).toBe(true);
    expect(isFartCloudExpired(550, 550, 50, 144, 150, 4096)).toBe(true);

    // Walker & Dragon remain 1-hit FartCloud defeats
    const walker = new Walker(scene, 140, 200);
    const dragon = new Dragon(scene, 160, 200);
    const hypnotist = new Hypnotist(scene, 180, 200);

    expect(cloud.hitEnemy(walker)).toBe(true);
    walker.kill();
    expect(walker.alive).toBe(false);
    expect(cloud.hitEnemy(walker)).toBe(false);

    expect(cloud.hitEnemy(dragon)).toBe(true);
    dragon.kill();
    expect(dragon.alive).toBe(false);
    expect(cloud.hitEnemy(dragon)).toBe(false);

    // One FartCloud can only hit the same Hypnotist once across overlap frames
    expect(cloud.hitEnemy(hypnotist)).toBe(true);
    expect(hypnotist.takeHit(cloud.x, 500, 1)).toBe('damaged');
    expect(hypnotist.hp).toBe(4);
    expect(hypnotist.alive).toBe(true);
    expect(cloud.hitEnemy(hypnotist)).toBe(false);

    // Subsequent distinct FartClouds finish defeating her on hit #5
    for (let i = 2; i <= 5; i++) {
      const nextCloud = new FartCloud(scene, 100, 200, 1);
      expect(nextCloud.hitEnemy(hypnotist)).toBe(true);
      const outcome = hypnotist.takeHit(nextCloud.x, 500 + i * 900, 1);
      expect(outcome).toBe(i === 5 ? 'defeated' : 'damaged');
    }
    expect(hypnotist.alive).toBe(false);

    // Range expiration destroys cloud
    cloud.x = 100 + FART_CONFIG.MAX_RANGE;
    cloud.preUpdate(1000, 16);
    expect(cloud.active).toBe(false);
    expect(cloud.destroy).toHaveBeenCalledTimes(1);
  });

  it('plays attack prep and attack animations while moving/jumping and emits HUD telemetry', () => {
    const { scene } = createMockScene();
    const player = new Player(scene, 200, 300, PLAYER_SPEC);

    const cooldownEvents: Array<{ ready: boolean; progress: number }> = [];
    const hypnosisEvents: Array<{ active: boolean; remainingMs: number }> = [];
    const offCooldown = bus.on('player:attackCooldown', (e) =>
      cooldownEvents.push({ ready: e.ready, progress: e.progress }),
    );
    const offHypnosis = bus.on('player:hypnosis', (e) => hypnosisEvents.push(e));

    // Start moving right and trigger fart attack -> should play prep then attack without locking movement
    input.handleKeyDown('ArrowRight');
    input.handleKeyDown('KeyF');
    player.update(200, 16);
    expect(player.body.velocity.x).toBeGreaterThan(0);
    expect(player.play).toHaveBeenLastCalledWith(PLAYER_ANIM.attackPrep, true);

    player.update(200 + FART_CONFIG.PREP_MS, 16);
    expect(player.play).toHaveBeenLastCalledWith(PLAYER_ANIM.attack, true);

    // Jumping during active attack should still apply upward velocity
    input.handleKeyDown('Space');
    player.update(200 + FART_CONFIG.PREP_MS + 20, 16);
    expect(player.body.velocity.y).toBeLessThan(0);
    input.handleKeyUp('Space');
    input.handleKeyUp('ArrowRight');
    input.handleKeyUp('KeyF');

    // Cooldown telemetry reaches ready: false then ready: true after 850ms
    expect(cooldownEvents.some((e) => e.ready === false)).toBe(true);
    player.update(1100, 16);
    expect(cooldownEvents[cooldownEvents.length - 1]?.ready).toBe(true);

    // Hypnosis telemetry emits active: true then active: false upon expiry
    player.applyHypnosis(500, 1200);
    expect(hypnosisEvents[hypnosisEvents.length - 1]?.active).toBe(true);
    player.update(1750, 16);
    expect(hypnosisEvents[hypnosisEvents.length - 1]).toEqual({ active: false, remainingMs: 0 });

    offCooldown();
    offHypnosis();
  });
});
