import Phaser from 'phaser';
import { bus } from '@/core/EventBus';
import type { StorageLike } from '@/systems/SaveManager';

export const MUTE_STORAGE_KEY = 'decodify.muted.v1';

export const AUDIO_KEYS = {
  jump: 'jump',
  coin: 'coin',
  dragonPrep: 'dragon-prep',
  fireball: 'fireball',
  fireHit: 'fire-hit',
  fart: 'fart',
  fart2: 'fart-2',
  fart3: 'fart-3',
  hypnosis: 'hypnosis',
  hypnotistApproach: 'hypnotist-approach',
  hypnotistHit: 'hypnotist-hit',
  hypnotistDefeat: 'hypnotist-defeat',
  defeat: 'defeat',
  music: 'music',
} as const;

export const AUDIO_PATHS: Record<string, string> = {
  [AUDIO_KEYS.jump]: 'audio/jump.wav',
  [AUDIO_KEYS.coin]: 'audio/coin.wav',
  [AUDIO_KEYS.dragonPrep]: 'audio/dragon-prep.wav',
  [AUDIO_KEYS.fireball]: 'audio/fireball.wav',
  [AUDIO_KEYS.fireHit]: 'audio/fire-hit.wav',
  [AUDIO_KEYS.fart]: 'audio/fart.wav',
  [AUDIO_KEYS.fart2]: 'audio/fart-2.wav',
  [AUDIO_KEYS.fart3]: 'audio/fart-3.wav',
  [AUDIO_KEYS.hypnosis]: 'audio/hypnosis.wav',
  [AUDIO_KEYS.hypnotistApproach]: 'audio/hypnotist-approach.wav',
  [AUDIO_KEYS.hypnotistHit]: 'audio/hypnotist-hit.wav',
  [AUDIO_KEYS.hypnotistDefeat]: 'audio/hypnotist-defeat.wav',
  [AUDIO_KEYS.defeat]: 'audio/defeat.wav',
  [AUDIO_KEYS.music]: 'audio/music.wav',
};

const MIN_RETRIGGER_MS: Record<string, number> = {
  [AUDIO_KEYS.jump]: 70,
  [AUDIO_KEYS.coin]: 50,
  [AUDIO_KEYS.dragonPrep]: 280,
  [AUDIO_KEYS.fireball]: 120,
  [AUDIO_KEYS.fireHit]: 100,
  [AUDIO_KEYS.fart]: 120,
  [AUDIO_KEYS.fart2]: 120,
  [AUDIO_KEYS.fart3]: 120,
  [AUDIO_KEYS.hypnosis]: 300,
  [AUDIO_KEYS.hypnotistApproach]: 2500,
  [AUDIO_KEYS.hypnotistHit]: 140,
  [AUDIO_KEYS.hypnotistDefeat]: 200,
  [AUDIO_KEYS.defeat]: 80,
};

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Lightweight, fault-tolerant Phaser audio wrapper.
 *
 * - Missing audio files never throw or crash gameplay.
 * - Mute preference persists under `decodify.muted.v1`.
 * - Looping music starts only after user interaction.
 * - Duplicate rapid SFX are lightly throttled.
 */
