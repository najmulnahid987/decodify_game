# Decodify — AI Companion Specification (Phase 6, Step 6.1)

**Document Status:** Investigation & Design Specification (No runtime code changes)  
**Target Project:** Decodify (Phaser 3 + TypeScript + Vite)  
**Scope:** Personality design, mode switching, AI provider & API key audit, offline fallback, event-driven async architecture, HUD companion UI design, and Step 6.2/6.3 implementation roadmap.

---

## 1. Character Identity

The **AI Companion** is a reactive, dual-persona sideline commentator embedded into the game's HUD (`HudScene`). Rather than changing gameplay physics or enemy AI, it observes meaningful gameplay events via `EventBus` and delivers short, high-personality commentary through a dedicated HUD speech card.

- **Single Adaptive Entity, Two Personas:**
  1. **iShowSpeed** — Default chaotic Gen Z Roast commentator during standard exploration, platforming, Dragon fights, coins, damage, and level clears.
  2. **David Goggins** — Discipline Coach takeover triggered exclusively during **Hypnotist Girl** encounters and active **Hypnosis** states, snapping the player out of distraction and pushing mental toughness.
- **Identity & Originality Guardrails:**
  - All generated and fallback dialogue is **100% original**.
  - Never copy real-world quotes, impersonate real people's personal identities, or clone anyone's voice/audio.
  - Preserve **DECODIFY** branding across `package.json`, `index.html`, `README.md`, and `BootScene.ts` (`npm run check` enforces this).

---

## 2. Personality 1: iShowSpeed Mode — Gen Z Roast

- **Display Name:** `iShowSpeed`
- **Role:** Chaotic, loud, unpredictable, terminally-online sideline streamer/commentator.
- **Core Voice & Tone:**
  - Gen Z internet slang used naturally (`bro`, `cooked`, `aura`, `NPC`, `ping`, `chat`, `free XP`, `fumbled`, `lock in`, `valid`).
  - Sarcastic roasts and comedic exaggeration on mistakes (spikes, falls, whiffed jumps, taking fireball hits).
  - Dramatic, hyped-up reactions when the player clutches a Dragon stomp, lands a Fart Attack KO, or finishes a level.
  - Distinguishes **minor mistakes** (e.g., taking 1 hit with invulnerability frames left, missing a jump safely) from **major failures** (e.g., spike insta-death, falling into a pit, Game Over).
  - **Casing & Emoji Rules:** Normal sentence/mixed case by default; reserve ALL-CAPS strictly for peak dramatic moments. Use emojis sparingly (0–1 per line, e.g., `💀`, `😭`, `🔥`).
  - **Length Constraint:** 1–2 short sentences, target **≤ 120 characters** (hard display cap ~140 characters).

---

## 3. Personality 2: David Goggins Mode — Discipline Coach

- **Display Name:** `David Goggins`
- **Role:** Relentless, overdramatic endurance/discipline coach who hijacks the mic whenever the Hypnotist Girl tries to bewitch or distract the player.
- **Core Voice & Tone:**
  - Extreme discipline, zero excuses, relentless forward momentum.
  - Frames inverted controls and hypnosis telegraphs as mental tests ("distraction vs. mission").
  - Comedically intense and militant without crossing into hostility or breaking Decodify's playful tone.
  - Actively coaches the player on counterplay when appropriate (e.g., resisting inverted movement, blasting the Hypnotist with `F`).
  - **Casing & Emoji Rules:** Punchy imperative sentences; bold uppercase bursts fit the drill-coach cadence; no casual Gen Z emojis.
  - **Length Constraint:** 1–2 crisp sentences, target **≤ 120 characters**.

---

## 4. Example Dialogue

### iShowSpeed Mode Examples
- **Minor Damage / Hit:** `"Bro is playing on 500 ping right now 😭"`
- **Spike / Pit Death (Major Failure):** `"NAHHH BRO GOT COOKED BY A SPIKE 💀"`
- **Wasted / Failed Jump:** `"AIN'T NO WAY YOU FUMBLED THAT EASY JUMP 😭"`
- **Dragon Encounter / Fireball Hit:** `"Even the Dragon said this guy is free XP."`
- **Enemy Defeat / Clutch Fart Attack:** `"Wait hold on, that fart cloud was actually valid 🔥"`
- **Level Complete:** `"CHAT, HE ACTUALLY BEAT IT?! Aura restored."`
- **Game Over:** `"Bro's aura just disconnected from the server. Needs a refund on those jumping skills."`

