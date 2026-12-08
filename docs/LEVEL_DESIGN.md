# Decodify — Level Design & Difficulty Progression Blueprint

This document defines the complete 4-level progression for **Decodify**, preserving the original Easy levels (**1-1**, **1-2**) and specifying the design for **Medium (1-3: Skyfire Trail)** and **Hard (1-4: Hypnotic Ruins)**.

---

## A. Overall Game Progression

The four levels form a single-world escalation curve (**World 1**) where each level introduces one clear set of concepts, builds on prior skills, and culminates in a mechanics-driven finale:

1. **1-1 — First Steps (Easy, Baseline — Preserved)**: Teaches horizontal movement, variable jumping, coin collection, stomping ground walkers, floor spikes, and a spring shortcut.
2. **1-2 — The Toolkit (Easy, Baseline — Preserved)**: Introduces NPC dialogue (`npc.keeper`), vertical one-way platform climbing, a moving platform (`platform.moving`) over an open pit, and tighter spike/spring combinations.
3. **1-3 — Skyfire Trail (Medium, New)**: Increases level length (~55% longer than 1-2) and vertical headroom (`19` rows), widens gaps, layers hazards, and introduces the **Flying Dragon** (`enemy.dragon`) and its **Fireball** projectile attack.
4. **1-4 — Hypnotic Ruins (Hard, New)**: Introduces the player's **Fart Attack (`F`)** and the **Hypnotist Girl** (`enemy.hypnotist`), whose telegraphed **Hypnosis** temporarily disrupts player controls and can only be defeated/countered with the fart cloud—culminating in combined aerial/ground gauntlets.

### Physics Baseline Used for All Designs

All coordinates and gap sizes are validated against the current defaults in `src/config/physics.ts` (`TILE_SIZE = 32 px`):

- **Max flat jump height**: `jumpVelocity² / (2 × gravity) = 650² / 3800 ≈ 111.2 px` (**~3.47 tiles**). Comfortable vertical step-up is **2–3 tiles**.
- **Max flat jump horizontal span**: `~181 px` (**~5.6 tiles**, ~6.5 tiles with `110 ms` coyote time). Safe unassisted gaps are **3–4 tiles**; gaps of **6+ tiles** use `spring` or `platform.moving`.
- **Spring bounce height**: `1000² / 3800 ≈ 263.2 px` (**~8.2 tiles**).
- **Camera / Viewport**: `960 × 540 px` (`30 × 16.875` tiles visible at once).

---

## B. Level 1-3 Blueprint — *Skyfire Trail* (Medium)

### Metadata & Dimensions

- **ID**: `1-3` | **World**: `1` | **Name**: `Skyfire Trail`
- **Theme**: `dusk` (supported natively by `src/config/theme.ts`; sunset sky `0x3b2b57` and warm accent `0xe38f5c` contrast well with bright orange/red fireballs and dragon silhouettes)
- **Dimensions**: **`112 × 19` tiles** (`3584 × 608 px`)
  - 40 tiles longer than 1-2 (`72` → `112` tiles).
  - 2 tiles taller than 1-2 (`17` → `19` rows) to give the flying dragon generous aerial space (`rows 4–9`) above the main ground (`rows 16–17` / `17–18`).
- **Player Start**: `{ "x": 2, "y": 15 }` (standing above floor row `17`)
- **Legend**: `{ "#": "solid", "=": "oneway", "^": "spike", "S": "spring" }`
- **Hint**: `"Watch the skies! Time your jumps between the dragon's fireballs."`

### Section Breakdown (Tile Coordinates)

