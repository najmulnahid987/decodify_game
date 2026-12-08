import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  COMPANION_DEFAULTS,
  CompanionController,
  hasUsableAiCredentials,
} from '@/ai/CompanionController';
import {
  DISCIPLINE_FALLBACK_POOL,
  ROAST_FALLBACK_POOL,
  pickFallbackLine,
} from '@/ai/companionFallback';
import {
  MAX_COMPANION_CHARS,
  buildCompanionPrompt,
  validateAndSanitizeDialogue,
} from '@/ai/companionPrompts';
import { EventBus } from '@/core/EventBus';
import type { CompanionEventType, CompanionSpeakPayload, GameEvents } from '@/types';

const CONFIGURED_AI = {
  baseUrl: '/llm/v1',
  apiKey: 'test-local-key',
  model: 'auto',
};

const UNCONFIGURED_AI = {
  baseUrl: '/llm/v1',
  apiKey: '',
  model: 'auto',
};

function createHarness(
  options: {
    askFn?: (prompt: string, opts?: { signal?: AbortSignal }) => Promise<string | null>;
    config?: { baseUrl: string; apiKey: string; model: string };
    initialTime?: number;
  } = {},
) {
  let now = options.initialTime ?? 10_000;
  const testBus = new EventBus<GameEvents>();
  const spoken: CompanionSpeakPayload[] = [];
  testBus.on('companion:speak', (payload) => spoken.push(payload));

  const askFn = vi.fn(options.askFn ?? (async () => 'Chat, that jump was questionable.'));

  const controller = new CompanionController({
    bus: testBus,
    askFn,
    getConfigFn: () => options.config ?? CONFIGURED_AI,
    nowFn: () => now,
    rngFn: () => 0.25,
  });

  return {
    testBus,
    controller,
    spoken,
    askFn,
    advance(ms: number) {
      now += ms;
    },
    setTime(t: number) {
      now = t;
    },
    getTime() {
      return now;
    },
  };
}

