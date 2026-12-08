export const DRAGON_CONFIG = {
  SPEED: 70,
  DEFAULT_PATROL_TILES: 5.5,
  BOB_AMPLITUDE: 10,
  BOB_FREQUENCY: 0.004,
  DETECTION_RANGE: 340,
  PREP_MS: 650,
  SHOOT_FLASH_MS: 160,
  COOLDOWN_MS: 2400,
  FIREBALL_SPEED: 220,
  FIREBALL_LIFESPAN_MS: 2400,
  POINTS: 200,
} as const;

export function computeAimVelocity(
  fromX: number,
  fromY: number,
  targetX: number,
  targetY: number,
  speed: number,
): { vx: number; vy: number } {
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { vx: speed, vy: 0 };
  return {
    vx: (dx / dist) * speed,
    vy: (dy / dist) * speed,
  };
}

export function isWithinRange(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  range: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy <= range * range;
}

export function shouldTriggerFire(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  range: number,
  time: number,
  nextAttackAt: number,
): boolean {
  if (time < nextAttackAt) return false;
  return isWithinRange(ax, ay, bx, by, range);
}

export function stepDragonPatrol(
  x: number,
  dir: 1 | -1,
  minX: number,
  maxX: number,
  blockedLeft: boolean,
  blockedRight: boolean,
): 1 | -1 {
  if (blockedLeft || x <= minX) return 1;
  if (blockedRight || x >= maxX) return -1;
  return dir;
}

export function isProjectileExpired(
  ageMs: number,
  lifespanMs: number,
  x: number,
  y: number,
  worldWidthPx: number,
  worldHeightPx: number,
  margin = 32,
): boolean {
  if (ageMs >= lifespanMs) return true;
  return x < -margin || x > worldWidthPx + margin || y < -margin || y > worldHeightPx + margin;
}
