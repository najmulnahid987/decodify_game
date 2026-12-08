# Decodify — Gameplay Mechanics & Technical Architecture Specification

This document defines the complete Phase 1 technical architecture for all upcoming gameplay mechanics, enemies, player abilities, status effects, input/collision plumbing, UI updates, artwork/animations, and audio systems.

> **Tuning Disclaimer**: All timings, speeds, ranges, cooldowns, and dimensions listed in this document are **initial tuning values** for implementation, not final values proven through gameplay testing. They will be refined during Phase 3 playtesting and balancing.

---

## A. Main Character Attack Specification — Fart Attack

### Overview
A signature cartoon ranged/short-arc attack enabling the player to defeat enemies—and specifically counter the Hypnotist—without adding ammo counters or resource management.

### Controls & Trigger Rules
- **Key**: `F` (`KeyF`), plus an optional on-screen touch button.
- **Trigger Behavior**: One-shot per key press (`consumeAttack()`). Holding `F` must **not** fire continuously.
- **Movement Compatibility**: Can be triggered while standing, running, jumping, falling, or while under Hypnosis.

### Initial Tuning Values

| Property | Initial Value | Notes |
|---|---:|---|
| Key binding | `KeyF` | Captured in `InputManager` |
| Cooldown | `850 ms` | Prevents spam while staying snappy |
| Prep window | `80 ms` | Brief visual wind-up; does not freeze movement |
| Cloud speed | `260 px/s` | Horizontal velocity in `player.direction` |
| Max range | `144 px` (~4.5 tiles) | Travels ~4–5 tiles before dissipating |
| Lifespan | `550 ms` | Fallback expiry (`144 / 260 ≈ 0.55 s`) |
| Hitbox size | `24 × 20 px` | Arcade dynamic body (`allowGravity: false`) |

### Gameplay & Enemy Interaction
- **Direction**: Launches in `player.direction` (`+1` right, `-1` left), spawned at `(player.x + direction * 14, player.y + 2)`.
- **Enemy Interactions**:
  - `enemy.walker`: Defeated in **1 hit** (`enemy.kill()` + `+100 pts`).
  - `enemy.hypnotist`: Defeated in **1 hit** (`enemy.kill()` + `+250 pts`); immediately interrupts any active hypnosis wind-up.
  - `enemy.dragon`: Defeated in **1 hit** (`enemy.kill()` + `+200 pts`).
- **Multi-hit Guard**: Each `FartCloud` maintains a `Set<Enemy>` (or `hit = true` / single-target vs. small puff) and checks `enemy.alive` so one cloud never triggers duplicate kills or duplicate score awards.

### Visual Phases
1. **Attack preparation (`~80 ms`)**: Hero leans/squints (`player-attack-prep` frame).
2. **Launch (`0 ms`)**: Burst of small green/yellow puff particles at spawn point (`player-attack` frame).
3. **Expansion & travel**: Cloud sprite scales up slightly (`0.75 → 1.15`) while drifting horizontally and cycling 3 cartoon swirl frames.
4. **Enemy impact**: Bright cartoon pop/ring + green particle burst on hit.
5. **Disappearance**: Alpha fades `1 → 0` over final `120 ms` as range/lifespan ends.

---

## B. Dragon AI Specification (`enemy.dragon`)

### Entity Contract
- **Registry ID**: `'enemy.dragon'` in `src/content/index.ts`.
- **Class**: `Dragon extends Enemy` (`src/entities/enemies/Dragon.ts`).
- **Physics Body**: Dynamic Arcade body with **`allowGravity = false`** (configured **after** `scene.groups.enemies.add(this)` so the group does not re-enable gravity, matching the pattern noted in `MovingPlatform.ts`).
- **Tile Collision**: Because `GameScene` collides `groups.enemies` with `solids` and `oneways`, Dragons should spawn in aerial lanes (`rows 4–9` in `19`-row levels) clear of ground walkers, and use `patrolLeft` / `patrolRight` bounds (or reverse on `body.blocked.left/right`) so they never get stuck on terrain.
- **Defeat Rules**: `stompable = true` (can be stomped from above via springs/high platforms, or defeated by a Fart Cloud in Level 1-4; awards `200 pts`).

### Initial Tuning Values

