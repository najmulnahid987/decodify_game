import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end regression & smoke tests across Title, LevelSelect, HUD, Pause,
 * Result, audio/mute persistence, and all four levels (1-1 through 1-4).
 */

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(500);
  await expect.poll(() => activeScenes(page)).toContain('Title');
}

async function bootToLevel(page: Page, levelIndex = 0, unlockAll = false): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');

  if (unlockAll) {
    await page.keyboard.press('KeyU');
    await page.waitForFunction(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game?.scene.getScene('LevelSelect');
      return (
        game?.scene.isActive('LevelSelect') &&
        Array.isArray(scene?.cards) &&
        scene.cards.length === 4 &&
        scene.cards.every((c: any) => !c.locked)
      );
    });
  }

  for (let i = 0; i < levelIndex; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
  }

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('Game');
  await expect.poll(() => activeScenes(page)).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Level Select 2x2 grid, U unlock-all, and M mute persistence work cleanly', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page)).toContain('LevelSelect');

  const initialUnlockedCards = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('LevelSelect');
    return (scene?.cards ?? []).map((c: any) => ({ id: c.level.id, locked: c.locked }));
  });
  expect(initialUnlockedCards).toHaveLength(4);
  expect(initialUnlockedCards.every((c: any) => !c.locked)).toBe(true);

  // Unlock all levels shortcut U remains idempotent
  await page.keyboard.press('KeyU');
  await page.waitForTimeout(300);

  const gridState = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('LevelSelect');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    const cards = (scene?.cards ?? []).map((c: any) => ({
      id: c.level.id,
      x: c.container.x,
      y: c.container.y,
      locked: c.locked,
    }));
    return { cards, unlocked: save?.unlocked ?? [] };
  });

  expect(gridState.unlocked).toHaveLength(4);
  expect(gridState.unlocked).toEqual(expect.arrayContaining(['1-1', '1-2', '1-3', '1-4']));
  expect(gridState.cards).toHaveLength(4);
  expect(gridState.cards.every((c: any) => !c.locked)).toBe(true);
  // 2x2 layout: two distinct columns and two distinct rows within 960x540 bounds
  expect(gridState.cards[0].x).toBeLessThan(gridState.cards[1].x);
  expect(gridState.cards[0].y).toBe(gridState.cards[1].y);
  expect(gridState.cards[2].y).toBeGreaterThan(gridState.cards[0].y);
  expect(gridState.cards[3].y).toBeLessThan(540);

  // Toggle mute with M and confirm persistence across reload
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(100);
  const mutedAfterKey = await page.evaluate(() => ({
    storage: localStorage.getItem('decodify.muted.v1'),
    soundMute: (window as { __DECODIFY__?: any }).__DECODIFY__?.sound?.mute,
  }));
  expect(mutedAfterKey.storage).toBe('1');
  expect(mutedAfterKey.soundMute).toBe(true);

  await page.reload();
  await page.waitForFunction(() => Boolean((window as { __DECODIFY__?: any }).__DECODIFY__?.isBooted));
  const persistedMute = await page.evaluate(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__?.sound?.mute,
  );
  expect(persistedMute).toBe(true);

  expect(errors, errors.join('\n')).toEqual([]);
});

test('Level 1-3 (Skyfire Trail): Dragon fireballs, Pause/Resume, R restart, and completion', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToLevel(page, 2, true); // 1-3

  const levelInfo = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const dragons = scene.groups.enemies
      .getChildren()
      .filter((e: any) => e.flying)
      .map((d: any) => ({ x: d.x, y: d.y, stompable: d.stompable }));
    return { id: scene.levelDef.id, dragons };
  });

  expect(levelInfo.id).toBe('1-3');
  expect(levelInfo.dragons.length).toBeGreaterThanOrEqual(1);
  expect(levelInfo.dragons[0].stompable).toBe(true);

  // Move player within detection range below first dragon to trigger prep + fireball
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const dragon = scene.groups.enemies.getChildren().find((e: any) => e.flying);
    scene.player.body.reset(dragon.x - 160, dragon.y + 120);
  });

  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return (scene?.groups?.enemyProjectiles?.getLength?.() ?? 0) > 0;
    },
    null,
    { timeout: 4000 },
  );

  // Pause & resume
  await page.keyboard.press('KeyP');
  await expect.poll(() => activeScenes(page)).toContain('Pause');
  await page.keyboard.press('Escape');
  await expect.poll(() => activeScenes(page)).not.toContain('Pause');

  // Restart with R
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(500);
  expect(await activeScenes(page)).toContain('Game');

  // Complete 1-3 -> unlocks 1-4
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const unlocked = await page.evaluate(
    () => JSON.parse(localStorage.getItem('decodify.save.v1') ?? '{}').unlocked ?? [],
  );
  expect(unlocked).toContain('1-4');
  expect(errors, errors.join('\n')).toEqual([]);
});

