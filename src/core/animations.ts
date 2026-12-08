import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));

  create(scene, 'player-idle', frames(spec.anims.idle), 3, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 1, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 1, 0);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 1, 0);
  create(
    scene,
    'player-attack-prep',
    frames(spec.anims.attackPrep ?? spec.anims.idle),
    12,
    0,
  );
  create(scene, 'player-attack', frames(spec.anims.attack ?? spec.anims.idle), 14, 0);

  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  create(
    scene,
    'dragon-fly',
    [
      { key: TEX.dragon, frame: 0 },
      { key: TEX.dragon, frame: 1 },
      { key: TEX.dragon, frame: 2 },
      { key: TEX.dragon, frame: 1 },
    ],
    8,
    -1,
  );
  create(
    scene,
    'dragon-prep',
    [
      { key: TEX.dragon, frame: 3 },
      { key: TEX.dragon, frame: 4 },
    ],
    10,
    -1,
  );
  create(scene, 'dragon-shoot', [{ key: TEX.dragon, frame: 5 }], 1, 0);

  create(
    scene,
    'fireball-spin',
    [
      { key: TEX.fireball, frame: 0 },
      { key: TEX.fireball, frame: 1 },
      { key: TEX.fireball, frame: 2 },
      { key: TEX.fireball, frame: 3 },
    ],
    14,
    -1,
  );

  create(
    scene,
    'fart-puff',
    [
      { key: TEX.fartCloud, frame: 0 },
      { key: TEX.fartCloud, frame: 1 },
      { key: TEX.fartCloud, frame: 2 },
    ],
    8,
    -1,
  );

  create(
    scene,
    'hypnotist-idle',
    [
      { key: TEX.hypnotist, frame: 0 },
      { key: TEX.hypnotist, frame: 1 },
    ],
    2.5,
    -1,
  );
  create(
    scene,
    'hypnotist-flirt',
    [
      { key: TEX.hypnotist, frame: 2 },
      { key: TEX.hypnotist, frame: 3 },
    ],
    4,
    -1,
  );
  create(
    scene,
    'hypnotist-walk',
    [
      { key: TEX.hypnotist, frame: 4 },
      { key: TEX.hypnotist, frame: 5 },
    ],
    6,
    -1,
  );
  create(
    scene,
    'hypnotist-prep',
    [
      { key: TEX.hypnotist, frame: 6 },
      { key: TEX.hypnotist, frame: 7 },
    ],
    9,
    -1,
  );
  create(scene, 'hypnotist-cast', [{ key: TEX.hypnotist, frame: 8 }], 1, 0);
  create(scene, 'hypnotist-shock', [{ key: TEX.hypnotist, frame: 9 }], 1, 0);
  create(scene, 'hypnotist-angry', [{ key: TEX.hypnotist, frame: 10 }], 1, 0);
  create(scene, 'hypnotist-defeat', [{ key: TEX.hypnotist, frame: 11 }], 1, 0);

  create(
    scene,
    'hypno-ring-pulse',
    [
      { key: TEX.hypnoRing, frame: 0 },
      { key: TEX.hypnoRing, frame: 1 },
    ],
    8,
    -1,
  );
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
