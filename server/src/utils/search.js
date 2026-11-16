// Server-side instant search for paged lists (AGENTS.md "Instant search"): case-insensitive, every
// typed word must match one of the searchable fields, in any order.
export const SEARCH_MAX_LENGTH = 100;
const MAX_WORDS = 8;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// One case-insensitive pattern per word of the query.
export function searchPatterns(text = '') {
  return text.trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS).map((word) => new RegExp(escapeRegex(word), 'i'));
}

// `conditionFor(pattern)` returns the Mongo condition for one word (usually an `$or` over fields);
// every word must match, so the conditions are combined with `$and`. No query → null.
export async function matchEveryWord(text, conditionFor) {
  const patterns = searchPatterns(text);
  if (!patterns.length) return null;
  return { $and: await Promise.all(patterns.map(conditionFor)) };
}