| Section | X Range | Focus | Terrain & Platforms | Hazards & Entities |
|---|---|---|---|---|
| **A: Foothills & Warm-up** | `0–27` | Establish tempo, step-ups, and multi-tile gaps | Solid floor (`y=17–18`), elevated ledge (`x=11–18, y=14`), one-way bridge (`x=20–24, y=13`) | `npc.keeper` at `(5, 16)` warning of skyfire; `^` spikes at `(14–15, 13)` and under one-way at `(21–23, 16)`; `enemy.walker` at `(10, 16)` and `(25, 16)`; coin arcs over jumps |
| **B: Dragon Introduction (Safe Arena)** | `28–55` | Introduce `enemy.dragon` & fireball timing without instant-death pits | Wide continuous ground (`x=28–55, y=17–18`), mid-air one-way shelter/perch (`x=38–42, y=13`) and upper one-way (`x=46–50, y=11`) | **1× `enemy.dragon`** hovering at `(44, 8)` with `patrolRange: 6` tiles; no pits/spikes on floor `x=32–52` so players can read the telegraph, dodge under/over fireballs, or reach the high perch via `=` platforms |
| **C: Skyfire Gauntlet** | `56–88` | Combine dragon fireballs with moving platforms, springs, and spikes | Pit `x=58–66` crossed by `platform.moving` (`x=59, y=15, dx=5, dy=0, speed=85`); island `x=67–76, y=17`; chasm `x=77–84` bridged by upper `=` shelves (`y=12, 10`) reached via spring `S` at `(75, 16)` | `^` spikes on island `(71–72, 16)` and recessed pit floor; **1× `enemy.dragon`** at `(65, 7)` covering the moving platform crossing; **1× `enemy.dragon`** at `(82, 6)` patrolling near the spring ascent; `enemy.walker` at `(69, 16)` |
| **D: Trail Ascent & Exit** | `89–111` | Final rhythmic climb and clean finish | Stepped solid cliffs (`y=16` at `x=89–94`, `y=14` at `x=95–102`), one-way upper bypass (`x=96–101, y=10`), final sanctuary floor (`x=104–111, y=16–18`) | **1× `enemy.dragon`** at `(97, 6)` guarding the upper/lower split; `enemy.walker` at `(99, 13)`; `^` spike pair at `(92–93, 15)` |
| **Goal** | `108` | Level exit | Flat safe landing (`x=104–111`, floor at `y=16`) | `goal` at `{ "x": 108, "y": 15 }` (anchored on floor row `16`) |

### Recovery & Fairness Design (Checkpoints Note)

- **Engine Status**: `GameScene`, `SaveManager`, and `LevelManager` currently have **no mid-level checkpoint system**; losing a life in a pit or to spikes restarts `GameScene` from `playerStart` while keeping `GameState.lives` (3 lives per run).
- **Mitigation**: Section B uses a pit-free arena for learning the dragon, and Section C/D include safe solid landing islands (`≥ 5` tiles wide) between hazards so players always have room to pause, observe the fireball cadence, and recover before committing to the next jump.

---

## C. Level 1-4 Blueprint — *Hypnotic Ruins* (Hard)

### Metadata & Dimensions

- **ID**: `1-4` | **World**: `1` | **Name**: `Hypnotic Ruins`
- **Theme**: `cave` (supported natively by `src/config/theme.ts`; deep indigo sky `0x191a2b`, slate ruins hills, and violet accent `0x8f7bd8` reinforce the eerie ruins and hypnosis motif)
- **Dimensions**: **`128 × 19` tiles** (`4096 × 608 px`)
  - Longest level in the game (16 tiles longer than 1-3, 56 tiles longer than 1-2).
- **Player Start**: `{ "x": 2, "y": 15 }` (standing above floor row `17`)
- **Legend**: `{ "#": "solid", "=": "oneway", "^": "spike", "S": "spring" }`
- **Hint**: `"Press F to unleash a fart cloud! Watch out for the Hypnotist's gaze."`

### New Mechanics Introduced

1. **Player Fart Attack (`F` key)**:
   - Triggered with `F` (no ammo/mana counter; simple **~0.85 s cooldown**).
   - Spawns a cartoon green/yellow **Fart Cloud** projectile/burst traveling in `player.direction` (`facing` `1` or `-1`) over a **limited range (~4–5 tiles / 130–160 px)** before dissipating with particles.
   - Defeats `enemy.walker` and is the **dedicated counter** that defeats `enemy.hypnotist` (and can interrupt her hypnosis wind-up).
