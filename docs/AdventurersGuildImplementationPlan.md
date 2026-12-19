# Adventurers' Guild — Detailed Implementation Plan

> **Source Guide:** `docs/Adventurers Guild.md`  
> **Target Codebase:** `witch_adventure` (Vanilla ES Modules + Vite 8 + Node/SQLite API in `server/`)  
> **Audience:** Implementing coding agents (Helium, Cursor Grok 4.7, Composer, etc.)  
> **Goal:** Replace the temporary post-witch epilogue/text ledger hub with the full narrative transition into Bosmere and a panoramic, diegetic **Adventurers' Guild Hall (Interior)** and **Bosmere Town Street (Exterior)** that serve as the permanent game hub, economy, equipment, cognitive stats, and F → S rank progression engine—working seamlessly on both **desktop (keyboard/mouse)** and **mobile (`html.input-touch`)**.

---

## 0. Architectural Guardrails & Codebase Conventions

Before editing any file, respect these existing project patterns:

1. **Zero external frontend frameworks.** Keep the client in vanilla ES modules (`js/`), plain CSS (`css/` linked from `index.html`), and inline SVG/DOM helpers (`el()` and `createLifecycle()` from `js/scene-kit.js`).
2. **Scene contract stays intact.** Every scene module in `js/scenes/<id>.js` exports `mount(root, ctx)`, `unmount()`, and optional `kind` (`'story' | 'challenge' | 'hub'`) and `hud` (`boolean`). All listeners, timers, and animation frames MUST go through `createLifecycle()` (`lc.on`, `lc.timeout`, `lc.interval`, `lc.frame`) so `unmount()` cleans up completely with zero leaks.
3. **Desktop vs. Touch separation.**
   - `js/input-mode.js` sets `html.input-touch` once before boot.
   - Desktop layout lives in `css/scenes.css`, `css/challenges.css`, and the new `css/guild.css`.
   - Mobile overrides live under `html.input-touch` (in `css/touch.css` or scoped sections of `css/guild.css`), respecting `--touch-safe-*`, `--vvh`, and 44px minimum touch targets.
   - All `pointerdown` handlers must check `event.isPrimary` and never conflict with touch scrolling (use `click` inside scrollable lists/panels).
4. **Database & API compatibility.**
   - SQLite lives in `server/src/db.js` (`better-sqlite3`, WAL mode, foreign keys ON).
   - Every schema change MUST be an idempotent migration (`CREATE TABLE IF NOT EXISTS` + safe `ALTER TABLE ... ADD COLUMN` checks against `PRAGMA table_info(...)`) so existing `data/witch.sqlite` accounts are never wiped or broken.
   - Keep existing auth (`witch_session` HttpOnly cookie, Argon2id passcodes) and email recovery links (`?recover=verify`, `?recover=reset`, `?forgot=1`) working without regression.
5. **Visual restraint.** Match `css/theme.css` typography (`IM Fell English` for prose/UI, `Cormorant Garamond` for lining numerals) and dark atmospheric aesthetic. Keep all guild animations pure CSS / lightweight SVG transforms (no Three.js, Pixi, or heavy canvas engines) and honor `@media (prefers-reduced-motion: reduce)`.

---

## 1. End-to-End Player Flow Overview

### New Scene Flow (`SCENE_ORDER` in `js/game.js`)

```text
landing
  └─> cliff -> fall -> gather -> apparitions -> maze -> altar -> regain -> strike
        │
        ├─ (First clear, anonymous OR normal clear before guild intro done)
        │    └─> guild-arrival (Part 1 narrative: Out of the Cave -> To Bosmere -> Guild Hall -> Upper Floor)
        │          └─> guild (Interior panoramic hub; onboarding mode:
        │                      1. Maren prompts Registration modal -> creates account & updates HUD name
        │                      2. Maren points to Identify Orb -> player clicks glowing orb -> Stat Screen opens
        │                      3. Maren introduces Quest Board, Tables, Front Door -> free hub play)
        │
        └─ (Repeat quest clear OR Rank-Up Exam clear, already registered)
             └─> quest-result (short reward / rank-up summary screen) -> guild (Interior)
```

### Returning Player & Navigation Entry Points
- **`landing` → "I am already an adventurer"**: Opens the login modal (or routes to `ledger` in login mode) and, upon login, enters `guild` directly (skipping `guild-arrival` if `guildIntroDone` is true).
- **Page refresh while authenticated**: `boot()` in `js/game.js` loads the session from `/api/me`. If no active mid-quest `sessionStorage` snapshot exists (or if the saved scene is `landing`/`epilogue`/`ledger`), route directly into `guild` (unless a `?recover=` / `?forgot=1` URL intent is active).
- **HUD Identity Menu (`js/hud.js`)**:
  - `"Return to the guild"` → calls `go('guild')` (shows confirmation or cleanly exits an in-progress run back to the Guild Hall).
  - `"Abandon"` → logs out and returns to `landing`.
  - `"Identify"` (if somehow anonymous) → opens `guild` with registration modal (or `ledger`).

---

## 2. Shared Game Catalog & Data Model Design

Create a shared catalog file (e.g., `shared/catalog.js` or `server/src/catalog.js` mirrored/imported by Vite since `vite.config.js` is in project root and Node ESM can import `../../shared/catalog.js` directly!). Putting pure static data in **`shared/catalog.js`** avoids duplicating item stats, prices, rank thresholds, and quest definitions between client and server.

### 2.1 Ranks & Progression Thresholds (`RANKS` in `shared/catalog.js`)

| Rank | Label | Cumulative Guild Points to Unlock Exam | Exam Difficulty / Rules | Unlocks |
| :--- | :--- | ---: | :--- | :--- |
| `F` | Initiate | 0 (starting rank) | — | Normal quests, Tier 1 shops |
| `E` | Copper | 100 | Unassisted E-Rank Exam (3-stage gauntlet: Cliff + Gather + Strike at tuned E-rank speed) | Rank E contracts, Tier 2 gear |
| `D` | Iron | 280 | Unassisted D-Rank Exam (4-stage gauntlet) | Rank D contracts, Tier 3 gear |
| `C` | Silver | 550 | Unassisted C-Rank Exam (5-stage gauntlet) | Rank C contracts, Tier 4 gear |
| `B` | Gold | 950 | Unassisted B-Rank Exam (6-stage gauntlet) | Rank B contracts, Tier 5 gear |
| `A` | Obsidian | 1,500 | Unassisted A-Rank Exam (Full 7-stage hard-paced gauntlet) | Rank A contracts, Master gear |
| `S` | Mythic | 2,300 | Unassisted S-Rank Exam (Full 7-stage nightmare-paced gauntlet) | S-Rank title & mythic contracts |

> **Strict No-Mitigation Rule (Rank-Up Exams):** Whenever a run is launched with `mode: 'rank-exam'`, the modifier pipeline MUST completely disable weapon cycle reductions, armor fractional-heart mitigation, enchantment bonuses, and potion consumption.

### 2.2 Cognitive Metrics Mapping (`COGNITIVE_METRICS`)

Derived from real gameplay telemetry collected during any run (starting with *Save the Princess*):

