# Decodify

**Decodify** is a playable, data-driven 2D platformer built with **Phaser 3** and **TypeScript** for the Decode December Hackathon. It expands the Decodify starter kit into a four-level progressive adventure featuring flying fireball-breathing Dragons, a one-shot Fart Attack ability, stomp-immune Hypnotist Girls with control-inversion counterplay, procedural pixel art, custom synthesized audio, and an upgraded HUD.

---

## Game Levels

All four levels in World 1 (`Meadow World`) are registered in `src/levels/worlds.ts` and validate cleanly with zero warnings:

| Level | Name | Difficulty | Theme | Focus & Mechanics |
| :--- | :--- | :--- | :--- | :--- |
| **1-1** | First Steps | Easy | `meadow` | Original starter level: core movement, jumping, coins, spikes, springs, and stomping Walkers |
| **1-2** | The Toolkit | Easy | `dusk` | Original starter level: Keeper NPC dialogue, one-way platforms, moving platforms, and multi-enemy pacing |
| **1-3** | Skyfire Trail | Medium | `dusk` | Extended aerial/platform course introducing flying **Dragons**, fire-charge telegraphs, fireball dodging, and ember atmosphere |
| **1-4** | Hypnotic Ruins | Hard | `cave` | Starlit ruin gauntlet combining Walkers, a Dragon, and stomp-immune **Hypnotist Girls**, solved with the **Fart Attack (`F`)** and recovery movement |

---

## Gameplay Features

- **Responsive Platforming (`src/entities/Player.ts`, `src/config/physics.ts`)**: Variable jump height, coyote time (`110 ms`), jump buffering (`130 ms`), acceleration/deceleration tuning, springs, moving platforms (`MovingPlatform`), and stompable `Walker` enemies.
- **Flying Dragon & Fireballs (`src/entities/enemies/Dragon.ts`, `DragonFireball.ts`)**: Gravity-free hovering Dragons patrol elevated lanes, trigger an orange jaw-charge telegraph (`650 ms` + ember burst + warning SFX), and fire aimed non-homing fireballs that explode on terrain or player contact. Dragons can be defeated by stomping or by the Fart Attack.
- **Player Fart Attack (`F` / Touch `F`) (`src/entities/projectiles/FartCloud.ts`)**: One-shot projectile (no auto-fire on key hold) with an `850 ms` cooldown, works on the ground, mid-air, and while hypnotized, travels horizontally ~4.5 tiles (`144 px`), and defeats Walkers, Dragons, and Hypnotists in one hit.
- **Hypnotist Girl & Hypnosis Status (`src/entities/enemies/Hypnotist.ts`)**: Stomp-immune fantasy enchantress that patrols ledges with floor/wall checks and telegraphs a glowing violet cast (`900 ms`, line-of-sight verified). On completion, the player is temporarily hypnotized for `2.2 s` — horizontal controls (`Left` / `Right`) invert while jumping and `F` attacks stay active, accompanied by a rotating overhead aura and live HUD countdown. Must be defeated using `F`.
- **Upgraded HUD & Menus (`src/scenes/HudScene.ts`, `LevelSelectScene.ts`)**: Centered 2×2 Level Select grid with difficulty badges and completion stats; in-game HUD with matching pixel-art hero portrait (`hero-icon`), lives, coins, score, level title, live `[F]` cooldown progress bar, active `HYPNOTIZED` timer badge, clickable `SFX [M]` / `MUTED [M]` toggle, and pause control.
- **Lightweight Audio System (`src/core/sfx.ts`, `public/audio/*.wav`)**: 9 synthesized WAV sound effects and looping background music, autoplay-unlocked on first user interaction, paused/resumed cleanly in `PauseScene`, fault-tolerant against missing files, with mute state persisted in `localStorage` (`decodify.muted.v1`).

---

## Controls

