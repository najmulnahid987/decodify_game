import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

import { bus } from '@/core/EventBus';
import { AUDIO_KEYS, MUTE_STORAGE_KEY, SfxManager } from '@/core/sfx';
import type { StorageLike } from '@/systems/SaveManager';
import type Phaser from 'phaser';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

function createMockAudioScene(existingKeys: string[], now = 1000) {
  const available = new Set(existingKeys);
  const playCalls: Array<{ key: string; config?: unknown }> = [];
  let mockMusic: {
    key: string;
    isPlaying: boolean;
    isPaused: boolean;
    play: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  } | null = null;

  const sound = {
    mute: false,
    play: vi.fn((key: string, config?: unknown) => {
      playCalls.push({ key, config });
      return true;
    }),
    get: vi.fn((key: string) => (key === AUDIO_KEYS.music ? mockMusic : null)),
    add: vi.fn((key: string) => {
      mockMusic = {
        key,
        isPlaying: false,
        isPaused: false,
        play: vi.fn(() => {
          if (mockMusic) {
            mockMusic.isPlaying = true;
            mockMusic.isPaused = false;
          }
        }),
        pause: vi.fn(() => {
          if (mockMusic) {
            mockMusic.isPlaying = false;
            mockMusic.isPaused = true;
          }
        }),
        resume: vi.fn(() => {
          if (mockMusic) {
            mockMusic.isPlaying = true;
            mockMusic.isPaused = false;
          }
        }),
        stop: vi.fn(),
      };
      return mockMusic;
    }),
    getAllPlaying: vi.fn(() => (mockMusic?.isPlaying ? [mockMusic] : [])),
  };

  const scene = {
    sound,
    cache: {
      audio: {
        exists: vi.fn((key: string) => available.has(key)),
      },
    },
    time: { now },
  };

  return {
    scene: scene as unknown as Phaser.Scene,
    rawTime: scene.time,
    sound,
    playCalls,
    getMusic: () => mockMusic,
  };
}

describe('SfxManager', () => {
  it('persists mute preference under decodify.muted.v1 and restores across instances', () => {
    const storage = memoryStorage();
    const first = new SfxManager(storage);
    expect(first.isMuted).toBe(false);

    const events: boolean[] = [];
    const off = bus.on('audio:muted', ({ muted }) => events.push(muted));

    const mockSound = { mute: false } as unknown as Phaser.Sound.BaseSoundManager;
    expect(first.toggleMute(mockSound)).toBe(true);
    expect(mockSound.mute).toBe(true);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('1');
    expect(events).toEqual([true]);

    const restored = new SfxManager(storage);
    expect(restored.isMuted).toBe(true);

    restored.setMuted(false, mockSound);
    expect(mockSound.mute).toBe(false);
    expect(storage.getItem(MUTE_STORAGE_KEY)).toBe('0');
    expect(events).toEqual([true, false]);

    off();
    first.destroy();
    restored.destroy();
  });

  it('guards missing or failed audio assets without throwing', () => {
    const manager = new SfxManager(null);
    const { scene, playCalls } = createMockAudioScene([AUDIO_KEYS.jump]);

    expect(manager.play(scene, AUDIO_KEYS.coin)).toBe(false);
    expect(playCalls).toHaveLength(0);

    manager.markFailed(AUDIO_KEYS.jump);
    expect(manager.play(scene, AUDIO_KEYS.jump)).toBe(false);
    expect(playCalls).toHaveLength(0);

    expect(manager.tryStartMusic(scene)).toBe(false);
    expect(manager.play(undefined, AUDIO_KEYS.jump)).toBe(false);

    manager.destroy();
  });

  it('throttles rapid retrigger bursts for the same SFX key', () => {
    const manager = new SfxManager(null);
    const { scene, rawTime, playCalls } = createMockAudioScene([AUDIO_KEYS.coin], 500);

    expect(manager.play(scene, AUDIO_KEYS.coin)).toBe(true);
    rawTime.now = 520; // within 50ms retrigger window
    expect(manager.play(scene, AUDIO_KEYS.coin)).toBe(false);
    rawTime.now = 560; // past 50ms retrigger window
    expect(manager.play(scene, AUDIO_KEYS.coin)).toBe(true);

    expect(playCalls).toHaveLength(2);
    manager.destroy();
  });

  it('starts, pauses, and resumes background music safely when available', () => {
    const manager = new SfxManager(null);
    const { scene, getMusic } = createMockAudioScene([AUDIO_KEYS.music]);

    expect(manager.tryStartMusic(scene)).toBe(true);
    expect(getMusic()?.isPlaying).toBe(true);

    manager.pauseMusic();
    expect(getMusic()?.isPaused).toBe(true);

    manager.resumeMusic();
    expect(getMusic()?.isPlaying).toBe(true);

    manager.destroy();
  });

  it('respects mute state and safely handles Phase 5 fart and hypnotist SFX keys', () => {
    const storage = memoryStorage();
    const manager = new SfxManager(storage);
    const phase5Keys = [
      AUDIO_KEYS.fart,
      AUDIO_KEYS.fart2,
      AUDIO_KEYS.fart3,
      AUDIO_KEYS.hypnotistApproach,
      AUDIO_KEYS.hypnotistHit,
      AUDIO_KEYS.hypnotistDefeat,
    ];
    const { scene, sound, playCalls } = createMockAudioScene(phase5Keys, 5000);

    manager.setMuted(true, sound as unknown as Phaser.Sound.BaseSoundManager);
    expect(sound.mute).toBe(true);

    for (const key of phase5Keys) {
      expect(manager.play(scene, key)).toBe(true);
    }
    expect(playCalls).toHaveLength(phase5Keys.length);

    // Rapid approach SFX spam within 2500ms is throttled by MIN_RETRIGGER_MS
    expect(manager.play(scene, AUDIO_KEYS.hypnotistApproach)).toBe(false);

    manager.markFailed(AUDIO_KEYS.fart2);
    expect(manager.play(scene, AUDIO_KEYS.fart2)).toBe(false);

    manager.destroy();
  });
});
