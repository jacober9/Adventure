// Single source of truth for ranks, quests, rank exams, items, and progression helpers.
// Imported by both the Node API (server/src/*.js) and the Vite client (js/**).

export const RANK_ORDER = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];
export const DIFFICULTY_ORDER = ['normal', 'hard', 'nightmare'];

export const RANKS = [
  {
    id: 'F',
    label: 'Initiate',
    pointsRequired: 0,
    examTitle: null,
    unlocks: 'Rank F quests & Tier 1 shops',
  },
  {
    id: 'E',
    label: 'Copper',
    pointsRequired: 100,
    examTitle: 'Copper-Rank Trial',
    unlocks: 'Rank E contracts, The Road to Lithenia & Tier 2 gear',
  },
  {
    id: 'D',
    label: 'Iron',
    pointsRequired: 280,
    examTitle: 'Iron-Rank Trial',
    unlocks: 'Rank D contracts & Tier 3 gear',
  },
  {
    id: 'C',
    label: 'Silver',
    pointsRequired: 550,
    examTitle: 'Silver-Rank Trial',
    unlocks: 'Rank C contracts & Tier 4 gear',
  },
  {
    id: 'B',
    label: 'Gold',
    pointsRequired: 950,
    examTitle: 'Gold-Rank Trial',
    unlocks: 'Rank B contracts & Tier 5 gear',
  },
  {
    id: 'A',
    label: 'Obsidian',
    pointsRequired: 1500,
    examTitle: 'Obsidian-Rank Trial',
    unlocks: 'Rank A contracts & Master gear',
  },
  {
    id: 'S',
    label: 'Mythic',
    pointsRequired: 2300,
    examTitle: 'Mythic-Rank Trial',
    unlocks: 'S-Rank title & mythic contracts',
  },
];

export const RANK_BY_ID = Object.fromEntries(RANKS.map((rank) => [rank.id, rank]));

export function rankIndex(rank) {
  const index = RANK_ORDER.indexOf(rank);
  return index === -1 ? 0 : index;
}

export function nextRankOf(rank) {
  const next = RANK_ORDER[rankIndex(rank) + 1];
  return next ? RANK_BY_ID[next] : null;
}

export const RANK_EXAMS = {
  E: {
    targetRank: 'E',
    title: 'Copper-Rank Trial',
    difficultyName: 'normal',
    scenes: ['cliff', 'gather', 'strike'],
    rewardGold: 60,
    rewardXp: 80,
  },
  D: {
    targetRank: 'D',
    title: 'Iron-Rank Trial',
    difficultyName: 'normal',
    scenes: ['cliff', 'fall', 'gather', 'strike'],
    rewardGold: 110,
    rewardXp: 120,
  },
  C: {
    targetRank: 'C',
    title: 'Silver-Rank Trial',
    difficultyName: 'hard',
    scenes: ['cliff', 'fall', 'gather', 'maze', 'strike'],
    rewardGold: 180,
    rewardXp: 170,
  },
  B: {
    targetRank: 'B',
    title: 'Gold-Rank Trial',
    difficultyName: 'hard',
    scenes: ['cliff', 'fall', 'gather', 'apparitions', 'maze', 'strike'],
    rewardGold: 280,
    rewardXp: 230,
  },
  A: {
    targetRank: 'A',
    title: 'Obsidian-Rank Trial',
    difficultyName: 'hard',
    scenes: ['cliff', 'fall', 'gather', 'apparitions', 'maze', 'regain', 'strike'],
    rewardGold: 420,
    rewardXp: 300,
  },
  S: {
    targetRank: 'S',
    title: 'Mythic-Rank Trial',
    difficultyName: 'nightmare',
    scenes: ['cliff', 'fall', 'gather', 'apparitions', 'maze', 'regain', 'strike'],
    rewardGold: 650,
    rewardXp: 450,
  },
};

