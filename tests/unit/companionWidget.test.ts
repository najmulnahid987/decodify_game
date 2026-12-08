import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  return {
    default: {},
  };
});

import { CompanionController } from '@/ai/CompanionController';
import { DEPTH } from '@/config/game';
import { EventBus } from '@/core/EventBus';
import { TEX, createGameTextures } from '@/core/textures';
import type { CompanionSpeakPayload, GameEvents } from '@/types';
import {
  COMPANION_THEMES,
  COMPANION_WIDGET_LAYOUT,
  CompanionWidget,
  sanitizeWidgetDisplayText,
} from '@/ui/CompanionWidget';

function makeMockScene() {
  const createdRects: Array<Record<string, unknown>> = [];
  const createdImages: Array<Record<string, unknown>> = [];
  const createdTexts: Array<Record<string, unknown>> = [];
  const createdContainers: Array<Record<string, unknown>> = [];
  const delayedCalls: Array<{ delay: number; callback: () => void; remove: ReturnType<typeof vi.fn> }> =
    [];
  const tweenCalls: Array<{ targets: unknown; onComplete?: () => void }> = [];
  const killTweensOf = vi.fn();

  const makeRect = (x: number, y: number, w: number, h: number, fill: number, alpha: number) => {
    const rect = {
      x,
      y,
      width: w,
      height: h,
      fillColor: fill,
      fillAlpha: alpha,
      strokeColor: 0,
      strokeWidth: 0,
      setOrigin: vi.fn().mockReturnThis(),
      setStrokeStyle: vi.fn((sw: number, sc: number) => {
        rect.strokeWidth = sw;
        rect.strokeColor = sc;
        return rect;
      }),
      setFillStyle: vi.fn((fc: number, fa = 1) => {
        rect.fillColor = fc;
        rect.fillAlpha = fa;
        return rect;
      }),
      setSize: vi.fn((nw: number, nh: number) => {
        rect.width = nw;
        rect.height = nh;
        return rect;
      }),
      setPosition: vi.fn((nx: number, ny: number) => {
        rect.x = nx;
        rect.y = ny;
        return rect;
      }),
    };
    createdRects.push(rect);
    return rect;
  };

  const makeImage = (x: number, y: number, key: string) => {
    const img = {
      x,
      y,
      textureKey: key,
      scale: 1,
      setScale: vi.fn((s: number) => {
        img.scale = s;
        return img;
      }),
      setOrigin: vi.fn().mockReturnThis(),
      setTexture: vi.fn((k: string) => {
        img.textureKey = k;
        return img;
      }),
      setPosition: vi.fn((nx: number, ny: number) => {
        img.x = nx;
        img.y = ny;
        return img;
      }),
    };
    createdImages.push(img);
    return img;
  };

  const makeText = (x: number, y: number, text: string, style: Record<string, unknown>) => {
    const txt = {
      x,
      y,
      text,
      style,
      color: style.color as string,
      alpha: 1,
      height: 18,
      setOrigin: vi.fn().mockReturnThis(),
      setText: vi.fn((next: string) => {
        txt.text = next;
        // Simulate taller wrapped text height when string exceeds 45 chars
        txt.height = next.length > 45 ? 38 : 18;
        return txt;
      }),
      setColor: vi.fn((c: string) => {
        txt.color = c;
        return txt;
      }),
      setAlpha: vi.fn((a: number) => {
        txt.alpha = a;
        return txt;
      }),
    };
    createdTexts.push(txt);
    return txt;
  };

  const makeContainer = (x: number, y: number, children: unknown[]) => {
    const container = {
      x,
      y,
      list: children,
      scrollFactorX: 1,
      scrollFactorY: 1,
      depth: 0,
      alpha: 1,
      visible: true,
      destroyed: false,
      setScrollFactor: vi.fn((sf: number) => {
        container.scrollFactorX = sf;
        container.scrollFactorY = sf;
        return container;
      }),
      setDepth: vi.fn((d: number) => {
        container.depth = d;
        return container;
      }),
      setAlpha: vi.fn((a: number) => {
        container.alpha = a;
        return container;
      }),
      setVisible: vi.fn((v: boolean) => {
        container.visible = v;
        return container;
      }),
      setPosition: vi.fn((nx: number, ny: number) => {
        container.x = nx;
        container.y = ny;
        return container;
      }),
      destroy: vi.fn(() => {
        container.destroyed = true;
      }),
    };
    createdContainers.push(container);
    return container;
  };

  const scene = {
    add: {
      rectangle: vi.fn(makeRect),
      image: vi.fn(makeImage),
      text: vi.fn(makeText),
      container: vi.fn(makeContainer),
    },
    time: {
      delayedCall: vi.fn((delay: number, callback: () => void) => {
        const timer = {
          delay,
          callback,
          remove: vi.fn(),
        };
        delayedCalls.push(timer);
        return timer;
      }),
    },
    tweens: {
      add: vi.fn((cfg: { targets: unknown; alpha?: number; x?: number; y?: number; onComplete?: () => void }) => {
        tweenCalls.push(cfg);
        if (cfg.targets && typeof cfg.targets === 'object') {
          const t = cfg.targets as Record<string, unknown>;
          if (typeof cfg.alpha === 'number') t.alpha = cfg.alpha;
          if (typeof cfg.x === 'number') t.x = cfg.x;
          if (typeof cfg.y === 'number') t.y = cfg.y;
        }
        cfg.onComplete?.();
      }),
      killTweensOf,
    },
  };

  return {
    scene: scene as unknown as Phaser.Scene,
    createdRects,
    createdImages,
    createdTexts,
    createdContainers,
    delayedCalls,
    tweenCalls,
    killTweensOf,
  };
}

