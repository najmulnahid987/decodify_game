import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  heroIcon: 'hero-icon',
  companionSpeed: 'companion-speed',
  companionGoggins: 'companion-goggins',
  walker: 'walker',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  dragon: 'dragon',
  fireball: 'fireball',
  fartCloud: 'fart-cloud',
  hypnotist: 'hypnotist',
  hypnoRing: 'hypno-ring',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
} as const;

/** The hero sheet is 11 frames of 32×32, laid out left to right (0–7 preserved). */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 11;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawHero(ctx: Ctx): void {
  const ink = '#241a12';
  const body = '#f7a83c';
  const bodyHi = '#ffc863';
  const bodyDark = '#d9842a';
  const scarf = '#ef476f';
  const scarfHi = '#ff7597';
  const shoe = '#2c2f3a';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const isJump = index === 5;
    const isFall = index === 6;
    const hurt = index === 7;
    const attackPrep = index === 8;
    const attack = index === 9 || index === 10;
    const leanX = attackPrep ? -1 : attack ? 2 : 0;
    const squashY = attackPrep ? 2 : 0;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (isJump) {
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (isFall) {
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    } else if (attackPrep) {
      footA = 26;
      footB = 26;
      offA = -7;
      offB = 3;
    } else if (attack) {
      footA = 25;
      footB = 26;
      offA = -4;
      offB = 4;
    }

    // Back scarf tail (flutters dynamically by pose)
    const scarfLift = isJump ? 2 : isFall ? -3 : attack ? -2 : isRun && phase % 2 === 0 ? -1 : 0;
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 3 + leanX, 17 + bob + squashY + scarfLift, 7, 3.5, 1.5);
    ctx.fill();

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // body
    ctx.fillStyle = body;
    rounded(ctx, ox + 8 + leanX, 7 + bob + squashY, 16, 20 - squashY, 7);
    ctx.fill();
    // top head highlight & spiky hair crest (matched in TEX.heroIcon)
    ctx.fillStyle = bodyHi;
    rounded(ctx, ox + 10 + leanX, 8 + bob + squashY, 12, 4, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ox + 11 + leanX, 8 + bob + squashY);
    ctx.lineTo(ox + 13 + leanX, 3 + bob + squashY);
    ctx.lineTo(ox + 16 + leanX, 7 + bob + squashY);
    ctx.lineTo(ox + 19 + leanX, 3.5 + bob + squashY);
    ctx.lineTo(ox + 21 + leanX, 8 + bob + squashY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bodyDark;
    rounded(ctx, ox + 8 + leanX, 21 + bob, 16, 6, 5);
    ctx.fill();

    // scarf collar + trailing front knot
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 8 + leanX, 16 + bob + Math.floor(squashY / 2), 16, 4, 2);
    ctx.fill();
    ctx.fillStyle = scarfHi;
    ctx.fillRect(ox + 10 + leanX, 16 + bob + Math.floor(squashY / 2), 12, 1.5);
    ctx.fillStyle = scarf;
    ctx.fillRect(ox + 21 + leanX, 18 + bob + Math.floor(squashY / 2), 5, 3);

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 13 + leanX, 12.5 + bob + squashY, 2.9);
    ctx.fill();
    circle(ctx, ox + 20 + leanX, 12.5 + bob + squashY, 2.9);
    ctx.fill();

    if (hurt) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.6, 11 + bob);
        ctx.lineTo(ox + x + 1.6, 14.2 + bob);
        ctx.moveTo(ox + x + 1.6, 11 + bob);
        ctx.lineTo(ox + x - 1.6, 14.2 + bob);
        ctx.stroke();
      });
    } else if (attackPrep) {
      // Funny squinting strain & puffed cheeks
      ctx.fillStyle = '#f28482';
      circle(ctx, ox + 11 + leanX, 15.2 + bob + squashY, 1.6);
      ctx.fill();
      circle(ctx, ox + 22 + leanX, 15.2 + bob + squashY, 1.6);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x + leanX - 2, 11.8 + bob + squashY);
        ctx.lineTo(ox + x + leanX + 2, 13.0 + bob + squashY);
        ctx.lineTo(ox + x + leanX - 2, 14.2 + bob + squashY);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = ink;
      circle(ctx, ox + 14 + leanX, 13.0 + bob + squashY, 1.4);
      ctx.fill();
      circle(ctx, ox + 21 + leanX, 13.0 + bob + squashY, 1.4);
      ctx.fill();
      // Eye shine dots
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ox + 13.2 + leanX, 11.8 + bob + squashY, 1, 1);
      ctx.fillRect(ox + 20.2 + leanX, 11.8 + bob + squashY, 1, 1);
    }

    // arms
    ctx.fillStyle = body;
    if (isJump) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else if (isFall) {
      rounded(ctx, ox + 4, 12 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 24, 12 + bob, 4, 7, 2);
      ctx.fill();
    } else if (attack) {
      rounded(ctx, ox + 6 + leanX, 12 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23 + leanX, 13 + bob, 5, 6, 2);
      ctx.fill();
    } else {
      const armBob = isRun ? (phase % 2 === 0 ? -1 : 1) : 0;
      rounded(ctx, ox + 5 + leanX, 15 + bob + squashY + armBob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23 + leanX, 15 + bob + squashY - armBob, 4, 7, 2);
      ctx.fill();
    }

    // Cartoon green puff accent on fart-attack release frames
    if (attack) {
      ctx.fillStyle = '#9be564';
      circle(ctx, ox + 27, 20, index === 9 ? 2.8 : 1.9);
      ctx.fill();
      ctx.fillStyle = '#d9f99d';
      circle(ctx, ox + 27, 20, index === 9 ? 1.4 : 0.9);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.62)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8 + leanX, 7 + bob + squashY, 16, 20 - squashY, 7);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

