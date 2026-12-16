// Original word lists for the memory and counting challenges. Dark and woodland,
// lowercase, no duplicates. Words are grouped by length when the module loads, so
// the maze can ask for "a word with exactly 9 letters".

import { shuffle } from './util.js';

const ALL = [
  // 5
  'ember', 'ghost', 'raven', 'ashen', 'bones', 'cloak', 'crypt', 'curse', 'flint', 'gloom',
  'grave', 'hazel', 'moths', 'night', 'quill', 'runes', 'shade', 'smoke', 'spell', 'stone',
  'thorn', 'vault', 'witch', 'brook', 'cedar', 'torch', 'ivory', 'moors', 'sable', 'tarot',
  'wisps',
  // 6
  'shadow', 'spirit', 'forest', 'willow', 'hollow', 'cavern', 'tunnel', 'candle', 'cursed',
  'ritual', 'potion', 'cobweb', 'dagger', 'hunter', 'silent', 'frozen', 'mirror', 'wicked',
  'chains', 'broken', 'wander', 'secret', 'sorrow', 'gleams', 'owlets', 'swamps',
  // 7
  'ancient', 'whisper', 'lantern', 'bramble', 'thicket', 'shackle', 'miasma', 'moonlit',
  'crimson', 'darkest', 'fortune', 'ghostly', 'haunted', 'serpent', 'twisted', 'nettles',
  'lichens', 'mourner', 'cobwebs', 'blasted', 'howling', 'bewitch',
  // 8
  'twilight', 'graveyard', 'midnight', 'darkness', 'moonbeam', 'wildwood', 'shadowed',
  'whispers', 'cauldron', 'banshees', 'ravening', 'hungered', 'silvered', 'starless',
  'forsaken', 'ghoulish', 'witchery', 'mourning', 'wandered', 'gloaming',
  // 9
  'nightfall', 'tombstone', 'wolfsbane', 'brimstone', 'sacrifice', 'nightmare', 'moonlight',
  'wanderers', 'blackened', 'enchanted', 'deathless', 'spellbook', 'unearthed', 'shadowing',
  // 10
  'nightshade', 'graveyards', 'werewolves', 'foreboding', 'apparition', 'candlewick',
  'whispering', 'enchanting', 'blackthorn', 'wanderings', 'hobgoblins', 'shadowland',
  // 11
  'candlelight', 'shadowlands', 'gravestones', 'nightmarish', 'unforgotten', 'heartbroken',
  'enchantress', 'nightwander', 'witchcrafts', 'wildflowers', 'thunderbolt', 'bewildering',
  // 12
  'thunderstorm', 'enchantments', 'bloodthirsty', 'mysteriously', 'nightwalkers',
  'sleepwalkers', 'candlesticks', 'moonlighters', 'spellbinders', 'wildernesses',
  'thunderclaps',
];

export const WORDS = [...new Set(ALL)];

const byLength = new Map();
for (const word of WORDS) {
  if (!byLength.has(word.length)) byLength.set(word.length, []);
  byLength.get(word.length).push(word);
}

/** A random word with exactly `length` letters, avoiding any in `exclude`. */
export function wordOfLength(length, exclude = new Set()) {
  const pool = (byLength.get(length) ?? []).filter((w) => !exclude.has(w));
  const from = pool.length ? pool : byLength.get(length);
  return from[Math.floor(Math.random() * from.length)];
}

/** `count` distinct words no longer than `maxLength`, avoiding any in `exclude`. */
export function pickWords(count, { maxLength = 99, exclude = new Set() } = {}) {
  const fits = WORDS.filter((w) => w.length <= maxLength);
  const fresh = shuffle(fits.filter((w) => !exclude.has(w)));
  const used = fresh.length >= count ? fresh : shuffle(fits);
  return used.slice(0, count);
}
