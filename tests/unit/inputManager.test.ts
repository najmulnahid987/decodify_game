import { describe, expect, it } from 'vitest';
import { InputManager } from '@/systems/InputManager';

describe('InputManager Fart Attack (KeyF) and touch controls', () => {
  it('triggers consumeAttack() once per KeyF press and ignores auto-repeat', () => {
    const mgr = new InputManager();

    mgr.handleKeyDown('KeyF', false);
    expect(mgr.attackHeld).toBe(true);
    expect(mgr.consumeAttack()).toBe(true);
    // Single-shot consumer must not fire again on the next frame
    expect(mgr.consumeAttack()).toBe(false);

    // Holding F triggers OS repeat events -> must NOT queue another attack
    mgr.handleKeyDown('KeyF', true);
    mgr.handleKeyDown('KeyF', true);
    expect(mgr.consumeAttack()).toBe(false);

    // Releasing and pressing F again queues one fresh attack
    mgr.handleKeyUp('KeyF');
    expect(mgr.attackHeld).toBe(false);
    mgr.handleKeyDown('KeyF', false);
    expect(mgr.consumeAttack()).toBe(true);
  });

  it('clears transient attack queue on clearTransient()', () => {
    const mgr = new InputManager();
    mgr.handleKeyDown('KeyF', false);
    mgr.clearTransient();
    expect(mgr.consumeAttack()).toBe(false);
  });

  it('handles touch attack button as one-shot per press', () => {
    const mgr = new InputManager();
    mgr.setTouch('attack', true);
    mgr.setTouch('attack', true);
    expect(mgr.consumeAttack()).toBe(true);
    expect(mgr.consumeAttack()).toBe(false);

    mgr.setTouch('attack', false);
    mgr.setTouch('attack', true);
    expect(mgr.consumeAttack()).toBe(true);
  });
});
