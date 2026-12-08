# Decodify — Phase 7, Step 7.1: Complete Game Audit Report

**Audit Date:** December 8, 2026  
**Project:** Decodify (Phaser `3.90.0` + TypeScript `5.9.3` + Vite `8.4.1`)  
**Audit Scope:** Full codebase, competition compliance, level geometry, mechanics, AI companion, UI/audio, automated tests, and headless browser gameplay verification.  
**Audit Mode:** Investigation & documentation ONLY (**0 production files modified**).

---

## 1. Executive Summary

Decodify is functionally **playable, feature-complete, and technically stable** across all four levels (`1-1` through `1-4`), custom enemy/ability mechanics (flying fireball-breathing **Dragons**, player **Fart Attack**, stomp-immune **Hypnotist Girls** with temporary control-inverting **Hypnosis**), procedural art and audio, and the dual-personality **AI Companion** (**iShowSpeed** Gen Z Roast mode and **David Goggins** Discipline Coach mode).

All automated checks currently pass (`npm run validate`, `npm run typecheck`, `npm test` with 13 files / 85 tests, `npm run build`, `npm run check`, and `npm run test:e2e` with 6/6 Playwright tests), and live headless Chromium gameplay against `http://localhost:3000/` produced **zero** `pageerror` or `console.error` failures.

However, the audit identified **8 confirmed issues (3 High, 3 Medium, 2 Low)** that should be resolved in **Phase 7, Step 7.2** before final submission:

- **3 High Issues:**
  1. **`README.md` (Rule R6) & asset docs are critically out of date** — `README.md` explicitly claims no runtime AI integration exists, misstates Level `1-4` Dragon count (`1` vs. actual `4`), omits 5 of 14 audio tracks, and cites stale test counts (`57` vs. `85`).
  2. **End-of-run and death AI Companion reactions (`game_over`, `level_complete`, `player_died`) are cut off or never displayed** — `GameScene.finishRun('gameover')` emits `game_over` immediately before stopping `HudScene`, so `game_over` dialogue never renders on screen; `level_complete` (550 ms) and `player_died` (780 ms) are clipped/overwritten by scene transitions.
  3. **Level `1-4` `Walker` at `(76, 13)` vibrates in place every frame** — spawned on a `=` one-way platform while `Walker.tick()` only checks `level.isSolidAt()` (which excludes one-way tiles), flipping direction `+62` / `-62` every physics tick.
- **3 Medium Issues:** multi-Hypnotist single-boolean tracking in `CompanionController`, `R` / Pause-menu restart score/coin/life state persistence inconsistency, and leftover starter/workshop copy (`TitleScene`, `1-2.json` Keeper) + unused `input.down` code.
- **2 Low Issues:** wall-clock companion timers continuing while `GameScene` is paused, and repository hygiene items (`bun.lock`, unused `public/assets/demo-*.png`, and local generated directories).

**Readiness Verdict:** **Not yet ready for final submission until High issues (`AUDIT-001` through `AUDIT-003`) are fixed in Step 7.2 and the external 2–5 minute demo video (R7) is recorded.**

---

## 2. Repository and Project Status

- **Workspace Path:** `/app/applet` (snapshot without `.git` history).
- **Runtime & Toolchain:** Node.js `v22.23.5`, Phaser `3.90.0`, TypeScript `5.9.3`, Vite `8.4.1`, Vitest `5.1.2`, Playwright `1.65.2`.
- **Clean-Repo Hygiene Check:**
  - `.env.local`: **Not present** (`.env.example` provides safe template variables).
  - Hardcoded API keys / secrets in `src/`: **None detected** (verified via both `npm run check` and direct source inspection).
  - `.gitignore`: Properly ignores `node_modules/`, `dist/`, `.env.local`, `test-results/`, and `playwright-report/`.
- **Local Generated Artifacts Identified on Disk (Do Not Commit Build Outputs):**
  - `dist/` — created by `npm run build` / `npm run check`.
  - `test-results/` — created/cleaned by `npm run test:e2e`.
  - `public/audio/*.wav` (14 files) — deterministic procedural WAV assets generated via `scripts/generate-audio.mjs` (intentionally included for runtime audio playback; not gitignored).
- **Unnecessary / Legacy Files Present:**
  - `bun.lock` (`24,227` bytes) exists alongside `package-lock.json` (`55,257` bytes).
  - `public/assets/demo-hero.png`, `demo-enemy.png`, `demo-npc.png` are unused starter example PNGs that Vite copies into `dist/assets/`.
- **Production Files Modified During Audit:** `0`. Only `docs/PHASE_7_STEP_7_1_AUDIT_REPORT.md` was created.

