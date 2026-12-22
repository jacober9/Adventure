import {
  DIFFICULTY_ORDER,
  ITEM_BY_ID,
  QUESTS,
  RANK_BY_ID,
  RANK_EXAMS,
  getMissingQuestRequirements,
  isDifficultyUnlocked,
  nextRankOf,
  rankIndex,
} from '../../shared/catalog.js';
import { db } from './store.js';

export function publicAdventurer(row) {
  if (!row) return null;
  return {
    name: row.name,
    xp: row.xp,
    normalCleared: Boolean(row.normal_cleared_at),
    hardCleared: Boolean(row.hard_cleared_at),
    recoveryEmail: row.recovery_email || null,
    recoveryEmailVerified: Boolean(row.recovery_email_verified_at),
    gold: row.gold ?? 0,
    guildPoints: row.guild_points ?? 0,
    rank: row.rank || 'F',
    guildIntroDone: Boolean(row.guild_intro_done),
    equipped: {
      weapon: row.equipped_weapon || null,
      armor: row.equipped_armor || null,
      enchantment: row.equipped_enchantment || null,
    },
  };
}

export async function buildGuildState(adventurerId) {
  const row = await db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurerId);
  if (!row) return null;

  const statsRow = await db
    .prepare(`SELECT * FROM adventurer_stats WHERE adventurer_id = ?`)
    .get(adventurerId);

  const stats = statsRow
    ? {
        reaction: statsRow.reaction_score,
        timing: statsRow.timing_score,
        scanning: statsRow.scanning_score,
        memory: statsRow.memory_score,
        processing: statsRow.processing_score,
        bestReactionMs: statsRow.best_reaction_ms ?? null,
        bestStrikeMs: statsRow.best_strike_ms ?? null,
        bestFallSpeed: statsRow.best_fall_speed ?? null,
        calibrated: Boolean(statsRow.calibrated),
      }
    : {
        reaction: 50,
        timing: 50,
        scanning: 50,
        memory: 50,
        processing: 50,
        bestReactionMs: null,
        bestStrikeMs: null,
        bestFallSpeed: null,
        calibrated: false,
      };

  const inventoryRows = await db
    .prepare(`SELECT item_id, quantity, acquired_at FROM inventory WHERE adventurer_id = ?`)
    .all(adventurerId);

  const inventory = inventoryRows
    .map((entry) => {
      const def = ITEM_BY_ID[entry.item_id];
      if (!def || entry.quantity <= 0) return null;
      return {
        ...def,
        quantity: entry.quantity,
        acquiredAt: entry.acquired_at,
      };
    })
    .filter(Boolean);

  const progress = await db
    .prepare(
      `SELECT adventure_id AS adventureId, difficulty, cleared_at AS clearedAt
       FROM progress
       WHERE adventurer_id = ?`,
    )
    .all(adventurerId);

  const clearedSet = new Set(progress.map((p) => `${p.adventureId}:${p.difficulty}`));
  // Legacy rows may have normal_cleared_at / hard_cleared_at without a progress entry.
  if (row.normal_cleared_at) clearedSet.add('witch:normal');
  if (row.hard_cleared_at) clearedSet.add('witch:hard');

  const clearedExams = await db
    .prepare(
      `SELECT target_rank AS targetRank, cleared_at AS clearedAt
       FROM rank_exams
       WHERE adventurer_id = ?`,
    )
    .all(adventurerId);

  const currentRank = row.rank || 'F';
  const nextRank = nextRankOf(currentRank);
  const examUnlocked = Boolean(nextRank && (row.guild_points ?? 0) >= nextRank.pointsRequired);
  const nextExam = nextRank ? RANK_EXAMS[nextRank.id] ?? null : null;

  const quests = QUESTS.map((quest) => {
    const rankUnlocked = rankIndex(currentRank) >= rankIndex(quest.minRank);
    const missingRequirements = getMissingQuestRequirements(quest.id, inventory);
    const gearUnlocked = missingRequirements.length === 0;
    const difficulties = {};
    for (const diff of DIFFICULTY_ORDER) {
      difficulties[diff] = {
        unlocked: isDifficultyUnlocked(quest.id, diff, clearedSet, currentRank),
        cleared: clearedSet.has(`${quest.id}:${diff}`),
        rewards: quest.rewards[diff],
      };
    }
    return {
      ...quest,
      rankUnlocked,
      gearUnlocked,
      missingRequirements,
      difficulties,
    };
  });

  return {
    adventurer: publicAdventurer(row),
    rankInfo: RANK_BY_ID[currentRank] ?? RANK_BY_ID.F,
    stats,
    inventory,
    progress,
    clearedKeys: [...clearedSet],
    clearedExams,
    nextRank,
    nextExam,
    examUnlocked,
    quests,
  };
}
