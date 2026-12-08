import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { CompanionMode, CompanionSpeakPayload } from '@/types';

export const COMPANION_WIDGET_LAYOUT = {
  x: 16,
  y: 66,
  width: 308,
  minHeight: 66,
  paddingY: 10,
  portraitSize: 40,
  textX: 64,
  wrapWidth: 232,
  enterMs: 240,
  portraitTransitionMs: 200,
  exitMs: 210,
  autoHideMs: 3900,
} as const;

export interface CompanionVisualTheme {
  portraitKey: string;
  badgeText: string;
  bgColor: number;
  bgAlpha: number;
  borderColor: number;
  accentColor: number;
  nameColor: string;
  badgeColor: string;
  textColor: string;
}

export const COMPANION_THEMES: Record<CompanionMode, CompanionVisualTheme> = {
  iShowSpeed: {
    portraitKey: TEX.companionSpeed,
    badgeText: 'ROAST',
    bgColor: 0x161424,
    bgAlpha: 0.92,
    borderColor: 0xff4d4f,
    accentColor: 0xffd166,
    nameColor: '#ff7a7a',
    badgeColor: '#ffd166',
    textColor: '#f8fafc',
  },
  'David Goggins': {
    portraitKey: TEX.companionGoggins,
    badgeText: 'DISCIPLINE',
    bgColor: 0x1d1014,
    bgAlpha: 0.95,
    borderColor: 0xf59e0b,
    accentColor: 0xef4444,
    nameColor: '#ffd166',
    badgeColor: '#ff6b6b',
    textColor: '#fff7ed',
  },
};