---

## 3. Competition Requirements Checklist

Verified against `docs/Decodify_Problem_Statement.pdf` (13 pages, Rules R1–R7, Originality Rule, Optional +15% AI Bonus Track, Offline Fallback Rule):

| Requirement | Rule / Criterion | Verified Status | Evidence / Notes |
| :--- | :--- | :--- | :--- |
| **Game Identity Preserved** | R1 ("Keep the name: Decodify") | **PASS** | `package.json`, `index.html`, `README.md`, and `BootScene.ts` (`TitleScene`) all retain **Decodify**; `npm run check` verifies this automatically. *(Minor metadata polish noted in `AUDIT-001`.)* |
| **At Least 2 New Levels** | R2 (Starter has 2; add ≥ 2) | **PASS** | 4 playable levels exist in `src/levels/world1/`: `1-1` (Easy), `1-2` (Easy), `1-3` *Skyfire Trail* (Medium), `1-4` *Hypnotic Ruins* (Hard). All registered in `src/levels/worlds.ts` and validated with 0 errors/warnings. |
| **Judge Shortcut `U`** | R3 (Unlock all levels via `U`) | **PASS** | `LevelSelectScene.ts:145–148` binds `keydown-U` -> `save.unlockAll(...)` + restart. Additionally, all 4 levels now start unlocked by default (`SaveManager.ts:23`). |
| **Custom Mechanic / Entity** | R4 (New gameplay mechanics) | **PASS** | Custom flying `Dragon` + `DragonFireball` (with telegraph), player `FartCloud` attack (`F`), and stomp-immune 5-HP `Hypnotist` Girl + 2.2 s horizontal-control-inverting Hypnosis status. |
| **Playability & Level Math** | R5 (All levels completable) | **PASS (with 1 Enemy Bug)** | All platforms, gaps, coins, and goals across `1-1`–`1-4` are reachable under `TUNING`. However, `AUDIT-003` causes one `Walker` in `1-4` on a one-way platform to vibrate in place. |
| **Documentation & Credits** | R6 (Accurate `README.md` + credits) | **FAIL (`AUDIT-001`)** | `README.md` is stale: falsely denies AI integration (line 121), misstates `1-4` Dragon count (`1` vs `4`), omits 5 of 14 WAV tracks, and lists outdated test counts. `docs/ASSETS.md` and `public/audio/README.md` are also stale. |
| **AI Bonus Track + Fallback** | +15% AI + Mandatory Fallback | **PARTIAL (`AUDIT-002`, `AUDIT-004`)** | Dual-persona `CompanionController` + `CompanionWidget` work cleanly offline via `companionFallback.ts` and support OpenAI-compatible env vars in `src/ai/client.ts` with 4 s timeout, AbortController cancellation, and 30 s circuit breaker. Needs `AUDIT-002` fixed so `game_over` / end-of-run speech actually renders. |
| **Demo Video (2–5 min)** | R7 (Submission video) | **OUTSTANDING** | External deliverable to be recorded by the developer after Step 7.2 fixes. |
| **No Secrets / Clean Repo** | No API keys or `.env.local` | **PASS** | `.env.local` absent, zero secrets in `src/`, `.gitignore` excludes `node_modules`, `.env.local`, `dist/`. |

---

## 4. Level-by-Level Audit (`1-1` through `1-4`)

Physics baseline (`src/config/physics.ts`): `gravity = 1900 px/s²`, `jumpVelocity = 650 px/s` (max jump height ≈ `111.2 px ≈ 3.47 tiles`, flat jump span ≈ `5.66 tiles`), `springVelocity = 1000 px/s` (max bounce ≈ `263.2 px ≈ 8.22 tiles`), tile size `32×32 px`.

| Level | Name | Difficulty | Theme | Dimensions | Tiles (`#`/`=`/`^`/`S`) | Objects | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1-1** | First Steps | Easy *(default)* | `meadow` | `64×17` (`2048×544`) | `116` / `5` / `2` / `1` | `20` coins, `3` Walkers, `1` Goal | **Clean** |
| **1-2** | The Toolkit | Easy *(default)* | `dusk` | `72×17` (`2304×544`) | `126` / `12` / `2` / `1` | `1` Keeper NPC, `28` coins, `4` Walkers, `1` MovingPlatform, `1` Goal | **Starter Copy (`AUDIT-006`)** |
| **1-3** | Skyfire Trail | Medium | `dusk` | `112×19` (`3584×608`) | `253` / `25` / `9` / `1` | `1` Keeper NPC, `26` coins, `4` Walkers, `4` Dragons, `1` MovingPlatform, `1` Goal | **Clean** |
| **1-4** | Hypnotic Ruins | Hard | `cave` | `128×19` (`4096×608`) | `301` / `31` / `17` / `1` | `1` Keeper NPC, `25` coins, `4` Walkers, `4` Dragons, `4` Hypnotists, `1` MovingPlatform, `1` Goal | **Walker Bug (`AUDIT-003`)** |