| Property | Initial Value | Notes |
|---|---:|---|
| Patrol speed | `70 px/s` | Horizontal flight speed |
| Patrol span | `±160 px` (~5 tiles each side) | Configurable via `SpawnSpec.patrolTiles` |
| Vertical bob | `±10 px` sine wave | Smooth hover oscillation |
| Detection range | `340 px` | Euclidean/horizontal check to `player` |
| Attack telegraph | `650 ms` | Visual fire-prep warning before shot |
| Attack cooldown | `2400 ms` | Minimum delay between shots |
| Body size | `32 × 28 px` | Centered inside `48 × 48` sprite |
| Score value | `200 pts` | Awarded on stomp or fart defeat |

### State Machine
1. **Patrol**: Flies horizontally between patrol bounds, flipping sprite toward travel direction, with gentle sine-wave `y` bobbing.
2. **Detect**: When `alive` and `distance(dragon, player) <= 340 px` and `time >= nextAttackAt`, enters telegraph.
3. **Fire Preparation (`650 ms`)**: Slows/pauses horizontal flight, faces the player, plays `dragon-prep` animation with a warm orange/gold glow.
4. **Shoot**: Spawns one `Fireball` aimed at the player's position at launch time, plays `dragon-shoot` frame briefly, sets `nextAttackAt = time + 2400`.
5. **Resume Patrol**: Immediately returns to aerial patrol.

---

## C. Dragon Fireball Specification (`Fireball`)

### Entity & Motion
- **Class**: `Fireball extends Phaser.Physics.Arcade.Sprite` (`src/entities/projectiles/Fireball.ts`).
- **Group**: `scene.groups.enemyProjectiles` (`allowGravity: false`).
- **Targeting**: At spawn, computes normalized direction vector `(dx, dy)` from dragon mouth to player center and sets constant velocity `(dx * speed, dy * speed)`. **Does not home after launch.**

### Initial Tuning Values

| Property | Initial Value | Notes |
|---|---:|---|
| Fireball speed | `220 px/s` | Within `210–230 px/s` target range |
| Lifespan | `2400 ms` | Auto-destroys after ~528 px max flight |
| Hitbox size | `12 × 12 px` | Forgiving circle/box inside `16 × 16` flame sprite |

### Lifecycle & Cleanup
- Damages player via `player.hurt(fireball.x, time)` + `gameState.loseLife()` on overlap, then destroys itself with a small ember burst.
- Colliding with `level.solids` triggers an ember burst and destroys the fireball immediately (does **not** collide with `oneways` so players can dodge above/below thin platforms).
- Auto-destroys when lifespan expires, when leaving `[0..level.widthPx, 0..level.heightPx]`, or when `GameScene` shuts down.

---

## D. Hypnotist Girl AI & Hypnosis Specification (`enemy.hypnotist`)

### Entity Contract
- **Registry ID**: `'enemy.hypnotist'` in `src/content/index.ts`.
- **Class**: `Hypnotist extends Enemy` (`src/entities/enemies/Hypnotist.ts`).
- **Visual Concept**: Cute, expressive pixel-art cartoon character matching Decodify's `32 × 32` sprite scale, dark outline (`rgba(36, 26, 18, 0.55)`), stylized hair/cloak, and animated spiral eyes.
- **Movement**: Grounded (`allowGravity: true`). Can remain stationary or patrol a short distance (`speed = 35 px/s`, turning at walls/ledges via `level.isSolidAt()`). Faces the player when detecting/telegraphing.
- **Stomp Immunity**: **`stompable = false`**. Ordinary stomping must **not** defeat her or award points.

### Initial Tuning Values

| Property | Initial Value | Notes |
|---|---:|---|
| Detection range | `230 px` | Horizontal/radial distance to player |
| Vertical tolerance | `±96 px` | Must share roughly the same floor/tier |
| Telegraph duration | `900 ms` | Clear visual warning before hypnosis fires |
| Hypnosis duration | `2200 ms` | Duration of player control inversion |
| Casting cooldown | `3500 ms` | Prevents chain-hypnotizing the player |
| Body size | `22 × 28 px` | Centered inside `32 × 32` sprite |
| Score value | `250 pts` | Awarded only when defeated by Fart Cloud |