### David Goggins Mode Examples
- **Hypnotist Approach / Telegraph:** `"LOCK IN! DO NOT LET THAT DISTRACTION BREAK YOUR FOCUS!"`
- **Hypnosis Applied (Controls Inverted):** `"YOUR MIND IS YOUR WEAPON! REVERSE THOSE KEYS AND KEEP MOVING!"`
- **Fighting Through Hypnosis:** `"STOP MAKING EXCUSES! INVERTED CONTROLS ARE JUST MENTAL RESISTANCE!"`
- **Hypnotist Damaged (`F` Hit):** `"THAT'S ONE HIT! STAY RELENTLESS AND FINISH THE JOB!"`
- **Hypnotist Defeated:** `"DISCIPLINE OVER DISTRACTION! TARGET DOWN — NOW MOVE!"`

---

## 5. Mode Switching Conditions

Mode transitions are managed by a dedicated state machine (`CompanionController`) with anti-flap hysteresis and cooldowns:

| Transition | Trigger Condition | Guard / Anti-Flap Rule |
| :--- | :--- | :--- |
| **Default Start** | Level starts (`level:started`) | Always initializes in `iShowSpeed` mode. |
| **`iShowSpeed` → `David Goggins`** | Any of:<br>1. Player enters a live Hypnotist's approach/detection zone (`isInApproachZone` / `hypnotist:engaged`)<br>2. Hypnotist begins hypnosis telegraph (`hypnotist:telegraph`)<br>3. Player becomes hypnotized (`player:hypnosis` with `active: true`)<br>4. Hypnotist takes damage (`hypnotist:damaged`) | Only switches if an active Hypnotist encounter is underway or `player.isHypnotized()` is true. |
| **`David Goggins` → `iShowSpeed`** | Any of:<br>1. Hypnotist is defeated (`hypnotist:defeated`) and no other live Hypnotist is currently engaging the player<br>2. Player leaves all Hypnotists' approach zones **and** hypnosis has expired (`player:hypnosis` `active: false`)<br>3. Level ends (`level:complete`, `game:over`) or player dies (`player:died`) | **Hysteresis / Dwell Time:** Hold `David Goggins` mode for at least **2,500 ms** after switching in (unless the player dies or completes the level) and require **1,500 ms** outside Hypnotist range after hypnosis ends before reverting, preventing rapid border flicker. |

---

## 6. Gameplay Event Mapping

### Existing `EventBus` Events (`src/types.ts`)
Currently emitted in `GameScene.ts`, `GameState.ts`, `Player.ts`, and `SfxManager`:
- `level:started` (`{ levelId, name, hint, lives, coins, score }`)
- `level:complete` (`{ levelId, coins, score, lives }`)
- `game:over` (`{ levelId, coins, score }`) *(typed in `GameEvents`; currently `GameScene` transitions via `finishRun('gameover')`)*
- `coins:changed` (`{ coins }`)
- `lives:changed` (`{ lives }`)
- `score:changed` (`{ score }`)
- `player:hypnosis` (`{ active, remainingMs }`)
- `player:attackCooldown` (`{ ready, progress, remainingMs }`)
- `toast`, `tuning:changed`, `audio:muted`

### Proposed Semantic Companion Events (Step 6.2)
Rather than firing on noisy tick events (like `player:attackCooldown` or every single coin), Step 6.2 should emit lightweight gameplay milestone events (or derive them cleanly in `GameScene` / `Player` / `Hypnotist` / `Dragon`) with severity metadata:

| Event Name | Payload Summary | Mode | Priority | Cooldown / Grouping |
| :--- | :--- | :--- | :--- | :--- |
| `companion:event` (`level_start`) | `{ levelId, levelName, difficulty, theme }` | `iShowSpeed` | Low | Once per level entry |
| `companion:event` (`dragon_spotted`) | `{ levelId, activeDragons }` | `iShowSpeed` | Medium | Once per level or ≥ 12 s |
| `companion:event` (`player_hurt`) | `{ source: 'walker' \| 'dragon' \| 'fireball' \| 'hypnotist', livesLeft }` | `iShowSpeed` | High | ≥ 4.5 s |
| `companion:event` (`player_died`) | `{ cause: 'spike' \| 'fall' \| 'enemy' \| 'fireball', livesLeft }` | `iShowSpeed` | Critical | Immediate (bypasses low-priority cooldown) |
| `companion:event` (`failed_jump`) | `{ nearHazard: boolean }` | `iShowSpeed` | Low | Detected on fall near pit/spike or repeated ledge slip; ≥ 7 s |
| `companion:event` (`attack_ko`) | `{ enemyType: 'walker' \| 'dragon', method: 'fart' \| 'stomp' }` | `iShowSpeed` | Medium | ≥ 5 s (batch rapid kills) |
| `companion:event` (`level_complete`) | `{ levelId, coins, score, livesLeft }` | `iShowSpeed` | Critical | Immediate |
| `companion:event` (`game_over`) | `{ levelId, score }` | `iShowSpeed` | Critical | Immediate |
| `companion:event` (`hypnotist_approach`) | `{ hypnotistHp, maxHp }` | `David Goggins` | High | ≥ 6 s |
| `companion:event` (`hypnosis_start`) | `{ durationMs }` | `David Goggins` | Critical | Immediate on new hypnosis application |
| `companion:event` (`hypnosis_escape_move`) | `{ activeMs }` | `David Goggins` | Medium | Emitted once when player moves/jumps/attacks while hypnotized; ≥ 5 s |
| `companion:event` (`hypnotist_hit`) | `{ hpRemaining, maxHp }` | `David Goggins` | Medium | ≥ 3.5 s (avoids spamming across 5 hits) |
| `companion:event` (`hypnotist_defeated`) | `{ remainingHypnotists }` | `David Goggins` → `iShowSpeed` | Critical | Immediate, then schedules return to `iShowSpeed` |

*(Note: Existing `Npc.setLines(lines)` in `src/entities/Npc.ts` can also optionally stay supported for Keeper NPC level hints, separate from the HUD AI Companion.)*

---

## 7. Existing AI Infrastructure Audit

Inspection of `src/ai/client.ts`, `vite.config.ts`, `.env.example`, `docs/AI.md`, and `scripts/verify-submission.ts` confirms the following exact state:

1. **Client Module (`src/ai/client.ts`):**
   - Already implemented, zero runtime callers (`nothing imports this module by default`).
   - Exports `aiConfig()`, `ask(prompt, options)`, `askJson(prompt, guard, options)`, and `askLines(prompt, options)`.
   - Reads `import.meta.env.VITE_AI_BASE_URL` (default `'/llm/v1'`), `import.meta.env.VITE_AI_API_KEY` (default `''`), and `import.meta.env.VITE_AI_MODEL` (default `'auto'`).
   - Sends `POST ${baseUrl}/chat/completions` with `{ model, messages, temperature }` and optional `Authorization: Bearer ${apiKey}` header (omitted when `apiKey` is empty).
   - Enforces a `25_000 ms` `AbortController` timeout (`REQUEST_TIMEOUT_MS`) and catches all network/HTTP/parse errors, returning `null` instead of throwing.
2. **Vite Dev Proxy (`vite.config.ts`):**
   - Configured under `server.proxy['/llm']`: forwards `/llm/*` to `env.FREELLMAPI_URL || 'http://localhost:3001'`, rewriting `/llm` away (`http://localhost:3001/v1/chat/completions`).
   - **Important Constraint:** This proxy only runs during `npm run dev` (Vite dev server). In static production builds (`npm run build` → `dist/`), `/llm/v1` has no server proxy unless deployed behind a serverless/backend `/api/llm` proxy.
3. **NPC Integration (`src/entities/Npc.ts`):**
   - `npc.setLines(lines: string[])` replaces the NPC's dialogue lines and resets `lineIndex = 0`. Useful for world-placed Keeper NPCs, whereas the AI Companion needs a persistent HUD speech card visible anywhere in the level.
4. **Submission Security Guard (`scripts/verify-submission.ts`):**
   - Warns if `.env.local` exists locally and scans `src/` for hardcoded key patterns (`sk-...`, `gsk_...`, `AIza...`).

---

## 8. API Key Requirements & Investigation Findings

Direct answers to the 10 investigation questions:

1. **Does the starter already include an AI provider?**  
   No model weights or hosted LLM backend are bundled in this repo. The repo provides an OpenAI-compatible HTTP client (`src/ai/client.ts`) and a Vite dev proxy (`/llm` in `vite.config.ts`), currently unused by gameplay.
