// Master Cognitive Stat Registry & Stage-to-Stat Mapping.
// Single source of truth imported by both server/src/ (to seed stat_definitions)
// and js/ (for Identify Orb rendering, telemetry tagging, and "Train This ->" links).

export const STAT_CLUSTERS = {
  baseline: 'Baseline',
  control_dexterity: 'Control & Dexterity',
  perception_spatial: 'Perception & Spatial',
  logic_flexibility: 'Logic & Flexibility',
  bonus: 'Bonus',
};

export const STAT_CLUSTER_ORDER = [
  'baseline',
  'control_dexterity',
  'perception_spatial',
  'logic_flexibility',
  'bonus',
];

export const STAT_DEFINITIONS = [
  // ---- 5 Baseline Stats (calibrated by Save the Princess) ----
  {
    stat_key: 'reaction_speed',
    display_label: 'Reaction Speed',
    guild_alias: 'Reflexes',
    cluster: 'baseline',
    is_baseline: true,
    sort_order: 1,
    metric_label: 'Median Reaction',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'How rapidly you respond to sudden visual threats and decisive strike cues.',
  },
  {
    stat_key: 'timing_precision',
    display_label: 'Timing & Precision',
    guild_alias: 'Agility',
    cluster: 'baseline',
    is_baseline: true,
    sort_order: 2,
    metric_label: 'Avg Stop Delta',
    metric_unit: 'pts',
    lower_is_better: true,
    lore_hint: 'How cleanly you trigger actions under moving countdown pressure.',
  },
  {
    stat_key: 'visual_scanning',
    display_label: 'Visual Scanning',
    guild_alias: 'Perception',
    cluster: 'baseline',
    is_baseline: true,
    sort_order: 3,
    metric_label: 'Median Scan',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'How swiftly you spot true targets hidden inside shifting visual clutter.',
  },
  {
    stat_key: 'working_memory',
    display_label: 'Working Memory',
    guild_alias: 'Willpower',
    cluster: 'baseline',
    is_baseline: true,
    sort_order: 4,
    metric_label: 'Recall Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'How reliably you hold, order, and recognize sequences under interference.',
  },
  {
    stat_key: 'processing_speed',
    display_label: 'Processing Speed',
    guild_alias: 'Focus',
    cluster: 'baseline',
    is_baseline: true,
    sort_order: 5,
    metric_label: 'Median Word Time',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'How quickly and accurately you evaluate symbols, text, and counts.',
  },

  // ---- Control, Pacing & Dexterity ----
  {
    stat_key: 'impulse_control',
    display_label: 'Impulse Control',
    guild_alias: 'Composure',
    cluster: 'control_dexterity',
    is_baseline: false,
    sort_order: 10,
    metric_label: 'Inhibition Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Holding back a strike on feints, decoys, and conflicting cues.',
  },
  {
    stat_key: 'visuomotor_precision',
    display_label: 'Visuomotor Precision',
    guild_alias: 'Finesse',
    cluster: 'control_dexterity',
    is_baseline: false,
    sort_order: 11,
    metric_label: 'Path Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Steady continuous cursor control through narrow lockpick or rune channels.',
  },
  {
    stat_key: 'sustained_attention',
    display_label: 'Sustained Attention',
    guild_alias: 'Resolve',
    cluster: 'control_dexterity',
    is_baseline: false,
    sort_order: 12,
    metric_label: 'Vigilance Stability',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Maintaining sharp accuracy across long watches without late-run fatigue.',
  },

  // ---- Perception & Spatial Awareness ----
  {
    stat_key: 'object_tracking',
    display_label: 'Object Tracking',
    guild_alias: "Hunter's Eye",
    cluster: 'perception_spatial',
    is_baseline: false,
    sort_order: 20,
    metric_label: 'Track Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Following multiple moving targets simultaneously through swirling clutter.',
  },
  {
    stat_key: 'peripheral_awareness',
    display_label: 'Peripheral Awareness',
    guild_alias: 'Sixth Sense',
    cluster: 'perception_spatial',
    is_baseline: false,
    sort_order: 21,
    metric_label: 'Flank Reaction',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Catching brief flank threats while your focus stays anchored mid-screen.',
  },
  {
    stat_key: 'spatial_reasoning',
    display_label: 'Spatial Reasoning',
    guild_alias: 'Navigation',
    cluster: 'perception_spatial',
    is_baseline: false,
    sort_order: 22,
    metric_label: 'Solve Speed',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Mental rotation, map orientation, and fitting shattered rune seals.',
  },

  // ---- Logic, Flexibility & Applied Skills ----
  {
    stat_key: 'cognitive_flexibility',
    display_label: 'Cognitive Flexibility',
    guild_alias: 'Tactics',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 30,
    metric_label: 'Switch Cost',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Adapting cleanly between shifting rules mid-encounter with minimal lag.',
  },
  {
    stat_key: 'divided_attention',
    display_label: 'Divided Attention',
    guild_alias: 'Alertness',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 31,
    metric_label: 'Dual-Task Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Splitting steady focus across two simultaneous duties under pressure.',
  },
  {
    stat_key: 'pattern_recognition',
    display_label: 'Pattern Recognition',
    guild_alias: 'Insight',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 32,
    metric_label: 'Pattern Speed',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Spotting underlying sequences, anomalies, and mimic tells rapidly.',
  },
  {
    stat_key: 'lexical_speed',
    display_label: 'Verbal / Lexical Speed',
    guild_alias: 'Arcana',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 33,
    metric_label: 'Decode Speed',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Rapid word decoding, spelling accuracy, and incantation unscrambling.',
  },
  {
    stat_key: 'numeric_estimation',
    display_label: 'Numeric Estimation',
    guild_alias: 'Appraisal',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 34,
    metric_label: 'Estimation Accuracy',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Quick mental math, reagent ratios, and bundle value comparisons.',
  },
  {
    stat_key: 'risk_calibration',
    display_label: 'Risk Calibration',
    guild_alias: 'Judgment',
    cluster: 'logic_flexibility',
    is_baseline: false,
    sort_order: 35,
    metric_label: 'Calibration Index',
    metric_unit: '%',
    lower_is_better: false,
    lore_hint: 'Weighing speed vs. accuracy and knowing when to pull out of danger.',
  },

  // ---- Bonus ----
  {
    stat_key: 'rhythm_timing',
    display_label: 'Rhythm & Audio Timing',
    guild_alias: 'Cadence',
    cluster: 'bonus',
    is_baseline: false,
    sort_order: 40,
    metric_label: 'Beat Offset',
    metric_unit: 'ms',
    lower_is_better: true,
    lore_hint: 'Matching rhythmic forge strikes or enchanted pulses with visual fallback.',
  },
];

