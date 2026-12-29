import type { Card } from '../types';

// Reserved exact/versioned markers, stored in the existing authenticated card tags.
// Do not treat user-created labels like "favorite", "deck:travel" or malformed markers as metadata.
const PREFIX = '__sumitomo_library_v1__';
export const FAVORITE_TAG = `${PREFIX}favorite`;
const DECK_PREFIX = `${PREFIX}deck:`;
export const MAX_LIBRARY_SELECTION = 40;
const hasControlCharacter = (value: string) => Array.from(value).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);

export function normalizeDeckName(name: string): string {
  const clean = name.normalize('NFC').trim();
  if (!clean || clean.length > 50 || hasControlCharacter(clean)) throw new Error('Invalid deck name');
  return clean;
}
export function deckTag(name: string): string { return DECK_PREFIX + encodeURIComponent(normalizeDeckName(name)); }
export function getDeckName(tag: string): string | null {
  if (!tag.startsWith(DECK_PREFIX)) return null;
  try {
    const name = decodeURIComponent(tag.slice(DECK_PREFIX.length));
    return deckTag(name) === tag ? name : null;
  } catch { return null; }
}
export const isLibraryMarker = (tag: string) => tag === FAVORITE_TAG || getDeckName(tag) !== null;
export const ordinaryTags = (tags: string[]) => tags.filter(t => !isLibraryMarker(t));
export const cardIsFavorite = (card: Card) => card.tags.includes(FAVORITE_TAG);
export const cardDeckNames = (card: Card) => card.tags.flatMap(tag => { const name = getDeckName(tag); return name === null ? [] : [name]; });
export function deriveLibraryDecks(cards: Card[]): { name: string; tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const card of cards) for (const tag of new Set(card.tags)) {
    if (getDeckName(tag) !== null) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  return [...counts].map(([tag, count]) => ({ name: getDeckName(tag)!, tag, count })).sort((a, b) => a.name.localeCompare(b.name));
}
export type LibraryTagAction =
  | { kind: 'favorite'; add: boolean }
  | { kind: 'deck'; add: boolean; name: string }
  | { kind: 'tag'; add: boolean; name: string };

export function normalizeOrdinaryTag(tag: string): string {
  const value = tag.trim();
  if (!value || value.length > 80 || (hasControlCharacter(value) || value.includes(',')) || isLibraryMarker(value)) throw new Error('Invalid tag');
  return value;
}
export function applyLibraryTagAction(tags: string[], action: LibraryTagAction): string[] {
  const tag = action.kind === 'favorite' ? FAVORITE_TAG : action.kind === 'deck' ? deckTag(action.name) : normalizeOrdinaryTag(action.name);
  return action.add ? (tags.includes(tag) ? [...tags] : [...tags, tag]) : tags.filter(value => value !== tag);
}
export function mergeEditedTags(latestTags: string[], displayedTags: string[]): string[] {
  // Preserve all valid metadata markers from the latest owned row, not a stale edit snapshot.
  const normal = displayedTags.map(tag => normalizeOrdinaryTag(tag));
  return [...new Set([...normal, ...latestTags.filter(isLibraryMarker)])];
}