export class SfxManager {
  private muted: boolean;
  private lastPlayedAt = new Map<string, number>();
  private music?: Phaser.Sound.BaseSound;
  private interactionBound = false;
  private muteKeyBound = false;
  private activeGame?: Phaser.Game;
  private failedKeys = new Set<string>();

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.muted = this.readMutePreference();
  }

  private readMutePreference(): boolean {
    if (!this.storage) return false;
    try {
      return this.storage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private writeMutePreference(muted: boolean): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignore storage quota/private-mode errors
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  markFailed(key: string): void {
    this.failedKeys.add(key);
  }

  /** Synchronize Phaser's sound manager and global `M` shortcut once. */
  init(scene: Phaser.Scene): void {
    if (scene?.sound) {
      scene.sound.mute = this.muted;
    }
    this.activeGame = scene?.game;

    if (!this.muteKeyBound && typeof window !== 'undefined') {
      this.muteKeyBound = true;
      window.addEventListener('keydown', this.onGlobalKeyDown);
    }

    this.ensureMusicOnInteraction(scene);
  }

  private onGlobalKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyM' || event.repeat) return;
    this.toggleMute(this.activeGame?.sound);
  };

  setMuted(muted: boolean, soundManager?: Phaser.Sound.BaseSoundManager): void {
    this.muted = muted;
    if (soundManager) {
      soundManager.mute = muted;
    } else if (this.activeGame?.sound) {
      this.activeGame.sound.mute = muted;
    }
    this.writeMutePreference(muted);
    bus.emit('audio:muted', { muted });
  }

  toggleMute(soundManager?: Phaser.Sound.BaseSoundManager): boolean {
    this.setMuted(!this.muted, soundManager);
    return this.muted;
  }

  /** Play a sound effect safely, guarding missing assets and overlap bursts. */
  play(
    scene: Phaser.Scene | undefined,
    key: string,
    config: Phaser.Types.Sound.SoundConfig = {},
  ): boolean {
    if (!scene?.sound || this.failedKeys.has(key)) return false;

    const exists = scene.cache?.audio?.exists?.(key) ?? Boolean(scene.sound.get(key));
    if (!exists) return false;

    const now = typeof scene.time?.now === 'number' ? scene.time.now : Date.now();
    const minGap = MIN_RETRIGGER_MS[key] ?? 0;
    const prev = this.lastPlayedAt.get(key) ?? -Infinity;
    if (minGap > 0 && now >= prev && now - prev < minGap) return false;
    this.lastPlayedAt.set(key, now);

    try {
      scene.sound.play(key, { volume: 0.5, ...config });
      return true;
    } catch {
      return false;
    }
  }

  /** Start background music only after user gesture to honor autoplay policy. */
  ensureMusicOnInteraction(scene: Phaser.Scene): void {
    if (this.music?.isPlaying) return;
    if (this.interactionBound || typeof window === 'undefined') {
      if (this.interactionBound) this.tryStartMusic(scene);
      return;
    }

    this.interactionBound = true;
    const unlock = () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      this.tryStartMusic(scene);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  tryStartMusic(scene: Phaser.Scene): boolean {
    if (!scene?.sound || this.failedKeys.has(AUDIO_KEYS.music)) return false;
    const exists =
      scene.cache?.audio?.exists?.(AUDIO_KEYS.music) ?? Boolean(scene.sound.get(AUDIO_KEYS.music));
    if (!exists) return false;

    try {
      const existing = scene.sound.get(AUDIO_KEYS.music);
      if (existing) {
        this.music = existing;
        if (!existing.isPlaying && !existing.isPaused) {
          existing.play({ loop: true, volume: 0.22 });
        }
        return true;
      }

      this.music = scene.sound.add(AUDIO_KEYS.music, { loop: true, volume: 0.22 });
      this.music.play();
      return true;
    } catch {
      return false;
    }
  }

  pauseMusic(): void {
    try {
      if (this.music?.isPlaying) this.music.pause();
    } catch {
      // Ignore audio state errors
    }
  }

  resumeMusic(): void {
    try {
      if (this.music?.isPaused) this.music.resume();
    } catch {
      // Ignore audio state errors
    }
  }

  /** Stop transient SFX (preserving music across scenes unless requested). */
  stopTransientSfx(scene?: Phaser.Scene): void {
    this.lastPlayedAt.clear();
    if (!scene?.sound) return;
    try {
      const sounds = scene.sound.getAllPlaying();
      for (const s of sounds) {
        if (s !== this.music && s.key !== AUDIO_KEYS.music) {
          s.stop();
        }
      }
    } catch {
      // Ignore audio cleanup errors
    }
  }

  destroy(): void {
    if (typeof window !== 'undefined' && this.muteKeyBound) {
      window.removeEventListener('keydown', this.onGlobalKeyDown);
      this.muteKeyBound = false;
    }
    this.interactionBound = false;
    this.lastPlayedAt.clear();
  }
}

export const sfx = new SfxManager();

export function playSfx(
  scene: Phaser.Scene | undefined,
  key: string,
  config?: Phaser.Types.Sound.SoundConfig,
): boolean {
  return sfx.play(scene, key, config);
}
