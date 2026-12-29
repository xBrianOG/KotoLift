import { db } from '../db';
import type { Card } from '../types';
import type { StoredStudyState } from '../types/study';
import { getStoredUser } from './auth';
import { editOwnedCardTags } from './cards';
import { applyLibraryTagAction, MAX_LIBRARY_SELECTION, type LibraryTagAction } from './libraryTags';

const ownerMatches = (owner: string) => getStoredUser()?.id === owner;
const hasLanguage = (card: Card, language: string) => Boolean((card.translations?.[language] || (language === 'ja' ? card.jaText : language === 'en' ? card.enText : language === 'es' ? card.esText : '') || (language === card.sourceLang ? card.sourceText : ''))?.trim());

/** A difficult card has a reviewed direction whose latest SRS rating was Again.
 * New states also have intervalDays=0, so require a real updatedAt and available languages.
 */
export function difficultCardIds(owner: string, cards: Card[], states: StoredStudyState[]): Set<string> {
  const byId = new Map(cards.map(card => [card.id, card]));
  return new Set(states.flatMap(state => {
    const card = byId.get(state.cardId);
    return state.ownerId === owner && state.updatedAt > 0 && state.intervalDays === 0 && card && state.promptLang !== state.answerLang && hasLanguage(card, state.promptLang) && hasLanguage(card, state.answerLang) ? [card.id] : [];
  }));
}

export async function loadDifficultCardIds(owner: string, cards: Card[]): Promise<Set<string>> {
  if (!ownerMatches(owner)) throw new Error('Session changed');
  const states = await db.studyReviews.where('ownerId').equals(owner).toArray();
  if (!ownerMatches(owner)) throw new Error('Session changed');
  return difficultCardIds(owner, cards, states);
}

async function updateDownloadedTags(owner: string, card: Card): Promise<void> {
  if (!ownerMatches(owner)) return;
  // Do not seed an unsigned/unverified cache. Only merge tag acknowledgements into an existing scoped row.
  await db.transaction('rw', db.studyCards, async () => {
    if (!ownerMatches(owner)) return;
    const cached = await db.studyCards.get([owner, card.id]);
    if (cached && ownerMatches(owner)) await db.studyCards.put({ ...cached, card: { ...cached.card, tags: card.tags } });
  });
}
export type LibraryMutationResult = { confirmed: Card[]; changed: number; failed: string[]; skipped: string[] };
/** Run bounded, independent, idempotent tag changes. Never adopt a new logged-in owner mid-operation.
 * A failed acknowledgment is reported as unconfirmed, not blindly retried.
 */
export async function mutateLibraryCards(
  owner: string, selectedIds: string[], action: LibraryTagAction,
  onProgress?: (done: number, total: number) => void, shouldContinue = () => true,
): Promise<LibraryMutationResult> {
  const ids = [...new Set(selectedIds)];
  if (ids.length > MAX_LIBRARY_SELECTION) throw new Error('Too many selected cards');
  // Validate target before any card write.
  applyLibraryTagAction([], action);
  const result: LibraryMutationResult = { confirmed: [], changed: 0, failed: [], skipped: [] };
  for (let index = 0; index < ids.length; index++) {
    if (!ownerMatches(owner) || !shouldContinue()) { result.skipped.push(...ids.slice(index)); break; }
    try {
      const updated = await editOwnedCardTags(owner, ids[index], tags => applyLibraryTagAction(tags, action));
      if (!ownerMatches(owner)) { result.skipped.push(...ids.slice(index)); break; }
      result.confirmed.push(updated.card);
      if (updated.changed) result.changed++;
      try { await updateDownloadedTags(owner, updated.card); } catch { /* Remote acknowledgment is still valid. Cache can refresh later. */ }
    } catch {
      if (!ownerMatches(owner)) { result.skipped.push(...ids.slice(index)); break; }
      result.failed.push(ids[index]);
    }
    onProgress?.(index + 1, ids.length);
  }
  return result;
}
