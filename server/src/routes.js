import {
  DIFFICULTY_ORDER,
  ITEM_BY_ID,
  QUEST_BY_ID,
  RANK_EXAMS,
  computePracticeGold,
  getMissingQuestRequirements,
  isDifficultyUnlocked,
  nextRankOf,
  rankIndex,
} from '../../shared/catalog.js';
import { ADVENTURE_CATALOG } from './adventures.js';
import { db } from './store.js';
import { buildGuildState, publicAdventurer } from './guild-state.js';
import { STAT_BY_KEY } from '../../shared/stat-catalog.js';
import { getStatHistory, getStatProfile, ingestAttempts } from './stats-engine.js';
import {
  COOKIE_NAME,
  DEAD_LINE,
  adventurerFromSession,
  clearSessionCookie,
  createSession,
  destroySession,
  hashPasscode,
  parseCookies,
  sessionCookie,
  validateName,
  validatePasscode,
  verifyPasscode,
} from './auth.js';
import { readJson, sendError, sendJson } from './http.js';
import { clientOrigin, sendMail } from './mail.js';
import {
  consumeRecoveryToken,
  createRecoveryToken,
  findRecoveryToken,
  validateEmail,
} from './recovery.js';

function cookieHeader(req) {
  const headers = req.headers;
  if (!headers) return undefined;
  if (typeof headers.get === 'function') return headers.get('cookie') ?? undefined;
  return headers.cookie;
}

function sessionToken(req) {
  return parseCookies(cookieHeader(req))[COOKIE_NAME] ?? null;
}

function withSession(req, adventurer, token, expiresAt) {
  return {
    status: 200,
    body: publicAdventurer(adventurer),
    headers: { 'Set-Cookie': sessionCookie(token, expiresAt, req) },
  };
}

function clampScore(value, fallback = 50) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(10, Math.min(100, Math.round(num)));
}

function optionalPositiveInt(value, max = 60_000) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.min(max, Math.round(num));
}

function sanitizeMetrics(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const hasAny =
    Number.isFinite(Number(raw.reaction)) ||
    Number.isFinite(Number(raw.timing)) ||
    Number.isFinite(Number(raw.scanning)) ||
    Number.isFinite(Number(raw.memory)) ||
    Number.isFinite(Number(raw.processing));
  if (!hasAny) return null;
  return {
    reaction: clampScore(raw.reaction, 50),
    timing: clampScore(raw.timing, 50),
    scanning: clampScore(raw.scanning, 50),
    memory: clampScore(raw.memory, 50),
    processing: clampScore(raw.processing, 50),
    bestReactionMs: optionalPositiveInt(raw.bestReactionMs, 10_000),
    bestStrikeMs: optionalPositiveInt(raw.bestStrikeMs, 10_000),
    bestFallSpeed: optionalPositiveInt(raw.bestFallSpeed, 500),
    calibrated: raw.calibrated === false ? 0 : 1,
  };
}