function drawHeroIcon(ctx: Ctx): void {
  // 32x32 portrait matching the exact in-game hero palette, spiky crest, eyes, and red scarf
  ctx.clearRect(0, 0, 32, 32);

  // Dark framed badge backdrop
  ctx.fillStyle = '#172334';
  rounded(ctx, 1, 1, 30, 30, 7);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.5;
  rounded(ctx, 1.5, 1.5, 29, 29, 7);
  ctx.stroke();

  // Head / hood
  ctx.fillStyle = '#f7a83c';
  rounded(ctx, 6, 8, 20, 19, 8);
  ctx.fill();

  // Shading on lower jaw/hood
  ctx.fillStyle = '#d9842a';
  rounded(ctx, 7, 20, 18, 7, 5);
  ctx.fill();

  // Matching spiky golden hair crest
  ctx.fillStyle = '#ffc863';
  rounded(ctx, 8, 9, 16, 4, 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(13, 3.5);
  ctx.lineTo(16.5, 8.5);
  ctx.lineTo(20, 4);
  ctx.lineTo(22.5, 10);
  ctx.closePath();
  ctx.fill();

  // Red scarf at bust base
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 6, 22, 20, 6, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7597';
  ctx.fillRect(8, 22.5, 16, 1.8);

  // Expressive eyes matching hero sprite
  ctx.fillStyle = '#ffffff';
  circle(ctx, 12.2, 16, 3.3);
  ctx.fill();
  circle(ctx, 20.2, 16, 3.3);
  ctx.fill();
  ctx.fillStyle = '#241a12';
  circle(ctx, 13.0, 16.3, 1.6);
  ctx.fill();
  circle(ctx, 21.0, 16.3, 1.6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(11.8, 14.6, 1.2, 1.2);
  ctx.fillRect(19.8, 14.6, 1.2, 1.2);

  // Crisp pixel-art dark outline
  ctx.strokeStyle = 'rgba(36, 26, 18, 0.72)';
  ctx.lineWidth = 1.1;
  rounded(ctx, 6, 8, 20, 19, 8);
  ctx.stroke();
}

function drawCompanionSpeed(ctx: Ctx): void {
  // 32x32 energetic cartoon streamer-inspired mascot with red & gold accents
  ctx.clearRect(0, 0, 32, 32);

  // Dark crimson-navy framed badge
  ctx.fillStyle = '#1b1120';
  rounded(ctx, 1, 1, 30, 30, 6);
  ctx.fill();
  ctx.strokeStyle = '#ff4d4f';
  ctx.lineWidth = 1.6;
  rounded(ctx, 1.5, 1.5, 29, 29, 6);
  ctx.stroke();

  // Gold corner spark pixels
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(25, 4, 2, 2);
  ctx.fillRect(27, 6, 2, 2);

  // Red hoodie/collar shoulders
  ctx.fillStyle = '#d92d3a';
  rounded(ctx, 5, 22, 22, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(10, 23, 12, 2);

  // Stylized spiky hair crest
  ctx.fillStyle = '#181822';
  rounded(ctx, 7, 5, 18, 10, 4);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(10, 3);
  ctx.lineTo(14, 6);
  ctx.lineTo(17, 2.5);
  ctx.lineTo(20, 6);
  ctx.lineTo(23, 3.5);
  ctx.lineTo(24, 9);
  ctx.closePath();
  ctx.fill();

  // Head / expressive mascot face
  ctx.fillStyle = '#9e5d3b';
  rounded(ctx, 8, 9, 16, 15, 6);
  ctx.fill();
  ctx.fillStyle = '#7e4326';
  rounded(ctx, 9, 19, 14, 5, 4);
  ctx.fill();

  // Red & gold streamer headset earcups
  ctx.fillStyle = '#ff4d4f';
  rounded(ctx, 4.5, 11, 3.5, 8, 1.5);
  ctx.fill();
  rounded(ctx, 24, 11, 3.5, 8, 1.5);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(5.2, 13, 2, 4);
  ctx.fillRect(24.8, 13, 2, 4);

  // Raised chaotic eyebrows
  ctx.fillStyle = '#181822';
  ctx.fillRect(10, 11, 4.5, 1.4);
  ctx.fillRect(17.5, 11, 4.5, 1.4);

  // Wide hyped cartoon eyes
  ctx.fillStyle = '#ffffff';
  circle(ctx, 12.5, 15, 2.8);
  ctx.fill();
  circle(ctx, 19.5, 15, 2.8);
  ctx.fill();
  ctx.fillStyle = '#1b1412';
  circle(ctx, 12.8, 15.2, 1.3);
  ctx.fill();
  circle(ctx, 19.8, 15.2, 1.3);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(11.6, 13.7, 1, 1);
  ctx.fillRect(18.6, 13.7, 1, 1);

  // Big energetic hype grin
  ctx.fillStyle = '#241216';
  rounded(ctx, 11.5, 18.5, 9, 4.2, 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(12.5, 19, 7, 1.3);
  ctx.fillStyle = '#ff6b6b';
  ctx.fillRect(14, 20.8, 4, 1.3);

  // Crisp outline
  ctx.strokeStyle = 'rgba(24, 14, 18, 0.72)';
  ctx.lineWidth = 1;
  rounded(ctx, 8, 9, 16, 15, 6);
  ctx.stroke();
}

function drawCompanionGoggins(ctx: Ctx): void {
  // 32x32 intense cartoon discipline coach mascot with amber & crimson accents
  ctx.clearRect(0, 0, 32, 32);

  // Dark tactical slate-crimson framed badge
  ctx.fillStyle = '#171118';
  rounded(ctx, 1, 1, 30, 30, 6);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.6;
  rounded(ctx, 1.5, 1.5, 29, 29, 6);
  ctx.stroke();

  // Tactical athletic shoulders with crimson & amber trim
  ctx.fillStyle = '#2b2230';
  rounded(ctx, 5, 22, 22, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(8, 23, 16, 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(12, 25, 8, 1.5);

  // Strong jawline & shaved athletic head
  ctx.fillStyle = '#8b5134';
  rounded(ctx, 8, 6, 16, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#6c3b23';
  rounded(ctx, 9, 18, 14, 6, 4);
  ctx.fill();

  // Crimson & amber athletic sweatband
  ctx.fillStyle = '#ef4444';
  rounded(ctx, 8, 8.5, 16, 4, 1.5);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(8.5, 10, 15, 1.2);

  // Determined, sharply angled brows
  ctx.strokeStyle = '#191214';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(10, 13.2);
  ctx.lineTo(15, 14.8);
  ctx.moveTo(22, 13.2);
  ctx.lineTo(17, 14.8);
  ctx.stroke();

  // Focused, locked-in eyes with amber highlight
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(10.5, 15, 4, 2.3);
  ctx.fillRect(17.5, 15, 4, 2.3);
  ctx.fillStyle = '#1b1412';
  ctx.fillRect(12, 15.2, 1.8, 2);
  ctx.fillRect(19, 15.2, 1.8, 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(11.6, 15, 0.9, 0.9);
  ctx.fillRect(18.6, 15, 0.9, 0.9);

  // Serious gritted-determination mouth
  ctx.fillStyle = '#241416';
  ctx.fillRect(12.5, 20, 7, 1.8);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(13.5, 20.4, 5, 0.9);

  // Crisp outline
  ctx.strokeStyle = 'rgba(24, 14, 18, 0.78)';
  ctx.lineWidth = 1;
  rounded(ctx, 8, 6, 16, 18, 6);
  ctx.stroke();
}

function drawDragon(ctx: Ctx): void {
  // Six 48x48 frames facing right:
  // 0 wing-up | 1 wing-mid | 2 wing-down | 3 fire-prep A | 4 fire-prep B | 5 fire-shoot
  ctx.clearRect(0, 0, 288, 48);

  const drawFrame = (index: number) => {
    const ox = index * 48;
    const isWingUp = index === 0 || index === 3 || index === 4;
    const isWingMid = index === 1;
    const isPrep = index === 3 || index === 4;
    const isPrepPeak = index === 4;
    const isShoot = index === 5;
    const bobY = index === 2 ? 2 : index === 1 ? 1 : 0;
    const tailTipY = index === 0 ? 20 : index === 2 ? 27 : 23;
    const headShiftX = isShoot ? 2 : 0;

    ctx.save();

    // Tail (left) with animated whip curve
    ctx.fillStyle = '#a82838';
    ctx.beginPath();
    ctx.moveTo(ox + 14, 29 + bobY);
    ctx.lineTo(ox + 3, tailTipY + 3);
    ctx.lineTo(ox + 8, 33 + bobY);
    ctx.closePath();
    ctx.fill();
    // Tail tip gold barb
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ox + 5, tailTipY + 2);
    ctx.lineTo(ox + 1, tailTipY - 1);
    ctx.lineTo(ox + 7, tailTipY + 5);
    ctx.closePath();
    ctx.fill();

    // Back wing
    ctx.fillStyle = '#b53928';
    ctx.beginPath();
    if (isWingUp) {
      ctx.moveTo(ox + 16, 22 + bobY);
      ctx.lineTo(ox + 7, 5 + bobY);
      ctx.lineTo(ox + 22, 10 + bobY);
      ctx.lineTo(ox + 26, 22 + bobY);
    } else if (isWingMid) {
      ctx.moveTo(ox + 16, 23 + bobY);
      ctx.lineTo(ox + 5, 19 + bobY);
      ctx.lineTo(ox + 19, 17 + bobY);
      ctx.lineTo(ox + 26, 23 + bobY);
    } else {
      ctx.moveTo(ox + 16, 24 + bobY);
      ctx.lineTo(ox + 7, 37 + bobY);
      ctx.lineTo(ox + 18, 34 + bobY);
      ctx.lineTo(ox + 26, 25 + bobY);
    }
    ctx.closePath();
    ctx.fill();

    // Torso & spine plates
    ctx.fillStyle = '#d93b48';
    rounded(ctx, ox + 12, 21 + bobY, 20, 14, 6);
    ctx.fill();
    // Belly scales
    ctx.fillStyle = '#ffcb77';
    rounded(ctx, ox + 16, 27 + bobY, 13, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#e09f3e';
    ctx.fillRect(ox + 19, 28 + bobY, 1, 5);
    ctx.fillRect(ox + 23, 28 + bobY, 1, 5);

    // Neck & Head (right)
    ctx.fillStyle = '#d93b48';
    rounded(ctx, ox + 25 + headShiftX, 13 + bobY, 14, 13, 5);
    ctx.fill();

    // Snout
    ctx.fillStyle = '#e54d58';
    rounded(ctx, ox + 32 + headShiftX, 16 + bobY, 11, 8, 3);
    ctx.fill();

    // Fire glow inside throat/jaw on prep & shoot
    if (isPrep || isShoot) {
      ctx.fillStyle = '#52151e';
      ctx.fillRect(ox + 34 + headShiftX, 20.5 + bobY, 9, 4.5);
      ctx.fillStyle = isShoot || isPrepPeak ? '#fff8d6' : '#ff9f1c';
      circle(ctx, ox + 40 + headShiftX, 22.5 + bobY, isShoot ? 4.0 : isPrepPeak ? 3.2 : 2.3);
      ctx.fill();
    }

    // Horns
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ox + 27 + headShiftX, 14 + bobY);
    ctx.lineTo(ox + 22 + headShiftX, 5 + bobY);
    ctx.lineTo(ox + 31 + headShiftX, 13 + bobY);
    ctx.closePath();
    ctx.fill();

    // Fierce Eye
    ctx.fillStyle = isPrep || isShoot ? '#fff8d6' : '#ffffff';
    circle(ctx, ox + 34 + headShiftX, 17 + bobY, 2.6);
    ctx.fill();
    ctx.fillStyle = isPrep ? '#ff5900' : '#1b1412';
    circle(ctx, ox + 34.8 + headShiftX, 17 + bobY, 1.3);
    ctx.fill();

    // Front wing membrane + dark edge
    ctx.fillStyle = '#f26444';
    ctx.beginPath();
    if (isWingUp) {
      ctx.moveTo(ox + 18, 22 + bobY);
      ctx.lineTo(ox + 11, 3 + bobY);
      ctx.lineTo(ox + 26, 9 + bobY);
      ctx.lineTo(ox + 27, 22 + bobY);
    } else if (isWingMid) {
      ctx.moveTo(ox + 18, 23 + bobY);
      ctx.lineTo(ox + 8, 20 + bobY);
      ctx.lineTo(ox + 21, 18 + bobY);
      ctx.lineTo(ox + 27, 23 + bobY);
    } else {
      ctx.moveTo(ox + 18, 25 + bobY);
      ctx.lineTo(ox + 11, 40 + bobY);
      ctx.lineTo(ox + 23, 35 + bobY);
      ctx.lineTo(ox + 27, 25 + bobY);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 12, 16, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Claws & Torso outline
    ctx.fillStyle = '#a82838';
    rounded(ctx, ox + 16, 33 + bobY, 5, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 25, 33 + bobY, 5, 4, 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(28, 12, 16, 0.65)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 12, 21 + bobY, 20, 14, 6);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < 6; i++) drawFrame(i);
}

function drawFireball(ctx: Ctx): void {
  // Four 16x16 rotating high-contrast flame frames (reads clearly on dark & bright skies)
  ctx.clearRect(0, 0, 64, 16);
  for (let i = 0; i < 4; i++) {
    const ox = i * 16;
    const wisp = i % 2 === 0 ? 1 : -1;
    // Crisp dark crimson rim for light-sky contrast
    ctx.fillStyle = '#6b121b';
    circle(ctx, ox + 8, 8, 7.2);
    ctx.fill();
    // Outer red-orange halo
    ctx.fillStyle = '#ff4d2e';
    circle(ctx, ox + 8, 8, 6.2);
    ctx.fill();
    // Flame wisps
    ctx.fillStyle = '#ff8800';
    circle(ctx, ox + 8 + wisp * 2, 5, 2.4);
    ctx.fill();
    circle(ctx, ox + 8 - wisp * 2, 11, 2.4);
    ctx.fill();
    // Orange mid core
    ctx.fillStyle = '#ff9f1c';
    circle(ctx, ox + 8, 8, 4.4);
    ctx.fill();
    // Hot white-gold center
    ctx.fillStyle = '#fff8d6';
    circle(ctx, ox + 8 + (i === 1 ? 1 : 0), 8 + (i === 2 ? 1 : 0), 2.5);
    ctx.fill();
  }
}

function drawFartCloud(ctx: Ctx): void {
  // Three 32x32 frames: 0 launch puff, 1 swirling cartoon cloud, 2 expanding/dissipating ring
  ctx.clearRect(0, 0, 96, 32);
  for (let i = 0; i < 3; i++) {
    const ox = i * 32;
    const lobes =
      i === 0
        ? [
            [14, 16, 6],
            [19, 13, 5],
            [19, 19, 5],
          ]
        : i === 1
          ? [
              [10, 17, 6],
              [16, 12, 7],
              [22, 16, 6.5],
              [16, 21, 6],
            ]
          : [
              [8, 16, 5],
              [16, 9, 5.5],
              [24, 16, 5],
              [16, 23, 5.5],
            ];

    ctx.save();
    // Soft dark-olive border so cloud reads cleanly against bright sky or cave stone
    ctx.fillStyle = 'rgba(54, 83, 20, 0.6)';
    lobes.forEach(([cx, cy, r]) => {
      circle(ctx, ox + cx, cy, r + 1.1);
      ctx.fill();
    });

    ctx.fillStyle = i === 2 ? 'rgba(132, 204, 22, 0.9)' : '#74c648';
    lobes.forEach(([cx, cy, r]) => {
      circle(ctx, ox + cx, cy, r);
      ctx.fill();
    });

    // Bright lime-yellow cartoon core & swirl
    ctx.fillStyle = i === 2 ? '#ecfccb' : '#bef264';
    circle(ctx, ox + 16, 16, i === 0 ? 5.5 : i === 1 ? 6.8 : 4.6);
    ctx.fill();

    // Comic swirl / stink lines
    ctx.strokeStyle = '#365314';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (i === 0) {
      ctx.arc(ox + 16, 16, 3.3, 0.2, Math.PI * 1.4);
    } else if (i === 1) {
      ctx.arc(ox + 16, 16, 4.7, 0, Math.PI * 1.6);
      ctx.moveTo(ox + 9, 11);
      ctx.lineTo(ox + 11, 9);
    } else {
      ctx.arc(ox + 16, 16, 7.2, 0.4, Math.PI * 1.75);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawHypnotist(ctx: Ctx): void {
  // Twelve 40x56 frames facing right:
  // 0-1 idle | 2-3 flirty/approach | 4-5 walk | 6-7 hypnosis-prep | 8 cast | 9 shock | 10 angry | 11 defeat
  const FRAME_W = 40;
  const FRAME_H = 56;
  const FRAMES = 12;
  ctx.clearRect(0, 0, FRAME_W * FRAMES, FRAME_H);

  const outline = '#32104a';
  const brownDark = '#2b1510';
  const brownMid = '#4a241c';
  const brownHi = '#6e3b2e';
  const bunPurple = '#7c1ff5';
  const bunPurpleDark = '#4c1d95';
  const bunPurpleHi = '#c084fc';
  const pinkDark = '#db2777';
  const pinkMid = '#ff5eb8';
  const pinkHi = '#ff9bd5';
  const skin = '#ffd6c9';
  const skinShadow = '#f1b0a1';
  const skinHi = '#fff0ea';
  const suitPurple = '#6d1cf5';
  const suitDark = '#43129e';
  const suitHi = '#9d5cff';
  const cyanTrim = '#2dd4bf';
  const cyanEye = '#38e8ff';
  const gold = '#ffd166';

  for (let i = 0; i < FRAMES; i++) {
    const ox = i * FRAME_W;
    const isIdle = i === 0 || i === 1;
    const isFlirt = i === 2 || i === 3;
    const isWalk = i === 4 || i === 5;
    const isPrep = i === 6 || i === 7;
    const isCast = i === 8;
    const isShock = i === 9;
    const isAngry = i === 10;
    const isDefeat = i === 11;

    const bob =
      i === 1 || i === 3 || i === 5 ? 1 : isShock ? -1 : isAngry ? 1 : isDefeat ? 2 : 0;
    const footSwing = i === 4 ? 2.6 : i === 5 ? -2.6 : isDefeat ? 3 : 0;
    const leanX = isCast ? 1.5 : isShock ? -1.5 : isAngry ? 1 : 0;
    const hairFloat = isPrep || isCast ? -2 : isShock ? -1.5 : isDefeat ? -1 : 0;

    ctx.save();

    // --- 1. Long cascading layered wavy pink hair behind body ---
    ctx.fillStyle = outline;
    rounded(ctx, ox + 5 + leanX * 0.4, 20 + bob + hairFloat, 27, 21, 9);
    ctx.fill();

    // Flowing back pink waves (left & right silhouette flares)
    ctx.fillStyle = pinkDark;
    ctx.beginPath();
    ctx.moveTo(ox + 9, 20 + bob + hairFloat);
    ctx.quadraticCurveTo(ox + 3, 27 + bob + hairFloat, ox + 6, 37 + bob + hairFloat);
    ctx.lineTo(ox + 11, 35 + bob + hairFloat);
    ctx.lineTo(ox + 13, 39 + bob + hairFloat);
    ctx.lineTo(ox + 28, 39 + bob + hairFloat);
    ctx.lineTo(ox + 32, 34 + bob + hairFloat);
    ctx.quadraticCurveTo(ox + 34, 26 + bob + hairFloat, ox + 29, 20 + bob + hairFloat);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = pinkMid;
    rounded(ctx, ox + 7, 20 + bob + hairFloat, 24, 15, 7);
    ctx.fill();
    ctx.fillStyle = pinkHi;
    rounded(ctx, ox + 8, 22 + bob + hairFloat, 6, 10, 3);
    ctx.fill();
    rounded(ctx, ox + 25, 22 + bob + hairFloat, 5, 9, 2.5);
    ctx.fill();

    // --- 2. Shapely legs & purple high heels (heels land at y=55..56) ---
    // Back leg
    ctx.fillStyle = outline;
    rounded(ctx, ox + 13 - footSwing, 37 + bob * 0.3, 6.8, 15, 3);
    ctx.fill();
    ctx.fillStyle = skinShadow;
    rounded(ctx, ox + 14 - footSwing, 38 + bob * 0.3, 4.8, 13, 2.2);
    ctx.fill();

    // Front leg (curved thigh + calf with skin highlight)
    ctx.fillStyle = outline;
    rounded(ctx, ox + 20 + footSwing, 37 + bob * 0.3, 7.2, 15, 3.2);
    ctx.fill();
    ctx.fillStyle = skin;
    rounded(ctx, ox + 21 + footSwing, 38 + bob * 0.3, 5.2, 13, 2.4);
    ctx.fill();
    ctx.fillStyle = skinHi;
    ctx.fillRect(ox + 22.5 + footSwing, 40 + bob * 0.3, 1.5, 6);

    // Stylish purple heels reaching frame bottom (y=56)
    ctx.fillStyle = outline;
    rounded(ctx, ox + 12.5 - footSwing, 50, 7.5, 6, 2);
    ctx.fill();
    rounded(ctx, ox + 20 + footSwing, 50, 8.2, 6, 2);
    ctx.fill();

    ctx.fillStyle = suitDark;
    rounded(ctx, ox + 13.5 - footSwing, 51, 5.5, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = bunPurple;
    rounded(ctx, ox + 21 + footSwing, 51, 6.2, 4, 1.5);
    ctx.fill();
    ctx.fillStyle = bunPurpleHi;
    ctx.fillRect(ox + 22 + footSwing, 51.4, 3, 1.2);

    // --- 3. Glamorous purple fantasy outfit with cyan trim ---
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.moveTo(ox + 12 + leanX, 24 + bob);
    ctx.lineTo(ox + 28 + leanX, 24 + bob);
    ctx.lineTo(ox + 26.5 + leanX, 31 + bob);
    ctx.lineTo(ox + 28.5 + leanX, 39 + bob);
    ctx.lineTo(ox + 21 + leanX, 43 + bob);
    ctx.lineTo(ox + 19 + leanX, 43 + bob);
    ctx.lineTo(ox + 11.5 + leanX, 39 + bob);
    ctx.lineTo(ox + 13.5 + leanX, 31 + bob);
    ctx.closePath();
    ctx.fill();

    // Dress/bodysuit base
    ctx.fillStyle = suitPurple;
    ctx.beginPath();
    ctx.moveTo(ox + 13 + leanX, 25 + bob);
    ctx.lineTo(ox + 27 + leanX, 25 + bob);
    ctx.lineTo(ox + 25.5 + leanX, 31 + bob);
    ctx.lineTo(ox + 27.5 + leanX, 38.5 + bob);
    ctx.lineTo(ox + 20 + leanX, 42 + bob);
    ctx.lineTo(ox + 12.5 + leanX, 38.5 + bob);
    ctx.lineTo(ox + 14.5 + leanX, 31 + bob);
    ctx.closePath();
    ctx.fill();

    // Sculpted highlight + deep waist shade
    ctx.fillStyle = suitDark;
    rounded(ctx, ox + 13.5 + leanX, 34 + bob, 13, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = suitHi;
    rounded(ctx, ox + 15 + leanX, 26 + bob, 9.5, 5, 2.5);
    ctx.fill();

    // Signature cyan-teal trim at neckline & hip hem
    ctx.fillStyle = cyanTrim;
    ctx.fillRect(ox + 15 + leanX, 24.8 + bob, 10, 1.6);
    ctx.beginPath();
    ctx.moveTo(ox + 13 + leanX, 38 + bob);
    ctx.lineTo(ox + 20 + leanX, 41.5 + bob);
    ctx.lineTo(ox + 27 + leanX, 38 + bob);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = cyanTrim;
    ctx.stroke();

    // Sweetheart neckline skin accent & purple choker with cyan gem
    ctx.fillStyle = skin;
    rounded(ctx, ox + 16.5 + leanX, 21.5 + bob, 7, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = suitDark;
    ctx.fillRect(ox + 16.5 + leanX, 22.2 + bob, 7, 1.8);
    ctx.fillStyle = cyanEye;
    ctx.fillRect(ox + 19.5 + leanX, 22.4 + bob, 1.5, 1.5);

    // --- 4. Twin Dark Brown Hair Buns & Vivid Purple Pom-Pom Accessories ---
    // Left bun & purple pom-pom
    ctx.fillStyle = outline;
    circle(ctx, ox + 11 + leanX * 0.5, 6.8 + bob, 5.2);
    ctx.fill();
    circle(ctx, ox + 29 + leanX * 0.5, 6.8 + bob, 5.2);
    ctx.fill();

    ctx.fillStyle = bunPurpleDark;
    circle(ctx, ox + 11 + leanX * 0.5, 6.8 + bob, 4.2);
    ctx.fill();
    circle(ctx, ox + 29 + leanX * 0.5, 6.8 + bob, 4.2);
    ctx.fill();

    ctx.fillStyle = bunPurple;
    circle(ctx, ox + 11 + leanX * 0.5, 6.2 + bob, 3.6);
    ctx.fill();
    circle(ctx, ox + 29 + leanX * 0.5, 6.2 + bob, 3.6);
    ctx.fill();

    ctx.fillStyle = bunPurpleHi;
    circle(ctx, ox + 9.8 + leanX * 0.5, 5.0 + bob, 1.4);
    ctx.fill();
    circle(ctx, ox + 27.8 + leanX * 0.5, 5.0 + bob, 1.4);
    ctx.fill();

    // Dark brown hair crown / base
    ctx.fillStyle = outline;
    rounded(ctx, ox + 10.5 + leanX * 0.5, 6 + bob, 19, 14, 7);
    ctx.fill();
    ctx.fillStyle = brownDark;
    rounded(ctx, ox + 11.5 + leanX * 0.5, 7 + bob, 17, 12, 6);
    ctx.fill();
    ctx.fillStyle = brownMid;
    rounded(ctx, ox + 13 + leanX * 0.5, 7.5 + bob, 14, 7, 4);
    ctx.fill();
    ctx.fillStyle = brownHi;
    ctx.fillRect(ox + 15 + leanX * 0.5, 8.5 + bob, 6, 1.6);

    // --- 5. Expressive Cartoon Face ---
    ctx.fillStyle = outline;
    rounded(ctx, ox + 12.5 + leanX * 0.6, 11 + bob, 15, 11.5, 5.5);
    ctx.fill();
    ctx.fillStyle = skin;
    rounded(ctx, ox + 13.5 + leanX * 0.6, 11.5 + bob, 13, 10, 5);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = isShock || isAngry ? '#ff8fa3' : '#ffb3c6';
    circle(ctx, ox + 15.2 + leanX * 0.6, 18.5 + bob, isShock ? 1.8 : 1.3);
    ctx.fill();
    circle(ctx, ox + 25.0 + leanX * 0.6, 18.5 + bob, isShock ? 1.8 : 1.3);
    ctx.fill();

    // Front brown bangs + signature gold star hairclip!
    ctx.fillStyle = brownDark;
    ctx.beginPath();
    ctx.moveTo(ox + 12.5 + leanX * 0.6, 12.5 + bob);
    ctx.quadraticCurveTo(ox + 20 + leanX * 0.6, 9 + bob, ox + 27.5 + leanX * 0.6, 13 + bob);
    ctx.lineTo(ox + 26 + leanX * 0.6, 14.2 + bob);
    ctx.quadraticCurveTo(ox + 20 + leanX * 0.6, 12 + bob, ox + 14 + leanX * 0.6, 14.2 + bob);
    ctx.closePath();
    ctx.fill();

    // Gold star clip on upper right forehead
    ctx.fillStyle = gold;
    ctx.fillRect(ox + 23.2 + leanX * 0.6, 10.2 + bob, 2.8, 1.2);
    ctx.fillRect(ox + 24.0 + leanX * 0.6, 9.4 + bob, 1.2, 2.8);

    // Wavy front pink hair locks framing both cheeks + cyan earring
    ctx.fillStyle = pinkMid;
    rounded(ctx, ox + 11.8 + leanX * 0.6, 14 + bob, 2.6, 10, 1.2);
    ctx.fill();
    rounded(ctx, ox + 25.8 + leanX * 0.6, 14 + bob, 2.6, 10, 1.2);
    ctx.fill();
    ctx.fillStyle = pinkHi;
    ctx.fillRect(ox + 12.2 + leanX * 0.6, 15 + bob, 1.1, 7);
    ctx.fillRect(ox + 26.2 + leanX * 0.6, 15 + bob, 1.1, 7);
    ctx.fillStyle = cyanTrim;
    ctx.fillRect(ox + 11.4 + leanX * 0.6, 18.8 + bob, 1.4, 1.4);

    // --- 6. Facial Expressions & Eyes ---
    const fx = ox + leanX * 0.6;
    if (isDefeat) {
      // Swirly knocked-out spiral eyes + crooked dizzy mouth + spinning stars
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.3;
      [17.2, 22.8].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(fx + ex, 16 + bob, 2.0, 0, Math.PI * 1.75);
        ctx.stroke();
      });
      ctx.fillStyle = '#fb7185';
      circle(ctx, fx + 20.6, 19.8 + bob, 1.3);
      ctx.fill();
      ctx.fillStyle = gold;
      circle(ctx, ox + 9, 1.8, 1.6);
      ctx.fill();
      circle(ctx, ox + 31, 2.4, 1.6);
      ctx.fill();
    } else if (isShock) {
      // Wide startled O_O eyes + shocked "O" mouth + green stink comic wave!
      [17.2, 22.8].forEach((ex) => {
        ctx.fillStyle = '#ffffff';
        circle(ctx, fx + ex, 15.8 + bob, 2.6);
        ctx.fill();
        ctx.fillStyle = cyanEye;
        circle(ctx, fx + ex + 0.4, 15.8 + bob, 1.2);
        ctx.fill();
        ctx.fillStyle = outline;
        circle(ctx, fx + ex + 0.4, 15.8 + bob, 0.7);
        ctx.fill();
      });
      ctx.fillStyle = '#fb7185';
      circle(ctx, fx + 20, 19.6 + bob, 1.4);
      ctx.fill();
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(ox + 33, 10, 2, 4);
      ctx.fillRect(ox + 35, 8, 2, 4);
    } else if (isAngry) {
      // Narrowed angry/dizzy brows + fiery cyan eyes + gritted pout
      ctx.fillStyle = '#ffffff';
      circle(ctx, fx + 17.2, 16 + bob, 2.3);
      ctx.fill();
      circle(ctx, fx + 22.8, 16 + bob, 2.3);
      ctx.fill();
      ctx.fillStyle = cyanEye;
      circle(ctx, fx + 17.6, 16.2 + bob, 1.3);
      ctx.fill();
      circle(ctx, fx + 23.2, 16.2 + bob, 1.3);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(fx + 14.8, 13.6 + bob);
      ctx.lineTo(fx + 19.0, 14.8 + bob);
      ctx.moveTo(fx + 25.2, 13.6 + bob);
      ctx.lineTo(fx + 21.0, 14.8 + bob);
      ctx.stroke();
      ctx.fillStyle = pinkDark;
      ctx.fillRect(fx + 18.5, 19.5 + bob, 3, 1.2);
    } else if (isPrep || isCast) {
      // Glowing hypnotic spiral eyes!
      [17.2, 22.8].forEach((ex) => {
        ctx.fillStyle = i === 7 || isCast ? '#ff85ff' : '#e9d5ff';
        circle(ctx, fx + ex, 15.9 + bob, 2.6);
        ctx.fill();
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(fx + ex, 15.9 + bob, 1.5, 0, Math.PI * 1.55);
        ctx.stroke();
        ctx.fillStyle = cyanEye;
        circle(ctx, fx + ex + 0.2, 15.9 + bob, 0.8);
        ctx.fill();
      });
      ctx.fillStyle = pinkDark;
      ctx.fillRect(fx + 19, 19.5 + bob, 2.2, 1.2);
    } else {
      // Idle / Walk / Flirty Approach: expressive cyan anime eyes (+ playful wink on frame 1/3!)
      const winkRight = i === 1 || i === 3;
      // Left eye open with bright cyan iris + white sparkle
      ctx.fillStyle = '#ffffff';
      circle(ctx, fx + 17.2, 15.9 + bob, 2.5);
      ctx.fill();
      ctx.fillStyle = cyanEye;
      circle(ctx, fx + 17.7, 16.1 + bob, 1.6);
      ctx.fill();
      ctx.fillStyle = '#0369a1';
      circle(ctx, fx + 17.8, 16.2 + bob, 0.8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx + 16.6, 14.6 + bob, 1.1, 1.1);
      ctx.fillStyle = outline;
      ctx.fillRect(fx + 15.0, 13.4 + bob, 4.0, 1.1);

      if (winkRight) {
        // Playful curved wink matching the reference image!
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(fx + 20.8, 16.2 + bob);
        ctx.quadraticCurveTo(fx + 23.0, 14.5 + bob, fx + 25.0, 16.2 + bob);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        circle(ctx, fx + 22.8, 15.9 + bob, 2.5);
        ctx.fill();
        ctx.fillStyle = cyanEye;
        circle(ctx, fx + 23.3, 16.1 + bob, 1.6);
        ctx.fill();
        ctx.fillStyle = '#0369a1';
        circle(ctx, fx + 23.4, 16.2 + bob, 0.8);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx + 22.2, 14.6 + bob, 1.1, 1.1);
        ctx.fillStyle = outline;
        ctx.fillRect(fx + 21.0, 13.4 + bob, 4.0, 1.1);
      }

      // Cute rosy lip smile
      ctx.fillStyle = pinkDark;
      ctx.fillRect(fx + 19, 19.3 + bob, 2.4, 1.3);

      // Tiny floating heart/sparkle during flirty approach idle
      if (isFlirt) {
        ctx.fillStyle = '#ff5eb8';
        circle(ctx, ox + 32.5, 11.5 - (i === 3 ? 1 : 0), 1.6);
        ctx.fill();
        circle(ctx, ox + 34.7, 11.5 - (i === 3 ? 1 : 0), 1.6);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ox + 31.2, 12.2 - (i === 3 ? 1 : 0));
        ctx.lineTo(ox + 33.6, 15.0 - (i === 3 ? 1 : 0));
        ctx.lineTo(ox + 36.0, 12.2 - (i === 3 ? 1 : 0));
        ctx.closePath();
        ctx.fill();
      }
    }

    // --- 7. Expressive Arms & Magic Effects ---
    ctx.fillStyle = skin;
    if (isPrep || isCast) {
      // Raised enchanting arm with glowing magenta-cyan magic orb
      rounded(ctx, ox + 26 + leanX, 23 + bob, 8.5, 3.8, 1.8);
      ctx.fill();
      rounded(ctx, ox + 9 + leanX, 25 + bob, 4, 7, 2);
      ctx.fill();
      ctx.fillStyle = i === 7 || isCast ? '#ff70ff' : '#c084fc';
      circle(ctx, ox + 35 + leanX, 24.5 + bob, isCast ? 4.2 : 3.0);
      ctx.fill();
      ctx.fillStyle = cyanEye;
      circle(ctx, ox + 35 + leanX, 24.5 + bob, isCast ? 2.0 : 1.3);
      ctx.fill();
    } else if (isShock) {
      // Pinched-nose / horrified hand-up recoil
      rounded(ctx, ox + 24 + leanX, 20 + bob, 4.2, 7.5, 2);
      ctx.fill();
      rounded(ctx, ox + 8 + leanX, 25 + bob, 4.2, 8, 2);
      ctx.fill();
    } else if (isAngry) {
      // Cross-hip / clenched-fist frustrated pose
      rounded(ctx, ox + 26 + leanX, 23 + bob, 5, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 9 + leanX, 25 + bob, 4, 8, 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(ox + 32, 9, 3, 1.5);
      ctx.fillRect(ox + 33, 7.5, 1.5, 3);
    } else if (isDefeat) {
      // Flung wide in comical daze
      rounded(ctx, ox + 5, 23 + bob, 5, 8, 2);
      ctx.fill();
      rounded(ctx, ox + 30, 23 + bob, 5, 8, 2);
      ctx.fill();
    } else if (isFlirt) {
      // Hand playfully lifted near cheek, other resting gracefully at hip
      rounded(ctx, ox + 26, 20 + bob, 4, 8, 1.8);
      ctx.fill();
      rounded(ctx, ox + 10, 25 + bob, 3.8, 8, 1.8);
      ctx.fill();
    } else {
      const armShift = isWalk ? (i === 4 ? 1.8 : -1.8) : 0;
      rounded(ctx, ox + 10, 25 + bob + armShift, 3.6, 8.5, 1.8);
      ctx.fill();
      rounded(ctx, ox + 26.5, 25 + bob - armShift, 3.6, 8.5, 1.8);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawHypnoRing(ctx: Ctx): void {
  // Two 32x32 frames of vibrant violet/pink/cyan concentric hypnosis rings
  ctx.clearRect(0, 0, 64, 32);
  for (let i = 0; i < 2; i++) {
    const ox = i * 32;
    ctx.save();
    ctx.strokeStyle = i === 0 ? '#c084fc' : '#ff5eb8';
    ctx.lineWidth = 2.4;
    circle(ctx, ox + 16, 16, i === 0 ? 11.5 : 13.5);
    ctx.stroke();

    ctx.strokeStyle = i === 0 ? '#38e8ff' : '#c084fc';
    ctx.lineWidth = 1.6;
    circle(ctx, ox + 16, 16, i === 0 ? 6.5 : 8.5);
    ctx.stroke();

    ctx.fillStyle = i === 0 ? '#f3d9ff' : '#38e8ff';
    circle(ctx, ox + 16, 16, i === 0 ? 2.5 : 3.2);
    ctx.fill();

    // Orbiting sparkle dots
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + (i === 0 ? 16 : 6), i === 0 ? 4.5 : 16, 1.6);
    ctx.fill();
    circle(ctx, ox + (i === 0 ? 16 : 26), i === 0 ? 27.5 : 16, 1.6);
    ctx.fill();
    ctx.restore();
  }
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.heroIcon, 32, 32, drawHeroIcon);
  makeCanvas(scene, TEX.companionSpeed, 32, 32, drawCompanionSpeed);
  makeCanvas(scene, TEX.companionGoggins, 32, 32, drawCompanionGoggins);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.dragon, 288, 48, drawDragon);
  makeCanvas(scene, TEX.fireball, 64, 16, drawFireball);
  makeCanvas(scene, TEX.fartCloud, 96, 32, drawFartCloud);
  makeCanvas(scene, TEX.hypnotist, 480, 56, drawHypnotist);
  makeCanvas(scene, TEX.hypnoRing, 64, 32, drawHypnoRing);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and multi-frame entities are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.dragon, 6, 48);
  addStripFrames(scene, TEX.fireball, 4, 16);
  addStripFrames(scene, TEX.fartCloud, 3, 32);
  addStripFrames(scene, TEX.hypnotist, 12, 40, 56);
  addStripFrames(scene, TEX.hypnoRing, 2, 32);
}

function addStripFrames(
  scene: Phaser.Scene,
  key: string,
  count: number,
  frameWidth: number,
  frameHeight = frameWidth,
): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * frameWidth, 0, frameWidth, frameHeight);
  }
}