describe('Companion AI engine, personality switching, and offline fallback', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('1. defaults to iShowSpeed mode', () => {
    const { controller } = createHarness();
    expect(controller.currentMode).toBe('iShowSpeed');
    controller.destroy();
  });

  it('2. switches to David Goggins mode on Hypnotist approach', () => {
    const { testBus, controller, spoken } = createHarness({ config: UNCONFIGURED_AI });

    testBus.emit('companion:event', { type: 'hypnotist_approach' });

    expect(controller.currentMode).toBe('David Goggins');
    expect(spoken).toHaveLength(1);
    expect(spoken[0].mode).toBe('David Goggins');
    expect(spoken[0].source).toBe('fallback');
    controller.destroy();
  });

  it('3. enforces the minimum 2500 ms Discipline hold even if player leaves immediately', () => {
    vi.useFakeTimers();
    const { testBus, controller, advance } = createHarness({ config: UNCONFIGURED_AI });

    testBus.emit('companion:event', { type: 'hypnotist_approach' });
    expect(controller.currentMode).toBe('David Goggins');

    // Player leaves immediately at +200ms (exit grace 1500ms < remaining hold 2300ms)
    advance(200);
    testBus.emit('companion:event', { type: 'hypnotist_leave' });
    expect(controller.currentMode).toBe('David Goggins');

    // At +1700ms (past 1500ms exit grace, but before 2500ms minimum hold), still David Goggins
    advance(1500);
    vi.advanceTimersByTime(1500);
    expect(controller.currentMode).toBe('David Goggins');

    // Past 2500ms total hold, returns to iShowSpeed
    advance(850);
    vi.advanceTimersByTime(850);
    expect(controller.currentMode).toBe('iShowSpeed');
    controller.destroy();
  });

  it('4. enforces the 1500 ms exit grace period after leaving zone & hypnosis ending', () => {
    vi.useFakeTimers();
    const { testBus, controller, advance } = createHarness({ config: UNCONFIGURED_AI });

    testBus.emit('companion:event', { type: 'hypnotist_approach' });
    advance(3000); // Minimum 2500ms hold already elapsed
    testBus.emit('companion:event', { type: 'hypnotist_leave' });

    // Still in Discipline mode during 1500ms grace period
    advance(1000);
    vi.advanceTimersByTime(1000);
    expect(controller.currentMode).toBe('David Goggins');

    // Reverts after grace period completes
    advance(550);
    vi.advanceTimersByTime(550);
    expect(controller.currentMode).toBe('iShowSpeed');
    controller.destroy();
  });

  it('5. resets personality immediately on player death and level completion', () => {
    const { testBus, controller, advance } = createHarness({ config: UNCONFIGURED_AI });

    testBus.emit('companion:event', { type: 'hypnosis_start', durationMs: 2200 });
    expect(controller.currentMode).toBe('David Goggins');

    advance(1000);
    testBus.emit('companion:event', { type: 'player_died', source: 'spike' });
    expect(controller.currentMode).toBe('iShowSpeed');

    advance(4000);
    testBus.emit('companion:event', { type: 'hypnotist_approach' });
    expect(controller.currentMode).toBe('David Goggins');

    advance(1000);
    testBus.emit('companion:event', { type: 'level_complete', levelId: '1-4' });
    expect(controller.currentMode).toBe('iShowSpeed');
    controller.destroy();
  });

  it('6. provides non-empty fallback dialogue for every gameplay event category', () => {
    const roastEvents = Object.keys(ROAST_FALLBACK_POOL) as CompanionEventType[];
    const disciplineEvents = Object.keys(DISCIPLINE_FALLBACK_POOL) as CompanionEventType[];

    for (const event of roastEvents) {
      expect(ROAST_FALLBACK_POOL[event as keyof typeof ROAST_FALLBACK_POOL].length).toBeGreaterThanOrEqual(5);
      const line = pickFallbackLine('iShowSpeed', event, []);
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(MAX_COMPANION_CHARS);
    }

    for (const event of disciplineEvents) {
      expect(
        DISCIPLINE_FALLBACK_POOL[event as keyof typeof DISCIPLINE_FALLBACK_POOL].length,
      ).toBeGreaterThanOrEqual(5);
      const line = pickFallbackLine('David Goggins', event, []);
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(MAX_COMPANION_CHARS);
    }

    // Even unexpected cross-mode events yield a valid fallback
    expect(pickFallbackLine('iShowSpeed', 'hypnotist_defeated', []).length).toBeGreaterThan(0);
    expect(pickFallbackLine('David Goggins', 'player_hurt', []).length).toBeGreaterThan(0);
  });

  it('7. prevents immediate repetition and avoids recently spoken lines', () => {
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const line = pickFallbackLine('iShowSpeed', 'failed_jump', seen, () => 0);
      expect(seen).not.toContain(line);
      seen.push(line);
    }
    // Next pick after pool exhaustion still avoids immediate repeat
    const nextLine = pickFallbackLine('iShowSpeed', 'failed_jump', seen.slice(-1), () => 0);
    expect(nextLine).not.toBe(seen[seen.length - 1]);
  });

  it('8. rejects responses exceeding maximum character length', () => {
    const tooLong = 'Bro '.repeat(40);
    expect(tooLong.length).toBeGreaterThan(MAX_COMPANION_CHARS);
    expect(validateAndSanitizeDialogue(tooLong, [])).toBeNull();
    expect(validateAndSanitizeDialogue('Short valid roast.', [])).toBe('Short valid roast.');
  });

  it('9. rejects invalid, quoted/empty, JSON, duplicate, and meta-refusal model responses', () => {
    expect(validateAndSanitizeDialogue('', [])).toBeNull();
    expect(validateAndSanitizeDialogue(null, [])).toBeNull();
    expect(validateAndSanitizeDialogue('{"text":"hello"}', [])).toBeNull();
    expect(validateAndSanitizeDialogue('As an AI language model, I cannot roast.', [])).toBeNull();
    expect(validateAndSanitizeDialogue('iShowSpeed: "Bro got cooked!"', [])).toBe('Bro got cooked!');
    expect(validateAndSanitizeDialogue('Already said this.', ['Already said this.'])).toBeNull();
  });

  it('10. triggers offline fallback and aborts pending request when AI times out (4000 ms)', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;

    const { testBus, controller, spoken } = createHarness({
      askFn: (_prompt, opts) =>
        new Promise<string | null>(() => {
          capturedSignal = opts?.signal;
        }),
    });

    testBus.emit('companion:event', { type: 'dragon_spotted' });
    expect(controller.isRequestInFlight).toBe(true);
    expect(spoken).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(COMPANION_DEFAULTS.aiTimeoutMs);

    expect(capturedSignal?.aborted).toBe(true);
    expect(controller.isRequestInFlight).toBe(false);
    expect(spoken).toHaveLength(1);
    expect(spoken[0].source).toBe('fallback');
    expect(spoken[0].mode).toBe('iShowSpeed');
    controller.destroy();
  });

  it('11. triggers offline fallback when API credentials are missing (and allows local Ollama)', () => {
    expect(hasUsableAiCredentials(UNCONFIGURED_AI)).toBe(false);
    expect(
      hasUsableAiCredentials({
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: '',
        model: 'llama-3.3-70b',
      }),
    ).toBe(false);
    expect(
      hasUsableAiCredentials({
        baseUrl: '/llm/v1',
        apiKey: '',
        model: 'llama3.2:3b',
      }),
    ).toBe(true);

    const { testBus, controller, spoken, askFn } = createHarness({ config: UNCONFIGURED_AI });
    testBus.emit('companion:event', { type: 'level_start', levelId: '1-1', levelName: 'First Steps' });

    expect(askFn).not.toHaveBeenCalled();
    expect(spoken).toHaveLength(1);
    expect(spoken[0].source).toBe('fallback');
    controller.destroy();
  });

  it('12. falls back cleanly when AI service rejects or returns null', async () => {
    const { testBus, controller, spoken, advance } = createHarness({
      askFn: async () => {
        throw new Error('Gateway 503');
      },
    });

    testBus.emit('companion:event', { type: 'attack_ko', method: 'fart', enemyType: 'walker' });
    await Promise.resolve();
    await Promise.resolve();

    expect(spoken).toHaveLength(1);
    expect(spoken[0].source).toBe('fallback');

    // Subsequent call returning null during open circuit also emits fallback
    advance(4000);
    testBus.emit('companion:event', { type: 'player_hurt', source: 'walker' });
    expect(spoken).toHaveLength(2);
    expect(spoken[1].source).toBe('fallback');
    controller.destroy();
  });

  it('13. allows only one active AI request at a time', async () => {
    let resolveFirst!: (val: string | null) => void;
    const { testBus, controller, askFn, advance } = createHarness({
      askFn: () =>
        new Promise<string | null>((resolve) => {
          resolveFirst = resolve;
        }),
    });

    testBus.emit('companion:event', { type: 'level_start', levelId: '1-1' });
    expect(askFn).toHaveBeenCalledTimes(1);
    expect(controller.isRequestInFlight).toBe(true);

    // Non-critical event after cooldown while request is still pending does not stack requests
    advance(4000);
    testBus.emit('companion:event', { type: 'failed_jump' });
    expect(askFn).toHaveBeenCalledTimes(1);

    resolveFirst('Bro loaded in ready to fumble.');
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.isRequestInFlight).toBe(false);
    controller.destroy();
  });

  it('14. suppresses duplicate events within the cooldown window', async () => {
    const { testBus, controller, askFn, advance } = createHarness();

    testBus.emit('companion:event', { type: 'failed_jump' });
    await Promise.resolve();
    await Promise.resolve();
    expect(askFn).toHaveBeenCalledTimes(1);

    advance(500);
    testBus.emit('companion:event', { type: 'failed_jump' });
    advance(1500);
    testBus.emit('companion:event', { type: 'player_hurt', source: 'walker' });
    expect(askFn).toHaveBeenCalledTimes(1);

    // After normal 3500ms cooldown, next event triggers
    advance(2000);
    testBus.emit('companion:event', { type: 'player_hurt', source: 'walker' });
    expect(askFn).toHaveBeenCalledTimes(2);
    controller.destroy();
  });

  it('15. discards stale AI responses when superseded by critical events or scene resets', async () => {
    const resolvers: Array<(value: string | null) => void> = [];
    const { testBus, controller, spoken, advance } = createHarness({
      askFn: () =>
        new Promise<string | null>((resolve) => {
          resolvers.push(resolve);
        }),
    });

    // Low-priority request starts
    testBus.emit('companion:event', { type: 'level_start', levelId: '1-4' });
    expect(resolvers).toHaveLength(1);

    // Critical event arrives after 950ms, superseding the pending request
    advance(1000);
    testBus.emit('companion:event', { type: 'player_died', source: 'spike' });
    expect(resolvers).toHaveLength(2);

    // Old response resolves late -> MUST be discarded
    resolvers[0]('Stale level start line');
    await Promise.resolve();
    await Promise.resolve();
    expect(spoken).toHaveLength(0);

    // Scene resets before second response resolves -> second response MUST also be discarded
    controller.resetForLevel();
    resolvers[1]('Stale death line after restart');
    await Promise.resolve();
    await Promise.resolve();
    expect(spoken).toHaveLength(0);
    controller.destroy();
  });

  it('16. cleans up subscriptions, timers, and in-flight requests on scene shutdown (destroy)', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    let resolvePending!: (val: string | null) => void;

    const { testBus, controller, spoken } = createHarness({
      askFn: (_prompt, opts) => {
        capturedSignal = opts?.signal;
        return new Promise<string | null>((resolve) => {
          resolvePending = resolve;
        });
      },
    });

    testBus.emit('companion:event', { type: 'hypnotist_approach' });
    expect(capturedSignal?.aborted).toBe(false);

    controller.destroy();
    expect(capturedSignal?.aborted).toBe(true);
    expect(controller.isRequestInFlight).toBe(false);

    resolvePending('Too late');
    await Promise.resolve();
    await Promise.resolve();

    // Events emitted after destroy are ignored
    testBus.emit('companion:event', { type: 'level_complete' });
    expect(spoken).toHaveLength(0);
  });

  it('17. never blocks gameplay synchronously while waiting for AI responses', () => {
    let completedSynchronously = false;
    const { testBus, controller, spoken } = createHarness({
      askFn: () => new Promise<string | null>(() => {}),
    });

    testBus.emit('companion:event', { type: 'dragon_spotted' });
    completedSynchronously = true;

    expect(completedSynchronously).toBe(true);
    expect(spoken).toHaveLength(0);
    expect(controller.isRequestInFlight).toBe(true);

    // Build prompt helper works cleanly for both modes
    const built = buildCompanionPrompt('David Goggins', { type: 'hypnosis_start' }, ['Prior line']);
    expect(built.system).toContain('David Goggins');
    expect(built.prompt).toContain('hypnosis_start');
    controller.destroy();
  });
});