test('Level 1-4 (Hypnotic Ruins): Fart attack, Hypnotist counterplay, hypnosis cycle, and completion', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToLevel(page, 3, true); // 1-4

  const startInfo = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return {
      id: scene.levelDef.id,
      hypnotists: scene.groups.enemies.getChildren().filter((e: any) => !e.stompable).length,
    };
  });
  expect(startInfo.id).toBe('1-4');
  expect(startInfo.hypnotists).toBeGreaterThanOrEqual(1);

  // One-shot Fart attack spawns FartCloud
  await page.keyboard.press('KeyF');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return (scene?.groups?.playerAttacks?.getLength?.() ?? 0) > 0;
    },
    null,
    { timeout: 2000 },
  );

  // Trigger hypnosis and verify HUD badge + expiry
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.applyHypnosis(700, game.loop.time);
  });

  const hypActive = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    const gameScene = game.scene.getScene('Game');
    return {
      hypnotized: gameScene.player.isHypnotized(game.loop.time),
      badgeVisible: hud.hypnoContainer.visible,
    };
  });
  expect(hypActive.hypnotized).toBe(true);
  expect(hypActive.badgeVisible).toBe(true);

  await page.waitForTimeout(850);
  const hypExpired = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    const gameScene = game.scene.getScene('Game');
    return {
      hypnotized: gameScene.player.isHypnotized(game.loop.time),
      badgeVisible: hud.hypnoContainer.visible,
    };
  });
  expect(hypExpired.hypnotized).toBe(false);
  expect(hypExpired.badgeVisible).toBe(false);

  // Stomping a Hypnotist repels the player without killing the Hypnotist
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const hyp = scene.groups.enemies.getChildren().find((e: any) => !e.stompable && e.alive);
    scene.player.body.reset(hyp.x, hyp.body.top - 10);
    scene.player.body.setVelocityY(160);
  });
  await page.waitForTimeout(250);
  const stillAliveAfterStomp = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return scene.groups.enemies.getChildren().filter((e: any) => !e.stompable && e.alive).length;
  });
  expect(stillAliveAfterStomp).toBe(startInfo.hypnotists);

  // Multi-hit Hypnotist combat: 1st FartCloud reduces HP (5 -> 4) without defeating; 5 total hits defeat her
  await page.waitForTimeout(900);
  const targetCoords = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const hyp = scene.groups.enemies.getChildren().find((e: any) => !e.stompable && e.alive);
    // Delay cast briefly so we can verify multi-hit shots cleanly
    hyp.nextCastAt = game.loop.time + 15000;
    return { x: hyp.x, y: hyp.y, maxHp: hyp.maxHp };
  });
  expect(targetCoords.maxHp).toBe(5);

  for (let hit = 1; hit <= 5; hit++) {
    const preState = await page.evaluate(() => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      const result = game.scene.getScene('Result');
      const active = game.scene.getScenes(true).map((s: any) => s.scene.key);
      if (!scene || !game.scene.isActive('Game')) {
        return { active, outcome: result?.result?.outcome ?? null, hypFound: false };
      }
      const hyp = scene.groups.enemies.getChildren().find((e: any) => !e.stompable && e.alive);
      if (!hyp) return { active, hypFound: false };
      hyp.nextCastAt = game.loop.time + 15000;
      scene.player.body.reset(hyp.x - 68, hyp.y + 12);
      scene.player.facing = 1;
      scene.player.setFlipX(false);
      return {
        active,
        hypFound: true,
        hypX: hyp.x,
        hypY: hyp.y,
        hypHp: hyp.hp,
        playerX: scene.player.x,
        playerY: scene.player.y,
        nextAttackAt: scene.player.nextAttackAt,
        loopTime: game.loop.time,
      };
    });
    expect(preState.active, `hit=${hit} preState=${JSON.stringify(preState)}`).toContain('Game');
    expect(preState.hypFound, `hit=${hit} preState=${JSON.stringify(preState)}`).toBe(true);

    await page.keyboard.press('KeyF');
    await page.waitForTimeout(450);

    if (hit === 1) {
      const afterFirstHit = await page.evaluate(() => {
        const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
        const scene = game.scene.getScene('Game');
        const hyp = scene.groups.enemies.getChildren().find((e: any) => !e.stompable && e.alive);
        return {
          aliveCount: scene.groups.enemies.getChildren().filter((e: any) => !e.stompable && e.alive)
            .length,
          hp: hyp?.hp,
          hypX: hyp?.x,
          hypY: hyp?.y,
          playerX: scene.player?.x,
          playerY: scene.player?.y,
          playerDead: scene.player?.dead,
          dying: scene.dying,
          nextAttackAt: scene.player?.nextAttackAt,
          loopTime: game.loop.time,
          attackFired: scene.player?.attackFired,
          fartVariantIndex: scene.player?.fartVariantIndex,
          activeClouds: scene.groups.playerAttacks.getLength(),
        };
      });
      expect(
        afterFirstHit.aliveCount,
        `pre=${JSON.stringify(preState)} post=${JSON.stringify(afterFirstHit)}`,
      ).toBe(startInfo.hypnotists);
      expect(
        afterFirstHit.hp,
        `pre=${JSON.stringify(preState)} post=${JSON.stringify(afterFirstHit)}`,
      ).toBe(4);
    }

    if (hit < 5) {
      await page.waitForTimeout(600);
    }
  }

  await page.waitForTimeout(450);
  const defeatedCount = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    return scene.groups.enemies.getChildren().filter((e: any) => !e.stompable && e.alive).length;
  });
  expect(defeatedCount).toBeLessThan(startInfo.hypnotists);

  // Complete final level
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });
  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  expect(errors, errors.join('\n')).toEqual([]);
});