describe('Companion portraits and CompanionWidget HUD UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. registers both procedural companion portrait textures at 32x32', () => {
    expect(TEX.companionSpeed).toBe('companion-speed');
    expect(TEX.companionGoggins).toBe('companion-goggins');

    const created = new Map<string, { width: number; height: number }>();
    const fakeCtx = {
      imageSmoothingEnabled: true,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arcTo: vi.fn(),
      arc: vi.fn(),
      quadraticCurveTo: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
    };

    const mockScene = {
      textures: {
        exists: vi.fn((key: string) => created.has(key)),
        createCanvas: vi.fn((key: string, width: number, height: number) => {
          created.set(key, { width, height });
          return {
            getContext: () => fakeCtx,
            refresh: vi.fn(),
          };
        }),
        get: vi.fn(() => ({ frameTotal: 1, add: vi.fn() })),
      },
    } as unknown as Phaser.Scene;

    createGameTextures(mockScene);

    expect(created.get(TEX.companionSpeed)).toEqual({ width: 32, height: 32 });
    expect(created.get(TEX.companionGoggins)).toEqual({ width: 32, height: 32 });
  });

  it('2. creates CompanionWidget hidden by default with fixed HUD coordinates', () => {
    const { scene, createdContainers } = makeMockScene();
    const widget = new CompanionWidget(scene);

    expect(createdContainers).toHaveLength(1);
    expect(widget.visible).toBe(false);
    expect(createdContainers[0].visible).toBe(false);
    expect(createdContainers[0].scrollFactorX).toBe(0);
    expect(createdContainers[0].depth).toBe(DEPTH.hud + 5);
    expect(createdContainers[0].x).toBe(COMPANION_WIDGET_LAYOUT.x);
    expect(createdContainers[0].y).toBe(COMPANION_WIDGET_LAYOUT.y);

    widget.destroy();
  });

  it('3-6. displays iShowSpeed and David Goggins dialogue with matching portraits and themes', () => {
    const { scene } = makeMockScene();
    const widget = new CompanionWidget(scene);

    widget.show({
      mode: 'iShowSpeed',
      text: 'NAHHH BRO GOT COOKED BY A SPIKE 💀',
      event: 'player_died',
      source: 'fallback',
      priority: 'critical',
      timestamp: 1000,
    });

    expect(widget.visible).toBe(true);
    expect(widget.activeMode).toBe('iShowSpeed');
    expect(widget.nameText.text).toBe('iShowSpeed');
    expect(widget.badgeText.text).toBe('ROAST');
    expect((widget.portrait as unknown as { textureKey: string }).textureKey).toBe(
      TEX.companionSpeed,
    );
    expect((widget.bg as unknown as { strokeColor: number }).strokeColor).toBe(
      COMPANION_THEMES.iShowSpeed.borderColor,
    );
    expect(widget.dialogueText.text).toBe('NAHHH BRO GOT COOKED BY A SPIKE 💀');

    widget.show({
      mode: 'David Goggins',
      text: 'LOCK IN! THE MISSION IS NOT FINISHED!',
      event: 'hypnosis_start',
      source: 'fallback',
      priority: 'critical',
      timestamp: 2000,
    });

    expect(widget.activeMode).toBe('David Goggins');
    expect(widget.nameText.text).toBe('David Goggins');
    expect(widget.badgeText.text).toBe('DISCIPLINE');
    expect((widget.portrait as unknown as { textureKey: string }).textureKey).toBe(
      TEX.companionGoggins,
    );
    expect((widget.bg as unknown as { strokeColor: number }).strokeColor).toBe(
      COMPANION_THEMES['David Goggins'].borderColor,
    );
    expect(widget.dialogueText.text).toBe('LOCK IN! THE MISSION IS NOT FINISHED!');

    widget.destroy();
  });

  it('7 & 13 & 14. connects CompanionController fallback and personality transitions over EventBus and cleans up', () => {
    const { scene } = makeMockScene();
    const testBus = new EventBus<GameEvents>();
    let now = 10_000;

    const controller = new CompanionController({
      bus: testBus,
      getConfigFn: () => ({ baseUrl: '/llm/v1', apiKey: '', model: 'auto' }),
      nowFn: () => now,
      rngFn: () => 0,
    });

    const widget = new CompanionWidget(scene);
    const off = testBus.on('companion:speak', (payload: CompanionSpeakPayload) => {
      widget.show(payload);
    });

    // Normal gameplay -> iShowSpeed fallback
    testBus.emit('companion:event', { type: 'level_start', levelId: '1-4' });
    expect(widget.visible).toBe(true);
    expect(widget.activeMode).toBe('iShowSpeed');
    expect(widget.activeText.length).toBeGreaterThan(0);

    // Hypnotist approach -> transitions UI to David Goggins
    now += 4000;
    testBus.emit('companion:event', { type: 'hypnotist_approach' });
    expect(widget.activeMode).toBe('David Goggins');

    // Level complete -> returns to iShowSpeed and updates UI
    now += 4000;
    testBus.emit('companion:event', { type: 'level_complete', levelId: '1-4' });
    expect(widget.activeMode).toBe('iShowSpeed');

    // Cleanup stops further updates
    off();
    widget.destroy();
    controller.destroy();
    testBus.emit('companion:speak', {
      mode: 'David Goggins',
      text: 'Should not appear after cleanup',
      event: 'hypnosis_start',
      source: 'fallback',
      priority: 'critical',
      timestamp: now,
    });
    expect(widget.visible).toBe(false);
  });

  it('8 & 10. replaces dialogue safely in a single container and avoids re-animating unchanged text', () => {
    const { scene, createdContainers, delayedCalls, tweenCalls } = makeMockScene();
    const widget = new CompanionWidget(scene);

    widget.show({
      mode: 'iShowSpeed',
      text: 'First roast line.',
      event: 'failed_jump',
      source: 'fallback',
      priority: 'low',
      timestamp: 1000,
    });
    expect(createdContainers).toHaveLength(1);
    const initialTweens = tweenCalls.length;

    // Exact same message resets timer without re-triggering entrance/text tweens
    widget.show({
      mode: 'iShowSpeed',
      text: 'First roast line.',
      event: 'failed_jump',
      source: 'fallback',
      priority: 'low',
      timestamp: 1500,
    });
    expect(delayedCalls).toHaveLength(2);
    expect(delayedCalls[0].remove).toHaveBeenCalledTimes(1);
    expect(tweenCalls).toHaveLength(initialTweens);

    // New message replaces dialogue inside the same container
    widget.show({
      mode: 'iShowSpeed',
      text: 'Second roast line!',
      event: 'player_hurt',
      source: 'fallback',
      priority: 'high',
      timestamp: 2000,
    });
    expect(createdContainers).toHaveLength(1);
    expect(widget.activeText).toBe('Second roast line!');
    expect(delayedCalls[1].remove).toHaveBeenCalledTimes(1);

    widget.destroy();
  });

  it('9. auto-hides after the configured delay', () => {
    const { scene, delayedCalls, createdContainers } = makeMockScene();
    const widget = new CompanionWidget(scene);

    widget.show({
      mode: 'iShowSpeed',
      text: 'Auto hide check.',
      event: 'level_start',
      source: 'fallback',
      priority: 'low',
      timestamp: 1000,
    });

    expect(widget.visible).toBe(true);
    expect(delayedCalls[0].delay).toBe(COMPANION_WIDGET_LAYOUT.autoHideMs);

    delayedCalls[0].callback();
    expect(widget.visible).toBe(false);
    expect(createdContainers[0].visible).toBe(false);

    widget.destroy();
  });

  it('11. configures wrapping and resizes panel height for long text while sanitizing HTML', () => {
    const { scene } = makeMockScene();
    const widget = new CompanionWidget(scene);

    expect(
      (widget.dialogueText as unknown as { style: { wordWrap: { width: number } } }).style.wordWrap
        .width,
    ).toBe(COMPANION_WIDGET_LAYOUT.wrapWidth);

    expect(sanitizeWidgetDisplayText('  <b>Hello</b>   world  ')).toBe('bHello/b world');

    widget.show({
      mode: 'iShowSpeed',
      text: 'This is a much longer wrapped reaction line that should expand the panel height cleanly.',
      event: 'game_over',
      source: 'fallback',
      priority: 'critical',
      timestamp: 1000,
    });

    expect(widget.bg.height).toBeGreaterThan(COMPANION_WIDGET_LAYOUT.minHeight);
    expect(widget.accentBar.height).toBe(widget.bg.height);

    widget.destroy();
  });

  it('12. cleans up timers, tweens, and container on destroy and ignores late calls', () => {
    const { scene, delayedCalls, killTweensOf, createdContainers } = makeMockScene();
    const widget = new CompanionWidget(scene);

    widget.show({
      mode: 'David Goggins',
      text: 'LOCK IN!',
      event: 'hypnosis_start',
      source: 'fallback',
      priority: 'critical',
      timestamp: 1000,
    });

    widget.destroy();

    expect(delayedCalls[0].remove).toHaveBeenCalledWith(false);
    expect(killTweensOf).toHaveBeenCalled();
    expect(createdContainers[0].destroy).toHaveBeenCalledWith(true);

    // Late show/hide after destroy are safe no-ops
    widget.show({
      mode: 'iShowSpeed',
      text: 'Ghost line',
      event: 'level_start',
      source: 'fallback',
      priority: 'low',
      timestamp: 2000,
    });
    expect(widget.visible).toBe(false);
  });
});
