import { describe, expect, it } from 'vitest';
import { WORLDS, allLevels, getLevel, nextLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';

describe('World level registration and validation', () => {
  it('registers Levels 1-1, 1-2, 1-3, and 1-4 in order', () => {
    const ids = allLevels().map((l) => l.id);
    expect(ids).toEqual(['1-1', '1-2', '1-3', '1-4']);
    expect(WORLDS[0].levels).toHaveLength(4);
    expect(nextLevel('1-2')?.id).toBe('1-3');
    expect(nextLevel('1-3')?.id).toBe('1-4');
    expect(nextLevel('1-4')).toBeUndefined();
  });

  it('validates Level 1-3 (Skyfire Trail) with zero errors or warnings', () => {
    const level13 = getLevel('1-3');
    expect(level13).toBeDefined();
    const { errors, warnings } = validateLevel(level13, '1-3.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);

    expect(level13?.name).toBe('Skyfire Trail');
    expect(level13?.theme).toBe('dusk');
    expect(level13?.map.length).toBe(19);
    expect(level13?.map[0].length).toBe(112);

    const types = new Set((level13?.objects ?? []).map((o) => o.type));
    expect(types.has('enemy.dragon')).toBe(true);
    expect(types.has('enemy.walker')).toBe(true);
    expect(types.has('platform.moving')).toBe(true);
    expect(types.has('npc.keeper')).toBe(true);
    expect(types.has('goal')).toBe(true);
  });

  it('validates Level 1-4 (Hypnotic Ruins) with zero errors or warnings', () => {
    const level14 = getLevel('1-4');
    expect(level14).toBeDefined();
    const { errors, warnings } = validateLevel(level14, '1-4.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);

    expect(level14?.name).toBe('Hypnotic Ruins');
    expect(level14?.difficulty).toBe('Hard');
    expect(level14?.theme).toBe('cave');
    expect(level14?.map.length).toBe(19);
    expect(level14?.map[0].length).toBe(128);

    const objects = level14?.objects ?? [];
    const types = new Set(objects.map((o) => o.type));
    expect(types.has('enemy.hypnotist')).toBe(true);
    expect(types.has('enemy.dragon')).toBe(true);
    expect(types.has('enemy.walker')).toBe(true);
    expect(types.has('platform.moving')).toBe(true);
    expect(types.has('npc.keeper')).toBe(true);
    expect(types.has('goal')).toBe(true);

    expect(objects.filter((o) => o.type === 'enemy.walker')).toHaveLength(4);
    expect(objects.filter((o) => o.type === 'enemy.hypnotist')).toHaveLength(4);
    expect(objects.filter((o) => o.type === 'enemy.dragon')).toHaveLength(4);
  });
});