### Per-Level Observations
- **Level `1-1` (*First Steps*):** Clean onboarding layout (`4`-tile gaps at cols `20–23` and `40–43`, optional `====` one-way coin platform at row 12, spring launch to upper ledge/coins at col `50–56`, goal at `(61, 14)`). No layout or enemy defects.
- **Level `1-2` (*The Toolkit*):** Clean moving-platform bridge (`dx: 5` across 6-tile gap at cols `22–27`), spring + coins, and multi-tier one-way platforms. Only issue is Keeper NPC copy referencing `"Welcome to the workshop!"` and `"Open src/content/index.ts to add your own rules."` (`AUDIT-006`).
- **Level `1-3` (*Skyfire Trail*):** Well-paced escalation across `3584 px`. Two pit gaps (`9` tiles at cols `58–66` crossed via `MovingPlatform`; `8` tiles at cols `77–84` crossed via Spring at `(75, 16)` + `====` at row 12). **4 flying Dragons** at `x = 44, 63, 82, 97` (`y = 6..8`) cover upper lanes cleanly with ember ambient particles (`GameScene.ts:588–604`). All Walkers stand on solid `#` tiles.
- **Level `1-4` (*Hypnotic Ruins*):** Challenging `4096 px` finale combining **4 Walkers**, **4 Dragons** (`x = 28, 68, 91, 108`), and **4 Hypnotist Girls** (`x = 48, 81, 93, 120`, all standing on `#` solid tiles), plus a 12-tile spike pit (`cols 104–115`) spanned by three staggered `===` platforms (reachable within `3.47`-tile jump arc).
  - **Defect Confirmed (`AUDIT-003`):** `enemy.walker` at `(76, 13)` stands on row 14 `=======` (`oneway`) and flips `vx` (`+62` / `-62`) every frame instead of patrolling across the 7-tile platform.

---

## 5. Player Mechanics Audit

Verified in `src/entities/Player.ts`, `src/systems/InputManager.ts`, and `src/ui/TouchControls.ts`:

- **Core Movement & Game Feel:** Acceleration (`2400`), ground deceleration (`3000`), air acceleration (`1700`), max run (`265`), variable jump height (`jumpCut: 0.45`), coyote time (`110 ms`), and jump buffering (`130 ms`) all operate cleanly and read `TUNING` dynamically.
- **Fart Attack (`F` / Touch `F`):**
  - `InputManager.consumeAttack()` is edge-triggered (`repeat` ignored in `handleKeyDown` and `setTouch`), guaranteeing strict one-shot behavior even when holding `F`.
  - Cooldown (`850 ms`) and prep wind-up (`65 ms`) work grounded, mid-air, and while hypnotized; emits live progress to HUD via `player:attackCooldown` and plays 3 rotating SFX (`fart`, `fart-2`, `fart-3`).
- **Hypnosis Status Effect:**
  - `Player.applyHypnosis()` (`2200 ms`) cleanly inverts horizontal intent (`dir = hypnotized ? -rawDir : rawDir`) while leaving Jump and Fart Attack uninverted (`Player.ts:185–223`).
  - Overhead `hypno-ring` aura (`hypnoAura`) spins above player and tears down cleanly via `destroyHypnoAura()` on expiry, death, or level shutdown (`Player.ts:125–142`).
- **Damage, Invulnerability & Hazards:**
  - Touching Walkers, Dragons, Hypnotists, or `DragonFireball`s respects `1200 ms` invulnerability frames (`invulnMs`) with knockback (`210, 300`). Spikes and pit falls call `GameScene.killPlayer()` (instant 1-life loss + `780 ms` respawn or `GameOver`).
- **Unused Input (`AUDIT-006`):** `InputManager.ts:11, 87–89` defines `DOWN_KEYS` (`ArrowDown`, `KeyS`), calls `event.preventDefault()` on them, and exposes `input.down`, but `input.down` is **never referenced anywhere** in `src/`.
- **Touch Controls:** Verified `HudScene.ts:158–160` instantiates `TouchControls` (`◀`, `▶`, `F`, `⤒`) automatically when `(pointer: coarse)` matches (confirmed in Playwright mobile/touch context) with `blur` and `destroy()` safety resets.