2. **Hypnotist Girl (`enemy.hypnotist`)**:
   - Guard/patrol enemy in the ruins who **cannot be defeated by ordinary stomping**.
   - Detects the player within range (`~220–250 px`), plays a clear **~0.9 s wind-up telegraph** (pulsing spiral aura / glowing eyes), and emits a **Hypnosis** wave/gaze.
   - On hit, inflicts a temporary **Hypnosis** status effect (`~2.2 s`) on the player (e.g., inverted horizontal controls `left ↔ right` with a visible purple swirl tint/icon).

### Section Breakdown (Tile Coordinates)

| Section | X Range | Focus | Terrain & Platforms | Hazards & Entities |
|---|---|---|---|---|
| **A: Temple Entrance (Safe Fart Tutorial)** | `0–31` | Teach `F` attack safely with zero hypnosis risk | Solid ruins floor (`y=17–18`), low stone step (`x=14–18, y=15`), one-way shelf (`x=22–26, y=13`) | `npc.keeper` at `(5, 16)` explaining `F` (*"Press F to clear the air—it knocks out stubborn foes!"*); **2× `enemy.walker`** at `(12, 16)` and `(24, 16)` (plus optional raised walker on `=` at `(24, 12)`) so players practice aiming left/right with `F` before meeting a hypnotist |
| **B: Hypnotist Introduction** | `32–61` | Demonstrate Hypnotist's telegraph, hypnosis effect, and `F` counter in a safe room | Flat ruins hall (`x=32–61, y=17–18`) with overhead one-way pillars (`x=39–43, y=13` and `x=51–55, y=13`) | **1× `enemy.hypnotist`** at `(48, 16)` on flat ground with **no spikes or pits nearby**; even if the player gets hypnotized (inverted controls for ~2.2s), they cannot fall into an instant-death pit, allowing them to recover, close distance or use `=` cover, and defeat her with `F` |
| **C: Mind-Trap Chambers** | `62–97` | Combine Hypnotists with spikes, moving platforms, and springs | Chasm `x=64–70` with `platform.moving` (`x=65, y=15, dx=4, dy=0, speed=95`); mid-chamber `x=71–85` with split upper `=` (`y=12`) and lower solid (`y=17`) paths; spring `S` at `(84, 16)` launching over spike wall `x=86–88` onto `x=89–97, y=14` | `^` spikes placed at `(76–77, 16)` (with at least 4 tiles of clear safe floor before the hypnotist at `(81, 16)`); **1× `enemy.hypnotist`** at `(73, 16)` or `(81, 16)` and **1× `enemy.hypnotist`** at `(93, 13)`; `enemy.walker` at `(75, 11)` on upper route |
| **D: Inner Sanctum Finale** | `98–127` | Final combined gauntlet testing platforming + `F` + fireball/gaze awareness | Multi-tier ruins (`y=16` base, `=` stepping stones at `y=13, 10` over spike-floored trench `x=104–113`, final solid altar `x=115–127, y=15–18`) | **1× `enemy.dragon`** at `(108, 6)` patrolling above the trench (tests dodging while crossing); **1× `enemy.hypnotist`** at `(119, 14)` guarding the altar alongside `enemy.walker` at `(117, 14)`—requiring a decisive `F` fart cloud to clear the sanctum |
| **Goal** | `124` | Level exit | Safe sanctum terrace (`x=120–127`, floor at `y=15`) | `goal` at `{ "x": 124, "y": 14 }` (anchored on floor row `15`) |

---

## D. Enemy Encounter Design

