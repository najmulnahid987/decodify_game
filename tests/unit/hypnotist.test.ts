import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class MockSprite {
    scene: unknown;
    x: number;
    y: number;
    active = true;
    angle = 0;
    alpha = 1;
    flipX = false;
    tint: number | null = null;
    body = {
      setAllowGravity: vi.fn(),
      setSize: vi.fn(),
      setOffset: vi.fn(),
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
      bottom: 300,
      top: 252,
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
    setScale() {
      return this;
    }
    setAlpha(a: number) {
      this.alpha = a;
      return this;
    }
    setPosition(x: number, y: number) {
      this.x = x;
      this.y = y;
      return this;
    }
    setRotation() {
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
    play = vi.fn(() => this);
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
          Image: MockSprite,
        },
      },
      GameObjects: {
        Container: MockSprite,
      },
    },
  };
});

import '@/content';
import { hasEntity } from '@/core/Registry';
import { AUDIO_KEYS, sfx } from '@/core/sfx';
import { Hypnotist } from '@/entities/enemies/Hypnotist';
import {
  HYPNOTIST_CONFIG,
  canDetectPlayerForHypnosis,
  hasLineOfSight,
  isInApproachZone,
  shouldMaintainHypnosisCast,
  shouldPlayApproachSfx,
} from '@/entities/enemies/hypnotistBehavior';
import type { GameScene } from '@/scenes/GameScene';

function createMockScene(playerX = 400, playerY = 300, solidWallAt?: number) {
  const applyHypnosis = vi.fn();
  const createdSprites: Array<{ destroy: ReturnType<typeof vi.fn> }> = [];
  const createdRects: Array<{
    width: number;
    setFillStyle: ReturnType<typeof vi.fn>;
    setPosition: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }> = [];
  const createdTexts: Array<{ destroy: ReturnType<typeof vi.fn>; y: number }> = [];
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
    time: {
      now: 1000,
      delayedCall: vi.fn((_ms: number, cb: () => void) => cb()),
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
        createdSprites.push(s);
        return s;
      }),
      rectangle: vi.fn((_x: number, _y: number, w: number) => {
        const r = {
          width: w,
          setDepth: vi.fn().mockReturnThis(),
          setPosition: vi.fn().mockReturnThis(),
          setFillStyle: vi.fn().mockReturnThis(),
          destroy: vi.fn(),
        };
        createdRects.push(r);
        return r;
      }),
      text: vi.fn((_x: number, y: number) => {
        const t = {
          y,
          setOrigin: vi.fn().mockReturnThis(),
          setDepth: vi.fn().mockReturnThis(),
          destroy: vi.fn(),
        };
        createdTexts.push(t);
        return t;
      }),
      particles: vi.fn(() => ({
        setDepth: vi.fn().mockReturnThis(),
        explode: vi.fn(),
        destroy: vi.fn(),
      })),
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
        add: vi.fn(),
      },
    },
    level: {
      widthPx: 4096,
      heightPx: 608,
      isSolidAt: vi.fn((px: number, py: number) => {
        if (py > 300) return true; // ground floor
        if (solidWallAt !== undefined && Math.abs(px - solidWallAt) < 16) return true;
        return false;
      }),
    },
    player: {
      x: playerX,
      y: playerY,
      dead: false,
      applyHypnosis,
    },
  } as unknown as GameScene;

  return { scene, applyHypnosis, createdSprites, createdRects, createdTexts, soundPlay };
}

