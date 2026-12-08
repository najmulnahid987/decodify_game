import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { AUDIO_PATHS, sfx } from '@/core/sfx';
import { createGameTextures } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { input } from '@/systems/InputManager';
import { save } from '@/systems/SaveManager';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    input.rebindWindowListeners();
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Fault-tolerant audio loading: missing files never crash or block startup.
    this.load.on('loaderror', (file: { key?: string }) => {
      if (file?.key) sfx.markFailed(file.key);
    });

    for (const [key, assetPath] of Object.entries(AUDIO_PATHS)) {
      this.load.audio(key, assetPath);
    }
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    sfx.init(this);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    sfx.init(this);
    const theme = resolveTheme('meadow');
    createBackground(this, theme, GAME.WIDTH, 'meadow');

    const centerX = GAME.WIDTH / 2;

    this.add
      .text(centerX, 150, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000055', 12);

    this.add
      .text(centerX, 214, 'a platformer starter kit', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5);

    const hero = this.add.sprite(centerX, 300, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 284,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.add
      .text(centerX, 392, 'Press ENTER or tap to play', {
        fontFamily: GAME.FONT,
        fontSize: '24px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000066', 6);

    this.add
      .text(
        centerX,
        444,
        '← →  move     SPACE  jump     F  fart attack     M  mute     ESC  pause     ~  tuning',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, 'Workshop build 0.1   ·   R resets saved progress', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.once('pointerdown', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
  }

  private play(): void {
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText('Workshop build 0.1   ·   R resets saved progress').setColor('#c9d6e8');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