---

## 6. Enemy and Custom Mechanics Audit

- **Walker (`src/entities/enemies/Walker.ts`):**
  - Stompable (`100 pts`), turns on `blocked.left/right` and `!level.isSolidAt(...)`.
  - **Bug (`AUDIT-003`):** Fails on `oneway` (`=`) platforms because `LevelManager.isSolidAt()` only checks `solidGrid`.
- **Dragon & DragonFireball (`src/entities/enemies/Dragon.ts`, `dragonBehavior.ts`, `DragonFireball.ts`):**
  - Gravity-free (`allowGravity: false`), smooth sine-wave bobbing, `400 px` detection range, `650 ms` glowing orange `dragon-prep` telegraph + particle burst + `dragon-prep.wav` warning before launching non-homing `DragonFireball` (`230 px/s`, `2600 ms` lifespan).
  - Fireballs collide with `level.solids` and overlap `player`, clean up cleanly via `impact()` / `expire()`, and Dragons die in 1 hit to either stomp or `FartCloud` (`200 pts`). Verified with 0 issues.
- **Hypnotist Girl (`src/entities/enemies/Hypnotist.ts`, `hypnotistBehavior.ts`):**
  - Stomp-immune (`stompable = false`): top stomps safely bounce/repel the player (`GameScene.ts:314–321`) without damaging the Hypnotist.
  - **5 HP** (`MAX_HP = 5`), live floating 2-layer HP bar, comic callouts (`-1 Ew?!` … `KO!`), knockback & `260 ms` hurt stun on each `FartCloud` hit, and `250 pts` defeat explosion.
  - Line-of-sight verified (`hasLineOfSight` every `16 px` against `isSolidAt`) for both `320 px` playful approach/flirt animation + `hypnotist-approach.wav` (`6500 ms` SFX cooldown) and `235 px` cast detection (`900 ms` `hypno-ring` telegraph + `3500 ms` cast cooldown).
- **FartCloud (`src/entities/projectiles/FartCloud.ts`, `fartBehavior.ts`):**
  - Fixed horizontal projectile (`300 px/s`, `144 px` max range, `520 ms` lifespan, dynamic scale/alpha envelope).
  - `hitEnemies` `Set<Enemy>` prevents multi-frame overlap double-hits cleanly.

---

## 7. AI Companion Audit

Reviewed `docs/AI_COMPANION_SPEC.md`, `src/ai/client.ts`, `src/ai/companionPrompts.ts`, `src/ai/companionFallback.ts`, `src/ai/CompanionController.ts`, `src/ui/CompanionWidget.ts`, and `src/scenes/GameScene.ts`.

### What Is Verified Working
- **Step 6.1, 6.2, and 6.3 Complete:** Both personas (**iShowSpeed** and **David Goggins**), original prompts & system rules, 16-event taxonomy, curated offline fallback banks covering all `(mode, event)` pairs with zero-repeat selection, HUD widget (`CompanionWidget.ts`), and custom `32×32` procedural pixel-art portraits (`TEX.companionSpeed`, `TEX.companionGoggins`) are implemented and integrated.
- **Credential Detection & Zero-Latency Offline Fallback:** `hasUsableAiCredentials()` treats the default unconfigured `/llm/v1` + `apiKey: ''` + `model: 'auto'` setup as unconfigured, emitting offline fallback synchronously with zero network hang.
- **Resilience & Security:** `4000 ms` request timeout + `AbortController` cancellation on scene shutdown/superseded critical events, `30 s` circuit breaker after failures, single in-flight guard, prompt-leak/HTML sanitization (`validateAndSanitizeDialogue`, `sanitizeWidgetDisplayText`), and zero exposed API keys (`import.meta.env.VITE_AI_*` only).

### Confirmed AI Companion Bugs
1. **`AUDIT-002` (High) — End-of-run and death commentary lost/clipped:**
   - `finishRun('gameover')` (`GameScene.ts:493–514`) emits `game_over` then stops `SCENES.HUD` on the exact same call stack (`ResultScene` has no `CompanionWidget` or `companion:speak` listener). Result: `game_over` roast is **never seen** on screen.
   - `completeLevel()` (`GameScene.ts:472–486`) stops `SCENES.HUD` after `550 ms`, and `killPlayer()` (`GameScene.ts:432–441`) restarts `GameScene` (destroying `CompanionController` + `HudScene` and firing `level_start` 80 ms later) after `780 ms`, clipping/aborting `level_complete` and `player_died` lines.
   - Same clipping happens when final-life `player_hurt` / `fireball_hit` triggers `gameOver()` `120 ms` later (`GameScene.ts:332, 386, 447`).