### Behavior & Line of Sight
1. **Patrol / Watch**: Patrols short segment or stands guard.
2. **Detect**: Triggers when `distance <= 230 px`, `|player.y - this.y| <= 96 px`, `time >= nextCastAt`, and a simple tile-step line-of-sight check (`level.isSolidAt`) finds no solid wall between Hypnotist and player.
3. **Telegraph (`900 ms`)**: Halts movement, faces player, plays `hypnotist-prep` animation, and spawns a pulsing violet telegraph ring (`0xc77dff`) + spiral-eye flash so the player has ~0.9s to react (jump behind cover, step out of range, or hit `F`).
4. **Activate Hypnosis**: If `alive` at end of telegraph and player is still within `250 px` with line of sight, spawns an expanding magic wave visual toward the player and calls `player.applyHypnosis(2200, time)`. Sets `nextCastAt = time + 3500`.
5. **Defeat**: Hitting her with `FartCloud` plays a comedic dizzy/knockout animation (`hypnotist-stunned` → fade/spin out), awards `250 pts`, and cancels any active telegraph ring.

---

## E. Player Status-Effect Specification (`src/entities/Player.ts`)

Following the existing timestamp pattern used by `invulnUntil` in `Player.ts`:

```ts
private hypnotizedUntil = 0;

applyHypnosis(durationMs: number, time: number): void {
  if (this.dead) return;
  this.hypnotizedUntil = Math.max(this.hypnotizedUntil, time + durationMs);
}

isHypnotized(time: number): boolean {
  return !this.dead && time < this.hypnotizedUntil;
}

clearStatusEffects(): void {
  this.hypnotizedUntil = 0;
  this.invulnUntil = 0;
  this.clearTint();
}
```

### Integration Rules in `Player.update(time, delta)`
- **Horizontal Control Inversion**:
  ```ts
  const rawDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dir = this.isHypnotized(time) ? -rawDir : rawDir;
  ```
- **Preserved Agency**: Jumping (`input.consumeJump()`, `input.jumpHeld`) and Fart Attack (`input.consumeAttack()`) remain **normal and un-inverted** at all times.
- **Expiration & Cleanup**:
  - Control inversion stops automatically the moment `time >= hypnotizedUntil`.
  - When transitioning from hypnotized → normal, clear the purple aura/tint and emit a subtle recovery sparkle/toast cue.
  - `clearStatusEffects()` is invoked on `Player.kill()` and on scene restart/shutdown (each `GameScene.create()` constructs a fresh `Player`, guaranteeing zero timer leaks).
  - Re-applying hypnosis extends `Math.max(hypnotizedUntil, time + durationMs)`—no stacked timers or permanent inversion bugs.

---

## F. Input Architecture (`src/systems/InputManager.ts` & `src/ui/TouchControls.ts`)

### Keyboard Additions (`InputManager`)
- Add `const ATTACK_KEYS = ['KeyF'];` and include `ATTACK_KEYS` in `CAPTURED`.
- Add `private attackQueued = false;` alongside `jumpQueued`.
- In `onKeyDown`:
  - Existing `if (event.repeat) return;` prevents holding `F` from queuing repeated attacks.
  - `if (ATTACK_KEYS.includes(event.code)) this.attackQueued = true;`
- Expose one-shot consumer matching `consumeJump()`:
  ```ts
  consumeAttack(): boolean {
    if (!this.attackQueued) return false;
    this.attackQueued = false;
    return true;
  }
  ```
- Update `clearTransient()` to reset both `this.jumpQueued = false;` and `this.attackQueued = false;`.
- Update `onBlur()` and `destroy()` to also clear `touch.attack = false`.

### Touch Support (`TouchControls`)
- Extend `setTouch(action: 'left' | 'right' | 'jump' | 'attack', down: boolean)` so `action === 'attack' && down` sets `this.attackQueued = true` once on `pointerdown`.
- Place a circular touch attack button (`radius = 36`, glyph `💨` or `F`) at `(GAME.WIDTH - 172, GAME.HEIGHT - 76)` to the left of the jump button `(GAME.WIDTH - 84, GAME.HEIGHT - 92)`, keeping both reachable with the right thumb.

---

## G. Projectile and Collision Architecture (`src/scenes/GameScene.ts`)

### Physics Groups (`WorldGroups`)
Add two Arcade Physics groups in `GameScene.create()`:
- `enemyProjectiles: this.physics.add.group({ allowGravity: false })`
- `playerAttacks: this.physics.add.group({ allowGravity: false })`

### Collision Matrix

