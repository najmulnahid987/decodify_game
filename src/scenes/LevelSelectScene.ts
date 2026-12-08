import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { sfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { WORLDS } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import {
  LEVEL_SELECT_GRID,
  computeLevelCardSlot,
  difficultyColor,
  moveSelectionHorizontal,
  moveSelectionVertical,
  resolveDifficulty,
} from '@/ui/levelSelectLayout';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  baseY: number;
  locked: boolean;
  completed: boolean;
}

/**
 * Level select. Shows every registered level in a centered two-column grid,
 * indicates locked/unlocked/completed status, and starts the chosen level.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private gridContainer!: Phaser.GameObjects.Container;
  private scrollY = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.selected = 0;
    this.scrollY = 0;
    sfx.init(this);

    const theme = resolveTheme('meadow');
    createBackground(this, theme, GAME.WIDTH, 'meadow');

    this.add.image(GAME.WIDTH / 2 - 190, 52, TEX.heroIcon).setScale(1.1);

    this.add
      .text(GAME.WIDTH / 2, 52, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 92, 'All levels unlocked — pick any stage to play', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#e6f0ff',
      })
      .setOrigin(0.5);

    const muteLabel = this.add
      .text(GAME.WIDTH - 24, 24, sfx.isMuted ? 'MUTED [M]' : 'SFX [M]', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: sfx.isMuted ? '#ff8ba5' : '#7ef2d0',
        backgroundColor: '#16202ecc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => sfx.toggleMute(this.sound));

    const offMute = bus.on('audio:muted', ({ muted }) => {
      muteLabel
        .setText(muted ? 'MUTED [M]' : 'SFX [M]')
        .setColor(muted ? '#ff8ba5' : '#7ef2d0');
    });
    this.events.once('shutdown', () => offMute());

    this.gridContainer = this.add.container(0, 0);

    // Mask the grid area so extra rows scroll cleanly without overlapping header/footer.
    const maskShape = this.make.graphics({});
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(
      0,
      LEVEL_SELECT_GRID.VIEWPORT_TOP,
      GAME.WIDTH,
      LEVEL_SELECT_GRID.VIEWPORT_BOTTOM - LEVEL_SELECT_GRID.VIEWPORT_TOP,
    );
    this.gridContainer.setMask(maskShape.createGeometryMask());

    let cursorY: number = LEVEL_SELECT_GRID.TOP_Y;
    for (const world of WORLDS) {
      const worldLabel = this.add
        .text(GAME.WIDTH / 2, cursorY - 22, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);
      this.gridContainer.add(worldLabel);

      const count = world.levels.length;
      world.levels.forEach((level, localIndex) => {
        this.createCard(level, localIndex, count, cursorY);
      });

      const rows = Math.max(1, Math.ceil(count / LEVEL_SELECT_GRID.COLS));
      cursorY +=
        rows * LEVEL_SELECT_GRID.CARD_HEIGHT + Math.max(0, rows - 1) * LEVEL_SELECT_GRID.GAP_Y + 48;
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 28,
        '← → ↑ ↓  select        ENTER  play        1-9  quick play        U  unlock all        ESC  back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.moveHorizontal(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.moveHorizontal(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveVertical(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveVertical(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(level: LevelDef, localIndex: number, count: number, worldBaseY: number): void {
    const unlocked = save.isUnlocked(level.id);
    const best = save.bestFor(level.id);
    const completed = Boolean(best);
    const difficulty = resolveDifficulty(level);
    const { CARD_WIDTH: width, CARD_HEIGHT: height } = LEVEL_SELECT_GRID;
    const slot = computeLevelCardSlot(localIndex, count, worldBaseY, GAME.WIDTH);

    const frame = this.add
      .rectangle(0, 0, width, height, unlocked ? 0x16202e : 0x111824, unlocked ? 0.94 : 0.85)
      .setOrigin(0.5);
    frame.setStrokeStyle(2, unlocked ? 0xffffff : 0x6f7f96, unlocked ? 0.22 : 0.16);

    const number = this.add
      .text(-width / 2 + 16, -height / 2 + 12, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0);

    const diffLabel = this.add
      .text(width / 2 - 16, -height / 2 + 12, difficulty.toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: unlocked ? difficultyColor(difficulty) : '#6d7c92',
      })
      .setOrigin(1, 0);

    const name = this.add
      .text(0, -14, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 28 },
      })
      .setOrigin(0.5);

    const statsText = best
      ? `best  ${best.coins} coins  ·  ${best.score} pts`
      : unlocked
        ? 'not played yet'
        : 'complete previous level';
    const stats = this.add
      .text(0, 22, statsText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: unlocked ? '#b9c9dd' : '#6c7a8e',
        align: 'center',
      })
      .setOrigin(0.5);

    const statusLabel = !unlocked ? 'LOCKED' : completed ? '✓ COMPLETED' : 'PLAY';
    const statusColor = !unlocked ? '#c98a8a' : completed ? '#ffd166' : '#7ef2d0';
    const badge = this.add
      .text(0, height / 2 - 18, statusLabel, {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: statusColor,
      })
      .setOrigin(0.5);

    const container = this.add.container(slot.x, slot.y, [
      frame,
      number,
      diffLabel,
      name,
      stats,
      badge,
    ]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });
    this.gridContainer.add(container);

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, baseY: slot.y, locked: !unlocked, completed });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = moveSelectionHorizontal(index, 0, this.cards.length);
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      if (active) {
        card.frame.setStrokeStyle(3, 0xffd166, 0.98);
        card.frame.setFillStyle(card.locked ? 0x1a2232 : 0x223247, 0.96);
      } else {
        card.frame.setStrokeStyle(2, card.locked ? 0x6f7f96 : 0xffffff, card.locked ? 0.16 : 0.22);
        card.frame.setFillStyle(card.locked ? 0x111824 : 0x16202e, card.locked ? 0.85 : 0.94);
      }
    });

    this.ensureCardVisible(this.cards[this.selected]);
  }

  private ensureCardVisible(card: Card | undefined): void {
    if (!card) return;
    const halfH = LEVEL_SELECT_GRID.CARD_HEIGHT / 2;
    const topEdge = card.baseY - halfH + this.scrollY;
    const bottomEdge = card.baseY + halfH + this.scrollY;
    const minTop = LEVEL_SELECT_GRID.VIEWPORT_TOP + 12;
    const maxBottom = LEVEL_SELECT_GRID.VIEWPORT_BOTTOM - 12;

    if (topEdge < minTop) {
      this.scrollY += minTop - topEdge;
    } else if (bottomEdge > maxBottom) {
      this.scrollY -= bottomEdge - maxBottom;
    }
    this.scrollY = Math.min(0, this.scrollY);
    this.gridContainer.y = this.scrollY;
  }

  private moveHorizontal(delta: number): void {
    this.select(moveSelectionHorizontal(this.selected, delta, this.cards.length));
  }

  private moveVertical(deltaRow: number): void {
    this.select(moveSelectionVertical(this.selected, deltaRow, this.cards.length));
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
