/*
 * Automatic icon by item name — mirrors suggest_icon() in
 * backend/app/services/maintenance_icons.py. The library itself (emojis +
 * keywords) is downloaded from the server, so there is a single source of truth.
 */

const WORD_RE = /[\p{L}\p{N}]+/gu;
const words = (text) => (String(text || '').toLocaleLowerCase().match(WORD_RE) || []);

function wordMatches(nameWord, kwWord, prefixes) {
  const candidates = [nameWord];
  if (nameWord.length > 1 && prefixes.includes(nameWord[0])) candidates.push(nameWord.slice(1));
  return candidates.some((w) => w === kwWord || (kwWord.length >= 3 && w.startsWith(kwWord)));
}

function keywordMatches(nameWords, kwWords, prefixes) {
  for (let i = 0; i + kwWords.length <= nameWords.length; i += 1) {
    if (kwWords.every((kw, j) => wordMatches(nameWords[i + j], kw, prefixes))) return true;
  }
  return false;
}

function bestMatch(nameWords, entries, prefixes) {
  let best = null;
  let bestLen = 0;
  for (const entry of entries) {
    for (const kw of entry.keywords) {
      const kwWords = words(kw);
      const score = kwWords.reduce((n, w) => n + w.length, 0);
      if (kwWords.length && score > bestLen && keywordMatches(nameWords, kwWords, prefixes)) {
        best = entry.emoji;
        bestLen = score;
      }
    }
  }
  return best;
}

export const FALLBACK_ICONS = { supply: '🛒', issue: '🛠️' };

/* library = { icons: [{ emoji, label, group, keywords }], defaults, prefixes } */
export function suggestIcon(name, kind, library) {
  const defaults = library?.defaults || FALLBACK_ICONS;
  const icons = library?.icons || [];
  const prefixes = library?.prefixes || '';
  const nameWords = words(name);
  if (!nameWords.length) return defaults[kind] || defaults.supply;
  return (
    bestMatch(nameWords, icons.filter((e) => e.group === kind), prefixes) ||
    bestMatch(nameWords, icons, prefixes) ||
    defaults[kind] ||
    defaults.supply
  );
}
