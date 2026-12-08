import { aiConfig, ask, type AiConfig, type AskOptions } from '@/ai/client';
import { pickFallbackLine } from '@/ai/companionFallback';
import { buildCompanionPrompt, validateAndSanitizeDialogue } from '@/ai/companionPrompts';
import { bus, type EventBus } from '@/core/EventBus';
import type {
  CompanionEventPayload,
  CompanionEventType,
  CompanionMode,
  CompanionPriority,
  CompanionSpeakPayload,
  GameEvents,
} from '@/types';

export const COMPANION_DEFAULTS = {
  normalCooldownMs: 3500,
  criticalCooldownMs: 900,
  duplicateEventMs: 1200,
  aiTimeoutMs: 4000,
  recentHistoryLimit: 10,
  minDisciplineHoldMs: 2500,
  disciplineExitGraceMs: 1500,
  circuitBreakerMs: 30_000,
} as const;

export interface CompanionControllerOptions {
  bus?: EventBus<GameEvents>;
  askFn?: (prompt: string, options?: AskOptions) => Promise<string | null>;
  getConfigFn?: () => AiConfig;
  nowFn?: () => number;
  rngFn?: () => number;
  normalCooldownMs?: number;
  criticalCooldownMs?: number;
  duplicateEventMs?: number;
  aiTimeoutMs?: number;
  recentHistoryLimit?: number;
  minDisciplineHoldMs?: number;
  disciplineExitGraceMs?: number;
  circuitBreakerMs?: number;
}

const EVENT_PRIORITY: Record<CompanionEventType, CompanionPriority> = {
  player_died: 'critical',
  game_over: 'critical',
  level_complete: 'critical',
  hypnosis_start: 'critical',
  hypnotist_defeated: 'critical',
  player_hurt: 'high',
  fireball_hit: 'high',
  hypnotist_approach: 'high',
  dragon_spotted: 'medium',
  attack_ko: 'medium',
  hypnosis_prep: 'medium',
  hypnosis_escape_move: 'medium',
  hypnotist_hit: 'medium',
  level_start: 'low',
  failed_jump: 'low',
  fart_attack: 'low',
  hypnotist_leave: 'low',
};

const DISCIPLINE_TRIGGER_EVENTS = new Set<CompanionEventType>([
  'hypnotist_approach',
  'hypnosis_prep',
  'hypnosis_start',
  'hypnosis_escape_move',
  'hypnotist_hit',
]);

const IMMEDIATE_RESET_EVENTS = new Set<CompanionEventType>([
  'player_died',
  'game_over',
  'level_complete',
]);

function isLocalUrl(baseUrl: string): boolean {
  const lower = baseUrl.trim().toLowerCase();
  return (
    lower.startsWith('/llm') ||
    lower.startsWith('http://localhost') ||
    lower.startsWith('http://127.0.0.1') ||
    lower.startsWith('https://localhost') ||
    lower.startsWith('https://127.0.0.1')
  );
}

/**
 * Determines whether the current config can authenticate or reach an
 * unauthenticated local Ollama-style endpoint.
 * Default starter config (`/llm/v1`, `apiKey: ''`, `model: 'auto'`) is treated
 * as unconfigured so offline fallback runs immediately with zero delay.
 */
export function hasUsableAiCredentials(config: AiConfig): boolean {
  if (!config.baseUrl || config.baseUrl.trim() === '') return false;
  if (config.apiKey.trim().length > 0) return true;
  return isLocalUrl(config.baseUrl) && config.model.trim() !== '' && config.model.trim() !== 'auto';
}

export class CompanionController {
  private readonly bus: EventBus<GameEvents>;
  private readonly askFn: (prompt: string, options?: AskOptions) => Promise<string | null>;
  private readonly getConfigFn: () => AiConfig;
  private readonly nowFn: () => number;
  private readonly rngFn: () => number;

  private readonly normalCooldownMs: number;
  private readonly criticalCooldownMs: number;
  private readonly duplicateEventMs: number;
  private readonly aiTimeoutMs: number;
  private readonly recentHistoryLimit: number;
  private readonly minDisciplineHoldMs: number;
  private readonly disciplineExitGraceMs: number;
  private readonly circuitBreakerMs: number;

  private mode: CompanionMode = 'iShowSpeed';
  private disciplineEnteredAt = -Infinity;
  private inHypnotistZone = false;
  private hypnosisActive = false;
  private exitGraceDeadline: number | null = null;
  private exitGraceTimer: ReturnType<typeof setTimeout> | null = null;

  private lastSpokenAt = -Infinity;
  private lastEventByType = new Map<CompanionEventType, number>();
  private recentLines: string[] = [];

  private requestSeq = 0;
  private sceneEpoch = 0;
  private inFlightAbort: AbortController | null = null;
  private circuitOpenUntil = -Infinity;
  private disposed = false;

  private unsubscribers: Array<() => void> = [];