async function mergeStats(adventurerId, incoming) {
  const clean = sanitizeMetrics(incoming);
  if (!clean) return;

  const existing = await db
    .prepare(`SELECT * FROM adventurer_stats WHERE adventurer_id = ?`)
    .get(adventurerId);

  if (!existing) {
    await db
      .prepare(
        `INSERT INTO adventurer_stats (
           adventurer_id, reaction_score, timing_score, scanning_score, memory_score, processing_score,
           best_reaction_ms, best_strike_ms, best_fall_speed, calibrated, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
      )
      .run(
        adventurerId,
        clean.reaction,
        clean.timing,
        clean.scanning,
        clean.memory,
        clean.processing,
        clean.bestReactionMs,
        clean.bestStrikeMs,
        clean.bestFallSpeed,
        clean.calibrated,
      );
    return;
  }

  const blend = (oldVal, newVal) => {
    if (!existing.calibrated) return newVal;
    // Reward improvement more strongly than minor dips while keeping scores responsive.
    if (newVal >= oldVal) return clampScore(Math.round(oldVal * 0.4 + newVal * 0.6), oldVal);
    return clampScore(Math.round(oldVal * 0.8 + newVal * 0.2), oldVal);
  };

  const bestMin = (oldVal, newVal) => {
    if (newVal === null) return oldVal ?? null;
    if (oldVal === null || oldVal === undefined) return newVal;
    return Math.min(oldVal, newVal);
  };

  await db
    .prepare(
      `UPDATE adventurer_stats
       SET reaction_score = ?,
           timing_score = ?,
           scanning_score = ?,
           memory_score = ?,
           processing_score = ?,
           best_reaction_ms = ?,
           best_strike_ms = ?,
           best_fall_speed = ?,
           calibrated = ?,
           updated_at = datetime('now')
       WHERE adventurer_id = ?`,
    )
    .run(
      blend(existing.reaction_score, clean.reaction),
      blend(existing.timing_score, clean.timing),
      blend(existing.scanning_score, clean.scanning),
      blend(existing.memory_score, clean.memory),
      blend(existing.processing_score, clean.processing),
      bestMin(existing.best_reaction_ms, clean.bestReactionMs),
      bestMin(existing.best_strike_ms, clean.bestStrikeMs),
      bestMin(existing.best_fall_speed, clean.bestFallSpeed),
      existing.calibrated || clean.calibrated ? 1 : 0,
      adventurerId,
    );
}

async function addInventoryItem(adventurerId, itemId, qty) {
  if (!ITEM_BY_ID[itemId] || qty <= 0) return;
  await db
    .prepare(
      `INSERT INTO inventory (adventurer_id, item_id, quantity, acquired_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(adventurer_id, item_id)
       DO UPDATE SET quantity = quantity + excluded.quantity`,
    )
    .run(adventurerId, itemId, qty);
}

async function getClearedSet(row) {
  const rows = await db
    .prepare(`SELECT adventure_id, difficulty FROM progress WHERE adventurer_id = ?`)
    .all(row.id);
  const set = new Set(rows.map((r) => `${r.adventure_id}:${r.difficulty}`));
  if (row.normal_cleared_at) set.add('witch:normal');
  if (row.hard_cleared_at) set.add('witch:hard');
  return set;
}

async function createAdventurerRecord(name, passcodeHash, xp, metrics) {
  const result = await db
    .prepare(
      `INSERT INTO adventurers (
         name, passcode_hash, xp, normal_cleared_at,
         gold, guild_points, rank, guild_intro_done
       ) VALUES (?, ?, ?, datetime('now'), 40, 25, 'F', 0)`,
    )
    .run(name, passcodeHash, xp);

  const id = result.lastInsertRowid;

  await db
    .prepare(
      `INSERT INTO progress (adventurer_id, adventure_id, difficulty, cleared_at)
       VALUES (?, 'witch', 'normal', datetime('now'))
       ON CONFLICT(adventurer_id, adventure_id, difficulty) DO NOTHING`,
    )
    .run(id);

  // Starter witch loot + sellable ash.
  await addInventoryItem(id, 'crimson_ring', 1);
  await addInventoryItem(id, 'black_orb', 1);
  await addInventoryItem(id, 'witch_ash', 1);

  const clean = sanitizeMetrics(metrics);
  await db
    .prepare(
      `INSERT INTO adventurer_stats (
         adventurer_id, reaction_score, timing_score, scanning_score, memory_score, processing_score,
         best_reaction_ms, best_strike_ms, best_fall_speed, calibrated
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      clean?.reaction ?? 50,
      clean?.timing ?? 50,
      clean?.scanning ?? 50,
      clean?.memory ?? 50,
      clean?.processing ?? 50,
      clean?.bestReactionMs ?? null,
      clean?.bestStrikeMs ?? null,
      clean?.bestFallSpeed ?? null,
      clean?.calibrated ?? 0,
    );

  return db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(id);
}

async function createAdventurer(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  if (!nameCheck.ok) return { status: 400, body: { error: nameCheck.error } };
  const passCheck = validatePasscode(body.passcode);
  if (!passCheck.ok) return { status: 400, body: { error: passCheck.error } };

  const xp = Math.max(0, Math.min(10_000, Number.parseInt(body.xp, 10) || 0));
  const existing = await db
    .prepare(`SELECT id FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);
  if (existing) {
    return { status: 409, body: { error: 'That name is already written in the ledger.' } };
  }

  const attempts = Array.isArray(body.attempts) ? body.attempts : [];
  const savedThePrincess = attempts.some((attempt) => {
    if (!attempt || typeof attempt !== 'object') return false;
    const questId = typeof attempt.quest_id === 'string' ? attempt.quest_id : 'witch';
    const difficulty = typeof attempt.difficulty === 'string' ? attempt.difficulty : 'normal';
    return questId === 'witch' && difficulty === 'normal' && attempt.outcome === 'passed' && !attempt.is_rank_exam;
  });
  if (!savedThePrincess) {
    return {
      status: 403,
      body: { error: 'You must save the princess on medium difficulty before you can register as an adventurer.' },
    };
  }

  const passcodeHash = await hashPasscode(passCheck.passcode);
  const adventurer = await createAdventurerRecord(nameCheck.name, passcodeHash, xp, body.metrics);
  if (attempts.length > 0) {
    try {
      await ingestAttempts(adventurer.id, attempts);
    } catch (err) {
      console.error('Failed to claim guest attempts on signup:', err);
    }
  }
  const session = await createSession(adventurer.id);
  return withSession(req, adventurer, session.token, session.expiresAt);
}

async function login(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  const passCheck = validatePasscode(body.passcode);
  // Same dead line for bad shape, unknown name, or wrong passcode.
  if (!nameCheck.ok || !passCheck.ok) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const adventurer = await db
    .prepare(`SELECT * FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);
  if (!adventurer || !(await verifyPasscode(adventurer.passcode_hash, passCheck.passcode))) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const session = await createSession(adventurer.id);
  return withSession(req, adventurer, session.token, session.expiresAt);
}

async function me(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  return { status: 200, body: publicAdventurer(adventurer) };
}

async function logout(req) {
  await destroySession(sessionToken(req));
  return {
    status: 200,
    body: { ok: true },
    headers: { 'Set-Cookie': clearSessionCookie(req) },
  };
}

async function guildState(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  return { status: 200, body: await buildGuildState(adventurer.id) };
}

async function completeGuildIntro(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  await db.prepare(`UPDATE adventurers SET guild_intro_done = 1 WHERE id = ?`).run(adventurer.id);
  const updated = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurer.id);
  return { status: 200, body: publicAdventurer(updated) };
}

async function submitAttemptRoute(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  const body = await readJson(req);
  const attempt = body?.attempt && typeof body.attempt === 'object' ? body.attempt : body;
  if (!attempt || typeof attempt !== 'object') {
    return { status: 400, body: { error: 'Missing attempt payload.' } };
  }
  const result = await ingestAttempts(adventurer.id, [attempt]);
  return {
    status: 200,
    body: {
      ok: true,
      attemptId: result.attemptIds[0] ?? null,
      insertedCount: result.insertedCount,
      profile: await getStatProfile(adventurer.id),
    },
  };
}

async function claimAttemptsRoute(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  const body = await readJson(req);
  const list = Array.isArray(body?.attempts) ? body.attempts : [];
  if (list.length > 50) {
    return { status: 400, body: { error: 'Too many attempts in one batch.' } };
  }
  const result = await ingestAttempts(adventurer.id, list);
  return {
    status: 200,
    body: {
      ok: true,
      claimed: result.insertedCount,
      profile: await getStatProfile(adventurer.id),
    },
  };
}

async function statsProfileRoute(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  return { status: 200, body: await getStatProfile(adventurer.id) };
}

async function statsHistoryRoute(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  const url = new URL(req.url ?? '/', 'http://localhost');
  const statKey = url.searchParams.get('statKey') || '';
  const limit = url.searchParams.get('limit') || '20';
  if (!STAT_BY_KEY[statKey]) {
    return { status: 400, body: { error: 'Unknown statKey.' } };
  }
  return { status: 200, body: await getStatHistory(adventurer.id, statKey, limit) };
}

async function completeExam(adventurerId, targetRank, exam, metrics) {
  await db
    .prepare(
      `UPDATE adventurers
       SET xp = xp + ?,
           gold = gold + ?,
           rank = ?
       WHERE id = ?`,
    )
    .run(exam.rewardXp, exam.rewardGold, targetRank, adventurerId);

  await db
    .prepare(
      `INSERT INTO rank_exams (adventurer_id, target_rank, cleared_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(adventurer_id, target_rank) DO NOTHING`,
    )
    .run(adventurerId, targetRank);

  await mergeStats(adventurerId, metrics);

  return {
    xp: exam.rewardXp,
    gold: exam.rewardGold,
    guildPoints: 0,
    drops: [],
    promotedTo: targetRank,
  };
}

function sanitizeBonusDrops(questId, rawDrops) {
  if (!Array.isArray(rawDrops) || rawDrops.length === 0) return [];
  if (questId !== 'eliminate_the_slimes') return [];

  let intact = 0;
  let damaged = 0;
  let extract = 0;
  for (const d of rawDrops) {
    if (!d || typeof d !== 'object') continue;
    const qty = Math.max(0, Math.floor(Number(d.qty) || 0));
    if (d.itemId === 'slime_core_intact') intact += qty;
    else if (d.itemId === 'slime_core_damaged') damaged += qty;
    else if (d.itemId === 'slime_extract') extract += qty;
  }

  intact = Math.min(10, intact);
  damaged = Math.min(Math.max(0, 10 - intact), damaged);
  extract = Math.min(6, extract);

  const out = [];
  if (intact > 0) out.push({ itemId: 'slime_core_intact', qty: intact });
  if (damaged > 0) out.push({ itemId: 'slime_core_damaged', qty: damaged });
  if (extract > 0) out.push({ itemId: 'slime_extract', qty: extract });
  return out;
}

async function completeQuest(
  adventurerId,
  questId,
  difficulty,
  reward,
  runXp,
  metrics,
  bonusDrops = [],
  goldOverride = null,
) {
  const xpAward = Math.max(reward.xp, runXp);
  const goldAward =
    typeof goldOverride === 'number' && Number.isFinite(goldOverride)
      ? Math.max(0, Math.round(goldOverride))
      : reward.gold;
  const setHard = questId === 'witch' && difficulty === 'hard';

  await db
    .prepare(
      `UPDATE adventurers
       SET xp = xp + ?,
           gold = gold + ?,
           guild_points = guild_points + ?,
           hard_cleared_at = CASE WHEN ? THEN COALESCE(hard_cleared_at, datetime('now')) ELSE hard_cleared_at END
       WHERE id = ?`,
    )
    .run(xpAward, goldAward, reward.guildPoints, setHard ? 1 : 0, adventurerId);

  await db
    .prepare(
      `INSERT INTO progress (adventurer_id, adventure_id, difficulty, cleared_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(adventurer_id, adventure_id, difficulty) DO NOTHING`,
    )
    .run(adventurerId, questId, difficulty);

  const drops = [];
  const allDrops = [...(reward.drops ?? []), ...sanitizeBonusDrops(questId, bonusDrops)];
  for (const drop of allDrops) {
    await addInventoryItem(adventurerId, drop.itemId, drop.qty);
    const def = ITEM_BY_ID[drop.itemId];
    drops.push({ itemId: drop.itemId, name: def?.name ?? drop.itemId, qty: drop.qty });
  }

  await mergeStats(adventurerId, metrics);

  return {
    xp: xpAward,
    gold: goldAward,
    guildPoints: reward.guildPoints,
    drops,
    promotedTo: null,
  };
}

async function completeRun(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const isRankExam = Boolean(body.isRankExam);

  if (isRankExam) {
    const nextRank = nextRankOf(adventurer.rank || 'F');
    const targetRank = typeof body.targetRank === 'string' ? body.targetRank : '';
    if (!nextRank || targetRank !== nextRank.id) {
      return { status: 403, body: { error: 'That rank trial is not available to you.' } };
    }
    if ((adventurer.guild_points ?? 0) < nextRank.pointsRequired) {
      return { status: 403, body: { error: 'You have not earned enough Guild Points yet.' } };
    }
    const exam = RANK_EXAMS[targetRank];
    if (!exam) return { status: 400, body: { error: 'Unknown rank trial.' } };

    const rewards = await completeExam(adventurer.id, targetRank, exam, body.metrics);
    return {
      status: 200,
      body: { rewards, guild: await buildGuildState(adventurer.id) },
    };
  }

  const questId = typeof body.questId === 'string' ? body.questId : '';
  const difficulty = typeof body.difficulty === 'string' ? body.difficulty : 'normal';
  const quest = QUEST_BY_ID[questId];
  if (!quest || !DIFFICULTY_ORDER.includes(difficulty)) {
    return { status: 400, body: { error: 'Unknown quest or difficulty.' } };
  }

  const clearedSet = await getClearedSet(adventurer);
  if (!isDifficultyUnlocked(questId, difficulty, clearedSet, adventurer.rank || 'F')) {
    return {
      status: 403,
      body: { error: 'Clear the prior difficulty and meet the rank requirement first.' },
    };
  }

  if (Array.isArray(quest.requiredCategories) && quest.requiredCategories.length > 0) {
    const ownedRows = await db
      .prepare(`SELECT item_id, quantity FROM inventory WHERE adventurer_id = ? AND quantity > 0`)
      .all(adventurer.id);
    const missing = getMissingQuestRequirements(questId, ownedRows);
    if (missing.length > 0) {
      const neededText = missing.map((m) => m.label.toLowerCase()).join(' and ');
      return {
        status: 403,
        body: { error: `Requires ${neededText} in your inventory to complete this contract.` },
      };
    }
  }

  const reward = quest.rewards[difficulty];
  const runXp = Math.max(0, Math.min(5_000, Number.parseInt(body.xp, 10) || 0));
  const goldOverride = quest.practiceStage
    ? computePracticeGold(
        reward.gold,
        body.damageTaken,
        Math.max(4, Math.min(5, Number(body.maxHearts) || 4)),
      )
    : null;
  const rewards = await completeQuest(
    adventurer.id,
    questId,
    difficulty,
    reward,
    runXp,
    body.metrics,
    body.bonusDrops,
    goldOverride,
  );

  return {
    status: 200,
    body: { rewards, guild: await buildGuildState(adventurer.id) },
  };
}

const EQUIP_COLUMN = {
  weapon: 'equipped_weapon',
  armor: 'equipped_armor',
  enchantment: 'equipped_enchantment',
};

async function equipItem(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const slot = typeof body.slot === 'string' ? body.slot : '';
  const column = EQUIP_COLUMN[slot];
  if (!column) return { status: 400, body: { error: 'Invalid equipment slot.' } };

  const itemId = body.itemId === null || body.itemId === '' ? null : String(body.itemId);
  if (itemId !== null) {
    const def = ITEM_BY_ID[itemId];
    if (!def || def.category !== slot) {
      return { status: 400, body: { error: 'That item does not fit this slot.' } };
    }
    const owned = await db
      .prepare(`SELECT quantity FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
      .get(adventurer.id, itemId);
    if (!owned || owned.quantity < 1) {
      return { status: 400, body: { error: 'You do not own that item.' } };
    }
  }

  await db.prepare(`UPDATE adventurers SET ${column} = ? WHERE id = ?`).run(itemId, adventurer.id);
  return { status: 200, body: { guild: await buildGuildState(adventurer.id) } };
}

async function buyItem(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const itemId = typeof body.itemId === 'string' ? body.itemId : '';
  const item = ITEM_BY_ID[itemId];
  if (!item || !item.shop || item.buyPrice <= 0) {
    return { status: 400, body: { error: 'That item is not for sale.' } };
  }
  if (rankIndex(adventurer.rank || 'F') < rankIndex(item.minRank)) {
    return { status: 403, body: { error: `Requires Rank ${item.minRank}.` } };
  }

  const quantity = item.stackable
    ? Math.max(1, Math.min(20, Number.parseInt(body.quantity, 10) || 1))
    : 1;

  if (!item.stackable) {
    const owned = await db
      .prepare(`SELECT quantity FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
      .get(adventurer.id, item.id);
    if (owned && owned.quantity > 0) {
      return { status: 409, body: { error: 'You already own this item.' } };
    }
  }

  const totalCost = item.buyPrice * quantity;
  if ((adventurer.gold ?? 0) < totalCost) {
    return { status: 400, body: { error: 'Not enough gold.' } };
  }

  await db.prepare(`UPDATE adventurers SET gold = gold - ? WHERE id = ?`).run(totalCost, adventurer.id);
  await addInventoryItem(adventurer.id, item.id, quantity);
  return { status: 200, body: { guild: await buildGuildState(adventurer.id) } };
}

async function sellItem(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const itemId = typeof body.itemId === 'string' ? body.itemId : '';
  const item = ITEM_BY_ID[itemId];
  if (!item || item.sellPrice <= 0) {
    return { status: 400, body: { error: 'Merchants will not buy that item.' } };
  }

  if (
    adventurer.equipped_weapon === itemId ||
    adventurer.equipped_armor === itemId ||
    adventurer.equipped_enchantment === itemId
  ) {
    return { status: 400, body: { error: 'Unequip that item before selling it.' } };
  }

  const owned = await db
    .prepare(`SELECT quantity FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
    .get(adventurer.id, itemId);
  if (!owned || owned.quantity < 1) {
    return { status: 400, body: { error: 'You do not own that item.' } };
  }

  const quantity = Math.max(1, Math.min(owned.quantity, Number.parseInt(body.quantity, 10) || 1));
  const earned = item.sellPrice * quantity;
  if (owned.quantity <= quantity) {
    await db
      .prepare(`DELETE FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
      .run(adventurer.id, item.id);
  } else {
    await db
      .prepare(`UPDATE inventory SET quantity = quantity - ? WHERE adventurer_id = ? AND item_id = ?`)
      .run(quantity, adventurer.id, item.id);
  }
  await db.prepare(`UPDATE adventurers SET gold = gold + ? WHERE id = ?`).run(earned, adventurer.id);
  return { status: 200, body: { earned, guild: await buildGuildState(adventurer.id) } };
}

async function consumePotion(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const itemId = typeof body.itemId === 'string' ? body.itemId : '';
  const item = ITEM_BY_ID[itemId];
  if (!item || item.category !== 'potion') {
    return { status: 400, body: { error: 'That is not a potion.' } };
  }

  const owned = await db
    .prepare(`SELECT quantity FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
    .get(adventurer.id, itemId);
  if (!owned || owned.quantity < 1) {
    return { status: 400, body: { error: 'You have none left.' } };
  }

  if (owned.quantity <= 1) {
    await db
      .prepare(`DELETE FROM inventory WHERE adventurer_id = ? AND item_id = ?`)
      .run(adventurer.id, itemId);
  } else {
    await db
      .prepare(`UPDATE inventory SET quantity = quantity - 1 WHERE adventurer_id = ? AND item_id = ?`)
      .run(adventurer.id, itemId);
  }
  return { status: 200, body: { itemId, guild: await buildGuildState(adventurer.id) } };
}

async function hardClear(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const xp = Math.max(
    adventurer.xp,
    Math.max(0, Math.min(10_000, Number.parseInt(body.xp, 10) || 0)),
  );

  await db
    .prepare(
      `UPDATE adventurers
       SET xp = ?,
           hard_cleared_at = COALESCE(hard_cleared_at, datetime('now'))
       WHERE id = ?`,
    )
    .run(xp, adventurer.id);

  await db
    .prepare(
      `INSERT INTO progress (adventurer_id, adventure_id, difficulty, cleared_at)
       VALUES (?, 'witch', 'hard', datetime('now'))
       ON CONFLICT(adventurer_id, adventure_id, difficulty) DO NOTHING`,
    )
    .run(adventurer.id);

  const updated = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurer.id);
  return { status: 200, body: publicAdventurer(updated) };
}

async function listAdventures(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  return { status: 200, body: { adventures: ADVENTURE_CATALOG } };
}

async function setRecoveryEmail(req) {
  const adventurer = await adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) return { status: 400, body: { error: emailCheck.error } };

  const same =
    adventurer.recovery_email === emailCheck.email && Boolean(adventurer.recovery_email_verified_at);
  if (same) {
    return { status: 200, body: publicAdventurer(adventurer) };
  }

  await db
    .prepare(
      `UPDATE adventurers
       SET recovery_email = ?, recovery_email_verified_at = NULL
       WHERE id = ?`,
    )
    .run(emailCheck.email, adventurer.id);

  const token = await createRecoveryToken(adventurer.id, 'verify', 24);
  const link = `${clientOrigin()}/?recover=verify&token=${encodeURIComponent(token)}`;
  await sendMail({
    to: emailCheck.email,
    subject: 'Verify your recovery email',
    text: `Adventurer ${adventurer.name},\n\nOpen this link to seal your recovery email in the ledger:\n\n${link}\n\nIf you did not ask for this, let the letter burn.`,
  });

  const updated = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurer.id);
  return { status: 200, body: { ...publicAdventurer(updated), sent: true } };
}

async function verifyRecoveryEmail(req) {
  const body = await readJson(req);
  const row = await findRecoveryToken(body.token, 'verify');
  if (!row) return { status: 400, body: { error: 'That seal has faded.' } };

  await db
    .prepare(
      `UPDATE adventurers
       SET recovery_email_verified_at = datetime('now')
       WHERE id = ?`,
    )
    .run(row.adventurer_id);
  await consumeRecoveryToken(row.id);

  const updated = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(row.adventurer_id);
  const existing = await adventurerFromSession(sessionToken(req));
  if (existing?.id === updated.id) {
    return { status: 200, body: publicAdventurer(updated) };
  }
  const session = await createSession(updated.id);
  return withSession(req, updated, session.token, session.expiresAt);
}

async function forgotPasscode(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  if (!nameCheck.ok) return { status: 401, body: { error: DEAD_LINE } };

  const adventurer = await db
    .prepare(`SELECT * FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);

  if (!adventurer?.recovery_email || !adventurer.recovery_email_verified_at) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const token = await createRecoveryToken(adventurer.id, 'reset', 2);
  const link = `${clientOrigin()}/?recover=reset&token=${encodeURIComponent(token)}`;
  await sendMail({
    to: adventurer.recovery_email,
    subject: 'Reset your adventurer passcode',
    text: `Adventurer ${adventurer.name},\n\nOpen this link to choose a new passcode:\n\n${link}\n\nIf you did not ask for this, let the letter burn.`,
  });

  return { status: 200, body: { ok: true } };
}

async function resetPasscode(req) {
  const body = await readJson(req);
  const row = await findRecoveryToken(body.token, 'reset');
  if (!row) return { status: 400, body: { error: 'That seal has faded.' } };

  const passCheck = validatePasscode(body.passcode);
  if (!passCheck.ok) return { status: 400, body: { error: passCheck.error } };

  const passcodeHash = await hashPasscode(passCheck.passcode);
  await db.prepare(`UPDATE adventurers SET passcode_hash = ? WHERE id = ?`).run(
    passcodeHash,
    row.adventurer_id,
  );
  await consumeRecoveryToken(row.id);
  // Old sessions die with the old passcode.
  await db.prepare(`DELETE FROM sessions WHERE adventurer_id = ?`).run(row.adventurer_id);

  const adventurer = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(row.adventurer_id);
  const session = await createSession(adventurer.id);
  return withSession(req, adventurer, session.token, session.expiresAt);
}

export async function dispatchApi(req, pathname) {
  try {
    if (req.method === 'POST' && pathname === '/api/adventurers') {
      return await createAdventurer(req);
    }
    if (req.method === 'POST' && pathname === '/api/login') {
      return await login(req);
    }
    if (req.method === 'GET' && pathname === '/api/me') {
      return await me(req);
    }
    if (req.method === 'POST' && pathname === '/api/logout') {
      return await logout(req);
    }
    if (req.method === 'GET' && pathname === '/api/guild/state') {
      return await guildState(req);
    }
    if (req.method === 'POST' && pathname === '/api/guild/intro-complete') {
      return await completeGuildIntro(req);
    }
    if (req.method === 'POST' && pathname === '/api/attempts') {
      return await submitAttemptRoute(req);
    }
    if (req.method === 'POST' && pathname === '/api/attempts/claim') {
      return await claimAttemptsRoute(req);
    }
    if (req.method === 'GET' && pathname === '/api/stats/profile') {
      return await statsProfileRoute(req);
    }
    if (req.method === 'GET' && pathname === '/api/stats/history') {
      return await statsHistoryRoute(req);
    }
    if (req.method === 'POST' && pathname === '/api/runs/complete') {
      return await completeRun(req);
    }
    if (req.method === 'POST' && pathname === '/api/runs/hard-clear') {
      return await hardClear(req);
    }
    if (req.method === 'POST' && pathname === '/api/inventory/equip') {
      return await equipItem(req);
    }
    if (req.method === 'POST' && pathname === '/api/shop/buy') {
      return await buyItem(req);
    }
    if (req.method === 'POST' && pathname === '/api/shop/sell') {
      return await sellItem(req);
    }
    if (req.method === 'POST' && pathname === '/api/potions/consume') {
      return await consumePotion(req);
    }
    if (req.method === 'GET' && pathname === '/api/adventures') {
      return await listAdventures(req);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/email') {
      return await setRecoveryEmail(req);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/verify') {
      return await verifyRecoveryEmail(req);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/forgot') {
      return await forgotPasscode(req);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/reset') {
      return await resetPasscode(req);
    }
    return { status: 404, body: { error: 'Not found.' } };
  } catch (err) {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    return { status, body: { error: err.message || 'Server error.' } };
  }
}

export async function handleApi(req, res, pathname) {
  const result = await dispatchApi(req, pathname);
  if (result.status >= 400 && result.body?.error && !result.headers) {
    return sendError(res, result.status, result.body.error);
  }
  return sendJson(res, result.status, result.body, result.headers);
}
