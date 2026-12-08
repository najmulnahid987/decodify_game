import { describe, expect, it } from 'vitest';
import {
  LEVEL_SELECT_GRID,
  computeLevelCardSlot,
  moveSelectionHorizontal,
  moveSelectionVertical,
  resolveDifficulty,
} from '@/ui/levelSelectLayout';

describe('Level Select grid layout', () => {
  it('fits a 2-column grid cleanly inside the 960x540 canvas', () => {
    const slots = [0, 1, 2, 3].map((i) =>
      computeLevelCardSlot(i, 4, LEVEL_SELECT_GRID.TOP_Y, 960),
    );
    const halfW = LEVEL_SELECT_GRID.CARD_WIDTH / 2;
    const halfH = LEVEL_SELECT_GRID.CARD_HEIGHT / 2;

    for (const slot of slots) {
      expect(slot.x - halfW).toBeGreaterThan(0);
      expect(slot.x + halfW).toBeLessThan(960);
      expect(slot.y - halfH).toBeGreaterThanOrEqual(LEVEL_SELECT_GRID.VIEWPORT_TOP);
      expect(slot.y + halfH).toBeLessThanOrEqual(LEVEL_SELECT_GRID.VIEWPORT_BOTTOM);
    }

    // 36 px horizontal gap and 22 px vertical gap
    expect(slots[1].x - slots[0].x).toBe(LEVEL_SELECT_GRID.CARD_WIDTH + LEVEL_SELECT_GRID.GAP_X);
    expect(slots[2].y - slots[0].y).toBe(LEVEL_SELECT_GRID.CARD_HEIGHT + LEVEL_SELECT_GRID.GAP_Y);
  });

  it('centers a single-column layout when only 1 level exists', () => {
    const slot = computeLevelCardSlot(0, 1, LEVEL_SELECT_GRID.TOP_Y, 960);
    expect(slot.x).toBe(480);
  });
});

describe('Level Select keyboard navigation', () => {
  it('wraps horizontal selection cleanly', () => {
    expect(moveSelectionHorizontal(0, -1, 3)).toBe(2);
    expect(moveSelectionHorizontal(2, 1, 3)).toBe(0);
    expect(moveSelectionHorizontal(1, 1, 3)).toBe(2);
  });

  it('moves vertically across 2 columns and clamps partial last rows', () => {
    // 3 cards: [0, 1] on row 0, [2] on row 1
    expect(moveSelectionVertical(0, 1, 3)).toBe(2);
    expect(moveSelectionVertical(1, 1, 3)).toBe(2);
    expect(moveSelectionVertical(2, -1, 3)).toBe(0);
    expect(moveSelectionVertical(0, -1, 3)).toBe(2);

    // 4 cards: [0, 1] on row 0, [2, 3] on row 1
    expect(moveSelectionVertical(1, 1, 4)).toBe(3);
    expect(moveSelectionVertical(3, -1, 4)).toBe(1);
  });

  it('resolves difficulty labels with safe defaults', () => {
    expect(resolveDifficulty({ id: '1-1' })).toBe('Easy');
    expect(resolveDifficulty({ id: '1-2' })).toBe('Easy');
    expect(resolveDifficulty({ id: '1-3' })).toBe('Medium');
    expect(resolveDifficulty({ id: '1-4' })).toBe('Hard');
    expect(resolveDifficulty({ id: '1-3', difficulty: 'Medium' })).toBe('Medium');
  });
});