| Interaction | Phaser Hook | Expected Result |
|---|---|---|
| `Fireball` + `Player` | `overlap(player, groups.enemyProjectiles)` | If `!player.isInvulnerable(time)`, `player.hurt(fireball.x, time)` + `if (!gameState.loseLife()) this.gameOver()`; fireball plays ember burst & destroys (`fireball.hit = true` prevents double hits). |
| `Fireball` + `Solids` | `collider(groups.enemyProjectiles, level.solids)` | Fireball plays ember burst & destroys. |
| `FartCloud` + `Enemy` | `overlap(groups.playerAttacks, groups.enemies)` | If `enemy.alive && !cloud.hasHit(enemy)`: mark hit, `enemy.kill()`, `gameState.addScore(enemy.points)`, particle burst. Works for `Walker`, `Dragon`, and `Hypnotist`. |
| `Player` + `Hypnotist` (stomp) | `handleEnemy` (`!enemy.stompable`) | Hypnotist survives (`alive` unchanged, `0` points). Player gets a gentle non-lethal upward/away repel (`player.bounce(260)`) + visual "immune" spark so player learns to use `F`. Side contact still calls `player.hurt()`. |
| `Player` + `Walker`/`Dragon` (stomp) | `handleEnemy` (`enemy.stompable`) | Existing stomp behavior preserved: `enemy.kill()`, `player.bounce()`, `+enemy.points`, camera shake. |

### Leak & Duplicate Prevention
- Guard every overlap callback with `if (!obj.active || ...)` and `hit` flags before calling `destroy()` or `loseLife()`/`addScore()`.
- Enforce world bounds / lifespan expiry in each projectile's `preUpdate()`.
- On `GameScene` `shutdown`, clear `groups.enemyProjectiles` and `groups.playerAttacks` and any pending telegraph graphics/tweens.

---

## H. Level Select UI Specification (`src/scenes/LevelSelectScene.ts`)

### Current Limitation
`LevelSelectScene` currently lays out cards in a single horizontal row (`width = 230`, `gap = 34`). Four cards require `1022 px > GAME.WIDTH (960 px)`, clipping the first and fourth cards.

### Replacement 2 × 2 Grid Layout
- **Columns / Rows**: `COLS = 2` (wrapping automatically for any count of levels in `world.levels`).
- **Card Dimensions**: `width = 256 px`, `height = 132 px`, `gapX = 36 px`, `gapY = 22 px`.
- **Total Grid Size**: `548 × 286 px` (leaves `206 px` horizontal margin on each side of the `960 px` canvas).
- **Vertical Placement**:
  - Title (`Choose a Level`) at `y = 54`, subtitle at `y = 92`.
  - World title (`Meadow World`) at `y = 136`.
  - Row 0 card centers at `y = 224` (`158..290`); Row 1 card centers at `y = 378` (`312..444`).
  - Footer hint bar remains cleanly clear at `y = GAME.HEIGHT - 30` (`510`).
- **Card Visual States**: Preserves existing dark-slate `0x16202e` card frame, gold active highlight (`0xffd166`), `#7ef2d0` `PLAY` vs. `#c98a8a` `LOCKED` badge, and best coins/score readout.
- **Navigation**:
  - `LEFT` / `RIGHT`: move `-1` / `+1` with wrap.
  - `UP` / `DOWN`: move `-COLS` / `+COLS` (`-2` / `+2`) clamped/wrapped cleanly within `cards.length`.
  - Preserves `ENTER` / `SPACE` to launch, `Digit1–Digit9` quick play, `U` to unlock all levels, and `ESC` to return to `TitleScene`.

---

## I. Character Artwork & Animation Specification

All sprites follow Decodify's existing pixel-art language (`pixelArt: true`, `1×` native pixels, `32×32` base tile scale, crisp dark outlines, high-contrast silhouettes against `meadow`/`dusk`/`cave` backgrounds).

### Sprite Sheets & Dimensions