  constructor(options: CompanionControllerOptions = {}) {
    this.bus = options.bus ?? bus;
    this.askFn = options.askFn ?? ask;
    this.getConfigFn = options.getConfigFn ?? aiConfig;
    this.nowFn = options.nowFn ?? (() => Date.now());
    this.rngFn = options.rngFn ?? Math.random;

    this.normalCooldownMs = options.normalCooldownMs ?? COMPANION_DEFAULTS.normalCooldownMs;
    this.criticalCooldownMs = options.criticalCooldownMs ?? COMPANION_DEFAULTS.criticalCooldownMs;
    this.duplicateEventMs = options.duplicateEventMs ?? COMPANION_DEFAULTS.duplicateEventMs;
    this.aiTimeoutMs = options.aiTimeoutMs ?? COMPANION_DEFAULTS.aiTimeoutMs;
    this.recentHistoryLimit = options.recentHistoryLimit ?? COMPANION_DEFAULTS.recentHistoryLimit;
    this.minDisciplineHoldMs =
      options.minDisciplineHoldMs ?? COMPANION_DEFAULTS.minDisciplineHoldMs;
    this.disciplineExitGraceMs =
      options.disciplineExitGraceMs ?? COMPANION_DEFAULTS.disciplineExitGraceMs;
    this.circuitBreakerMs = options.circuitBreakerMs ?? COMPANION_DEFAULTS.circuitBreakerMs;

    this.unsubscribers.push(
      this.bus.on('companion:event', (payload) => this.handleEvent(payload)),
      this.bus.on('player:hypnosis', (payload) => this.handleHypnosisSignal(payload.active)),
      this.bus.on('level:started', () => this.resetForLevel()),
    );
  }

  get currentMode(): CompanionMode {
    this.syncGraceDeadline(this.nowFn());
    return this.mode;
  }

  get isRequestInFlight(): boolean {
    return this.inFlightAbort !== null;
  }

  get history(): readonly string[] {
    return this.recentLines;
  }

  resetForLevel(): void {
    if (this.disposed) return;
    this.sceneEpoch += 1;
    this.cancelInFlight();
    this.resetModeImmediate();
    this.lastSpokenAt = -Infinity;
    this.lastEventByType.clear();
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.sceneEpoch += 1;
    this.cancelInFlight();
    this.clearExitGraceTimer();
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
  }

  handleEvent(payload: CompanionEventPayload): void {
    if (this.disposed) return;
    const now = payload.timestamp ?? this.nowFn();
    this.syncGraceDeadline(now);

    if (payload.type === 'hypnotist_leave') {
      this.inHypnotistZone = false;
      if (!this.hypnosisActive && this.mode === 'David Goggins') {
        this.scheduleExitGrace(now);
      }
      return;
    }

    // Update personality state machine BEFORE generating dialogue
    let scheduleExitAfterSpeak = false;
    if (IMMEDIATE_RESET_EVENTS.has(payload.type)) {
      this.resetModeImmediate();
    } else if (DISCIPLINE_TRIGGER_EVENTS.has(payload.type)) {
      this.enterDisciplineMode(now, payload.type === 'hypnosis_start');
    } else if (payload.type === 'hypnotist_defeated') {
      this.enterDisciplineMode(now, false);
      this.inHypnotistZone = false;
      if (!this.hypnosisActive) {
        scheduleExitAfterSpeak = true;
      }
    }

    const priority = EVENT_PRIORITY[payload.type] ?? 'low';
    const isCritical = priority === 'critical';

    // Duplicate event suppression
    const lastSameAt = this.lastEventByType.get(payload.type) ?? -Infinity;
    const alwaysAllowEndState =
      payload.type === 'game_over' || payload.type === 'level_complete';
    if (!alwaysAllowEndState && now - lastSameAt < this.duplicateEventMs) {
      if (scheduleExitAfterSpeak) this.scheduleExitGrace(now);
      return;
    }

    // Dialogue cooldown gate
    const cooldownRequired = isCritical ? this.criticalCooldownMs : this.normalCooldownMs;
    if (!alwaysAllowEndState && now - this.lastSpokenAt < cooldownRequired) {
      if (scheduleExitAfterSpeak) this.scheduleExitGrace(now);
      return;
    }

    // Single in-flight request guard
    if (this.inFlightAbort !== null) {
      if (!isCritical) {
        if (scheduleExitAfterSpeak) this.scheduleExitGrace(now);
        return;
      }
      this.cancelInFlight();
    }

    this.lastEventByType.set(payload.type, now);
    this.lastSpokenAt = now;

    const activeMode = this.mode;
    if (scheduleExitAfterSpeak) {
      this.scheduleExitGrace(now);
    }

    const config = this.getConfigFn();
    const canTryAi = hasUsableAiCredentials(config) && now >= this.circuitOpenUntil;

    if (!canTryAi) {
      this.emitFallback(activeMode, payload.type, priority, now);
      return;
    }

    this.dispatchAiRequest(activeMode, payload, priority, now);
  }