export function sanitizeWidgetDisplayText(raw: string): string {
  return raw
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * HUD speech widget displaying the active AI Companion portrait, mode name,
 * and sanitized dialogue from `companion:speak` events.
 */
export class CompanionWidget {
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Rectangle;
  readonly accentBar: Phaser.GameObjects.Rectangle;
  readonly portraitFrame: Phaser.GameObjects.Rectangle;
  readonly portrait: Phaser.GameObjects.Image;
  readonly nameText: Phaser.GameObjects.Text;
  readonly badgeText: Phaser.GameObjects.Text;
  readonly dialogueText: Phaser.GameObjects.Text;

  private hideTimer?: Phaser.Time.TimerEvent;
  private isShowing = false;
  private currentMode: CompanionMode = 'iShowSpeed';
  private currentText = '';
  private destroyed = false;

  constructor(private readonly scene: Phaser.Scene) {
    const L = COMPANION_WIDGET_LAYOUT;
    const theme = COMPANION_THEMES.iShowSpeed;

    this.bg = scene.add
      .rectangle(0, 0, L.width, L.minHeight, theme.bgColor, theme.bgAlpha)
      .setOrigin(0, 0)
      .setStrokeStyle(2, theme.borderColor, 0.95);

    this.accentBar = scene.add
      .rectangle(0, 0, 4, L.minHeight, theme.accentColor, 1)
      .setOrigin(0, 0);

    this.portraitFrame = scene.add
      .rectangle(32, 33, L.portraitSize + 4, L.portraitSize + 4, 0x0b1220, 0.9)
      .setOrigin(0.5)
      .setStrokeStyle(1.5, theme.accentColor, 0.9);

    this.portrait = scene.add
      .image(32, 33, theme.portraitKey)
      .setScale(L.portraitSize / 32)
      .setOrigin(0.5);

    this.nameText = scene.add
      .text(L.textX, 10, 'iShowSpeed', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: theme.nameColor,
      })
      .setOrigin(0, 0);

    this.badgeText = scene.add
      .text(L.width - 12, 11, theme.badgeText, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: theme.badgeColor,
      })
      .setOrigin(1, 0);

    this.dialogueText = scene.add
      .text(L.textX, 27, '', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: theme.textColor,
        lineSpacing: 3,
        wordWrap: { width: L.wrapWidth, useAdvancedWrap: true },
      })
      .setOrigin(0, 0);

    this.container = scene.add
      .container(L.x, L.y, [
        this.bg,
        this.accentBar,
        this.portraitFrame,
        this.portrait,
        this.nameText,
        this.badgeText,
        this.dialogueText,
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 5)
      .setAlpha(0)
      .setVisible(false);
  }

  get visible(): boolean {
    return this.isShowing && !this.destroyed;
  }

  get activeMode(): CompanionMode {
    return this.currentMode;
  }

  get activeText(): string {
    return this.currentText;
  }

  show(payload: CompanionSpeakPayload): void {
    if (this.destroyed) return;

    const cleanText = sanitizeWidgetDisplayText(payload.text);
    if (!cleanText) return;

    // Avoid re-animating identical consecutive text in the same mode while visible.
    if (
      this.isShowing &&
      this.currentMode === payload.mode &&
      this.currentText === cleanText
    ) {
      this.resetHideTimer();
      return;
    }

    const modeChanged = this.currentMode !== payload.mode;
    this.currentMode = payload.mode;
    this.currentText = cleanText;

    this.applyTheme(payload.mode);
    this.dialogueText.setText(cleanText);
    this.resizePanelToText();

    const L = COMPANION_WIDGET_LAYOUT;
    this.killMotionTweens();
    this.resetHideTimer();

    if (!this.isShowing) {
      this.isShowing = true;
      this.container.setVisible(true);
      this.container.setPosition(L.x - 16, L.y);
      this.container.setAlpha(0);

      this.scene.tweens.add({
        targets: this.container,
        x: L.x,
        alpha: 1,
        duration: L.enterMs,
        ease: 'Back.easeOut',
      });

      this.animatePortraitPop(payload.mode);
      return;
    }

    // Replacement while already visible: keep single container, animate crisp refresh
    this.container.setVisible(true);
    this.container.setPosition(L.x, L.y);
    this.container.setAlpha(1);
    this.dialogueText.setAlpha(0.35);

    this.scene.tweens.add({
      targets: this.dialogueText,
      alpha: 1,
      duration: 160,
      ease: 'Sine.easeOut',
    });

    if (modeChanged || payload.mode === 'David Goggins' || payload.priority === 'critical') {
      this.animatePortraitPop(payload.mode);
    }
  }

  hide(): void {
    if (this.destroyed || !this.isShowing) return;
    this.isShowing = false;
    this.clearHideTimer();
    this.scene.tweens?.killTweensOf(this.container);

    const L = COMPANION_WIDGET_LAYOUT;
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      x: L.x - 10,
      y: L.y - 4,
      duration: L.exitMs,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        if (this.destroyed || this.isShowing) return;
        this.container.setVisible(false);
        this.container.setPosition(L.x, L.y);
      },
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.isShowing = false;
    this.clearHideTimer();
    this.killMotionTweens();
    this.container.destroy(true);
  }

  private applyTheme(mode: CompanionMode): void {
    const theme = COMPANION_THEMES[mode];
    this.bg.setFillStyle(theme.bgColor, theme.bgAlpha);
    this.bg.setStrokeStyle(2, theme.borderColor, 0.95);
    this.accentBar.setFillStyle(theme.accentColor, 1);
    this.portraitFrame.setStrokeStyle(1.5, theme.accentColor, 0.9);
    this.portrait.setTexture(theme.portraitKey);
    this.nameText.setText(mode).setColor(theme.nameColor);
    this.badgeText.setText(theme.badgeText).setColor(theme.badgeColor);
    this.dialogueText.setColor(theme.textColor);
  }

  private resizePanelToText(): void {
    const L = COMPANION_WIDGET_LAYOUT;
    const textBottom = 27 + (this.dialogueText.height || 18);
    const totalHeight = Math.max(L.minHeight, Math.ceil(textBottom + L.paddingY));
    this.bg.setSize(L.width, totalHeight);
    this.accentBar.setSize(4, totalHeight);

    const centerY = Math.round(totalHeight / 2);
    this.portraitFrame.setPosition(32, centerY);
    this.portrait.setPosition(32, centerY);
  }

  private animatePortraitPop(mode: CompanionMode): void {
    const L = COMPANION_WIDGET_LAYOUT;
    const baseScale = L.portraitSize / 32;
    const peakScale = mode === 'David Goggins' ? baseScale * 1.18 : baseScale * 1.14;
    this.portrait.setScale(baseScale * 0.85);
    this.scene.tweens.add({
      targets: this.portrait,
      scale: peakScale,
      duration: Math.round(L.portraitTransitionMs * 0.55),
      ease: 'Back.easeOut',
      yoyo: true,
      onComplete: () => {
        if (!this.destroyed) this.portrait.setScale(baseScale);
      },
    });
  }

  private resetHideTimer(): void {
    this.clearHideTimer();
    this.hideTimer = this.scene.time.delayedCall(COMPANION_WIDGET_LAYOUT.autoHideMs, () => {
      this.hideTimer = undefined;
      this.hide();
    });
  }

  private clearHideTimer(): void {
    if (this.hideTimer) {
      this.hideTimer.remove(false);
      this.hideTimer = undefined;
    }
  }

  private killMotionTweens(): void {
    this.scene.tweens?.killTweensOf(this.container);
    this.scene.tweens?.killTweensOf(this.portrait);
    this.scene.tweens?.killTweensOf(this.dialogueText);
  }
}
