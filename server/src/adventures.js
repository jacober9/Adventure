import { QUESTS } from '../../shared/catalog.js';

/** Catalog of adventures derived from the shared catalog. */
export const ADVENTURE_CATALOG = QUESTS.map((quest) => ({
  id: quest.id,
  title: quest.title,
  open: quest.minRank === 'F',
  blurb: quest.blurb,
  minRank: quest.minRank,
  type: quest.type,
}));