| Asset / Texture Key | Dimensions | Frame Size | Frame Layout |
|---|---|---|---|
| **Hero** (`TEX.hero` / `hero.png`) | **`352 × 32`** | `32 × 32` (11 frames) | `0` idle · `1–4` run · `5` jump · `6` fall · `7` hurt · `8` attack-prep · `9–10` fart-attack *(preserves 0–7 backwards compatibility)* |
| **Hero Icon** (`TEX.heroIcon`) | **`32 × 32`** | `32 × 32` (1 portrait) | Close-up bust matching hero's orange head, red scarf, and dark outline; displayed in `HudScene` / menus |
| **Dragon** (`TEX.dragon`) | **`240 × 48`** | `48 × 48` (5 frames) | `0–1` fly-flap · `2–3` fire-prep (glowing throat/mouth) · `4` fire-shoot *(defeat uses squash + fade)* |
| **Hypnotist** (`TEX.hypnotist`) | **`256 × 32`** | `32 × 32` (8 frames) | `0–1` idle · `2–3` walk · `4–5` hypnosis-prep (raised hands, spiral eyes) · `6` hypnosis-active · `7` stunned/defeated |
| **Fireball** (`TEX.fireball`) | **`64 × 16`** | `16 × 16` (4 frames) | `0–3` rotating ember core & flame tail |
| **Fart Cloud** (`TEX.fartCloud`) | **`96 × 32`** | `32 × 32` (3 frames) | `0` launch puff · `1` swirling cloud · `2` expanding/dissipating ring |
| **Hypnosis Ring** (`TEX.hypnoRing`) | **`64 × 32`** | `32 × 32` (2 frames) | `0–1` concentric purple/magenta wave rings |

### Animation Keys (`src/core/animations.ts`)
- **Hero**: `player-idle`, `player-run`, `player-jump`, `player-fall`, `player-hurt`, `player-attack-prep`, `player-attack` (extend `PlayerSpec.anims` with optional `attackPrep?: number[]` and `attack?: number[]` so existing sheets still work).
- **Dragon**: `dragon-fly` (`0–1` @ 6 fps, loop), `dragon-prep` (`2–3` @ 8 fps, loop), `dragon-shoot` (`4` @ 1 fps).
- **Hypnotist**: `hypnotist-idle` (`0–1` @ 3 fps, loop), `hypnotist-walk` (`2–3` @ 5 fps, loop), `hypnotist-prep` (`4–5` @ 8 fps, loop), `hypnotist-cast` (`6` @ 1 fps), `hypnotist-stun` (`7` @ 1 fps).
- **Effects**: `fireball-spin` (`0–3` @ 12 fps, loop), `fart-puff` (`0–2` @ 8 fps, once/hold).

*(Procedural Canvas generators in `src/core/textures.ts` remain the primary default path so the game requires zero external image dependencies, while `PreloadScene` continues supporting PNG overrides.)*

---

## J. Audio Specification

### Lightweight Wrapper (`src/core/sfx.ts`)
- No third-party audio libraries; uses built-in `Phaser.Sound`.
- Exposes `playSfx(scene: Phaser.Scene, key: string, config?: Phaser.Types.Sound.SoundConfig)` which safely checks `if (!scene.sound.get(key)) return;` before playing.
- **Fault Tolerance**: Attach `this.load.on('loaderror', ...)` or guard all `sound.get(key)` calls so missing files in `public/audio/` **never throw or crash the game**.

### Sound Map (`public/audio/`)

| Key | Suggested File | Trigger Site |
|---|---|---|
| `jump` | `audio/jump.wav` | `Player.ts` on jump launch |
| `coin` | `audio/coin.wav` | `GameScene.handleCoin` |
| `dragon-prep` | `audio/dragon-prep.wav` | `Dragon.ts` entering fire telegraph |
| `fireball` | `audio/fireball.wav` | `Dragon.ts` launching `Fireball` |
| `fire-hit` | `audio/fire-hit.wav` | `Fireball.ts` impact with solid/player |
| `fart` | `audio/fart.wav` | `Player.ts` launching `FartCloud` |
| `hypnosis` | `audio/hypnosis.wav` | `Hypnotist.ts` activating Hypnosis |
| `defeat` | `audio/defeat.wav` | `Enemy.kill()` / `GameScene.handleEnemy` |
| `music` | `audio/music.ogg` | Looping background track started on first user gesture |

### Mute Toggle & Lifecycle
- **`M` key** toggles `this.sound.mute` and persists `'1'` / `'0'` in `localStorage` under `decodify.muted.v1` (loaded in `BootScene`).
- Music starts only after the first pointer/keyboard gesture (complying with browser autoplay policy) and ducks/pauses cleanly when `PauseScene` is active.

---

## K. Implementation Roadmap (Phase 2 & Phase 3)