2. **`AUDIT-004` (Medium) — Multi-Hypnotist single-boolean tracking:**
   - `CompanionController.inHypnotistZone` (`CompanionController.ts:116, 195–201`) is a boolean, not an active-hypnotist counter/set. Leaving one Hypnotist's approach/LOS zone while already near a second Hypnotist sets `inHypnotistZone = false` and starts exit grace toward `iShowSpeed`.
3. **`AUDIT-007` (Low) — Unpaused wall-clock timers:**
   - `CompanionController` (`setTimeout` / `Date.now()`) and `CompanionWidget` (`HudScene.time.delayedCall(3900)`) keep ticking while `GameScene` is paused in `PauseScene`.

---

## 8. UI, Visual, and Audio Audit

- **Menus & Navigation:**
  - `TitleScene` (`BootScene.ts`): Clean hero animation and keyboard/pointer start, but still renders placeholder strings **`"a platformer starter kit"`** (line 92) and **`"Workshop build 0.1   ·   R resets saved progress"`** (lines 133, 156) (`AUDIT-006`).
  - `LevelSelectScene`: Centered 2×2 grid fits `960×540` with difficulty badges (`EASY`, `MEDIUM`, `HARD`), best score/coin stats, `M` mute toggle, `1–9` quick play, arrow keys, and `U` shortcut. Subtitle reads `'All levels unlocked — pick any stage to play'`. Note: `SaveManager.migrate()` merges `DEFAULT_UNLOCKED`, making the `LOCKED` card text (`complete previous level`) dead code unless levels beyond `1-4` are added (`AUDIT-006`).
- **HUD (`HudScene.ts`) & `CompanionWidget` (`CompanionWidget.ts`):**
  - Clean `56 px` top bar with `heroIcon`, hearts (`♥♥♥`), coin count, score, centered level title, `[F]` cooldown gauge, `SFX [M]` / `MUTED [M]` toggle, and pause button (`❚❚`).
  - Dynamic `HYPNOTIZED X.Xs` badge at `(480, 76)` does not collide with `CompanionWidget` at `(16, 66)` (max width `308`, right edge `x = 324` vs. `480 - 116 = 364`).
  - Bottom `toast` (`y = 466`) does not overlap `CompanionWidget` (top-left) or `TouchControls` corner clusters (`x ≤ 206` left, `x ≥ 716` right).
- **Pause & Result Scenes (`PauseScene.ts`, `ResultScene.ts`):**
  - Pause freezes `GameScene`, pauses music cleanly, and binds `ESC`/`P`/`R`/`Q` plus mouse buttons. Restarting via `R` in `GameScene` or `PauseScene` does not reset `gameState.coins` / `score` (`AUDIT-005`).
- **Visuals & Audio:**
  - All **20 texture keys** in `TEX` (`src/core/textures.ts`) are generated procedurally at boot, and all **14 WAV audio files** (`13` SFX + looping `music.wav`) exist in `public/audio/`, preload cleanly in `PreloadScene`, guard missing keys via `sfx.markFailed()`, and persist mute state under `decodify.muted.v1`.
  - Physical speaker mix/volume cannot be judged in headless Chromium (listed in Section 11 manual checklist).

---

## 9. Technical Quality Audit

- **TypeScript Strictness:** `npm run typecheck` (`tsc --noEmit`) passes with **0 errors**.
- **Scene Lifecycle & EventBus Safety:**
  - `GameScene` (`lines 148–163`) and `HudScene` (`lines 162–169`) properly unsubscribe `EventBus` listeners (`companion?.destroy()`, `unsubscribers`), clear transient inputs, clear status effects, stop transient SFX, destroy ambient emitters, and guard `Group.children` via `safeClearGroup` on shutdown.
  - `TuningPanel` cleans up its keyboard listener on `destroy()`.
  - `LevelSelectScene` cleans up `offMute` on shutdown; Phaser automatically clears scene-scoped `this.input.keyboard` listeners on scene shutdown/restart.
- **Bundle Architecture:** `vite.config.ts` cleanly isolates `phaser` into its own chunk (`dist/assets/phaser-*.js`, ~`1.2 MB` / ~`318 kB` gzipped) separate from app code (`main-*.js`, `128K`). Vite emits a standard informational >500 kB chunk-size notice for Phaser.
- **Documentation Drift:** `README.md`, `docs/ASSETS.md`, `public/audio/README.md`, `index.html`, `metadata.json`, and `package.json` still contain starter-kit descriptions and outdated feature/asset/test counts (`AUDIT-001`).