2. **Does `askLines` call an existing backend endpoint?**  
   Yes — `askLines()` calls `ask()`, which `POST`s to `${VITE_AI_BASE_URL}/chat/completions` (default `/llm/v1/chat/completions`, proxied in `npm run dev` to `${FREELLMAPI_URL || 'http://localhost:3001'}/v1/chat/completions`). If no service is listening at `FREELLMAPI_URL`, it fails cleanly and returns `null`.
3. **Does the endpoint require an API key?**  
   It depends on the endpoint you point `FREELLMAPI_URL` / `VITE_AI_BASE_URL` at:
   - **FreeLLMAPI (`http://localhost:3001`)**: **Yes** — requires a unified key generated in its dashboard (`401`/`403` without it).
   - **Cloud OpenAI-compatible APIs (Groq, Gemini OpenAI endpoint, OpenRouter, OpenAI)**: **Yes** — require a provider API key.
   - **Local Ollama (`http://localhost:11434`) or unauthenticated local OpenAI-compatible server**: **No** — `src/ai/client.ts` omits the `Authorization` header when `VITE_AI_API_KEY` is empty.
4. **Which providers are supported?**  
   Any OpenAI-compatible `/v1/chat/completions` service, including **FreeLLMAPI**, **Ollama**, **Groq**, **Google Gemini's OpenAI-compatible endpoint**, **OpenRouter**, **LM Studio**, or a judge's local gateway.
5. **Is there an existing `.env.local` configuration?**  
   **No.** Only `.env.example` exists in the repository. `.env.local` is gitignored via `.gitignore` (`*.local` and `.env.*`).