### Phase 2 — Core Mechanics, Enemies & Levels
1. **Responsive Level Select**: Convert `LevelSelectScene.ts` to the 2×2 grid with `UP`/`DOWN` navigation.
2. **Projectile & Enemy Base Hooks**: Add `enemyProjectiles` and `playerAttacks` to `GameScene.ts`, add `stompable` flag to `Enemy.ts`, and wire shutdown cleanup.
3. **Flying Dragon & Fireball**: Implement `Dragon.ts`, `Fireball.ts`, placeholder/canvas textures, and fireball ↔ player/solid collisions; register `'enemy.dragon'`.
4. **Medium Level (`1-3.json`)**: Build `1-3.json` ("Skyfire Trail") per `docs/LEVEL_DESIGN.md`, register in `src/levels/worlds.ts`, and verify with `npm run validate`.
5. **Fart Attack Input & Projectile**: Add `KeyF` / `consumeAttack()` to `InputManager.ts` (and touch button), implement `FartCloud.ts`, hook into `Player.ts`, and wire `playerAttacks` ↔ `enemies` overlap.
6. **Player Hypnosis Status Effect**: Implement `applyHypnosis`, `isHypnotized`, `clearStatusEffects`, and horizontal control inversion + visual feedback in `Player.ts`.
7. **Hypnotist Girl Enemy**: Implement `Hypnotist.ts` (LOS check, `900 ms` telegraph, hypnosis cast, stomp immunity, fart-cloud defeat) and register `'enemy.hypnotist'`.
8. **Hard Level (`1-4.json`)**: Build `1-4.json` ("Hypnotic Ruins") per `docs/LEVEL_DESIGN.md`, register in `src/levels/worlds.ts`, and verify with `npm run validate`.

### Phase 3 — Artwork, Audio, Polish & Verification
9. **Character Sprites & Animations**: Upgrade `textures.ts` and `animations.ts` with full multi-frame animations for Hero (11 frames + portrait icon), Dragon, Hypnotist, Fireball, FartCloud, and HypnoRing.
10. **Audio & HUD Polish**: Add `src/core/sfx.ts`, `M` mute persistence, optional synthesized/CC0 files in `public/audio/`, and Hero icon + Hypnosis status indicator in `HudScene`.
11. **Testing & Balancing**: Add Vitest unit tests (`InputManager` attack/jump queue, `Player` hypnosis expiry/clear, `1-3` & `1-4` level validation), run `npm run check`, and tune all initial constants via `~` playtesting.

---

## L. Testing Requirements

- **Automated Unit Tests (`tests/unit/`)**:
  - `validateLevel`: Verify `1-3.json` and `1-4.json` pass with 0 errors and 0 warnings.
  - `InputManager`: Verify `consumeAttack()` returns `true` once per `KeyF` press, ignores `event.repeat`, and resets on `clearTransient()` / `blur`.
  - `Player` / status logic: Verify `isHypnotized(time)` expires accurately at `hypnotizedUntil`, extends cleanly on re-application, and resets on `clearStatusEffects()`.
  - `Registry`: Verify `'enemy.dragon'` and `'enemy.hypnotist'` are registered in `src/content/index.ts`.
- **Verification Scripts**: `npm run validate`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run check` (including Decodify identity check and secret scan) must all pass.
- **Playtesting Checklist**: Verify `1-1` and `1-2` remain unchanged, `1-3` fireballs are dodgeable without blind unavoidable hits, `1-4` teaches `F` before the first Hypnotist, Hypnosis always expires cleanly, and missing audio files produce zero console errors.

---

## M. Known Risks & Balancing Recommendations

1. **Dragon Collision with Terrain (`GameScene`)**: Because `groups.enemies` collides with `solids` and `oneways`, ensure Dragons spawn with clear airspace and reverse cleanly if touching any wall, or give `Dragon` a patrol-only path free of overlapping one-way ledges.
2. **Hypnosis Duration vs. Control Frustration**: `2200 ms` of inverted controls can feel disorienting if triggered near hazards. Keep `900 ms` telegraph loud and readable, enforce `3500 ms` cooldown, and tune duration down (`1800 ms`) during Phase 3 if playtesting feels harsh.
3. **Fart Cloud Visibility vs. Range**: If `FartCloud` travels too slowly or too far, it can clear enemies off-screen; keeping range around `4–5` tiles (`~144 px`) preserves active engagement with the Hypnotist's `230 px` range.
4. **3-Life Carryover Across 4 Levels**: `ResultScene` preserves remaining lives when advancing `Next`. Monitor whether Medium (`1-3`) and Hard (`1-4`) leave players too low on lives when playing straight through `1-1 → 1-4`.
5. **Headless Browser E2E Gap**: Playwright Chromium is absent in this container environment; unit tests + `npm run check` + browser preview testing should be combined to validate runtime behavior.