| Action | Keyboard | Touch / Mouse |
| :--- | :--- | :--- |
| **Move Left / Right** | `A` / `D` or `←` / `→` | On-screen `◀` / `▶` buttons (touch devices) |
| **Jump** | `Space`, `W`, `Z`, or `↑` | On-screen `⤒` button (touch devices) |
| **Fart Attack** | `F` (one-shot per press) | On-screen `F` button (touch devices) |
| **Pause / Resume** | `Esc` or `P` | HUD `❚❚` button |
| **Restart Current Level** | `R` | Pause / Result screen buttons |
| **Quit (from Pause)** | `Q` | Pause screen button |
| **Mute / Unmute Audio** | `M` | Clickable `SFX [M]` / `MUTED [M]` badge |
| **Level Select Navigation** | `←` `→` `↑` `↓`, `Enter` / `Space`, or `1`–`9` | Click / tap level card |
| **Judge Unlock-All Shortcut** | `U` (on Level Select) | — |
| **Live Physics Tuning Panel** | `~` (backtick, in-game) | — |
| **Erase Saved Progress** | `R` twice on Title Screen | — |

---

## Installation and Running

Requires **Node.js `>=22.12.0`**.

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (port 3000)
npm run dev

# 3. Build for production (dist/)
npm run build

# 4. Preview production build locally
npm run preview
```

### Verification Commands

```bash
# Validate all level JSON maps, legends, spawns, and goals
npm run validate

# Run TypeScript typecheck
npm run typecheck

# Run Vitest unit test suite
npm test

# Run Playwright end-to-end Chromium tests (run `npx playwright install chromium` once if needed)
npm run test:e2e

# Run full pre-submission gate (identity + secret scan + validate + typecheck + test + build)
npm run check
```

---

## Technology Stack

- **Game Engine**: Phaser `3.90.0` (Arcade Physics, Canvas/WebGL rendering, WebAudio/HTML5 Audio)
- **Language**: TypeScript `5.9.3` (strict mode)
- **Bundler**: Vite `8.4.1` (code-splitting `phaser` vendor chunk cleanly from game bundle)
- **Testing**: Vitest `5.1.2` (unit tests) & Playwright `1.65.2` (headless Chromium E2E tests)
- **Tooling**: TSX `4.23.15`, Prettier `3.10.2`, Node.js procedural WAV synthesizer (`scripts/generate-audio.mjs`)

---

## Assets and Credits

- **Sprites, Portrait, Tiles, and Backgrounds (`src/core/textures.ts`, `src/core/background.ts`)**: 100% original procedural HTML5 Canvas pixel art generated at boot time — no external sprite downloads or third-party licenses required.
- **Audio (`public/audio/*.wav`)**: 100% original procedural 16-bit PCM WAV waveforms (`jump.wav`, `coin.wav`, `dragon-prep.wav`, `fireball.wav`, `fire-hit.wav`, `fart.wav`, `hypnosis.wav`, `defeat.wav`, `music.wav`) generated deterministically by `scripts/generate-audio.mjs`.
- **Example Starter PNGs (`public/assets/demo-*.png`)**: Original starter kit examples preserved unchanged.

---

## Testing

All automated verification checks pass against the final codebase:

- **`npm run validate`**: 4/4 levels valid (`1-1`, `1-2`, `1-3`, `1-4`), 0 warnings.
- **`npm run typecheck`**: `tsc --noEmit` exits with 0 errors.
- **`npm test`**: 11 test files, 57/57 Vitest unit tests passing (physics math, level validation, input manager, save manager, level select layout, Dragon & Fireball, FartCloud & Hypnosis, Hypnotist AI, SfxManager mute/throttle/fault tolerance).
- **`npm run test:e2e`**: 5/5 Playwright headless Chromium smoke & regression tests passing (`1-1` movement & completion/unlock, `LevelSelect` 2×2 grid + `U` unlock-all + `M` mute reload persistence, `1-3` Dragon fireballs + Pause/Resume + `R` restart + completion, `1-4` Fart Attack + Hypnotist stomp immunity/hypnosis/defeat + completion), zero `pageerror` or `console.error` failures.
- **`npm run check`**: Passed Decodify identity check, secret scan, level validation, typecheck, unit tests, and production build.

---

## Known Limitations

- **Live Human Audio Listening**: Headless Chromium verifies asset loading (`cache.audio.exists` for all 9 tracks), mute toggle state, and persistence, but physical speaker output and subjective sound mix require manual playback in a desktop/mobile browser after user interaction.
- **AI Feature**: No runtime AI/LLM gameplay integration is included; the optional starter `src/ai/client.ts` module remains inactive.
- **Phaser Vendor Chunk Size**: Vite reports an informational >500 kB chunk-size notice for the isolated `phaser-*.js` vendor bundle (`~1.19 MB` minified / `~318 kB` gzipped), which is standard for Phaser 3 builds.