---

## 10. Automated Verification Results

All existing verification commands executed cleanly with **exit code 0**:

| Command | Scope | Result | Details |
| :--- | :--- | :--- | :--- |
| `npm run validate` | Level JSON schema & rules | **PASS** | `4` levels (`1-1`, `1-2`, `1-3`, `1-4`) valid, `0` errors, `0` warnings. |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) | **PASS** | `0` type errors across `src/`, `tests/`, and `scripts/`. |
| `npm test` | Vitest (`v5.1.2`) unit suite | **PASS** | **13 test files, 85/85 tests passed** (math, level validation, input, save manager, layout, Dragon/Fireball, FartCloud/Hypnosis, Hypnotist AI, SfxManager, companion prompts/fallback/controller/widget). |
| `npm run build` | `tsc --noEmit && vite build` | **PASS** | Built `dist/` cleanly in `856 ms` (informational Phaser chunk >500 kB notice only). |
| `npm run check` | Pre-submission verification | **PASS** | Identity check (`Decodify`), `src/` secret scan, `validate`, `typecheck`, `test`, `build` all passed. |
| `npm run test:e2e` | Playwright headless Chromium | **PASS** | **6/6 tests passed** (`1.2m`) against `vite preview` (`1-1` movement & completion, `LevelSelect` 2×2 + `U` + `M` persistence, `1-3` Dragons/Pause/`R`/completion, `1-4` Fart/Hypnotist/5-hit KO/completion, AI Companion `iShowSpeed` -> `David Goggins` switch), zero console/page errors. |

