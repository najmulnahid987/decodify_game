import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { CompanionWidget } from '@/ui/CompanionWidget';
import { TouchControls } from '@/ui/TouchControls';

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * Listens to EventBus telemetry from GameScene, Player, and SfxManager so
 * HUD rendering remains cleanly decoupled from gameplay physics.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private muteBg!: Phaser.GameObjects.Rectangle;
  private fartLabel!: Phaser.GameObjects.Text;
  private fartFill!: Phaser.GameObjects.Rectangle;
  private hypnoContainer!: Phaser.GameObjects.Container;
  private hypnoText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private companionWidget?: CompanionWidget;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);

    // Top HUD bar backdrop + crisp bottom border
    this.add
      .rectangle(0, 0, GAME.WIDTH, 56, 0x0b1220, 0.68)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 2);
    this.add
      .rectangle(0, 55, GAME.WIDTH, 1, 0x3b4d6b, 0.75)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    // Left cluster: hero portrait icon, lives, coins, score
    this.add
      .image(26, 28, TEX.heroIcon)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(50, 28, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ff8ba5' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .image(126, 28, TEX.coin)
      .setScale(0.85)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(142, 28, '', { fontFamily: GAME.FONT, fontSize: '17px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(196, 28, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    // Center: Level number & name
    const levelLabel = level ? `${level.id} · ${level.name}` : this.levelId;
    this.add
      .text(GAME.WIDTH / 2, 28, levelLabel, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    // Right cluster: Fart attack readiness badge, Mute toggle, Pause button
    this.createFartCooldownWidget(712, 28);
    this.createMuteWidget(846, 28);

    this.add
      .text(GAME.WIDTH - 24, 28, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    // Dedicated Hypnosis status badge (hidden unless hypnotized)
    this.createHypnosisWidget(GAME.WIDTH / 2, 76);

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 74, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    // Dedicated AI Companion speech widget (top-left below HUD bar)
    this.companionWidget?.destroy();
    this.companionWidget = new CompanionWidget(this);

    this.refreshStats();
    this.refreshMute(sfx.isMuted);
    this.refreshCooldown(true, 1);

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('audio:muted', ({ muted }) => this.refreshMute(muted)),
      bus.on('player:hypnosis', ({ active, remainingMs }) =>
        this.refreshHypnosis(active, remainingMs),
      ),
      bus.on('player:attackCooldown', ({ ready, progress }) =>
        this.refreshCooldown(ready, progress),
      ),
      bus.on('companion:speak', (payload) => this.companionWidget?.show(payload)),
      bus.on('toast', ({ text }) => this.showToast(text)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.companionWidget?.destroy();
      this.companionWidget = undefined;
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private createFartCooldownWidget(x: number, y: number): void {
    const bg = this.add
      .rectangle(x, y, 102, 28, 0x162234, 0.9)
      .setStrokeStyle(1, 0x4b6387, 0.8)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    void bg;

    this.fartLabel = this.add
      .text(x, y - 4, '[F] READY', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#9be564',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .rectangle(x - 42, y + 7, 84, 4, 0x0b1220, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.fartFill = this.add
      .rectangle(x - 42, y + 7, 84, 4, 0x9be564, 1)
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
  }

  private createMuteWidget(x: number, y: number): void {
    this.muteBg = this.add
      .rectangle(x, y, 92, 28, 0x162234, 0.9)
      .setStrokeStyle(1, 0x4b6387, 0.8)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => sfx.toggleMute(this.sound));

    this.muteText = this.add
      .text(x, y, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7ef2d0',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 1);
  }

  private createHypnosisWidget(x: number, y: number): void {
    const bg = this.add
      .rectangle(0, 0, 232, 28, 0x2e0854, 0.92)
      .setStrokeStyle(2, 0xe0aaff, 0.9);
    const icon = this.add.sprite(-92, 0, TEX.hypnoRing, 0).setScale(0.65);
    if (this.anims.exists('hypno-ring-pulse')) {
      icon.play('hypno-ring-pulse');
    }
    this.hypnoText = this.add
      .text(10, 0, 'HYPNOTIZED  2.2s', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f3d9ff',
      })
      .setOrigin(0.5);

    this.hypnoContainer = this.add
      .container(x, y, [bg, icon, this.hypnoText])
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshMute(muted: boolean): void {
    if (!this.muteText || !this.muteBg) return;
    this.muteText
      .setText(muted ? 'MUTED [M]' : 'SFX   [M]')
      .setColor(muted ? '#ff8ba5' : '#7ef2d0');
    this.muteBg.setStrokeStyle(1, muted ? 0xff8ba5 : 0x4b6387, 0.85);
  }

  private refreshCooldown(ready: boolean, progress: number): void {
    if (!this.fartFill || !this.fartLabel) return;
    const clamped = Math.max(0, Math.min(1, progress));
    this.fartFill.width = Math.round(84 * clamped);
    if (ready) {
      this.fartFill.setFillStyle(0x9be564, 1);
      this.fartLabel.setText('[F] READY').setColor('#9be564');
    } else {
      this.fartFill.setFillStyle(0xffd166, 0.9);
      this.fartLabel.setText('[F] WAIT').setColor('#ffd166');
    }
  }

  private refreshHypnosis(active: boolean, remainingMs: number): void {
    if (!this.hypnoContainer || !this.hypnoText) return;
    if (!active || remainingMs <= 0) {
      this.hypnoContainer.setVisible(false);
      return;
    }
    const seconds = (remainingMs / 1000).toFixed(1);
    this.hypnoText.setText(`HYPNOTIZED  ${seconds}s`);
    this.hypnoContainer.setVisible(true);
  }

  private showToast(text: string): void {
    if (!text) {
      this.tweens.killTweensOf(this.toast);
      this.toast.setAlpha(0);
      return;
    }
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