### 1. Flying Dragon (`enemy.dragon`) — Medium (1-3) & Finale (1-4)
- **Movement**: Gravity disabled (`allowGravity = false`). Patrols horizontally across a configured tile span (`patrolRange`, default `±5–6` tiles around spawn) at `speed ≈ 65–75 px/s` with a smooth vertical sine-wave hover (`±10 px`).
- **Fireball Attack**:
  - Activates when the player enters horizontal/radial detection range (`~340 px`).
  - **Telegraph (`0.65 s`)**: Dragon pauses or slows, flashes warm orange/gold (`0xffb703`), and plays a wind-up frame so the player has clear visual warning.
  - **Projectile (`Fireball`)**: Fires toward the player's position at launch time (clamped to a readable speed of **`210–230 px/s`**, never homing mid-flight). Cooldown between shots: **`2.4 s`**.
  - **Counterplay / Avoidance**:
    1. **Dodge**: Run under, jump over, or duck behind `=` / `#` cover during the `0.65 s` telegraph.
    2. **Stomp (Optional/Risk-Reward)**: Where springs or high `=` platforms sit above the dragon's flight lane, the player can bounce onto its back to defeat it (`+200 pts`).

### 2. Hypnotist Girl (`enemy.hypnotist`) — Hard (1-4)
- **Movement**: Grounded patrol or stationary sentinel on solid ruins tiles (turns at ledges/walls like `Walker` if patrolling, or faces the player when in range).
- **Hypnosis Ability**:
  - Detection range: **`~230 px`** when player is within roughly the same vertical band (`|Δy| ≤ 96 px`) and has unobstructed horizontal line of sight.
  - **Telegraph (`0.9 s`)**: Hypnotist halts, displays an expanding/pulsing violet ring or overhead spiral cue (`0xc77dff`), and plays a cast animation.
  - **Effect**: If the player remains in front of/in range when the cast completes, applies **Hypnosis** for **`2.2 s`** (reverses `left` and `right` movement inputs while preserving jump so the player still has agency to hop out of danger). Cooldown between casts: **`3.5 s`** (cannot chain-stunlock the player).
- **Counterplay & Defeat Rule**:
  - **Stomp Immunity**: Ordinary stomping does **not** defeat her (player bounces lightly upward/away with a subtle spark/feedback without killing her), enforcing the Fart Attack mechanic.
  - **Fart Cloud (`F`)**: Stepping within ~4–5 tiles and pressing `F` fires a fart cloud that **immediately interrupts** her wind-up and **defeats her in 1 hit** (`+250 pts`). Players can also break line-of-sight behind `#` walls or leap behind/out of her `230 px` range during the `0.9 s` telegraph.

---

## E. Difficulty Comparison

| Metric | 1-1: First Steps | 1-2: The Toolkit | 1-3: Skyfire Trail | 1-4: Hypnotic Ruins |
|---|---|---|---|---|
| **Difficulty** | Easy | Easy | **Medium** | **Hard** |
| **Theme** | `meadow` | `dusk` | `dusk` | `cave` |
| **Dimensions (Tiles)** | `64 × 17` | `72 × 17` | **`112 × 19`** | **`128 × 19`** |
| **Hazards** | 1 pit, 2 spike tiles, 1 spring | 2 pits, 2 spike tiles, 1 spring, 1 moving platform | **3+ pits, 6–8 spike clusters, 1–2 springs, 1 moving platform, airborne fireballs** | **Trench & chasm pits, 8–10 spike clusters, 1 spring, 1 moving platform, hypnosis waves, finale fireball** |
| **Enemy Types** | `enemy.walker` (3) | `enemy.walker` (4) | `enemy.walker` (3), **`enemy.dragon` (4)** | `enemy.walker` (4), `enemy.dragon` (1), **`enemy.hypnotist` (4)** |
| **Mechanics Introduced** | Run, variable jump, coins, stomp, spring | NPC dialogue, `oneway` climbing, `platform.moving` | Aerial enemies, telegraphed `Fireball` projectiles, multi-threat timing | **Player Fart Attack (`F`)**, stomp-immune enemy, **Hypnosis** control-inversion status effect |
| **Main Learning Objective** | Master basic platforming & stomping | Combine movement tools (`=` + `S` + moving platform) | Read enemy telegraphs & navigate hazards under ranged pressure | Master `F` spacing/cooldown, interrupt/counter Hypnotist, survive control disruption |

