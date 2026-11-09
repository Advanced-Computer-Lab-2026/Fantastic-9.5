// Instant-search helpers shared by every list. A query matches an item when each word in it
// appears, ignoring case and accents, somewhere in the item's searchable text. This is the
// same behaviour as the course picker on the create-offering page.

export function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase()
    .trim();
}

// `fields` may mix strings, numbers, null and arrays; anything missing is ignored.
export function matchesSearch(query, ...fields) {
  const words = normalizeSearch(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = normalizeSearch(fields.flat(Infinity).filter((field) => field != null).join(' '));
  return words.every((word) => text.includes(word));
}

// "3 of 12 students" while searching, "12 students" otherwise.
export function searchSummary(query, shown, total, noun) {
  const label = total === 1 ? noun.singular : noun.plural;
  return normalizeSearch(query) ? `${shown} of ${total} ${noun.plural}` : `${total} ${label}`;
}
