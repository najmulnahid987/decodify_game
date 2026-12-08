import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme, ThemeName } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * Tailors celestial glow and distant silhouettes per theme while keeping
 * gameplay tiles, hazards, and entities crisp and legible.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  themeName: ThemeName = 'meadow',
): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  // Celestial focal object, pinned to the camera.
  const celestial = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);

  if (themeName === 'dusk') {
    // Warm sunset / skyfire sun low-glow
    celestial.fillStyle(0xff9f1c, 0.14);
    celestial.fillCircle(GAME.WIDTH - 150, 118, 96);
    celestial.fillStyle(0xffd166, 0.24);
    celestial.fillCircle(GAME.WIDTH - 150, 118, 60);
    celestial.fillStyle(0xfff3b0, 0.35);
    celestial.fillCircle(GAME.WIDTH - 150, 118, 38);
  } else if (themeName === 'cave') {
    // Mystic ruins moon + faint violet halo + distant stars
    celestial.fillStyle(0xc77dff, 0.12);
    celestial.fillCircle(GAME.WIDTH - 150, 108, 86);
    celestial.fillStyle(0xe0aaff, 0.24);
    celestial.fillCircle(GAME.WIDTH - 150, 108, 48);
    celestial.fillStyle(0xe0aaff, 0.35);
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 173) % (GAME.WIDTH - 60)) + 30;
      const sy = ((i * 97) % 190) + 42;
      celestial.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
    }
  } else {
    celestial.fillStyle(0xffffff, 0.18);
    celestial.fillCircle(GAME.WIDTH - 150, 110, 80);
    celestial.fillStyle(0xffffff, 0.3);
    celestial.fillCircle(GAME.WIDTH - 150, 110, 52);
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
    if (themeName === 'cave') {
      // Distant ruined temple monolith silhouettes
      far.fillRect(x + 42, GAME.HEIGHT - 190, 22, 110);
      far.fillRect(x + 36, GAME.HEIGHT - 196, 34, 10);
    }
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
    if (themeName === 'cave') {
      near.fillRect(x - 14, GAME.HEIGHT - 125, 18, 65);
      near.fillRect(x + 68, GAME.HEIGHT - 110, 16, 55);
    }
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, themeName === 'cave' ? 0.35 : 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}