describe('Hypnotist Girl AI, multi-hit combat, approach SFX, and cleanup', () => {
  beforeEach(() => {
    sfx.stopTransientSfx();
  });

  it('registers enemy.hypnotist and uses taller 40x56 proportions with grounded 24x48 hitbox', () => {
    expect(hasEntity('enemy.hypnotist')).toBe(true);
    expect(hasEntity('enemy.dragon')).toBe(true);
    expect(hasEntity('enemy.walker')).toBe(true);

    expect(HYPNOTIST_CONFIG.SPRITE_WIDTH).toBe(40);
    expect(HYPNOTIST_CONFIG.SPRITE_HEIGHT).toBe(56);
    expect(HYPNOTIST_CONFIG.MAX_HP).toBe(5);
    expect(HYPNOTIST_CONFIG.BODY_OFFSET_Y + HYPNOTIST_CONFIG.BODY_HEIGHT).toBe(
      HYPNOTIST_CONFIG.SPRITE_HEIGHT,
    );

    const { scene } = createMockScene(700, 300);
    const hyp = new Hypnotist(scene, 400, 300);

    expect(hyp.y).toBe(300 + HYPNOTIST_CONFIG.SPAWN_Y_OFFSET);
    expect(hyp.body.setSize).toHaveBeenCalledWith(
      HYPNOTIST_CONFIG.BODY_WIDTH,
      HYPNOTIST_CONFIG.BODY_HEIGHT,
    );
    expect(hyp.body.setOffset).toHaveBeenCalledWith(
      HYPNOTIST_CONFIG.BODY_OFFSET_X,
      HYPNOTIST_CONFIG.BODY_OFFSET_Y,
    );
    expect(hyp.maxHp).toBe(5);
    expect(hyp.hp).toBe(5);
    expect(hyp.stompable).toBe(false);
    expect(hyp.flying).toBe(false);
    expect(hyp.points).toBe(250);
  });

  it('checks range, vertical tolerance, cooldown, and tile line-of-sight', () => {
    const clear = () => false;
    const wallAt100 = (px: number) => px >= 96 && px <= 128;

    expect(canDetectPlayerForHypnosis(0, 300, 200, 300, 1000, 0, clear)).toBe(true);
    expect(canDetectPlayerForHypnosis(0, 300, 240, 300, 1000, 0, clear)).toBe(false);
    expect(canDetectPlayerForHypnosis(0, 300, 120, 420, 1000, 0, clear)).toBe(false);
    expect(canDetectPlayerForHypnosis(0, 300, 200, 300, 1000, 0, wallAt100)).toBe(false);
    expect(hasLineOfSight(0, 300, 200, 300, wallAt100)).toBe(false);
    expect(shouldMaintainHypnosisCast(0, 300, 240, 300, clear)).toBe(true);
    expect(isInApproachZone(0, 300, 290, 300, clear)).toBe(true);
    expect(isInApproachZone(0, 300, 290, 300, wallAt100)).toBe(false);
  });

  it('requires 5 FartCloud hits to defeat, plays shock/angry reactions, updates HP bar, and cleans up on defeat', () => {
    const { scene, createdRects, createdTexts, soundPlay } = createMockScene(700, 300);
    const hyp = new Hypnotist(scene, 400, 300, { stationary: true });

    expect(createdRects).toHaveLength(2);

    // Hit 1: survives at 4/5, shocked reaction, plays hypnotist-hit
    expect(hyp.takeHit(350, 1000, 1)).toBe('damaged');
    expect(hyp.hp).toBe(4);
    expect(hyp.alive).toBe(true);
    expect(hyp.play).toHaveBeenCalledWith('hypnotist-shock', true);
    expect(hyp.body.setVelocityX).toHaveBeenCalledWith(HYPNOTIST_CONFIG.HIT_KNOCKBACK_X);
    expect(soundPlay).toHaveBeenCalledWith(AUDIO_KEYS.hypnotistHit, expect.any(Object));
    expect(createdTexts).toHaveLength(1);

    // Hits 2-4: survive with angry reaction animation
    expect(hyp.takeHit(350, 1400, 1)).toBe('damaged');
    expect(hyp.hp).toBe(3);
    expect(hyp.play).toHaveBeenCalledWith('hypnotist-angry', true);

    expect(hyp.takeHit(350, 1800, 1)).toBe('damaged');
    expect(hyp.hp).toBe(2);

    expect(hyp.takeHit(350, 2200, 1)).toBe('damaged');
    expect(hyp.hp).toBe(1);
    expect(hyp.alive).toBe(true);

    // Hit 5: defeated, awards defeat SFX & animation, destroys HP bar cleanly
    expect(hyp.takeHit(350, 2600, 1)).toBe('defeated');
    expect(hyp.hp).toBe(0);
    expect(hyp.alive).toBe(false);
    expect(hyp.play).toHaveBeenCalledWith('hypnotist-defeat', true);
    expect(soundPlay).toHaveBeenCalledWith(AUDIO_KEYS.hypnotistDefeat, expect.any(Object));
    expect(createdRects[0].destroy).toHaveBeenCalled();
    expect(createdRects[1].destroy).toHaveBeenCalled();

    // Extra hits after defeat are ignored
    expect(hyp.takeHit(350, 2800, 1)).toBe('ignored');
  });

  it('plays approach SFX once on fresh approach without spamming and enforces cooldown on re-approach', () => {
    expect(shouldPlayApproachSfx(true, false, 1000, -1)).toBe(true);
    expect(shouldPlayApproachSfx(true, true, 1200, 1000)).toBe(false);
    expect(shouldPlayApproachSfx(true, false, 3000, 1000)).toBe(false);
    expect(
      shouldPlayApproachSfx(true, false, 1000 + HYPNOTIST_CONFIG.APPROACH_SFX_COOLDOWN_MS, 1000),
    ).toBe(true);

    const { scene, soundPlay } = createMockScene(900, 300);
    const hyp = new Hypnotist(scene, 400, 300, { stationary: true });

    // Out of approach range -> no SFX
    hyp.preUpdate(1000, 16);
    expect(soundPlay).not.toHaveBeenCalled();

    // Player walks into approach zone (270px away, outside cast range 235px) -> triggers once + flirt anim
    (scene.time as { now: number }).now = 1200;
    scene.player.x = 670;
    hyp.preUpdate(1200, 16);
    expect(soundPlay).toHaveBeenCalledWith(AUDIO_KEYS.hypnotistApproach, expect.any(Object));
    expect(hyp.play).toHaveBeenCalledWith('hypnotist-flirt', true);

    // Staying nearby does NOT spam approach SFX
    (scene.time as { now: number }).now = 1400;
    hyp.preUpdate(1400, 16);
    (scene.time as { now: number }).now = 2000;
    hyp.preUpdate(2000, 16);
    expect(
      soundPlay.mock.calls.filter(([key]) => key === AUDIO_KEYS.hypnotistApproach),
    ).toHaveLength(1);
  });

  it('telegraphs for 900ms, casts hypnosis, and enforces 3500ms cooldown', () => {
    const { scene, applyHypnosis } = createMockScene(480, 300);
    const hyp = new Hypnotist(scene, 400, 300, { stationary: true });

    // Enters 900ms telegraph at t=1000
    hyp.preUpdate(1000, 16);
    expect(applyHypnosis).not.toHaveBeenCalled();

    // Still telegraphing at t=1850
    hyp.preUpdate(1850, 16);
    expect(applyHypnosis).not.toHaveBeenCalled();

    // Fires at t=1900
    hyp.preUpdate(1000 + HYPNOTIST_CONFIG.TELEGRAPH_MS, 16);
    expect(applyHypnosis).toHaveBeenCalledTimes(1);
    expect(applyHypnosis).toHaveBeenCalledWith(
      HYPNOTIST_CONFIG.HYPNOSIS_DURATION_MS,
      1000 + HYPNOTIST_CONFIG.TELEGRAPH_MS,
    );

    // Cannot re-cast inside 3500ms cooldown (1900 + 3500 = 5400)
    hyp.preUpdate(2200, 16);
    hyp.preUpdate(5300, 16);
    expect(applyHypnosis).toHaveBeenCalledTimes(1);

    // Cooldown complete at 5400 -> telegraph starts, completes at 6300
    hyp.preUpdate(5400, 16);
    hyp.preUpdate(5400 + HYPNOTIST_CONFIG.TELEGRAPH_MS, 16);
    expect(applyHypnosis).toHaveBeenCalledTimes(2);
  });

  it('cancels telegraph immediately if player leaves range or Hypnotist takes a FartCloud hit / is defeated', () => {
    const { scene, applyHypnosis, createdSprites } = createMockScene(480, 300);
    const hyp = new Hypnotist(scene, 400, 300, { stationary: true });

    hyp.preUpdate(1000, 16);
    expect(createdSprites).toHaveLength(1);

    // Player retreats far out of range mid-telegraph
    scene.player.x = 900;
    hyp.preUpdate(1400, 16);
    expect(createdSprites[0].destroy).toHaveBeenCalledTimes(1);
    expect(applyHypnosis).not.toHaveBeenCalled();

    // Player steps back in range, telegraph restarts, then 1 FartCloud hit interrupts cast!
    scene.player.x = 480;
    hyp.preUpdate(1500, 16);
    expect(createdSprites).toHaveLength(2);
    expect(hyp.takeHit(440, 1600, 1)).toBe('damaged');
    expect(createdSprites[1].destroy).toHaveBeenCalledTimes(1);
    expect(hyp.alive).toBe(true);

    // Full defeat also stops any further casts
    hyp.kill();
    expect(hyp.alive).toBe(false);
    hyp.preUpdate(3000, 16);
    expect(applyHypnosis).not.toHaveBeenCalled();
  });
});