test('AI Companion widget displays iShowSpeed on level start and switches to David Goggins on Hypnotist encounter', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await bootToLevel(page, 0, true); // 1-1

  // Wait for delayed level_start companion greeting in Roast Mode
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const hud = game?.scene.getScene('Hud');
      return Boolean(hud?.companionWidget?.visible);
    },
    null,
    { timeout: 4000 },
  );

  const roastWidget = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    return {
      visible: hud.companionWidget.visible,
      mode: hud.companionWidget.activeMode,
      name: hud.companionWidget.nameText.text,
      text: hud.companionWidget.activeText,
      portraitKey: hud.companionWidget.portrait.texture.key,
    };
  });
  expect(roastWidget.visible).toBe(true);
  expect(roastWidget.mode).toBe('iShowSpeed');
  expect(roastWidget.name).toBe('iShowSpeed');
  expect(roastWidget.portraitKey).toBe('companion-speed');
  expect(roastWidget.text.length).toBeGreaterThan(0);

  // Jump to 1-4 and trigger Hypnotist encounter -> switches to David Goggins
  await bootToLevel(page, 3, true); // 1-4
  await page.waitForTimeout(250);

  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    const hyp = scene.groups.enemies.getChildren().find((e: any) => !e.stompable && e.alive);
    scene.player.body.reset(hyp.x - 140, hyp.y + 8);
  });

  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const hud = game?.scene.getScene('Hud');
      return hud?.companionWidget?.activeMode === 'David Goggins';
    },
    null,
    { timeout: 5000 },
  );

  const disciplineWidget = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    return {
      visible: hud.companionWidget.visible,
      mode: hud.companionWidget.activeMode,
      name: hud.companionWidget.nameText.text,
      portraitKey: hud.companionWidget.portrait.texture.key,
      text: hud.companionWidget.activeText,
    };
  });
  expect(disciplineWidget.visible).toBe(true);
  expect(disciplineWidget.mode).toBe('David Goggins');
  expect(disciplineWidget.name).toBe('David Goggins');
  expect(disciplineWidget.portraitKey).toBe('companion-goggins');
  expect(disciplineWidget.text.length).toBeGreaterThan(0);

  expect(errors, errors.join('\n')).toEqual([]);
});