| Stat Name | Key | Source Stages | Calculation Formula (0–100 scale) |
| :--- | :--- | :--- | :--- |
| **Reaction Speed** | `reaction` | `cliff`, `strike` | Blend of mean reaction ratio `1 - (avgMs / windowMs)` across hits & hit accuracy (`0–100`). Also stores raw `bestReactionMs` and `bestStrikeMs`. |
| **Timing** | `timing` | `fall` | Blend of branch catch accuracy, average closeness to `0`, and landing speed margin below `safeSpeed` (`0–100`). Stores `bestFallSpeed`. |
| **Visual Scanning** | `scanning` | `gather` | Items found per second vs. target pace, penalized lightly by mis-clicks, plus completion bonus (`0–100`). |
| **Memory** | `memory` | `apparitions`, `regain` | Combined round clear rate and pick precision (`correctPicks / totalPicks`) across both memory scenes (`0–100`). |
| **Processing Speed** | `processing` | `maze` | Words counted per second vs. target pace, penalized by wrong-length errors (`0–100`). |

- Store both **latest run metrics** and **career ratings** (exponentially smoothed or weighted improvement toward better runs so stats visibly grow as the player improves).
- If a player signs up or opens the orb with missing metrics (e.g., dev jump `?scene=guild` or legacy DB account), fall back to baseline scores (`45–55`) labeled `"Uncalibrated"` until their next completed run.

### 2.3 Quest Catalog (`QUESTS` in `shared/catalog.js`)

Every quest defines `id`, `title`, `type` (`'story' | 'contract'`), `minRank`, `blurb`, `scenes` (array of scene IDs to run), and per-difficulty (`normal`, `hard`, `nightmare`) rewards (`xp`, `gold`, `guildPoints`, `materialDrops`).

Initial quests to ship:
1. **`witch` — *Save the Princess*** (`type: 'story'`, `minRank: 'F'`):
   - Scenes: `['cliff', 'fall', 'gather', 'apparitions', 'maze', 'altar', 'regain', 'strike']`
   - Normal already marked cleared upon registration! Hard unlocked immediately; Nightmare unlocks after clearing Hard.
   - Drops: `witch_ash`, `spirit_shard`.
2. **`escort_lithenia` — *The Road to Lithenia*** (`type: 'story'`, `minRank: 'E'`):
   - Main narrative follow-up escort contract referenced in `docs/Adventurers Guild.md` (Part 2).
   - Can initially run a curated 4-challenge escort gauntlet (using existing challenge engines with escort copy/framing) OR display as the Rank-E narrative objective unlocked once the player reaches E-Rank, with a clear `"Requires Rank E"` seal until promoted.
3. **`bosmere_woods` — *Miasma at the Timberline*** (`type: 'contract'`, `minRank: 'F'`):
   - Repeatable short dungeon contract (`['cliff', 'gather', 'maze']`) so F-Rank players have an immediate, fast loop to farm gold, materials, and Guild Points toward their E-Rank exam without replaying all 8 witch stages every time!
   - Drops: `cave_moss`, `iron_scrap`.
4. **`whispering_barrows` — *The Whispering Barrows*** (`type: 'contract'`, `minRank: 'F'`):
   - Repeatable memory/reflex contract (`['apparitions', 'regain', 'strike']`) with Normal / Hard / Nightmare tiers.
   - Drops: `spirit_shard`, `grave_dust`.

> **Sequential Difficulty Unlock Rule:** For every quest, `normal` is unlocked once `player.rank >= quest.minRank`; `hard` unlocks ONLY after `normal` is recorded in `progress`; `nightmare` unlocks ONLY after `hard` is recorded in `progress`. Enforced on BOTH server (`POST /api/runs/complete` & `GET /api/guild/state`) and client UI.

### 2.4 Items, Gear, Enchantments, & Potions (`ITEMS` in `shared/catalog.js`)

Define a unified item registry with `id`, `name`, `category` (`'weapon' | 'armor' | 'enchantment' | 'potion' | 'material' | 'relic'`), `shop` (`'blacksmith' | 'enchantments' | 'potions' | null`), `minRank`, `buyPrice`, `sellPrice`, `description`, `effect` (structured modifier object):

- **Relics (Starter loot from Witch — cannot be sold):**
  - `crimson_ring`: *Witch's Crimson Ring* — "Taken from the witch's pale hand. Warm to the touch, as if it remembers the altar." (Future quest hook / equippable flavor or tiny +5% gold bonus if desired; keep `sellPrice: 0`.)
  - `black_orb`: *Cloth-Wrapped Black Orb* — "Wrapped tightly in a strip of the witch's robe. Even through the cloth, a faint heat pulses against your palm." (`sellPrice: 0`.)
- **Materials (Sellable at shops for gold):**
  - `cave_moss` (*Cave Moss*, sells for 12g)
  - `iron_scrap` (*Tarnished Iron Scrap*, sells for 18g)
  - `witch_ash` (*Cursed Ash*, sells for 28g)
  - `grave_dust` (*Wisp Dust*, sells for 35g)
  - `spirit_shard` (*Pale Spirit Shard*, sells for 50g)
- **Weapons — Blacksmith (Reduce mini-game cycle counts):**
  - `iron_shortsword` (*Iron Shortsword*, Rank F, 80g): `{ cycleReduction: 1 }` (removes 1 shot on Cliff, 1 branch on Fall, 2 targets on Gather, 1 word on Maze; clamps safely to minimums).
  - `steel_longsword` (*Bosmere Steel Longsword*, Rank E, 220g): `{ cycleReduction: 2 }`.
  - `silvered_blade` (*Silvered Greatsword*, Rank D, 480g): `{ cycleReduction: 3 }`.
  - `obsidian_edge` (*Obsidian Cleaver*, Rank B, 1100g): `{ cycleReduction: 4 }`.
- **Armor — Blacksmith (Fractional heart damage mitigation):**
  - `padded_jerkin` (*Boiled Leather Jerkin*, Rank F, 90g): `{ damageScale: 0.75 }` (a failed action costs `0.75` hearts instead of `1.0`).
  - `chain_hauberk` (*Riveted Chain Hauberk*, Rank E, 250g): `{ damageScale: 0.5 }` (half-heart damage).
  - `plate_cuirass` (*Tempered Plate Cuirass*, Rank C, 600g): `{ damageScale: 0.35 }`.