*(Note: `npm run format` was not run because it mutates files via `prettier --write .`, which is prohibited by Step 7.1's read-only rules.)*

---

## 11. Browser Gameplay Verification

### Automated Headless Chromium Probes (Live Dev Server `http://localhost:3000/`)
In addition to `npm run test:e2e`, targeted live headless Chromium Playwright probes were executed against the running dev server (`HTTP 200`):

- **Observed & Verified Live:**
  - Boot & assets: `Title` scene boots cleanly; `LevelSelect` renders all 4 cards unlocked (`locked: false` for `1-1`–`1-4`) in a 2×2 grid.
  - `1-1` & `1-2`: `CompanionWidget` boots in `iShowSpeed` mode (`ROAST`); `1-2` Keeper NPC bubble triggers on proximity (`"Welcome to the workshop!"`); `MovingPlatform` transports cleanly.
  - `1-3`: Spawns `4` flying Dragons; pit death decrements HUD lives (`3` -> `2`, `♥♥♡`), respawns cleanly, and emits `iShowSpeed` death roast; reaching goal transitions cleanly to `Result`.
  - `1-4`: Spawns `4` Dragons, `4` Hypnotist Girls, and `4` Walkers. Approaching Hypnotist #1 triggers `David Goggins` mode (`"YOU WANT TO WIN? THEN OUTTHINK THE INVERSION RIGHT NOW!"`); active hypnosis inverts `ArrowRight` movement (`dx = -6.7 px`).
  - **Live Bug Confirmation (`AUDIT-003`):** Sampling Level `1-4` Walker at `(76, 13)` on `=======` one-way platform over 10 intervals confirmed `x` oscillating `2447 ↔ 2448` and `vx` flipping `+62 ↔ -62` every frame.
  - **Live Bug Confirmation (`AUDIT-002`):** After 3 pit deaths in `1-4`, `Result` became active with `{ outcome: 'gameover', lives: 0 }` while `Hud` was inactive (`hudActive: false`), confirming `game_over` companion speech never displays. Retry (`R`) restored `1-4` with `♥♥♥`.
  - **Touch Context (`hasTouch: true`):** Confirmed `HudScene` creates `TouchControls`.
  - **Console / Runtime Health:** **0 `pageerror` and 0 `console.error` events** across all automated probes.

### Distinction & Human Manual Playtesting Checklist
All browser observations above came from **automated headless Chromium Playwright scripts** rather than extended human manual play. Before final submission (and especially while recording the R7 demo video), perform a brief human pass covering:
1. Unmute audio in a desktop browser and verify physical speaker levels, music loop smoothness, and SFX mix (`jump`, `coin`, `dragon-prep`, `fireball`, `fire-hit`, `fart` 1–3, `hypnosis`, `hypnotist-approach/hit/defeat`, `defeat`).
2. Full unassisted keyboard playthrough of `1-1` through `1-4` to verify subjective pacing, jump feel, Dragon fireball dodging fairness, and Hypnotist encounter readability.
3. Optional smoke check with a configured `VITE_AI_BASE_URL` / `VITE_AI_API_KEY` in `.env.local` (deleted/not committed afterward) if live LLM dialogue is showcased in the demo video.

---

## 12. Confirmed Issues by Severity

| ID | Severity | Affected File(s) | Description & Evidence | Impact | Recommended Step 7.2 Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`AUDIT-001`** | **High** | `README.md`, `docs/ASSETS.md`, `public/audio/README.md`, `index.html`, `metadata.json`, `package.json` | `README.md` falsely states no runtime AI integration exists (line 121), says `1-4` has 1 Dragon (line 16; actually 4), lists 9 audio tracks instead of 14, and cites stale test counts (57 vs. 85). `ASSETS.md` / `public/audio/README.md` omit new sprites/portraits and 14 WAVs; HTML/metadata still read "starter kit". | Direct competition Rule **R6** non-compliance; misleads judges reviewing the repo and AI bonus track. | Rewrite `README.md`, `docs/ASSETS.md`, and `public/audio/README.md` to match the true 4-level game, 4 Dragons in `1-4`, AI Companion + offline fallback, 14 WAVs, and verified test counts; polish meta descriptions while preserving `"Decodify"`. |
| **`AUDIT-002`** | **High** | `src/scenes/GameScene.ts`, `src/scenes/ResultScene.ts`, `src/ai/CompanionController.ts` | `finishRun('gameover')` emits `game_over` immediately before `scene.stop(SCENES.HUD)` (`ResultScene` has no companion widget); `completeLevel()` (`550 ms`) and `killPlayer()` (`780 ms`) tear down `HudScene` / restart and overwrite `player_died` with `level_start`. | `game_over` AI commentary is completely invisible; `level_complete` and `player_died` roasts are clipped/aborted before players can read them. | Render end-of-run `CompanionWidget` / last `game_over` / `level_complete` reaction inside `ResultScene` (or pass/persist the generated line + brief delay), and keep/defer `level_start` after `player_died` commentary so death roasts remain readable across respawn. |
| **`AUDIT-003`** | **High** | `src/entities/enemies/Walker.ts`, `src/systems/LevelManager.ts`, `src/levels/world1/1-4.json` | Level `1-4` Walker at `(76, 13)` stands on `=` (`oneway`) tiles, while `Walker.tick()` calls `level.isSolidAt()`, which only checks `solidGrid` (`#`). Verified live: `vx` flips `+62 ↔ -62` every frame. | Visual jitter/broken patrol AI on an elevated platform in the final Hard level. | Add `isGroundAt(px, py)` (checking both `solid` and `oneway` tiles, or checking tile kind) in `LevelManager` and use it in `Walker.ts` (and `Hypnotist.ts` if placed on `=` later), plus add a regression unit test. |
| **`AUDIT-004`** | **Medium** | `src/ai/CompanionController.ts`, `src/entities/enemies/Hypnotist.ts` | `inHypnotistZone` is a single boolean. In `1-4` (4 Hypnotists), leaving one Hypnotist's zone after entering another's clears `inHypnotistZone = false`, prematurely triggering exit grace back to `iShowSpeed`. | Inconsistent personality switching when transitioning between adjacent Hypnotists. | Track active Hypnotist engagements via a Set/counter or include an `enemyId` on `hypnotist_approach` / `hypnotist_leave` / `hypnotist_defeated`. |
| **`AUDIT-005`** | **Medium** | `src/scenes/GameScene.ts`, `src/scenes/PauseScene.ts`, `src/systems/GameState.ts` | Pressing `R` in-game (`GameScene.ts:273`) or clicking Pause -> **Restart level** (`PauseScene.ts:66`) calls `startLevel()` rather than `startRun()`, preserving coins/score farmed before restarting and keeping prior lost lives. | Allows coin/score farming via repeated `R` restarts and prevents "Restart level" from giving a fresh 3-life level attempt. | Decide clean run semantics: keep death-respawn preserving run state (or snapshots at level entry), while explicit `R` / Pause **Restart level** calls `gameState.startRun(levelId)` (or restores level-entry snapshot). |
| **`AUDIT-006`** | **Medium** | `src/scenes/BootScene.ts`, `src/levels/world1/1-2.json`, `src/systems/InputManager.ts`, `src/scenes/LevelSelectScene.ts` | Leftover starter-kit strings on live `TitleScene` (`"a platformer starter kit"`, `"Workshop build 0.1"`) and `1-2` Keeper (`"Open src/content/index.ts..."`); unused `input.down` getter (`DOWN_KEYS`); silent `U` shortcut with dead `LOCKED` branch while all 4 levels default unlocked. | Breaks immersion/polish for judges; dead input/UI branches add maintenance noise. | Update `TitleScene` and `1-2` Keeper copy for Decodify; either implement one-way drop-through on `input.down` or remove dead `DOWN_KEYS` capture; add brief toast/feedback on `U` shortcut. |
| **`AUDIT-007`** | **Low** | `src/ai/CompanionController.ts`, `src/ui/CompanionWidget.ts` | `CompanionController` uses wall-clock `Date.now()` / `setTimeout` and `CompanionWidget` uses `HudScene.time` (`autoHideMs: 3900`), which continue counting while `GameScene` is paused. | Companion dialogue can disappear or drop Goggins grace hold if the player pauses briefly. | Pause `CompanionWidget` hide timer (or `HudScene` companion timers) when `GameScene` pauses and resume on unpause. |
| **`AUDIT-008`** | **Low** | Workspace root & `public/assets/` | Dual lockfiles (`bun.lock` + `package-lock.json`); unused `public/assets/demo-*.png` copied into `dist/assets/`; `dist/` & `test-results/` on disk locally. | Minor repo clutter; unused PNGs shipped in production `dist/`. | Remove unused `bun.lock` / unused `demo-*.png` (if not needed by docs/tests), and ensure `dist/` & `test-results/` stay excluded from git submission. |

---

## 13. Recommended Step 7.2 Fix Order

1. **Fix `AUDIT-003` (Gameplay Bug):** Support one-way (`=`) surface checks in `LevelManager` + `Walker.ts` so Level `1-4`'s `(76, 13)` Walker patrols cleanly, with unit test coverage.
2. **Fix `AUDIT-002` & `AUDIT-004` (AI Companion End-of-Run & Multi-Hypnotist):** Ensure `game_over` and `level_complete` display cleanly in `ResultScene`, prevent `player_died` from being instantly overwritten by `level_start`, and make `inHypnotistZone` multi-Hypnotist safe.
3. **Fix `AUDIT-005` & `AUDIT-006` (Polish & UX):** Fix explicit Restart (`R` / Pause) coin/score/lives reset behavior, replace leftover starter-kit copy in `TitleScene` and `1-2.json`, resolve unused `input.down`, and add `U` shortcut toast feedback if helpful.
4. **Fix `AUDIT-007` & `AUDIT-008` (Minor Cleanup):** Pause companion auto-hide during `PauseScene` and clean unused `bun.lock` / starter PNGs if appropriate.
5. **Fix `AUDIT-001` (Documentation Last — After Code Stabilizes):** Update `README.md`, `docs/ASSETS.md`, `public/audio/README.md`, `index.html`, and `metadata.json` with accurate final features, mechanics, 14 WAV credits, AI + fallback behavior, and freshly re-run test counts.
6. **Final Regression Gate:** Run `npm run check`, `npm run test:e2e`, and manual audio/gameplay pass before recording the demo video.

---

## 14. Outstanding Risks

- **Competition Rule R6 Risk (High until `AUDIT-001` fixed):** Submitting with `README.md` stating that `src/ai/client.ts` is inactive and misreporting features/counts creates immediate friction for hackathon reviewers and jeopardizes the +15% AI Track evaluation.
- **Competition Rule R7 Deliverable (External):** A 2–5 minute demo video showing the game in action, `U` judge shortcut (or unlocked levels), new levels (`1-3`, `1-4`), custom mechanics, and AI Companion personalities still needs to be recorded after Step 7.2.
- **Live LLM Endpoint Variance (Mitigated):** Because no live LLM key/proxy is active in the workspace, automated verification exercised the offline fallback path cleanly; live API prompt quality and latency against a real provider remain verified via unit mocks (`CompanionController` + `client.ts` tests) and should be spot-checked if an API key is configured for demo recording.
- **No `.git` Metadata in Current Directory:** Before final repository upload/push, verify the target git repository respects `.gitignore` (`node_modules/`, `.env.local`, `dist/`, `test-results/` excluded).

---

## 15. Final Readiness Assessment

- **Playability & Stability:** **Strong** — Zero crashes, zero console/page errors, responsive platforming, complete 4-level progression, and 85/85 unit + 6/6 E2E tests passing.
- **Submission Readiness Today:** **Hold for Step 7.2 Polish.** Once `AUDIT-001`, `AUDIT-002`, and `AUDIT-003` (plus quick Medium polish items `AUDIT-004`–`AUDIT-006`) are addressed in Step 7.2 and verified, Decodify will be in clean, hackathon-ready shape ahead of recording the required R7 demo video.
