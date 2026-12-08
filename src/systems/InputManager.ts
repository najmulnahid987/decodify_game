/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind the same intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`, `input.consumeAttack()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const ATTACK_KEYS = ['KeyF'];

const CAPTURED = new Set([...LEFT_KEYS, ...RIGHT_KEYS, ...DOWN_KEYS, ...JUMP_KEYS, ...ATTACK_KEYS]);

export type TouchAction = 'left' | 'right' | 'jump' | 'attack';

export class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private attackQueued = false;
  private touch = { left: false, right: false, jump: false, attack: false };

  constructor() {
    this.bindWindowListeners();
  }

  private bindWindowListeners(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /**
   * Re-attach listeners after Phaser's KeyboardManager boots so Phaser sees
   * menu keys (`Arrow*`, `Space`) before `preventDefault()` marks them handled.
   */
  rebindWindowListeners(): void {
    this.destroy();
    this.bindWindowListeners();
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      this.handleKeyDown(event.code, event.repeat);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      this.handleKeyUp(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left = this.touch.right = this.touch.jump = this.touch.attack = false;
    this.clearTransient();
  };

  /** Process a key press by KeyboardEvent.code (ignores OS auto-repeat). */
  handleKeyDown(code: string, repeat = false): void {
    if (!CAPTURED.has(code) || repeat) return;
    this.held.add(code);
    if (JUMP_KEYS.includes(code)) this.jumpQueued = true;
    if (ATTACK_KEYS.includes(code)) this.attackQueued = true;
  }

  /** Process a key release by KeyboardEvent.code. */
  handleKeyUp(code: string): void {
    if (!CAPTURED.has(code)) return;
    this.held.delete(code);
  }

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /** True while an attack key is held. */
  get attackHeld(): boolean {
    return this.touch.attack || ATTACK_KEYS.some((k) => this.held.has(k));
  }

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /**
   * Returns true exactly once per attack press (`F` or touch attack button).
   */
  consumeAttack(): boolean {
    if (!this.attackQueued) return false;
    this.attackQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: TouchAction, down: boolean): void {
    const wasDown = this.touch[action];
    this.touch[action] = down;
    if (action === 'jump' && down && !wasDown) this.jumpQueued = true;
    if (action === 'attack' && down && !wasDown) this.attackQueued = true;
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.attackQueued = false;
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
