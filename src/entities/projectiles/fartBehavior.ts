export const FART_CONFIG = {
  COOLDOWN_MS: 850,
  PREP_MS: 80,
  ATTACK_ANIM_MS: 200,
  SPEED: 260,
  MAX_RANGE: 144,
  LIFESPAN_MS: 550,
  BODY_WIDTH: 24,
  BODY_HEIGHT: 20,
  SPAWN_OFFSET_X: 14,
  SPAWN_OFFSET_Y: 2,
  FADE_WINDOW_MS: 120,
} as const;

export function isFartCloudExpired(
  ageMs: number,
  lifespanMs: number,
  traveledPx: number,
  maxRangePx: number,
  x: number,
  worldWidthPx: number,
  margin = 32,
): boolean {
  if (ageMs >= lifespanMs) return true;
  if (traveledPx >= maxRangePx) return true;
  return x < -margin || (worldWidthPx > 0 && x > worldWidthPx + margin);
}

export function computeFartScale(ageMs: number, lifespanMs: number): number {
  const t = Math.max(0, Math.min(1, ageMs / Math.max(1, lifespanMs)));
  return 0.75 + 0.4 * t;
}

export function computeFartAlpha(
  ageMs: number,
  lifespanMs: number,
  fadeWindowMs = FART_CONFIG.FADE_WINDOW_MS,
): number {
  const remaining = lifespanMs - ageMs;
  if (remaining <= 0) return 0;
  if (remaining >= fadeWindowMs) return 1;
  return Math.max(0, Math.min(1, remaining / Math.max(1, fadeWindowMs)));
}