  private handleHypnosisSignal(active: boolean): void {
    if (this.disposed) return;
    const now = this.nowFn();
    this.syncGraceDeadline(now);

    if (active) {
      this.enterDisciplineMode(now, true);
    } else {
      this.hypnosisActive = false;
      if (!this.inHypnotistZone && this.mode === 'David Goggins') {
        this.scheduleExitGrace(now);
      }
    }
  }

  private enterDisciplineMode(now: number, isHypnosisStart: boolean): void {
    this.clearExitGraceTimer();
    this.exitGraceDeadline = null;

    if (isHypnosisStart) {
      this.hypnosisActive = true;
    } else {
      this.inHypnotistZone = true;
    }

    if (this.mode !== 'David Goggins') {
      this.mode = 'David Goggins';
      this.disciplineEnteredAt = now;
    }
  }

  private scheduleExitGrace(now: number): void {
    const holdRemaining = Math.max(0, this.disciplineEnteredAt + this.minDisciplineHoldMs - now);
    const delayMs = Math.max(holdRemaining, this.disciplineExitGraceMs);
    this.exitGraceDeadline = now + delayMs;

    this.clearExitGraceTimer();
    this.exitGraceTimer = setTimeout(() => {
      this.exitGraceTimer = null;
      if (this.disposed) return;
      this.syncGraceDeadline(this.nowFn());
    }, delayMs);
  }

  private syncGraceDeadline(now: number): void {
    if (
      this.mode === 'David Goggins' &&
      this.exitGraceDeadline !== null &&
      now >= this.exitGraceDeadline &&
      !this.inHypnotistZone &&
      !this.hypnosisActive
    ) {
      this.resetModeImmediate();
    }
  }

  private resetModeImmediate(): void {
    this.clearExitGraceTimer();
    this.exitGraceDeadline = null;
    this.inHypnotistZone = false;
    this.hypnosisActive = false;
    this.mode = 'iShowSpeed';
  }

  private clearExitGraceTimer(): void {
    if (this.exitGraceTimer !== null) {
      clearTimeout(this.exitGraceTimer);
      this.exitGraceTimer = null;
    }
  }

  private cancelInFlight(): void {
    this.requestSeq += 1;
    if (this.inFlightAbort) {
      this.inFlightAbort.abort();
      this.inFlightAbort = null;
    }
  }

  private dispatchAiRequest(
    mode: CompanionMode,
    payload: CompanionEventPayload,
    priority: CompanionPriority,
    startedAt: number,
  ): void {
    const seq = ++this.requestSeq;
    const epoch = this.sceneEpoch;
    const abortController = new AbortController();
    this.inFlightAbort = abortController;

    const { system, prompt, temperature } = buildCompanionPrompt(mode, payload, this.recentLines);

    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      abortController.abort();
      if (this.inFlightAbort === abortController) {
        this.inFlightAbort = null;
      }
      if (this.disposed || seq !== this.requestSeq || epoch !== this.sceneEpoch) return;
      this.circuitOpenUntil = this.nowFn() + this.circuitBreakerMs;
      this.emitFallback(mode, payload.type, priority, this.nowFn());
    }, this.aiTimeoutMs);

    void this.askFn(prompt, {
      system,
      temperature,
      timeoutMs: this.aiTimeoutMs,
      signal: abortController.signal,
    })
      .then((raw) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (this.inFlightAbort === abortController) {
          this.inFlightAbort = null;
        }

        if (this.disposed || seq !== this.requestSeq || epoch !== this.sceneEpoch) {
          return;
        }

        const sanitized = validateAndSanitizeDialogue(raw, this.recentLines);
        if (sanitized) {
          this.emitSpeech({
            mode,
            text: sanitized,
            event: payload.type,
            source: 'ai',
            priority,
            timestamp: this.nowFn(),
          });
          return;
        }

        if (raw === null) {
          this.circuitOpenUntil = this.nowFn() + this.circuitBreakerMs;
        }
        this.emitFallback(mode, payload.type, priority, this.nowFn());
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (this.inFlightAbort === abortController) {
          this.inFlightAbort = null;
        }
        if (this.disposed || seq !== this.requestSeq || epoch !== this.sceneEpoch) {
          return;
        }
        this.circuitOpenUntil = Math.max(this.nowFn(), startedAt) + this.circuitBreakerMs;
        this.emitFallback(mode, payload.type, priority, this.nowFn());
      });
  }

  private emitFallback(
    mode: CompanionMode,
    event: CompanionEventType,
    priority: CompanionPriority,
    timestamp: number,
  ): void {
    const text = pickFallbackLine(mode, event, this.recentLines, this.rngFn);
    this.emitSpeech({
      mode,
      text,
      event,
      source: 'fallback',
      priority,
      timestamp,
    });
  }

  private emitSpeech(speech: CompanionSpeakPayload): void {
    if (this.disposed) return;
    this.recentLines.push(speech.text);
    if (this.recentLines.length > this.recentHistoryLimit) {
      this.recentLines.splice(0, this.recentLines.length - this.recentHistoryLimit);
    }
    this.bus.emit('companion:speak', speech);
  }
}