export const STAT_BY_KEY = Object.fromEntries(STAT_DEFINITIONS.map((s) => [s.stat_key, s]));

export const BASELINE_STAT_KEYS = STAT_DEFINITIONS.filter((s) => s.is_baseline).map(
  (s) => s.stat_key,
);

export const STAGE_STAT_MAP = {
  cliff: {
    label: 'Top of the Cliff',
    primaryStat: 'reaction_speed',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  fall: {
    label: 'Down the Cliff',
    primaryStat: 'timing_precision',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  gather: {
    label: 'The Cave Entrance',
    primaryStat: 'visual_scanning',
    secondaryStat: 'processing_speed',
    secondaryWeight: 0.35,
    isClutchStage: false,
  },
  apparitions: {
    label: 'Inside the Cave',
    primaryStat: 'working_memory',
    secondaryStat: 'visual_scanning',
    secondaryWeight: 0.3,
    isClutchStage: false,
  },
  maze: {
    label: 'The Maze in the Cave Depths',
    primaryStat: 'processing_speed',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  regain: {
    label: 'Regain Your Body',
    primaryStat: 'working_memory',
    secondaryStat: 'processing_speed',
    secondaryWeight: 0.25,
    isClutchStage: false,
  },
  strike: {
    label: 'Kill the Witch',
    primaryStat: 'reaction_speed',
    secondaryStat: 'timing_precision',
    secondaryWeight: 0.35,
    isClutchStage: true,
  },
  slimes: {
    label: "The Butcher's Cellar",
    primaryStat: 'divided_attention',
    secondaryStat: 'reaction_speed',
    secondaryWeight: 0.4,
    isClutchStage: false,
  },
};

/**
 * Resolve stage -> stat mapping for built-in or future plug-and-play minigames.
 * Future minigames can either add an entry to STAGE_STAT_MAP or pass an override object.
 */
export function getStageMapping(stageKey, override = null) {
  if (STAGE_STAT_MAP[stageKey]) {
    const base = STAGE_STAT_MAP[stageKey];
    if (!override) return base;
    return {
      ...base,
      primaryStat: override.primaryStat || base.primaryStat,
      secondaryStat: override.secondaryStat !== undefined ? override.secondaryStat : base.secondaryStat,
      secondaryWeight:
        override.secondaryWeight !== undefined ? override.secondaryWeight : base.secondaryWeight,
      isClutchStage:
        override.isClutchStage !== undefined ? override.isClutchStage : base.isClutchStage,
    };
  }
  return {
    label: override?.label || stageKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    primaryStat: override?.primaryStat || 'processing_speed',
    secondaryStat: override?.secondaryStat || null,
    secondaryWeight: override?.secondaryWeight ?? (override?.secondaryStat ? 0.3 : 0),
    isClutchStage: Boolean(override?.isClutchStage),
  };
}

export const RANK_BENCHMARKS = {
  E: 58,
  D: 68,
  C: 76,
  B: 83,
  A: 89,
  S: 95,
};

/** Recommended quest IDs per stat for "Train This ->" deep links to the Quest Board. */
export const QUEST_TRAINING_MAP = {
  reaction_speed: ['eliminate_the_slimes', 'bosmere_woods', 'whispering_barrows', 'witch'],
  timing_precision: ['witch', 'escort_lithenia'],
  visual_scanning: ['bosmere_woods', 'witch'],
  working_memory: ['whispering_barrows', 'witch'],
  processing_speed: ['bosmere_woods', 'witch'],
  impulse_control: ['whispering_barrows', 'witch'],
  visuomotor_precision: ['escort_lithenia', 'witch'],
  sustained_attention: ['witch', 'escort_lithenia'],
  object_tracking: ['bosmere_woods', 'witch'],
  peripheral_awareness: ['bosmere_woods', 'escort_lithenia'],
  spatial_reasoning: ['bosmere_woods', 'witch'],
  cognitive_flexibility: ['whispering_barrows', 'witch'],
  divided_attention: ['eliminate_the_slimes', 'escort_lithenia', 'witch'],
  pattern_recognition: ['bosmere_woods', 'whispering_barrows'],
  lexical_speed: ['bosmere_woods', 'witch'],
  numeric_estimation: ['bosmere_woods', 'witch'],
  risk_calibration: ['witch', 'whispering_barrows'],
  rhythm_timing: ['escort_lithenia', 'witch'],
};
