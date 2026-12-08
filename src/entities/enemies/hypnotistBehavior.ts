export const HYPNOTIST_CONFIG = {
  MAX_HP: 5,
  SPRITE_WIDTH: 40,
  SPRITE_HEIGHT: 56,
  BODY_WIDTH: 24,
  BODY_HEIGHT: 48,
  BODY_OFFSET_X: 8,
  BODY_OFFSET_Y: 8,
  SPAWN_Y_OFFSET: -12,
  SPEED: 38,
  DEFAULT_PATROL_TILES: 3,
  APPROACH_RANGE: 320,
  APPROACH_VERTICAL_TOLERANCE: 120,
  APPROACH_SFX_COOLDOWN_MS: 6500,
  DETECTION_RANGE: 235,
  CAST_MAINTAIN_RANGE: 255,
  VERTICAL_TOLERANCE: 100,
  TELEGRAPH_MS: 900,
  CAST_FLASH_MS: 220,
  HYPNOSIS_DURATION_MS: 2200,
  COOLDOWN_MS: 3500,
  HIT_STUN_MS: 260,
  HIT_KNOCKBACK_X: 110,
  POINTS: 250,
} as const;

export type SolidChecker = (px: number, py: number) => boolean;

export function hasLineOfSight(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  isSolidAt: SolidChecker,
  stepPx = 16,
): boolean {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist <= stepPx) return true;

  const steps = Math.floor(dist / stepPx);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = fromX + dx * t;
    const sy = fromY + dy * t;
    if (isSolidAt(sx, sy)) return false;
  }
  return true;
}

export function isInApproachZone(
  hypX: number,
  hypY: number,
  playerX: number,
  playerY: number,
  isSolidAt: SolidChecker,
  range = HYPNOTIST_CONFIG.APPROACH_RANGE,
  verticalTol = HYPNOTIST_CONFIG.APPROACH_VERTICAL_TOLERANCE,
): boolean {
  if (Math.abs(playerY - hypY) > verticalTol) return false;
  const dx = playerX - hypX;
  const dy = playerY - hypY;
  if (dx * dx + dy * dy > range * range) return false;
  return hasLineOfSight(hypX, hypY - 6, playerX, playerY - 6, isSolidAt);
}

export function shouldPlayApproachSfx(
  inZone: boolean,
  wasInZone: boolean,
  time: number,
  lastPlayedAt: number,
  cooldownMs = HYPNOTIST_CONFIG.APPROACH_SFX_COOLDOWN_MS,
): boolean {
  if (!inZone || wasInZone) return false;
  return lastPlayedAt < 0 || time - lastPlayedAt >= cooldownMs;
}

export function canDetectPlayerForHypnosis(
  hypX: number,
  hypY: number,
  playerX: number,
  playerY: number,
  time: number,
  nextCastAt: number,
  isSolidAt: SolidChecker,
  range = HYPNOTIST_CONFIG.DETECTION_RANGE,
  verticalTol = HYPNOTIST_CONFIG.VERTICAL_TOLERANCE,
): boolean {
  if (time < nextCastAt) return false;
  if (Math.abs(playerY - hypY) > verticalTol) return false;
  const dx = playerX - hypX;
  const dy = playerY - hypY;
  if (dx * dx + dy * dy > range * range) return false;
  return hasLineOfSight(hypX, hypY - 6, playerX, playerY - 6, isSolidAt);
}

export function shouldMaintainHypnosisCast(
  hypX: number,
  hypY: number,
  playerX: number,
  playerY: number,
  isSolidAt: SolidChecker,
  maintainRange = HYPNOTIST_CONFIG.CAST_MAINTAIN_RANGE,
  verticalTol = HYPNOTIST_CONFIG.VERTICAL_TOLERANCE,
): boolean {
  if (Math.abs(playerY - hypY) > verticalTol + 24) return false;
  const dx = playerX - hypX;
  const dy = playerY - hypY;
  if (dx * dx + dy * dy > maintainRange * maintainRange) return false;
  return hasLineOfSight(hypX, hypY - 6, playerX, playerY - 6, isSolidAt);
}

export function stepHypnotistPatrol(
  x: number,
  dir: 1 | -1,
  minX: number,
  maxX: number,
  blockedLeft: boolean,
  blockedRight: boolean,
  hasFloorAhead: boolean,
): 1 | -1 {
  if (blockedLeft) return 1;
  if (blockedRight) return -1;
  if (!hasFloorAhead) return dir === 1 ? -1 : 1;
  if (x <= minX) return 1;
  if (x >= maxX) return -1;
  return dir;
}
