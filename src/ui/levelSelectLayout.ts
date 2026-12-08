import type { LevelDef } from '@/types';

export const LEVEL_SELECT_GRID = {
  COLS: 2,
  CARD_WIDTH: 256,
  CARD_HEIGHT: 132,
  GAP_X: 36,
  GAP_Y: 22,
  TOP_Y: 162,
  VIEWPORT_TOP: 120,
  VIEWPORT_BOTTOM: 492,
} as const;

export interface CardSlot {
  x: number;
  y: number;
  row: number;
  col: number;
}

const DEFAULT_DIFFICULTY: Record<string, 'Easy' | 'Medium' | 'Hard'> = {
  '1-1': 'Easy',
  '1-2': 'Easy',
  '1-3': 'Medium',
  '1-4': 'Hard',
};

export function resolveDifficulty(level: Pick<LevelDef, 'id' | 'difficulty'>): 'Easy' | 'Medium' | 'Hard' {
  return level.difficulty ?? DEFAULT_DIFFICULTY[level.id] ?? 'Easy';
}

export function difficultyColor(difficulty: 'Easy' | 'Medium' | 'Hard'): string {
  switch (difficulty) {
    case 'Easy':
      return '#7ef2d0';
    case 'Medium':
      return '#ffd166';
    case 'Hard':
      return '#ff8a8a';
  }
}

/**
 * Compute centered 2-column grid coordinates for `count` level cards within `canvasWidth`.
 */
export function computeLevelCardSlot(
  index: number,
  count: number,
  worldBaseY: number,
  canvasWidth: number,
): CardSlot {
  const { COLS, CARD_WIDTH, CARD_HEIGHT, GAP_X, GAP_Y } = LEVEL_SELECT_GRID;
  const colsInGrid = Math.min(COLS, Math.max(1, count));
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  const totalWidth = colsInGrid * CARD_WIDTH + (colsInGrid - 1) * GAP_X;
  const startX = canvasWidth / 2 - totalWidth / 2 + CARD_WIDTH / 2;

  return {
    x: startX + col * (CARD_WIDTH + GAP_X),
    y: worldBaseY + CARD_HEIGHT / 2 + row * (CARD_HEIGHT + GAP_Y),
    row,
    col,
  };
}

/** Horizontal navigation across a flat card list (wraps around). */
export function moveSelectionHorizontal(selected: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return (((selected + delta) % count) + count) % count;
}

/** Vertical navigation across a 2-column grid (wraps rows cleanly, clamps partial last row). */
export function moveSelectionVertical(
  selected: number,
  deltaRow: number,
  count: number,
  cols: number = LEVEL_SELECT_GRID.COLS,
): number {
  if (count <= 0) return 0;
  const rowCount = Math.ceil(count / cols);
  if (rowCount <= 1) return selected;

  const curRow = Math.floor(selected / cols);
  const curCol = selected % cols;
  const nextRow = (((curRow + deltaRow) % rowCount) + rowCount) % rowCount;
  return Math.min(nextRow * cols + curCol, count - 1);
}