export const ITEMS = [
  // ---- Relics (starter witch loot; unsellable) ----
  {
    id: 'crimson_ring',
    name: "Witch's Crimson Ring",
    category: 'relic',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 0,
    stackable: false,
    description:
      "Taken from the witch's pale hand. Warm to the touch, as if it remembers the altar.",
    effect: {},
    effectSummary: 'Relic — bound to your ledger',
  },
  {
    id: 'black_orb',
    name: 'Cloth-Wrapped Black Orb',
    category: 'relic',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 0,
    stackable: false,
    description:
      "Wrapped tightly in a strip of the witch's robe. Even through the cloth, a faint heat pulses against your palm.",
    effect: {},
    effectSummary: 'Relic — radiates a stubborn warmth',
  },

  // ---- Materials (sellable at any shop) ----
  {
    id: 'cave_moss',
    name: 'Cave Moss',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 12,
    stackable: true,
    description: 'Pale bioluminescent moss scraped from damp cavern walls.',
    effect: {},
    effectSummary: 'Sells for 12g',
  },
  {
    id: 'iron_scrap',
    name: 'Tarnished Iron Scrap',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 18,
    stackable: true,
    description: 'Bent shackles and rusted buckles salvaged from old traps.',
    effect: {},
    effectSummary: 'Sells for 18g',
  },
  {
    id: 'witch_ash',
    name: 'Cursed Ash',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 28,
    stackable: true,
    description: 'Cold silver-black soot swept from the edges of a dark ritual.',
    effect: {},
    effectSummary: 'Sells for 28g',
  },
  {
    id: 'grave_dust',
    name: 'Wisp Dust',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 35,
    stackable: true,
    description: 'Fine glimmering residue left behind when a spirit dissipates.',
    effect: {},
    effectSummary: 'Sells for 35g',
  },
  {
    id: 'spirit_shard',
    name: 'Pale Spirit Shard',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 50,
    stackable: true,
    description: 'A glassy sliver that hums softly when held near lantern light.',
    effect: {},
    effectSummary: 'Sells for 50g',
  },
  {
    id: 'slime_core_intact',
    name: 'Intact Slime Core',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 24,
    stackable: true,
    description:
      "A smooth crimson sphere plucked whole from a cellar slime's pulsing center before it fractured.",
    effect: {},
    effectSummary: 'Sells for 24g',
  },
  {
    id: 'slime_core_damaged',
    name: 'Damaged Slime Core',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 11,
    stackable: true,
    description:
      'A hairline-cracked slime core still faintly warm beneath its dull glaze. Useful to apothecaries.',
    effect: {},
    effectSummary: 'Sells for 11g',
  },
  {
    id: 'slime_extract',
    name: 'Slime Extract',
    category: 'material',
    shop: null,
    minRank: 'F',
    buyPrice: 0,
    sellPrice: 16,
    stackable: true,
    description:
      'Pale-green living gel scooped and corked before it boiled down to brine water.',
    effect: {},
    effectSummary: 'Sells for 16g',
  },

  // ---- Weapons & Shields (Blacksmith) ----
  {
    id: 'simple_sword',
    name: 'Simple Sword',
    category: 'weapon',
    shop: 'blacksmith',
    minRank: 'F',
    buyPrice: 100,
    sellPrice: 50,
    stackable: false,
    description: 'A plain, reliable iron blade balanced for close-quarters cellar work.',
    effect: { cycleReduction: 1 },
    effectSummary: 'Standard sword · -1 cycle per hazard',
  },
  {
    id: 'simple_shield',
    name: 'Simple Shield',
    category: 'shield',
    shop: 'blacksmith',
    minRank: 'F',
    buyPrice: 100,
    sellPrice: 50,
    stackable: false,
    description: 'An oak roundshield rimmed with iron, built to turn aside acid spit and stray claws.',
    effect: {},
    effectSummary: 'Required to block acid on shield contracts',
  },
  {
    id: 'iron_shortsword',
    name: 'Iron Shortsword',
    category: 'weapon',
    shop: 'blacksmith',
    minRank: 'F',
    buyPrice: 80,
    sellPrice: 40,
    stackable: false,
    description: 'A balanced Bosmere-forged blade that shortens every skirmish.',
    effect: { cycleReduction: 1 },
    effectSummary: '-1 cycle per hazard',
  },
  {
    id: 'steel_longsword',
    name: 'Bosmere Steel Longsword',
    category: 'weapon',
    shop: 'blacksmith',
    minRank: 'E',
    buyPrice: 220,
    sellPrice: 110,
    stackable: false,
    description: 'Crisply folded steel built for longer contracts beyond the valley.',
    effect: { cycleReduction: 2 },
    effectSummary: '-2 cycles per hazard',
  },
  {
    id: 'silvered_blade',
    name: 'Silvered Greatsword',
    category: 'weapon',
    shop: 'blacksmith',
    minRank: 'D',
    buyPrice: 480,
    sellPrice: 240,
    stackable: false,
    description: 'Etched with silver veins that bite cleanly through cursed wards.',
    effect: { cycleReduction: 3 },
    effectSummary: '-3 cycles per hazard',
  },
  {
    id: 'obsidian_edge',
    name: 'Obsidian Cleaver',
    category: 'weapon',
    shop: 'blacksmith',
    minRank: 'B',
    buyPrice: 1100,
    sellPrice: 550,
    stackable: false,
    description: 'Volcanic glass bound in dark iron; forged for veterans of the abyss.',
    effect: { cycleReduction: 4 },
    effectSummary: '-4 cycles per hazard',
  },

  // ---- Armor (Blacksmith — fractional heart mitigation) ----
  {
    id: 'padded_jerkin',
    name: 'Boiled Leather Jerkin',
    category: 'armor',
    shop: 'blacksmith',
    minRank: 'F',
    buyPrice: 90,
    sellPrice: 45,
    stackable: false,
    description: 'Hardened leather plates stitched to blunt glancing blows.',
    effect: { damageScale: 0.75 },
    effectSummary: '0.75x heart damage taken',
  },
  {
    id: 'chain_hauberk',
    name: 'Riveted Chain Hauberk',
    category: 'armor',
    shop: 'blacksmith',
    minRank: 'E',
    buyPrice: 250,
    sellPrice: 125,
    stackable: false,
    description: 'Tight iron rings that turn lethal strikes into bruised ribs.',
    effect: { damageScale: 0.5 },
    effectSummary: '0.5x heart damage taken',
  },
  {
    id: 'plate_cuirass',
    name: 'Tempered Plate Cuirass',
    category: 'armor',
    shop: 'blacksmith',
    minRank: 'C',
    buyPrice: 600,
    sellPrice: 300,
    stackable: false,
    description: 'Masterwork breastplate angled to shed blades and miasma alike.',
    effect: { damageScale: 0.35 },
    effectSummary: '0.35x heart damage taken',
  },

  // ---- Enchantments (Enchantment Workshop — passive modifiers) ----
  {
    id: 'charm_quicksilver',
    name: 'Quicksilver Sigil',
    category: 'enchantment',
    shop: 'enchantments',
    minRank: 'F',
    buyPrice: 110,
    sellPrice: 55,
    stackable: false,
    description: 'A mercury-etched disc that sharpens the moment just before a strike.',
    effect: { reactionBonusMs: 45 },
    effectSummary: '+45ms reaction window on Cliff & Strike',
  },
  {
    id: 'charm_clarity',
    name: 'Lantern of Clarity',
    category: 'enchantment',
    shop: 'enchantments',
    minRank: 'F',
    buyPrice: 120,
    sellPrice: 60,
    stackable: false,
    description: 'A cold-burning pendant that steadies fading words in memory.',
    effect: { memoryTimeScale: 1.2 },
    effectSummary: '+20% memorize time on Apparitions & Regain',
  },
  {
    id: 'charm_swiftstep',
    name: "Wayfarer's Rune",
    category: 'enchantment',
    shop: 'enchantments',
    minRank: 'E',
    buyPrice: 260,
    sellPrice: 130,
    stackable: false,
    description: 'A carved bone charm that lends precious seconds in choking dark.',
    effect: { countdownBonusSec: 6 },
    effectSummary: '+6s on Gather & Maze timers',
  },
  {
    id: 'charm_ward',
    name: 'Bloodstone Ward',
    category: 'enchantment',
    shop: 'enchantments',
    minRank: 'D',
    buyPrice: 450,
    sellPrice: 225,
    stackable: false,
    description: 'A deep red cabochon braided in copper to fortify your resolve.',
    effect: { bonusHearts: 1 },
    effectSummary: '+1 max heart on non-exam quests',
  },

  // ---- Potions (Apothecary — single-use consumables, disabled in Rank Exams) ----
  {
    id: 'potion_mending',
    name: 'Mending Draught',
    category: 'potion',
    shop: 'potions',
    minRank: 'F',
    buyPrice: 35,
    sellPrice: 17,
    stackable: true,
    description: 'A bitter amber brew that closes wounds mid-expedition.',
    effect: { heal: 1 },
    effectSummary: 'Restores 1 heart mid-challenge',
  },
  {
    id: 'potion_focus',
    name: 'Draught of Focus',
    category: 'potion',
    shop: 'potions',
    minRank: 'F',
    buyPrice: 45,
    sellPrice: 22,
    stackable: true,
    description: 'Cool mint vapor that clears the mind when seconds slip away.',
    effect: { timerBonusSec: 10, reactionGraceMs: 60 },
    effectSummary: '+10s timer or +60ms reaction grace',
  },
  {
    id: 'potion_aegis',
    name: 'Aegis Tonic',
    category: 'potion',
    shop: 'potions',
    minRank: 'E',
    buyPrice: 75,
    sellPrice: 37,
    stackable: true,
    description: 'Clouded silver elixir that hardens the air around you once.',
    effect: { shieldCharges: 1 },
    effectSummary: 'Blocks the next heart loss',
  },
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export const QUESTS = [
  {
    id: 'witch',
    title: 'Save the Princess',
    type: 'story',
    minRank: 'F',
    blurb:
      'The cliff, the miasma pond, the apparitions, and the witch awaiting at the stone altar.',
    scenes: ['cliff', 'fall', 'gather', 'apparitions', 'maze', 'altar', 'regain', 'strike'],
    rewards: {
      normal: {
        xp: 110,
        gold: 65,
        guildPoints: 45,
        drops: [
          { itemId: 'witch_ash', qty: 2 },
          { itemId: 'spirit_shard', qty: 1 },
        ],
      },
      hard: {
        xp: 185,
        gold: 130,
        guildPoints: 85,
        drops: [
          { itemId: 'witch_ash', qty: 2 },
          { itemId: 'spirit_shard', qty: 2 },
        ],
      },
      nightmare: {
        xp: 290,
        gold: 240,
        guildPoints: 145,
        drops: [
          { itemId: 'spirit_shard', qty: 3 },
          { itemId: 'grave_dust', qty: 2 },
        ],
      },
    },
  },
  {
    id: 'bosmere_woods',
    title: 'Miasma at the Timberline',
    type: 'contract',
    minRank: 'F',
    blurb:
      'A swift scouting run along Bosmere ridge to thin ambushes, gather herbs, and map the dark paths.',
    scenes: ['cliff', 'gather', 'maze'],
    rewards: {
      normal: {
        xp: 45,
        gold: 40,
        guildPoints: 30,
        drops: [
          { itemId: 'cave_moss', qty: 2 },
          { itemId: 'iron_scrap', qty: 1 },
        ],
      },
      hard: {
        xp: 85,
        gold: 85,
        guildPoints: 55,
        drops: [
          { itemId: 'cave_moss', qty: 2 },
          { itemId: 'iron_scrap', qty: 2 },
        ],
      },
      nightmare: {
        xp: 140,
        gold: 165,
        guildPoints: 95,
        drops: [
          { itemId: 'iron_scrap', qty: 3 },
          { itemId: 'spirit_shard', qty: 1 },
        ],
      },
    },
  },
  {
    id: 'whispering_barrows',
    title: 'The Whispering Barrows',
    type: 'contract',
    minRank: 'F',
    blurb:
      'Old stones humming beneath the hillside. Hold your focus through the whispers and strike the shade.',
    scenes: ['apparitions', 'regain', 'strike'],
    rewards: {
      normal: {
        xp: 60,
        gold: 45,
        guildPoints: 35,
        drops: [
          { itemId: 'grave_dust', qty: 1 },
          { itemId: 'cave_moss', qty: 1 },
        ],
      },
      hard: {
        xp: 110,
        gold: 95,
        guildPoints: 60,
        drops: [
          { itemId: 'grave_dust', qty: 2 },
          { itemId: 'spirit_shard', qty: 1 },
        ],
      },
      nightmare: {
        xp: 175,
        gold: 185,
        guildPoints: 105,
        drops: [
          { itemId: 'spirit_shard', qty: 2 },
          { itemId: 'grave_dust', qty: 2 },
        ],
      },
    },
  },
  {
    id: 'eliminate_the_slimes',
    title: 'Eliminate the Slimes',
    type: 'contract',
    minRank: 'F',
    requiredCategories: ['weapon', 'shield'],
    blurb:
      "Urgent — No squeamish types. Something's got into my cold cellar and it's chewing straight through a month's worth of salted pork and smoked sausage. Bring your boots, a shield, and a sharp blade. Coin and whatever's left of the bastards are yours. — Garrick, Butcher of Bosmere",
    dynamicDropsNote: 'Salvage: up to 10 Slime Cores & 6 Slime Extract',
    scenes: ['slimes'],
    rewards: {
      normal: {
        xp: 65,
        gold: 45,
        guildPoints: 35,
        drops: [],
      },
      hard: {
        xp: 120,
        gold: 95,
        guildPoints: 65,
        drops: [],
      },
      nightmare: {
        xp: 195,
        gold: 180,
        guildPoints: 110,
        drops: [],
      },
    },
  },
  {
    id: 'escort_lithenia',
    title: 'The Road to Lithenia',
    type: 'story',
    minRank: 'E',
    blurb:
      'Guard the royal carriage across the border pass once the Guild deems your blade worthy of Rank E.',
    scenes: ['cliff', 'fall', 'maze', 'strike'],
    rewards: {
      normal: {
        xp: 95,
        gold: 115,
        guildPoints: 70,
        drops: [
          { itemId: 'iron_scrap', qty: 2 },
          { itemId: 'spirit_shard', qty: 1 },
        ],
      },
      hard: {
        xp: 165,
        gold: 210,
        guildPoints: 115,
        drops: [
          { itemId: 'spirit_shard', qty: 2 },
          { itemId: 'witch_ash', qty: 2 },
        ],
      },
      nightmare: {
        xp: 260,
        gold: 360,
        guildPoints: 175,
        drops: [
          { itemId: 'spirit_shard', qty: 3 },
          { itemId: 'grave_dust', qty: 3 },
        ],
      },
    },
  },
  // ---- Individual Save the Princess Stage Practice Quests ----
  ...[
    {
      id: 'witch_stage_cliff',
      title: 'Top of the Cliff',
      scene: 'cliff',
      stageStatHint: 'Reflexes',
      blurb: 'Face the gunman on the cliff edge and practice your directional reaction dodges.',
    },
    {
      id: 'witch_stage_fall',
      title: 'Down the Cliff',
      scene: 'fall',
      stageStatHint: 'Agility',
      blurb: 'Catch branches mid-fall to brake your descent right as the countdown nears zero.',
    },
    {
      id: 'witch_stage_gather',
      title: 'The Cave Entrance',
      scene: 'gather',
      stageStatHint: 'Perception',
      blurb: 'Scan shifting numbers inside the encroaching miasma before time runs out.',
    },
    {
      id: 'witch_stage_apparitions',
      title: 'Inside the Cave',
      scene: 'apparitions',
      stageStatHint: 'Willpower',
      blurb: 'Hold emerging words in memory through whispering apparitions and recall them in order.',
    },
    {
      id: 'witch_stage_maze',
      title: 'The Maze in the Cave Depths',
      scene: 'maze',
      stageStatHint: 'Focus',
      blurb: 'Count word lengths rapidly under rising pressure in the dark corridors.',
    },
    {
      id: 'witch_stage_regain',
      title: 'Regain Your Body',
      scene: 'regain',
      stageStatHint: 'Willpower',
      blurb: 'Memorize escalating word sets and pick them cleanly from the witch’s illusions.',
    },
    {
      id: 'witch_stage_strike',
      title: 'Kill the Witch',
      scene: 'strike',
      stageStatHint: 'Reflexes',
      blurb: 'Wait out the altar feints and strike cleanly on each sudden red flash.',
    },
  ].map((s) => ({
    id: s.id,
    title: s.title,
    type: 'practice',
    parentQuestId: 'witch',
    practiceStage: true,
    stageStatHint: s.stageStatHint,
    minRank: 'F',
    blurb: s.blurb,
    scenes: [s.scene],
    rewards: {
      normal: { xp: 15, gold: 5, guildPoints: 8, drops: [] },
      hard: { xp: 28, gold: 10, guildPoints: 15, drops: [] },
      nightmare: { xp: 45, gold: 15, guildPoints: 25, drops: [] },
    },
  })),
];

export const QUEST_BY_ID = Object.fromEntries(QUESTS.map((quest) => [quest.id, quest]));

/**
 * Sequential difficulty unlock rule enforced identically on server and client.
 * - Requires player rank >= quest.minRank
 * - normal: always unlocked when rank meets minRank
 * - hard: requires normal cleared for this quest
 * - nightmare: requires hard cleared for this quest
 */
export function isDifficultyUnlocked(questId, difficulty, clearedSet, playerRank = 'F') {
  const quest = QUEST_BY_ID[questId];
  if (!quest) return false;
  if (rankIndex(playerRank) < rankIndex(quest.minRank)) return false;
  if (quest.practiceStage) return DIFFICULTY_ORDER.includes(difficulty);
  if (difficulty === 'normal') return true;
  if (difficulty === 'hard') return clearedSet.has(`${questId}:normal`);
  if (difficulty === 'nightmare') return clearedSet.has(`${questId}:hard`);
  return false;
}

const CATEGORY_REQ_LABEL = {
  weapon: 'a Sword',
  shield: 'a Shield',
  armor: 'Armor',
  enchantment: 'an Enchantment',
};

/**
 * Returns any required item categories missing from the player's inventory for a quest.
 * Accepts rows shaped like `{ id, category, quantity }` or `{ item_id, quantity }`.
 */
export function getMissingQuestRequirements(questId, inventoryItems = []) {
  const quest = QUEST_BY_ID[questId];
  const reqs = quest?.requiredCategories;
  if (!Array.isArray(reqs) || reqs.length === 0) return [];

  const ownedCategories = new Set();
  for (const entry of inventoryItems) {
    if (!entry || (Number(entry.quantity) || 0) <= 0) continue;
    const def = entry.category ? entry : ITEM_BY_ID[entry.item_id || entry.id];
    if (def?.category) ownedCategories.add(def.category);
  }

  return reqs
    .filter((category) => !ownedCategories.has(category))
    .map((category) => ({
      category,
      label: CATEGORY_REQ_LABEL[category] || category,
    }));
}

/**
 * Scale individual practice stage gold down based on heart damage taken.
 * Any damage taken strictly reduces the gold earned; full damage yields 0.
 */
export function computePracticeGold(baseGold, damageTaken = 0, maxHearts = 4) {
  const base = Math.max(0, Math.round(Number(baseGold) || 0));
  if (base === 0) return 0;
  const dmg = Math.max(0, Number(damageTaken) || 0);
  const maxH = Math.max(1, Number(maxHearts) || 4);
  if (dmg <= 0) return base;
  if (dmg >= maxH) return 0;
  return Math.max(0, Math.min(base - 1, Math.round(base * (1 - dmg / maxH))));
}

export const SHOP_META = {
  blacksmith: {
    id: 'blacksmith',
    title: "Bram's Forge",
    subtitle: 'Weapons, Shields & Armor',
    greeting:
      'Keep your edge honest and your straps tight. Steel buys breathing room—except inside a Rank Trial.',
  },
  potions: {
    id: 'potions',
    title: 'The Quiet Mortar',
    subtitle: 'Apothecary & Draughts',
    greeting:
      'Corked tight and bitter as winter. Bring me moss or dust from the barrows and I will pay fair coin.',
  },
  enchantments: {
    id: 'enchantments',
    title: 'Moonthread Workshop',
    subtitle: 'Passive Runes & Wards',
    greeting:
      'Small brass, quiet math, and borrowed seconds. Wear only one charm at a time—two argue with each other.',
  },
};