---

## F. Map Validation Requirements

Every future JSON file (`1-3.json`, `1-4.json`) must pass `npm run validate` (`scripts/validate-levels.ts` + `src/utils/validateLevel.ts`) and `npm test` with **0 errors and 0 warnings**:

1. **Top-level Metadata**: Non-empty unique `id` (`"1-3"`, `"1-4"`), non-empty `name`, numeric `world: 1`, and valid `theme` (`'meadow' | 'cave' | 'dusk'`).
2. **Rectangular `map`**: Non-empty `string[]` with **identical row length** across all 19 rows (`112` chars for `1-3`, `128` chars for `1-4`), within `MAX_SIZE = 400`.
3. **Legend Completeness**: Single-character keys mapping exclusively to `'solid' | 'oneway' | 'spike' | 'spring'`; no undefined characters in `map` (empty spaces use `.`, space, or `_`).
4. **Spawn & Goal Integrity**:
   - `playerStart` inside bounds and **not** on a `'solid'` tile.
   - Exactly **one** `{ "type": "goal" }` object inside bounds, placed on the empty tile directly above a `'solid'` floor row.
5. **Object Bounds & Registry**: Every `objects[]` entry has string `type` and numeric `x`/`y` within `[0..width-1, 0..height-1]`, matching keys registered in `src/content/index.ts`.
6. **Integration**: Both levels imported and appended to `WORLDS[0].levels` in `src/levels/worlds.ts`.

---

## G. Known Design Risks & Required UI Fix

### 1. Required UI Fix: `LevelSelectScene` Horizontal Overflow
- **Problem**: `src/scenes/LevelSelectScene.ts` places all levels in a world in a single horizontal row (`width = 230`, `gap = 34`). With 4 levels (`1-1` through `1-4`), total width is `4 × 230 + 3 × 34 = 1022 px`, which **exceeds `GAME.WIDTH` (`960 px`)** and clips the outer cards off-screen.
- **Required Fix (for Level Integration step)**: Convert `LevelSelectScene` to a **2×2 responsive grid** (e.g., `cols = 2`, `cardWidth = 250`, `cardHeight = 132`, `gapX = 36`, `gapY = 22`, centered under the world header) and support `UP`/`DOWN` alongside `LEFT`/`RIGHT` and `1–9` quick-play keys.

### 2. Gameplay & Balance Risks
- **3-Life Run Carryover (`GameState`)**: Lives carry across levels when clicking `Next` in `ResultScene`. A player entering `1-3` or `1-4` with 1 life remaining faces steep attrition. **Recommendation**: Keep `1-3` Section B and `1-4` Section A/B pit-free, and consider whether `GameScene` / `ResultScene` should restore lives on level transition or offer an extra life/checkpoint later if playtesting shows frustration.
- **Hypnosis + Pit Instant Deaths**: Control inversion near spike pits or chasms can feel unfair if triggered unexpectedly. **Recommendation**: Enforce `0.9 s` clear visual telegraph, `3.5 s` cast cooldown, line-of-sight check, and keep Hypnotists at least `4+` tiles away from pits/spikes.
- **Fireball Unavoidable Corridors**: If a dragon fires horizontally at head height in a low-ceiling tunnel, jumping may be blocked. **Recommendation**: Maintain at least `8–10` tiles of vertical headroom above ground/platforms in all dragon zones (`19`-row map height).
- **Fart Attack Facing & Cooldown Feel**: If the fart cloud spawns behind vs. in front of the player, players may miss targets. **Recommendation**: Emit the fart cloud clearly in `player.direction` (or as a directional puff centered slightly ahead of the hero) with a snappy `~0.85 s` cooldown and unmistakable green cartoon cloud visuals.