6. **Which exact environment variables are required?**  
   Exact variables already defined in `.env.example`, `src/ai/client.ts`, and `vite.config.ts`:
   - `VITE_AI_BASE_URL` (default `/llm/v1`)
   - `VITE_AI_API_KEY` (default empty string `""`)
   - `VITE_AI_MODEL` (default `auto`)
   - `FREELLMAPI_URL` (default `http://localhost:3001`, consumed only by Vite's server-side dev proxy)
7. **Is the API key supplied by the developer or the player?**  
   By the **developer** (or judge running locally) via `.env.local` or server proxy environment variables — never entered by the player in the game UI.
8. **Is a local Ollama model supported?**  
   **Yes.** Ollama exposes an OpenAI-compatible `/v1/chat/completions` endpoint on port `11434`. Setting `FREELLMAPI_URL=http://localhost:11434`, `VITE_AI_BASE_URL=/llm/v1`, `VITE_AI_MODEL=<model-name>`, and leaving `VITE_AI_API_KEY=` blank works out of the box with no API key.
9. **Can the existing integration generate both personality types?**  
   **Yes.** `ask(prompt, { system, temperature })` accepts custom `system` prompts and `temperature` values, which is sufficient to drive both **iShowSpeed** and **David Goggins** modes dynamically. (For Step 6.2, adding an optional per-call timeout override or short-timeout wrapper around `ask` is recommended so stale 25s requests don't linger.)
10. **What setup is required to run the game with AI enabled?**  
    Copy `.env.example` to `.env.local`, fill in your chosen gateway/provider settings, run the gateway (if local), and start `npm run dev`.

---

## 9. Exact AI Configuration & Setup Instructions

### Option 1 — Local Ollama (Zero API Key Required)
1. Install and start Ollama, then pull a fast chat model (e.g., `ollama pull llama3.2:3b`).
2. Create `.env.local` in the project root (copy from `.env.example`):
   ```bash
   cp .env.example .env.local
   ```
3. Set:
   ```dotenv
   VITE_AI_BASE_URL=/llm/v1
   VITE_AI_API_KEY=
   VITE_AI_MODEL=llama3.2:3b
   FREELLMAPI_URL=http://localhost:11434
   ```
4. Run `npm run dev` and open `http://localhost:3000`.

### Option 2 — Local FreeLLMAPI Gateway
1. Start FreeLLMAPI on `http://localhost:3001` and generate a unified key in its dashboard (`http://localhost:3001`).
2. Copy `.env.example` to `.env.local` and set:
   ```dotenv
   VITE_AI_BASE_URL=/llm/v1
   VITE_AI_API_KEY=<your-freellmapi-unified-key>
   VITE_AI_MODEL=auto
   FREELLMAPI_URL=http://localhost:3001
   ```
3. Run `npm run dev`.

### Option 3 — Cloud OpenAI-Compatible Provider (e.g., Groq / Gemini OpenAI Endpoint / OpenRouter)
1. Obtain an API key from your provider's developer console (e.g., Google AI Studio for Gemini, Groq Console, or OpenRouter).
2. Store it in `.env.local` (never in `src/` or Git):
   ```dotenv
   # Example for Gemini OpenAI-compatible endpoint:
   VITE_AI_BASE_URL=/llm
   VITE_AI_API_KEY=<your-provider-api-key>
   VITE_AI_MODEL=gemini-2.5-flash
   FREELLMAPI_URL=https://generativelanguage.googleapis.com/v1beta/openai
   ```
3. Run `npm run dev`.
4. **Security & Production Note:** Because Vite embeds any `VITE_*` variable into the browser bundle at build/serve time, `VITE_AI_API_KEY` must **only** be used for local development/judging on a trusted machine. For any hosted production deployment (`dist/`), place the API key exclusively in a server-side/serverless proxy (`/api/llm/*` without a `VITE_` prefix) and set `VITE_AI_BASE_URL=/api/llm/v1`. Always verify `.env.local` stays untracked via `.gitignore` and run `npm run check` before committing.

---

## 10. Offline Fallback Architecture

Offline functionality is mandatory — judges and players without `.env.local` or a running LLM gateway must experience responsive, varied, context-aware companion commentary with zero errors or delays.

### Fallback Activation Conditions
- `VITE_AI_API_KEY` is missing when hitting a key-gated endpoint (`401`/`403`).
- Gateway/Ollama is offline (`ECONNREFUSED`, network error, `404`, `5xx`).
- Request exceeds the companion latency budget (e.g., `3,500 ms`–`4,500 ms` companion request timeout) or returns empty/malformed/overly long prose.
- Offline mode can also short-circuit immediately if a prior probe failed recently (circuit-breaker cooldown, e.g., `30 s`) so gameplay stays snappy.

### Curated Fallback Dialogue Pools (`src/ai/companionFallback.ts`)
- **iShowSpeed Pool** — Categorized buckets with 6–10 original lines each:
  - `level_start` (level-aware remarks for Meadow/Dusk/Cave)
  - `minor_mistake` (failed jump, mild bump)
  - `player_hurt` (walker/dragon/fireball hit)
  - `player_died` (spike vs. fall vs. enemy)
  - `dragon_spotted`
  - `attack_ko` (fart cloud KO vs. stomp)
  - `level_complete`
  - `game_over`
- **David Goggins Pool** — Categorized buckets with 6–8 original lines each:
  - `hypnotist_approach`
  - `hypnosis_start`
  - `hypnosis_escape_move`
  - `hypnotist_hit`
  - `hypnotist_defeated`

### Variation & Repetition Prevention
- Maintain a **rolling history window** (`recentLines`, last 8–10 spoken lines per mode).
- Pick randomly from unused lines in the event's bucket; reset bucket tracking only once all lines in that bucket have been exhausted, still avoiding back-to-back repeats.
- For AI responses, check normalized Levenshtein/substring similarity or exact match against `recentLines`; if duplicated or invalid (>160 chars, empty, refused/meta prose), discard and pick from the offline fallback pool instead.

---

## 11. Async & Non-Blocking Architecture

### Core Pipeline (`EventBus` → `CompanionService` → `HudScene`)

1. **Meaningful Event Emission (`GameScene`, `Player`, `Hypnotist`, `Dragon`):**
   - Emit semantic `companion:event` payloads onto `bus` (`src/core/EventBus.ts`) only when meaningful moments occur.
   - Never emit from per-frame `update()` loops without edge-detection and cooldown gating.
2. **Request Orchestration (`CompanionService`, non-Phaser TypeScript module):**
   - Subscribes to `bus` on `HudScene` / `GameScene` lifecycle (and unsubscribes cleanly on shutdown).
   - **Priority & Cooldown Gate:**
     - Global minimum gap between companion lines: `3,500 ms` (except `critical` events like `hypnosis_start`, `player_died`, `hypnotist_defeated`, `level_complete`, which interrupt with a shorter `900 ms` guard).
     - Mode switch hysteresis prevents rapid flipping.
   - **In-Flight Deduplication & Stale Response Guard:**
     - Maintain `requestSeq` (monotonically increasing integer) and `activeSceneEpoch` (incremented on `level:started`, `shutdown`, `Result`).
     - At most **1** AI request in flight at a time (or cancel/ignore older requests via `AbortController` + `requestSeq`).
     - If a `critical` event arrives while a `low`/`medium` AI request is pending, increment `requestSeq` and serve an immediate offline line or new critical request—older responses with `seq !== currentSeq` or `epoch !== activeSceneEpoch` are **silently discarded**.
   - **Latency Budget & Timeout:**
     - Companion requests use a tight **4,000 ms** timeout (faster than the 25s generic `ask` timeout) so lines remain relevant to the moment they describe. If the AI responds in time, display it; if it times out or returns `null`, immediately display a contextual fallback line (or show fallback immediately on critical events while letting AI pre-warm/respond for non-critical ones).
   - **Zero Game-Loop Blocking:**
     - All `fetch` calls are detached promises (`void this.requestLine(...)`). `Player.update()`, physics, collisions, pause, restart, and scene transitions never `await` AI calls.
3. **Output Sanitization:**
   - Strip wrapping quotes, markdown formatting, or speaker prefixes (`iShowSpeed:` / `David Goggins:`).
   - Collapse newlines to spaces; reject empty strings or meta refusals (`"As an AI..."`); truncate safely at word boundary if > 140 chars.

---

## 12. Prompt Architecture (Design for Step 6.2)

- **System Prompt per Mode:**
  - **iShowSpeed:** Defines original Gen Z streamer persona, tone rules (natural slang, 0–1 emoji, uppercase only for peak drama, distinguish minor vs. major failure, ≤ 120 chars, 1–2 sentences, no speaker prefix, no real-person impersonation/direct quotes).
  - **David Goggins:** Defines original intense endurance-coach persona, tone rules (relentless discipline, mental toughness over distraction, overdramatic motivational urgency, ≤ 120 chars, 1–2 sentences, no speaker prefix, no exact catchphrase cloning).
- **Dynamic User Prompt Context:**
  - Passes compact structured context:
    - `event`: event type + severity (`minor` | `major` | `critical`)
    - `level`: `${levelId} "${levelName}" (${difficulty}, ${theme})`
    - `state`: `lives`, `coins`, `hypnotized`, `hypnotistHp` (when relevant)
    - `avoid`: last 3–4 recent lines so the model does not repeat itself.
- **Response Format:** Plain single-line text (`ask(...)` with `temperature: 0.85`).

---

## 13. AI Companion UI Design (HudScene)

*(Design specification only — not implemented in Step 6.1.)*

### Screen Placement & Collision Avoidance (`960 × 540` Canvas)
- **Existing HUD & Controls Footprint:**
  - Top HUD bar: `y = 0..56` (full width `0..960`).
  - Hypnosis active badge: `x = 364..596, y = 62..90`.
  - Bottom toast: `x = 170..790, y ≈ 446..486`.
  - Touch controls (mobile/coarse pointer): bottom-left (`x = 38..206, y = 426..502`) and bottom-right (`x = 748..922, y = 402..502`).
- **Companion Card Anchor:**
  - **Top-left corner below the HUD bar:** container origin at `(16, 66)` (`scrollFactor(0)`, `depth = DEPTH.hud + 5`), width `304 px`, dynamic height `62–76 px` (spans `x = 16..320, y = 66..142`).
  - **Why here:** Completely clear of the top HUD bar (`y ≤ 56`), clear of the centered Hypnosis badge (`x ≥ 364`), clear of bottom touch controls (`y ≥ 402`), and above the primary ground platforming band.
  - Auto-hides smoothly after `3,600–4,200 ms` of inactivity so the playfield stays clean.

### Component Anatomy
1. **Card Backdrop & Speech Tail:** Rounded dark translucent panel (`width: 304`, height auto-fit to text) with a crisp 2px pixel-styled border and subtle accent glow strip along the left edge.
2. **Character Portrait (`40 × 40` display from `32 × 32` procedural Canvas textures in `src/core/textures.ts`):**
   - `TEX.companionSpeed`: Expressive energetic headset/streamer-inspired pixel character icon (red/orange/gold accents, wide hyped eyes, lightning/spark motif).
   - `TEX.companionGoggins`: Intense grit-coach pixel icon (steel-slate/amber/crimson accents, determined furrowed brow, headband/sweatband silhouette).
3. **Personality Header & Mode Badge:**
   - Displays **exact name** (`iShowSpeed` or `David Goggins`) in bold `GAME.FONT` (`12px`) next to a compact mode tag (`ROAST` vs. `DISCIPLINE`).
4. **Speech Bubble Text:**
   - Readable pixel-clean typography (`GAME.FONT`, `13px`, `#f8fafc`, `wordWrap: { width: 228 }`, line spacing `3`), max 2–3 wrapped lines.

### Visual Differentiation by Mode
| Element | iShowSpeed Mode | David Goggins Mode |
| :--- | :--- | :--- |
| **Panel Fill** | `#141926` (`alpha 0.90`) | `#1c1014` (`alpha 0.94`) |
| **Border / Accent** | `#ff4d4f` border, `#ffd166` corner highlight | `#f59e0b` / `#ef4444` tactical border, `#fbbf24` pulse strip |
| **Header Color** | `#ff7a7a` (`iShowSpeed`) | `#ffd166` (`David Goggins`) |
| **Portrait Motion** | Playful micro-bounce (`±2px` on spawn) | Firm lock-in snap + subtle intensity shake on critical lines |

### Animation Lifecycle
- **Entrance:** Slide in from `x = -12` to `x = 16` with `alpha: 0 → 1` over `160 ms` (`Back.easeOut`).
- **Line Update (while visible):** Brief `90 ms` text scale/fade swap + portrait pop without tearing down the container.
- **Mode Switch Flash:** Cross-tint pulse (`180 ms`) when swapping between `iShowSpeed` and `David Goggins` so the player immediately notices the tone shift.
- **Exit:** Fade out (`alpha: 1 → 0`, `y - 6`) over `200 ms` when the display timer expires or on `HudScene` shutdown.

---

## 14. Step 6.2 & Step 6.3 Implementation Roadmap

### Step 6.2 — Companion Brain, Mode State Machine & Event Wiring
1. Extend `GameEvents` in `src/types.ts` with `companion:event` (and optional `companion:speak` output event).
2. Create `src/ai/companionTypes.ts`, `src/ai/companionFallback.ts`, and `src/ai/companionPrompts.ts`.
3. Create `src/ai/companionClient.ts` (or extend `src/ai/client.ts` with optional `timeoutMs` / `signal` support) for fast, abortable, non-blocking companion requests.
4. Create `src/systems/CompanionController.ts` implementing mode switching, hysteresis, cooldowns, deduplication, stale-response discarding, sanitization, and offline fallback selection.
5. Emit semantic `companion:event` triggers from `GameScene.ts`, `Player.ts`, and `Hypnotist.ts` (zero physics/AI behavior modifications).
6. Add comprehensive Vitest unit tests covering mode switching, hysteresis, repetition prevention, sanitization, timeout/offline fallback, and stale-response rejection.

### Step 6.3 — Companion HUD UI, Portraits & End-to-End Verification
1. Add procedural `32 × 32` portraits (`companionSpeed`, `companionGoggins`) in `src/core/textures.ts`.
2. Build `src/ui/CompanionWidget.ts` and mount it in `src/scenes/HudScene.ts` (`x = 16, y = 66`, listening to `companion:speak` and cleaning up on shutdown).
3. Add Playwright E2E coverage in `tests/e2e/smoke.spec.ts` verifying:
   - Offline boot and gameplay in `1-1`–`1-4` with companion reactions and zero console/page errors.
   - Mode switch from `iShowSpeed` → `David Goggins` during Hypnotist encounter/hypnosis and return to `iShowSpeed` after defeat.
   - Non-blocking behavior during pause, restart (`R`), and level completion.
4. Run full `npm run check` (`validate`, `typecheck`, `test`, `build`) and `npm run test:e2e`.

---

## 15. Testing Requirements

- **Unit Tests (Vitest):**
  - Mode transition rules (`iShowSpeed` ↔ `David Goggins`) and anti-flap hysteresis timers.
  - Event priority & cooldown gating (critical events override low-priority cooldowns).
  - Stale response discarding across `requestSeq` and `sceneEpoch` changes.
  - Response sanitization (quote stripping, length caps, meta-refusal rejection).
  - Offline fallback coverage when `ask` returns `null`, times out, or throws, plus repetition prevention across consecutive events.
- **Integration / E2E Tests (Playwright):**
  - Full offline verification (no `.env.local` / gateway off) across all 4 levels.
  - Verification that companion widget never overlaps touch controls or blocks input/physics/pause/restart.
  - Verification that `npm run check` passes with Decodify identity preserved and zero exposed secrets.