- **Enchantments — Enchantment Workshop (Passive modifiers):**
  - `charm_quicksilver` (*Quicksilver Sigil*, Rank F, 110g): `{ reactionBonusMs: 45 }` (+45ms on Cliff & Strike windows).
  - `charm_clarity` (*Lantern of Clarity*, Rank F, 120g): `{ memoryTimeScale: 1.2 }` (+20% memorize time on Apparitions & Regain).
  - `charm_swiftstep` (*Wayfarer's Rune*, Rank E, 260g): `{ countdownBonusSec: 6 }` (+6s on Gather & Maze timers).
  - `charm_ward` (*Bloodstone Ward*, Rank D, 450g): `{ bonusHearts: 1 }` (+1 max heart in non-exam quests).
- **Potions — Apothecary (Single-use consumables, stackable, disabled in Rank Exams):**
  - `potion_mending` (*Mending Draught*, Rank F, 35g): restores `1.0` heart mid-challenge.
  - `potion_focus` (*Draught of Focus*, Rank F, 45g): adds `+10s` to active Gather/Maze timer or `+60ms` reaction grace for current stage.
  - `potion_aegis` (*Aegis Tonic*, Rank E, 75g): absorbs the next heart loss in the current stage (`shieldCharges += 1`).

---

## 3. Phased Implementation Plan

Implement in order from **Phase 1 to Phase 8**. Each phase ends in a clean, runnable, buildable state (`npm run build` passes and server starts without error).

---

### Phase 1: Shared Catalog, Database Migrations & Guild Server API

**Files to create / modify:**
- **Create** `shared/catalog.js`
- **Modify** `server/src/db.js`
- **Modify** `server/src/routes.js`
- **Modify** `server/src/adventures.js` (re-export or wrap `QUESTS` from `shared/catalog.js`)
- **Modify** `js/api.js`

#### Tasks
1. **Create `shared/catalog.js`**:
   - Export `RANKS`, `RANK_ORDER` (`['F', 'E', 'D', 'C', 'B', 'A', 'S']`), `nextRankOf(rank)`, `rankIndex(rank)`, `ITEMS`, `ITEM_BY_ID`, `QUESTS`, `QUEST_BY_ID`, `DIFFICULTY_ORDER` (`['normal', 'hard', 'nightmare']`), and `RANK_EXAMS` (stage lists & timing configs per exam).
   - Export pure helper `isDifficultyUnlocked(questId, difficulty, clearedSet, playerRank)` so server and client enforce identical lock rules.
2. **Update `server/src/db.js`**:
   - Add safe column migration helper `ensureColumn(table, column, definition)` checking `PRAGMA table_info(<table>)`:
     - On `adventurers`: add `gold INTEGER NOT NULL DEFAULT 0`, `guild_points INTEGER NOT NULL DEFAULT 0`, `rank TEXT NOT NULL DEFAULT 'F'`, `guild_intro_done INTEGER NOT NULL DEFAULT 0`, `equipped_weapon TEXT`, `equipped_armor TEXT`, `equipped_enchantment TEXT`.
   - Create new tables with `CREATE TABLE IF NOT EXISTS`:
     - `adventurer_stats`:
       ```sql
       CREATE TABLE IF NOT EXISTS adventurer_stats (
         adventurer_id INTEGER PRIMARY KEY REFERENCES adventurers(id) ON DELETE CASCADE,
         reaction_score INTEGER NOT NULL DEFAULT 50,
         timing_score INTEGER NOT NULL DEFAULT 50,
         scanning_score INTEGER NOT NULL DEFAULT 50,
         memory_score INTEGER NOT NULL DEFAULT 50,
         processing_score INTEGER NOT NULL DEFAULT 50,
         best_reaction_ms INTEGER,
         best_strike_ms INTEGER,
         best_fall_speed INTEGER,
         calibrated INTEGER NOT NULL DEFAULT 0,
         updated_at TEXT NOT NULL DEFAULT (datetime('now'))
       );
       ```
     - `inventory`:
       ```sql
       CREATE TABLE IF NOT EXISTS inventory (
         adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
         item_id TEXT NOT NULL,
         quantity INTEGER NOT NULL DEFAULT 1,
         acquired_at TEXT NOT NULL DEFAULT (datetime('now')),
         PRIMARY KEY (adventurer_id, item_id)
       );
       ```
     - `rank_exams`:
       ```sql
       CREATE TABLE IF NOT EXISTS rank_exams (
         adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
         target_rank TEXT NOT NULL,
         cleared_at TEXT NOT NULL DEFAULT (datetime('now')),
         PRIMARY KEY (adventurer_id, target_rank)
       );
       ```
   - Update `publicAdventurer(row)` to include `gold`, `guildPoints`, `rank`, `guildIntroDone`, `equipped: { weapon, armor, enchantment }` while preserving all existing fields (`name`, `xp`, `normalCleared`, `hardCleared`, `recoveryEmail`, `recoveryEmailVerified`).
   - Add helper `buildGuildState(adventurerId)` returning `{ adventurer, stats, inventory, progress, nextRank, examUnlocked, quests }`.
3. **Expand `server/src/routes.js`**:
   - Update `POST /api/adventurers`:
     - Accept optional `metrics` object from the initial Save the Princess run.
     - Inside a `db.transaction(...)`: create adventurer (seeding initial `gold: 40`, `guild_points: 25`, `rank: 'F'`, `guild_intro_done: 0`), insert `progress` (`witch`, `normal`), seed `inventory` with starter loot (`crimson_ring` qty 1, `black_orb` qty 1, `witch_ash` qty 1), and insert `adventurer_stats` from `metrics` (or defaults).
   - Add `GET /api/guild/state`: returns `buildGuildState(adventurer.id)`.
   - Add `POST /api/guild/intro-complete`: sets `guild_intro_done = 1` and returns updated `publicAdventurer`.
   - Add `POST /api/runs/complete`:
     - Body: `{ questId, difficulty, xp, metrics, isRankExam, targetRank }`.
     - Validates `questId` exists, player meets `minRank`, and `difficulty` is sequentially unlocked (or if `isRankExam`, validates `guild_points >= nextRank.pointsRequired` and `targetRank === nextRank.id`).
     - Inside a SQLite transaction:
       - Awards XP, gold, guild points, and deterministic/rolled material drops (skip material drops on rank exams or award a rank-up stipend).
       - Upserts `progress (adventurer_id, adventure_id, difficulty)` and sets `hard_cleared_at` if `questId === 'witch' && difficulty === 'hard'`.
       - If `isRankExam`, inserts into `rank_exams` and promotes `adventurers.rank = targetRank`.
       - Merges incoming `metrics` into `adventurer_stats` (improving career scores & personal bests).
     - Returns `{ rewards: { xp, gold, guildPoints, drops, promotedTo }, guild: buildGuildState(adventurer.id) }`.
   - Keep `POST /api/runs/hard-clear` working for backwards compatibility.
   - Update `POST /api/recovery/email` so any registered adventurer can set a recovery email (remove the old `hard_cleared_at` gate, or keep accessible from the Guild Registrar/Settings tab).
   - Add `POST /api/inventory/equip`: `{ slot: 'weapon'|'armor'|'enchantment', itemId: string|null }`. Verifies ownership in `inventory` and matching `category === slot`.
   - Add `POST /api/shop/buy`: `{ itemId, quantity = 1 }`. Verifies item is sold in a shop, `rankIndex(adventurer.rank) >= rankIndex(item.minRank)`, unique gear isn't already owned, and `adventurer.gold >= totalCost`. Deducts gold and upserts `inventory` atomically.
   - Add `POST /api/shop/sell`: `{ itemId, quantity = 1 }`. Verifies ownership, `item.sellPrice > 0`, not currently equipped, decrements/deletes `inventory` row, adds gold atomically.
   - Add `POST /api/potions/consume`: `{ itemId }`. Verifies `category === 'potion'` and `quantity >= 1`, decrements quantity atomically, returns updated `inventory`.
4. **Update `js/api.js`**:
   - Add client functions: `getGuildState()`, `completeGuildIntro()`, `completeRun(payload)`, `equipItem(slot, itemId)`, `buyItem(itemId, quantity)`, `sellItem(itemId, quantity)`, `consumePotion(itemId)`.
   - Update `signup({ name, passcode, xp, metrics })` to forward `metrics`.

#### Phase 1 Verification
- Start `npm run dev:server`, verify SQLite upgrades existing `data/witch.sqlite` with zero errors.
- Smoke-test `POST /api/adventurers`, `GET /api/guild/state`, `POST /api/shop/buy`, `POST /api/inventory/equip`, `POST /api/shop/sell`, and sequential difficulty rejection on `POST /api/runs/complete` (attempting `nightmare` before `hard` must return `403`).

---

### Phase 2: Cognitive Telemetry, Nightmare Difficulty, Gear Modifiers & Fractional Hearts

**Files to create / modify:**
- **Create** `js/metrics.js`
- **Create** `js/modifiers.js`
- **Modify** `js/difficulty.js`
- **Modify** `js/game.js`
- **Modify** `js/hud.js`
- **Modify** `css/scenes.css` & `css/touch.css`
- **Modify** `js/scenes/cliff.js`, `fall.js`, `gather.js`, `apparitions.js`, `maze.js`, `regain.js`, `strike.js`

#### Tasks
1. **Create `js/metrics.js`**:
   - Stores per-run raw telemetry in memory (and serializes cleanly into `sessionStorage['witch.run'].metrics`):
     - `cliff`: `{ attempts, dodged, reactionSamplesMs: [], windowSamplesMs: [] }`
     - `fall`: `{ branches, caught, errorSamples: [], landingSpeed }`
     - `gather`: `{ targetCount, found, wrongClicks, elapsedMs, limitMs }`
     - `apparitions`: `{ rounds, cleared, correctPicks, wrongPicks }`
     - `maze`: `{ targetWords, solved, wrongClicks, elapsedMs, limitMs }`
     - `regain`: `{ rounds, cleared, correctPicks, wrongPicks }`
     - `strike`: `{ attempts, hits, reactionSamplesMs: [], windowSamplesMs: [] }`
   - Export `computeCognitiveSummary(raw)` returning `{ reaction, timing, scanning, memory, processing, bestReactionMs, bestStrikeMs, bestFallSpeed }` (clamped integers `10..100`).
2. **Add `nightmare` tier to `js/difficulty.js`**:
   - Add `NIGHTMARE_KEYBOARD` and `nightmare: { keyboard: NIGHTMARE_KEYBOARD, touch: { ... } }` with tighter windows, `hearts: 1`, faster countdowns, and higher cycle counts (plus fair touch latency compensation matching the `normal`/`hard` pattern).
3. **Create `js/modifiers.js`**:
   - Export `resolveRunConfig(baseConfig, loadout, { isRankExam = false } = {})`:
     - If `isRankExam` is `true`, return a deep clone of `baseConfig` with `{ damageScale: 1, isRankExam: true }` — **zero gear/enchantment effects allowed**.
     - Otherwise apply:
       - `weapon.effect.cycleReduction`:
         - `cliff.windows`: drop up to `min(n, windows.length - 3)` trailing/middle entries (always keep at least 3 shots).
         - `fall.branches`: reduce by `min(n, 2)` and lower `startSpeed` proportionally so the reduced branch count remains fair.
         - `gather.count`: reduce by `n * 2` (min 6).
         - `maze.words`: reduce by `n * 2` (min 6).
       - `armor.effect.damageScale`: attached to resolved config (`0.35`–`1.0`).
       - `enchantment.effect`:
         - `reactionBonusMs`: added to each entry of `cliff.windows` and `strike.windows`.
         - `memoryTimeScale`: multiplies `apparitions.showMsPerWord` and `regain.showMsPerWord`.
         - `countdownBonusSec`: added to `gather.seconds` and `maze.seconds`.
         - `bonusHearts`: added to `hearts`.
4. **Wire run state, quests, rank exams, & potions into `js/game.js`**:
   - Extend `state`:
     - `questId: 'witch'`, `questScenes: [...]`, `isRankExam: false`, `targetRank: null`, `shieldCharges: 0`, `guild: null` (cached `buildGuildState` payload), `runMetrics: createEmptyMetrics()`.
   - Update `config()` to call `resolveRunConfig(resolveDifficulty(state.difficultyName, state.inputMode), state.guild?.adventurer?.equipped, { isRankExam: state.isRankExam })`.
   - Update `damage(amount, options)`:
     - If `state.shieldCharges > 0` and `!state.isRankExam`: consume 1 shield charge, flash a subtle ward cue, and return current `state.health` (0 damage taken).
     - Multiply `amount` by `config().damageScale ?? 1` (rounded to 2 decimals; clamped `>= 0`).
     - Trigger death when `state.health <= 0.001`.
   - Expose on `ctx`: `recordMetric(stage, data)`, `isRankExam`, `questId`, `usePotion(itemId)` (no-op if `isRankExam`).
   - Add `startQuest({ questId, difficultyName, isRankExam = false, targetRank = null })`: initializes `state.questScenes`, resets `runMetrics`, `shieldCharges`, `health`, `runXp`, and transitions to the first scene in `questScenes`.
   - Add `nextScene` awareness for dynamic `state.questScenes`: when the final challenge of a quest finishes:
     - If `!state.guild?.adventurer` (anonymous first run of `witch`): go to `'guild-arrival'`.
     - If authenticated and `!state.guild.adventurer.guildIntroDone` and `questId === 'witch'`: go to `'guild-arrival'`.
     - Otherwise: call `completeRun(...)` and go to `'quest-result'` (which displays earned Gold, XP, Guild Points, Material Drops, and Rank-Up Exam unlock notice, then returns to `'guild'`).
5. **Fractional Hearts & Active Potion Belt in `js/hud.js`**:
   - Update `makeHeart()` to render each heart SVG with two `<path>` layers (empty outline + filled heart masked by an SVG `<clipPath>` whose `<rect width="...%">` reflects `clamp01(health - i)`). Full = 100%, 0.75 = 75%, 0.5 = 50%, 0.25 = 25%, empty = 0%.
   - Add an optional compact **Rank Exam Seal** badge (`"Rank Exam — Unassisted"`) and compact **Potion Quick-Use Pill** (hidden when `isRankExam` or during hub/story scenes or when player holds 0 potions) that heals or activates Aegis/Focus cleanly on click/tap.
6. **Instrument the 7 challenge scenes** (`cliff.js`, `fall.js`, `gather.js`, `apparitions.js`, `maze.js`, `regain.js`, `strike.js`):
   - Add 3–5 non-invasive `ctx.recordMetric(...)` calls inside each scene's settle/choice handlers (do NOT alter gameplay timing or controls).

#### Phase 2 Verification
- Play through *Save the Princess* (or skip through with dev buttons while completing 1–2 stages) and verify `window.__game.getState().runMetrics` populates accurately.
- Verify fractional heart rendering in `hud.js` (e.g., setting `damage(0.5)` renders a clean half-filled heart).
- Verify `resolveRunConfig(..., { isRankExam: true })` strips all weapon/armor/enchantment bonuses.

---

### Phase 3: Part 1 Narrative Transition (`guild-arrival.js`) & Quest Result Scene (`quest-result.js`)

**Files to create / modify:**
- **Create** `js/scenes/guild-arrival.js`
- **Create** `js/scenes/quest-result.js`
- **Modify** `js/copy.js` (add exact Part 1 dialogue script from `docs/Adventurers Guild.md` — cleaned of stray markdown escapes like `\!`, polished grammar/punctuation while preserving every beat and character voice!)
- **Modify** `js/game.js` (`SCENE_ORDER` includes `'guild-arrival'`, `'guild'`, `'quest-result'`; keep `'epilogue'` and `'ledger'` registered as fallback/recovery routes)

#### Tasks
1. **Add Part 1 copy to `js/copy.js`** (`export const guildArrival = { pages: [...] }`):
   - Break Part 1 of `docs/Adventurers Guild.md` into lean, readable 3–4 paragraph pages using the existing `readPages(root, lc, pages, ...)` helper (so desktop Enter/click and mobile vertical centering + scrolling work automatically!):
     - **Page 1 — *Out of the Cave***: Princess whispers thanks and collapses; player loots the witch (**Crimson Ring** + cloth-wrapped **Scorched Black Orb** that burns the bare hand).
     - **Page 2 — *To Bosmere***: Carrying her out of the cave through the woods; hailing the farmer's hay wagon along the dirt road.
     - **Page 3 — *The Adventurers' Guild Hall***: Arriving in Bosmere; switching to a princess carry; stepping through the heavy oak doors; Maren snapping her quill, checking the princess's pulse, shouting for Garret to fetch Brother Tomas, gesturing toward the stairs.
     - **Page 4 — *The Upper Floor***: Laying the princess in the sun-lit room; Brother Tomas arriving with his leather satchel; Maren touching your elbow: *"Come on back downstairs—you've got some explaining to do."*
   - Final CTA on Page 4: **`"Go downstairs"`** → transitions behind the smoke veil directly into `'guild'` with onboarding active!
2. **Create `js/scenes/guild-arrival.js`**:
   - `export const kind = 'story';`
   - Calls `readPages(root, lc, guildArrival.pages, { cta: (isLast) => (isLast ? 'Go downstairs' : 'Continue') })`, then calls `ctx.go('guild')`.
   - Subtle ambient touch: when looting the witch on Page 1, show a quiet italic ledger note (`Acquired: Witch's Crimson Ring, Cloth-Wrapped Black Orb`).
3. **Create `js/scenes/quest-result.js`**:
   - Displayed after completing any repeatable contract, hard/nightmare rerun, or Rank-Up Exam.
   - Shows: Quest Title & Difficulty (or `"Rank Up: E-Rank"` banner), Gold earned, XP & Guild Points earned, Material Drops list, updated cognitive metric highlights, and a single `"Return to the Guild Hall"` button (`Enter` or tap) → `ctx.go('guild')`.

#### Phase 3 Verification
- Finish `strike` (or jump via `?scene=guild-arrival`) on desktop and mobile (`?input=touch`), read through all 4 narrative beats, confirm text formatting, scroll safety, and transition into `guild`.

---

### Phase 4: Panoramic Viewport Engine, Parallax & Inline SVG Guild Hall Interior

**Files to create / modify:**
- **Create** `js/guild/panorama.js`
- **Create** `js/guild/svg-interior.js`
- **Create** `js/scenes/guild.js` (initial interior shell + camera + onboarding controller)
- **Create** `css/guild.css`
- **Modify** `index.html` (add `<link rel="stylesheet" href="/css/guild.css" />` BEFORE `touch.css`)

#### Tasks
1. **Build `js/guild/panorama.js`** — Reusable panoramic camera & parallax controller for both Interior and Exterior:
   - Container structure:
     ```html
     <div class="guild-viewport">
       <div class="guild-world">
         <!-- inline SVG (viewBox="0 0 2400 900") -->
         <!-- ambient overlay layer aligned to exact same 2400x900 coordinate space -->
       </div>
       <button class="guild-pan-btn guild-pan-left" aria-label="Look left">‹</button>
       <button class="guild-pan-btn guild-pan-right" aria-label="Look right">›</button>
     </div>
     ```
   - **Geometry calculation**:
     - World height = `viewportHeight`; world width = `Math.max(viewportWidth, Math.round(viewportHeight * (2400 / 900)))` (clamped so ultrawide monitors still have gentle pan or fill cleanly, and portrait phones get a smooth panoramic room ~180%–240% viewport width!).
     - `maxX = Math.max(0, worldWidth - viewportWidth)`.
     - Camera position `x` in `[0, maxX]`, initialized at center (`maxX * 0.5`) for Interior (facing Maren & the Identify Orb) or focused on the Guild Entrance for Exterior.
   - **Smooth input methods** (all wired via `lc.on`):
     - **Pointer drag / touch swipe**: `pointerdown` / `pointermove` / `pointerup` with `isPrimary` check, velocity-based smooth inertia after release, and a `DRAG_THRESHOLD = 8` px flag (`wasDragging()`) so interactive `<g>` click handlers ignore pointer releases after a pan drag!
     - **Desktop edge-zone gentle panning**: when pointer is within 7% of left/right viewport edge (desktop fine pointer only, paused whenever a modal panel is open!).
     - **Arrow buttons & keyboard**: subtle translucent `‹` / `›` buttons on left/right edges (auto-hidden when at scroll bounds or when a modal is open) + `ArrowLeft`/`ArrowRight`/`A`/`D` keys.
     - **Mouse wheel / trackpad**: vertical or horizontal wheel smoothly pans horizontally when no modal is open.
   - **Subtle Depth Parallax**:
     - On every animation frame where `x` changes, apply:
       - `world.style.transform = translate3d(${-x}px, 0, 0)`
       - Background `<g>` (`#layer-bg-wall` or `#layer-ext-sky-bg`): counter-shift `+deltaFromCenter * 0.18` (moves at ~0.82× speed).
       - Foreground `<g>` (`#layer-tables-bar` foreground props or `#layer-ext-street` foreground barrels): shift `-deltaFromCenter * 0.08` (moves at ~1.08× speed).
   - **Programmatic Camera Focus**:
     - Export `panToPercent(fraction, { instant = false })` and `panToElement(svgGroup)` so onboarding smoothly glides to Maren's desk (`0.5`), the Quest Board (`0.16`), Tables (`0.72`), or Front Door (`0.92`).
   - **Resize resilience**: Observe viewport resize (`window.resize` + `visualViewport.resize`) and recompute `worldWidth`/`maxX` while preserving normalized scroll ratio.

2. **Build `js/guild/svg-interior.js`** — Flat-layered rustic inline SVG (`id="guild-hall-interior"`, `viewBox="0 0 2400 900"`):
   - Palette: Aged oak (`#4a3222`, `#5e402b`), dark walnut beams (`#251811`, `#1b120d`), warm plaster (`#382d24`, `#4a3c30`), worn hearth brick (`#5a3126`), parchment cream (`#d9caa8`), warm amber lantern glow (`#f2b35b`), milky-blue Identify Orb (`#8cd3f5`).
   - **Exact required `<g>` layer IDs** (matching `docs/Adventurers Guild.md` Part 4 §3):
     - `id="layer-bg-wall"`: Timber-framed rear plaster wall, recessed arched alcove, stone/brick fireplace hearth with glowing embers (left-center), hanging woven Guild Crest banner above center counter, narrow leaded-glass windows with warm dusk light.
     - `id="layer-beams-lanterns"`: Heavy overhead dark walnut rafters, iron chains, and 4 suspended iron lanterns (export anchor coordinates `[x, y]` in 2400×900 space for CSS flicker overlays!).
     - `id="layer-quest-board"` (`class="guild-hotspot"`, `tabindex="0"`, `role="button"`, `aria-label="Quest Board"` — **x: 180..580**): Large timber-framed cork/wood bulletin board on the left wall pinned with angled parchment contracts, red wax seals, iron tacks, and a small hanging `"CONTRACTS"` wooden placard.
     - `id="layer-registrar-counter"` (**x: 880..1500**): Polished oak front desk with paneled front, stacked leather ledgers, quill & inkwell, wax stamp, and stylized flat-vector silhouette/portrait of **Maren** (chestnut hair pinned up, dark apron over cream blouse) behind the counter.
     - `id="layer-identify-orb"` (`class="guild-hotspot"`, `tabindex="0"`, `role="button"`, `aria-label="Identify Orb"` — **x: 1290..1390, y: 470..570**): Brass-footed velvet cradle on the counter holding a smooth crystal sphere (export exact center `[cx, cy, r]` so the CSS swirling blue energy cloud overlay aligns pixel-perfectly on top of it!).
     - `id="layer-tables-bar"` (`class="guild-hotspot"`, `tabindex="0"`, `role="button"`, `aria-label="Guild Hall Tables — Inventory and Equipment"` — **x: 1560..2020**): Rustic wooden tavern tables, benches, pewter tankards, candle stubs, and a warm wooden bar shelves backdrop with casks.
     - `id="layer-exit-door"` (`class="guild-hotspot"`, `tabindex="0"`, `role="button"`, `aria-label="Front Door — Step outside to Bosmere Street"` — **x: 2080..2320**): Heavy arched oak doorway with wrought-iron strap hinges, iron ring handle, brass hanging guild crest above the lintel, and warm crack of exterior light along the threshold.

3. **Ambient CSS Effects & Diegetic Hover Signifiers (`css/guild.css`)**:
   - **Identify Orb Energy Cloud**: A circular `overflow: hidden` `div.orb-fx` positioned via percentage `left/top/width/height` inside `.guild-fx-layer` (same 2400×900 aspect box as the SVG so it scales identically at every resolution!), containing:
     - Pulsing outer radial halo (`rgba(116, 198, 245, 0.45)`).
     - Two counter-rotating blurred `conic-gradient` / radial elliptical spans (`@keyframes orb-spin-cw`, `orb-spin-ccw`) in milky blue and soft cyan.
     - Specular glass rim highlight.
   - **Lantern & Hearth Flicker**: Soft radial amber gradient overlays (`div.lantern-glow`) anchored at each lantern and hearth position with irregular staggered `@keyframes lantern-flicker`.
   - **Dust Motes**: 14–18 lightweight `2px–4px` translucent warm-gold `span.guild-mote` nodes drifting slowly upward with staggered `--dur` and `--delay`.
   - **Diegetic Hover / Focus Signifiers**:
     - `.guild-hotspot`: `cursor: pointer; transition: filter 220ms var(--ease-smoke);`
     - On `:hover` (desktop `@media (hover: hover)`) or `:focus-visible`: `filter: drop-shadow(0 0 14px rgba(240, 215, 140, 0.55));` (cool blue glow for `#layer-identify-orb`).
     - Optional subtle diegetic tooltip / nameplate near the bottom edge on hover (or subtle pulsing amber/blue highlight ring on mobile touch so touch users can discover interactive objects without cluttering the room with ugly floating pills!).
     - During onboarding, add `.is-guided` class to `#layer-identify-orb` (pulsing beacon glow) while keeping other hotspots gently dimmed until registration & orb calibration finish.

#### Phase 4 Verification
- Visit `/?scene=guild` on wide desktop (1440×900), narrow desktop (900×700), and mobile portrait (`?input=touch`, 390×844).
- Verify SVG renders razor-sharp, all 7 interior `<g>` IDs exist in the DOM, horizontal panning + drag + parallax + arrow keys work smoothly, orb energy cloud stays locked to the crystal orb at every aspect ratio, and dragging does NOT trigger hotspot clicks.

---

### Phase 5: Inline SVG Bosmere Town Street Exterior & Seamless Area Transitions

**Files to create / modify:**
- **Create** `js/guild/svg-exterior.js`
- **Modify** `js/scenes/guild.js` (wire `'interior' <-> 'exterior'` transitions)
- **Modify** `css/guild.css` (exterior dusk sky, forge glow, street embers, violet arcane shimmer)

#### Tasks
1. **Build `js/guild/svg-exterior.js`** — Flat-layered rustic inline SVG (`id="bosmere-street-exterior"`, `viewBox="0 0 2400 900"`):
   - Palette: Warm dusk/dawn sky gradient (`#181524` → `#312633` → `#5c3b34` at horizon), rolling pine treeline, weathered cobblestone grays/browns (`#3a3531`, `#4d453f`), timber framing, muted slate/shingle roofs, wrought-iron hanging shop signs, flickering warm windows.
   - **Exact required `<g>` layer IDs** (matching `docs/Adventurers Guild.md` Part 4 §3):
     - `id="layer-ext-sky-bg"`: Gradient twilight sky, faint crescent moon/stars, distant rolling Bosmere hills & pine treeline, soft horizon mist.
     - `id="layer-ext-street"`: Curved cobblestone lane, timber fence posts, hanging wrought-iron street lanterns (export coordinates for flicker overlays), foreground wooden barrels & supply crates.
     - `id="layer-shop-guild-entrance"` (`class="guild-hotspot"`, `aria-label="Adventurers' Guild Hall — Go inside"` — **x: 130..640**): Front timber-and-stone facade of the Adventurers' Guild Hall with arched oak doorway, glowing leaded windows, and hanging brass guild crest sign. Clicking transitions back to `'interior'`.
     - `id="layer-shop-blacksmith"` (`class="guild-hotspot"`, `aria-label="Blacksmith — Weapons and Armor"` — **x: 700..1240**): Sturdy stone-and-timber smithy with pitched shingle roof, open wooden awning, smoking stone chimney (export chimney anchor for rising embers/smoke), hanging anvil-and-hammer wrought-iron sign, and warm glowing orange forge window.
     - `id="layer-shop-potions"` (`class="guild-hotspot"`, `aria-label="Apothecary — Potions and Draughts"` — **x: 1300..1790**): Cozy apothecary shopfront with curved bay window displaying glowing silhouette vials/flasks, mossy timber trim, hanging mortar-and-flask sign, and soft teal/emerald window glow.
     - `id="layer-shop-enchantments"` (`class="guild-hotspot"`, `aria-label="Enchantment Workshop — Passive Runes"` — **x: 1850..2310**): Narrow, slightly taller gabled storefront with carved wooden trim, hanging crescent-and-rune sign, and faint violet/indigo arcane window shimmer.
2. **Seamless Area Transition in `js/scenes/guild.js`**:
   - Clicking `layer-exit-door` (Interior) or `layer-shop-guild-entrance` (Exterior) triggers a brief warm/dark crossfade (using `smokeTransition` or a fast 350ms veil fade), swaps the SVG + FX layer, resets the panorama camera to face the doorway the player just stepped through, and adjusts ambient audio (subtle hearth crackle softens outdoors).

#### Phase 5 Verification
- Click `layer-exit-door` → verify smooth transition to `bosmere-street-exterior` with all 6 required `<g>` IDs present.
- Pan down Bosmere Street on desktop and mobile, confirm forge flicker, teal apothecary window, violet enchantment shimmer, and clicking `layer-shop-guild-entrance` returns cleanly to the Guild Hall Interior.

---

### Phase 6: Onboarding Flow, Registration Modal & Diegetic Hub Panels

**Files to create / modify:**
- **Create** `js/guild/dialogue-bar.js`
- **Create** `js/guild/modal-shell.js`
- **Create** `js/guild/panel-register.js`
- **Create** `js/guild/panel-orb.js`
- **Create** `js/guild/panel-quests.js`
- **Create** `js/guild/panel-inventory.js`
- **Create** `js/guild/panel-shop.js`
- **Modify** `js/scenes/guild.js` (wire every hotspot + onboarding sequence)
- **Modify** `css/guild.css` & `css/touch.css` (modal & panel layout for desktop + mobile)

#### Tasks
1. **Create `js/guild/modal-shell.js`** — Shared accessible overlay wrapper for all diegetic panels:
   - Dimmed backdrop (`rgba(10, 8, 7, 0.78)` with subtle blur), dark parchment/stone ledger frame (`var(--stone)`, thin antique brass/quiet border), top-right close button (`×`, 44px touch target), `Escape` key dismissal, backdrop click dismissal, and focus trapping/restoration.
   - Pauses panorama edge-panning & keyboard pan while open.
   - Mobile (`html.input-touch`): near-fullscreen sheet with safe-area padding, smooth internal vertical scrolling (`overflow-y: auto; overscroll-behavior: contain`), zero horizontal overflow.
2. **Create `js/guild/dialogue-bar.js`** — Lean bottom-anchored narrative dialogue strip for Maren's onboarding beats:
   - Displays speaker tag (`Maren — Guild Registrar`), 2–4 crisp lines of dialogue, and a subtle `Continue` link (or waits for a guided hotspot click like clicking the Identify Orb).
   - Positioned clear of `#hud` (bottom-left) on both desktop and mobile.
3. **Wire Maren's 3-Step First-Visit Onboarding in `js/scenes/guild.js`**:
   - Triggered when `!adventurer` (anonymous after finishing `guild-arrival`) OR `!adventurer.guildIntroDone`:
     1. **Step 1 (Registration)**: Camera centers on Maren's counter (`layer-registrar-counter`). Dialogue bar shows Maren's registration line (*"A witch's cave outside Bosmere… tell me—are you already registered with the Guild?"*), opening `panel-register.js` with **Adventurer Name**, **Passcode**, and **Register** (plus a toggle for returning login). On successful signup:
        - `finishAuth(...)` updates `#hud` immediately (`You` → Adventurer Name, shows hearts & XP).
        - Fetches `getGuildState()` so starter gold (40g), Guild Points (25), Crimson Ring, Black Orb, and Witch Ash are live.
     2. **Step 2 (Identify Orb)**: Maren stamps the ledger and tells the player to place their hand on the **Identify Orb**. Applies `.is-guided` pulsing blue halo to `#layer-identify-orb` (other hotspots gently locked). Clicking `#layer-identify-orb` opens `panel-orb.js` showing their real cognitive stats from the Witch's cave and starting **F-Rank**.
     3. **Step 3 (Orientation)**: Upon closing `panel-orb.js`, calls `completeGuildIntro()` and displays Maren's closing dialogue (*"The Quest Board is on the wall to your left… claim an open table… head out the front door… Good hunting, adventurer."*), optionally gently gesturing/highlighting the Quest Board, Tables, and Door, then releases full free-roam control!
4. **Create `js/guild/panel-register.js`**:
   - Modes: `'create'` (Register), `'login'` (Returning Adventurer), `'forgot'` (Passcode Recovery), and `'account'` (for signed-in players clicking Maren's counter/ledger later to add/verify their **Recovery Email**!).
   - Reuses the same validation rules (`^[A-Za-z]{3,24}$`, min 8 char passcode) and server error handling as `js/scenes/ledger.js`.
5. **Create `js/guild/panel-orb.js`** (Clicked via `#layer-identify-orb`):
   - **Header**: Adventurer Name, **Rank Crest (`F` through `S`)** with rank title, current Gold & XP.
   - **Guild Points Rank Bar**: Progress bar showing `guildPoints / nextRank.pointsRequired` toward the next rank (or `"Mythic Rank Attained"` at S-Rank).
   - **Rank-Up Exam Callout**:
     - Locked state: `"Earn X more Adventurer Points to unlock the E-Rank Trial."`
     - Unlocked state: Highlighted banner with **Strict No-Mitigation Oath** (`"All weapons, armor, enchantments, and potions are sealed during Rank Trials. Only your skill counts."`) and **`Begin [E]-Rank Trial`** button → calls `startQuest({ questId: 'rank_exam', difficultyName: ..., isRankExam: true, targetRank: nextRank.id })`.
   - **Cognitive Stat Profile (5 metrics)**:
     - Clean horizontal parchment meter bars (or lightweight inline SVG radar/pentagon chart + numeric values in `Cormorant Garamond`) for:
       - **Reaction Speed** (with personal best ms if recorded)
       - **Timing** (with best landing speed ft/s)
       - **Visual Scanning**
       - **Memory**
       - **Processing Speed**
   - **Footer**: Quick link to `"Manage Recovery Email"` (opens `panel-register.js` in `'account'` mode).
6. **Create `js/guild/panel-quests.js`** (Clicked via `#layer-quest-board`):
   - Displays all quests from `guild.quests` styled as pinned parchment notices:
     - Quest title, badge (`Story` vs. `Contract`), required Rank (dimmed & locked if `rank < minRank`).
     - Three difficulty tier buttons per quest: **Normal**, **Hard**, **Nightmare**:
       - Shows checkmark if cleared, padlock icon + tooltip (`"Clear Normal first"` / `"Clear Hard first"`) if locked.
       - Clicking an unlocked tier previews its rewards (Gold, Guild Points, XP, Material drops) and active loadout summary (Weapon / Armor / Enchantment / Potions equipped).
     - **`Embark`** CTA → calls `startQuest({ questId, difficultyName })`.
7. **Create `js/guild/panel-inventory.js`** (Clicked via `#layer-tables-bar`):
   - **Equipment Slots (Top)**: 3 interactive slots — **Weapon**, **Armor**, **Enchantment** — showing currently equipped item, active gameplay effect (e.g., `"-1 cycle per hazard"`, `"0.75× heart damage"`), and `Unequip` button.
   - **Pack Sections**:
     - **Gear & Enchantments**: owned weapons/armor/enchantments with `Equip` / `Equipped` toggle (calls `equipItem(...)` and updates local state immediately).
     - **Potions**: stackable consumables with quantity count and description.
     - **Materials**: stackable loot drops with total gold value hint (`"Sell to any merchant on Bosmere Street"`).
     - **Relics**: *Witch's Crimson Ring* & *Cloth-Wrapped Black Orb* with atmospheric inspection blurbs.
8. **Create `js/guild/panel-shop.js`** (Clicked via `#layer-shop-blacksmith`, `#layer-shop-potions`, `#layer-shop-enchantments`):
   - Header: Merchant title & flavor greeting (Blacksmith / Apothecary / Enchanter) + live **Gold Purse** counter.
   - Two tabs: **Buy** and **Sell Materials**:
     - **Buy**: Lists all catalog items for that shop (`shop === shopId`), showing effect summary, rank gate (`"Requires Rank E"` if locked), price in gold, owned quantity (or `"Owned"` for unique gear), and `Buy` button (calls `buyItem(...)`, updates gold & inventory live, with an immediate `Equip` shortcut for newly purchased gear!).
     - **Sell Materials**: Lists all sellable materials in player's inventory with unit price, `Sell 1` and `Sell All` buttons (calls `sellItem(...)`, updates gold purse live!).

#### Phase 6 Verification
- Test full first-time flow: clear `strike` → read `guild-arrival` → register in Guild Hall → HUD switches from `You` to chosen name → click pulsing Identify Orb → inspect real stats from run → close orb → explore Quest Board, Table (see Crimson Ring, Black Orb, Witch Ash), and step outside to Bosmere Street.
- Sell Witch Ash at Blacksmith, buy Iron Shortsword + Mending Draught, return inside to Table and equip Iron Shortsword, launch a Normal contract on Quest Board and confirm cycle reduction and potion button work!
- Confirm sequential difficulty lock: Hard is locked until Normal is cleared; Nightmare is locked until Hard is cleared.

---

### Phase 7: Guild Ambient Audio (Tavern Lute + Hearth Crackle) & Corner Mute Toggle

**Files to modify:**
- **Modify** `js/audio.js`
- **Modify** `js/scenes/guild.js`
- **Modify** `css/guild.css`

#### Tasks
1. **Synthesize procedural tavern lute loop & subtle hearth crackle in `js/audio.js`**:
   - Export `startGuildAmbience({ outdoor = false } = {})` returning `{ setOutdoor(bool), setMuted(bool), stop() }`:
     - **Lute loop**: Lightweight Web Audio plucked-string synth (filtered triangle/sawtooth with fast pluck envelope + gentle low-pass warmth through existing `makeRoom` reverb) playing a calm, looping medieval Dorian chord/arpeggio progression (no vocals, gentle low volume ~0.12).
     - **Hearth crackle**: Soft filtered pink/brown noise + occasional tiny high-passed pop impulses, active indoors and smoothly faded down when `setOutdoor(true)` (stepping onto Bosmere Street).
   - Respect persisted mute preference in `localStorage.getItem('witch.guildMute')`.
   - Cleanly fade out and stop all nodes on `guild` scene `unmount()`.
2. **Discrete Mute Toggle**:
   - Small subtle top-right icon button inside the `guild` scene (respecting `--touch-safe-top` and `--touch-safe-right`, 44px touch target on mobile, muted/unmuted inline SVG icon) so players can silence or restore the tavern audio anytime.

#### Phase 7 Verification
- Enter Guild Hall after completing a stage (audio already unlocked): confirm warm lute + hearth plays softly, softens slightly when stepping outside to Bosmere Street, toggles cleanly with the corner mute button, persists mute across refresh, and stops cleanly upon embarking on a quest.

---

### Phase 8: Mobile Polish, Edge Cases & End-to-End QA Checklist

**Files to audit & test:**
- `css/guild.css`, `css/touch.css`, `js/guild/*`, `js/scenes/guild.js`, `js/game.js`, `js/hud.js`

#### Verification Matrix (Run on Desktop 1440×900, Narrow Desktop 850×700, Mobile Portrait 390×844 `?input=touch`, and Mobile Landscape 844×390 `?input=touch`)

1. **Zero regressions on *Save the Princess* (Play-First Funnel)**:
   - Fresh incognito session starts on `landing` (`accept` puzzle), plays straight through all 7 challenges with zero account prompt before defeating the witch.
   - Desktop keyboard controls (`WASD`, `Space`, mouse click) and touch controls (flick stick, `Grab`, 4×5 Gather, 4×2 Maze, click-safe scrolling on Apparitions/Regain) remain 100% functional.
2. **Transition & Onboarding**:
   - Defeating the witch transitions to `guild-arrival` (4 beats) → `guild` Interior → Registration modal → HUD updates from `You` to Adventurer Name → Identify Orb guided glow → Stats modal displays real run metrics → Maren's closing beat → Free exploration.
   - Refreshing mid-onboarding or after onboarding resumes cleanly without trapping the player.
3. **Panoramic SVG & Parallax**:
   - All 7 interior `<g>` IDs (`layer-bg-wall`, `layer-beams-lanterns`, `layer-quest-board`, `layer-registrar-counter`, `layer-identify-orb`, `layer-tables-bar`, `layer-exit-door`) and all 6 exterior `<g>` IDs (`layer-ext-sky-bg`, `layer-ext-street`, `layer-shop-guild-entrance`, `layer-shop-blacksmith`, `layer-shop-potions`, `layer-shop-enchantments`) are present and interactive.
   - Touch swipe panning is smooth with inertia and never triggers an accidental modal open on drag release.
   - Identify Orb swirling energy cloud aligns accurately over `#layer-identify-orb` at every viewport aspect ratio.
4. **Economy, Equipment & Fractional Hearts**:
   - Buying gear deducts gold and persists across page reloads.
   - Selling materials credits gold and removes/decrements inventory rows.
   - Equipped Weapon measurably reduces cycle counts; equipped Armor produces visible fractional heart damage in `#hud`; equipped Enchantment applies its bonus; Potions consume on use.
5. **Sequential Difficulty & Rank-Up Exam Integrity**:
   - Normal → Hard → Nightmare unlock strictly in order per quest (enforced server-side and reflected in Quest Board UI).
   - Reaching 100 Guild Points unlocks the E-Rank Trial in the Identify Orb panel.
   - Starting a Rank-Up Trial displays the `"Rank Exam — Unassisted"` badge, hides/blocks potions, ignores equipped weapon/armor/enchantment modifiers, and promotes the player to `E` upon completion.
6. **Recovery & Auth Edge Cases**:
   - Returning adventurer login from `landing` lands directly in `guild`.
   - Recovery email setup (via Registrar counter / Identify Orb), `?recover=verify&token=...`, `?forgot=1`, and `?recover=reset&token=...` all continue to work end-to-end.
7. **Production Build**:
   - `npm run build` completes cleanly with zero warnings/errors.
   - `npm run server` runs cleanly against both a brand-new SQLite database and an existing pre-guild `data/witch.sqlite`.

---

## 4. File Inventory Summary (Quick Reference for Implementers)

| Action | Path | Purpose |
| :--- | :--- | :--- |
| **Create** | `shared/catalog.js` | Single source of truth for Ranks, Quests, Items (Relics, Materials, Weapons, Armor, Enchantments, Potions), Rank Exams, and sequential unlock helpers |
| **Create** | `js/metrics.js` | Collects per-stage cognitive telemetry during runs and computes 0–100 scores + personal bests |
| **Create** | `js/modifiers.js` | Applies equipped Weapon/Armor/Enchantment modifiers to run difficulty (completely bypassed during Rank-Up Exams) |
| **Create** | `js/scenes/guild-arrival.js` | Part 1 transition narrative beats (Out of the Cave → Bosmere → Guild Hall → Upper Floor) |
| **Create** | `js/scenes/quest-result.js` | Post-quest / post-exam summary screen showing gold, XP, Guild Points, drops, and rank promotions |
| **Create** | `js/scenes/guild.js` | Main panoramic diegetic hub scene managing Interior/Exterior areas, Maren's onboarding, hotspots, and ambience |
| **Create** | `js/guild/panorama.js` | Horizontal panoramic viewport camera, drag/swipe inertia, edge pan, arrow nav, and multi-plane SVG parallax |
| **Create** | `js/guild/svg-interior.js` | Inline panoramic SVG (`2400×900`) for `guild-hall-interior` with all 7 required `<g>` layer IDs |
| **Create** | `js/guild/svg-exterior.js` | Inline panoramic SVG (`2400×900`) for `bosmere-street-exterior` with all 6 required `<g>` layer IDs |
| **Create** | `js/guild/dialogue-bar.js` | Lean bottom dialogue overlay for Maren's registration & orientation beats |
| **Create** | `js/guild/modal-shell.js` | Accessible dark-parchment modal container for hub panels (desktop + mobile safe-area friendly) |
| **Create** | `js/guild/panel-register.js` | Registration, returning login, passcode recovery, and recovery email management modal |
| **Create** | `js/guild/panel-orb.js` | Identify Orb cognitive stat display, F → S rank progress bar, and unassisted Rank-Up Exam launcher |
| **Create** | `js/guild/panel-quests.js` | Quest Board modal with sequential Normal / Hard / Nightmare unlock enforcement |
| **Create** | `js/guild/panel-inventory.js` | Guild Hall Table modal for equipping Weapons/Armor/Enchantments and viewing Potions, Materials, and Relics |
| **Create** | `js/guild/panel-shop.js` | Blacksmith, Apothecary, and Enchantment Workshop buy/sell modal |
| **Create** | `css/guild.css` | Panoramic layout, ambient CSS effects (Orb energy cloud, lantern/forge flicker, dust motes), hover glow, and panel styles |
| **Modify** | `server/src/db.js`, `routes.js`, `adventures.js` | Idempotent SQLite migrations (`gold`, `guild_points`, `rank`, `adventurer_stats`, `inventory`, `rank_exams`) and Guild/Shop/Inventory/Run API routes |
| **Modify** | `js/api.js`, `js/game.js`, `js/difficulty.js`, `js/hud.js`, `js/audio.js`, `js/copy.js`, `index.html`, `css/touch.css` | Wire new APIs, Nightmare tier, dynamic quest router, fractional hearts, potion quick-use, tavern lute audio, Part 1 copy, and mobile polish |
| **Modify** | `js/scenes/{cliff,fall,gather,apparitions,maze,regain,strike}.js` | Add lightweight `ctx.recordMetric(...)` telemetry hooks |
