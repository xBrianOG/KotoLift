import 'fake-indexeddb/auto';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Card } from '../src/types';
import { db } from '../src/db';
import { editOwnedCardTags, getOwnedCard, updateCard } from '../src/services/cards';
import { mutateLibraryCards, difficultCardIds, loadDifficultCardIds } from '../src/services/cardLibrary';
import { applyLibraryTagAction, deckTag, getDeckName, ordinaryTags, cardIsFavorite, cardDeckNames, deriveLibraryDecks, FAVORITE_TAG, mergeEditedTags, MAX_LIBRARY_SELECTION } from '../src/services/libraryTags';
import { newStudyState, scheduleRating } from '../src/services/studyScheduling';
const auth = vi.hoisted(() => ({ owner: 'alice' }));
vi.mock('../src/services/auth', () => ({ getStoredUser: () => ({ id: auth.owner }), getAuthHeaders: () => ({ Authorization: 'Bearer fixture-' + auth.owner }) }));

const card = (id: string, tags: string[] = []): Card => ({ id, sourceText: '猫', sourceLang: 'ja', jaText: '猫', enText: 'cat', esText: 'gato', translations: { ja: '猫', en: 'cat', es: 'gato' }, tags, notes: 'keep notes', createdAt: 123 });
const serverRow = (id: string, owner = 'alice', tags: string[] = []) => ({ id, user_id: owner, front: '猫', back: '{"ja":"猫","en":"cat","es":"gato"}', ja: '猫', en: 'cat', es: 'gato', source_lang: 'ja', category: 'original category', notes: 'keep notes', tags, created_at: new Date(123).toISOString() });
let rows: Record<string, ReturnType<typeof serverRow>>;
let failId = '', switchDuringRead = false;
let writes: { id: string; body: Record<string, unknown> }[];
function response(json: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } })); }
function route(input: RequestInfo | URL, options?: RequestInit) {
  const url = new URL(String(input)), id = decodeURIComponent(url.pathname.split('/').at(-1)!);
  const row = rows[id];
  const owner = (options?.headers as Record<string, string>).Authorization.replace('Bearer fixture-', '');
  if (!row || row.user_id !== owner) return response({ error: 'Card not found' }, 404);
  if (options?.method === 'PUT') {
    const body = JSON.parse(String(options.body));
    writes.push({ id, body });
    if (failId === id) return response({ error: 'Unavailable' }, 500);
    rows[id] = { ...row, ...body };
    return response({ flashcard: rows[id] });
  }
  if (switchDuringRead) auth.owner = 'bob';
  return response({ flashcard: row });
}
beforeEach(async () => {
  auth.owner = 'alice'; rows = { a: serverRow('a', 'alice', ['existing', 'favorite']), b: serverRow('b'), c: serverRow('c'), x: serverRow('x', 'bob') };
  failId = ''; switchDuringRead = false; writes = [];
  await Promise.all(db.tables.map(table => table.clear()));
  vi.stubGlobal('fetch', vi.fn(route));
});
afterEach(() => vi.unstubAllGlobals());

describe('metadata-backed card library', () => {
  it('distinguishes actual reserved markers from normal tags and invalid deck encodings', () => {
    const first = deckTag(' 日本語 旅行 ');
    expect(getDeckName(first)).toBe('日本語 旅行');
    const invalid = '__sumitomo_library_v1__deck:%ZZ';
    const tags = ['favorite', 'deck:travel', invalid, first, FAVORITE_TAG];
    expect(ordinaryTags(tags)).toEqual(['favorite', 'deck:travel', invalid]);
    expect(cardIsFavorite(card('a', tags))).toBe(true);
    expect(cardDeckNames(card('a', tags))).toEqual(['日本語 旅行']);
    expect(deriveLibraryDecks([card('a', tags), card('b', [first, first])])).toEqual([{ name: '日本語 旅行', tag: first, count: 2 }]);
    expect(applyLibraryTagAction(tags, { kind: 'deck', add: false, name: '日本語 旅行' })).toEqual(['favorite', 'deck:travel', invalid, FAVORITE_TAG]);
  });
  it('fetches latest owned tags and PUTs only tags, preserving other fields, category, notes and review history', async () => {
    const state = { ...newStudyState('a','ja','en',100), ownerId: 'alice', intervalDays: 6, updatedAt: 100 };
    await db.studyReviews.put(state);
    await db.studyCards.put({ ownerId: 'alice', id: 'a', card: card('a', ['cached-old']) });
    await db.studyCards.put({ ownerId: 'bob', id: 'a', card: card('a', ['bob-only']) });
    const before = rows.a;
    const result = await mutateLibraryCards('alice', ['a'], { kind: 'favorite', add: true });
    expect(result.changed).toBe(1);
    expect(result.failed).toEqual([]);
    expect(writes).toEqual([{ id: 'a', body: { tags: ['existing','favorite', FAVORITE_TAG], user_id: 'alice' } }]);
    expect(rows.a).toEqual({ ...before, tags: ['existing','favorite',FAVORITE_TAG] });
    expect(await db.studyReviews.get(['alice','a','ja','en'])).toEqual(state);
    expect((await db.studyCards.get(['alice','a']))?.card.tags).toEqual(['existing','favorite',FAVORITE_TAG]);
    expect((await db.studyCards.get(['bob','a']))?.card.tags).toEqual(['bob-only']);
    const second = await editOwnedCardTags('alice','a', tags => applyLibraryTagAction(tags,{kind:'favorite',add:true}));
    expect(second.changed).toBe(false); expect(writes).toHaveLength(1);
  });
  it('reports partial failures without retrying writes or deleting/replacing unrelated tags', async () => {
    failId = 'b';
    const result = await mutateLibraryCards('alice',['a','b','a','c'],{kind:'deck',add:true,name:'Travel'});
    expect(result.confirmed.map(c => c.id)).toEqual(['a','c']);
    expect(result.changed).toBe(2); expect(result.failed).toEqual(['b']); expect(result.skipped).toEqual([]);
    expect(writes.map(r=>r.id)).toEqual(['a','b','c']);
    expect(rows.a.tags).toEqual(['existing','favorite',deckTag('Travel')]);
    expect(rows.b.tags).toEqual([]);
  });
  it('stops across account changes and never writes with a new login', async () => {
    const result = await mutateLibraryCards('alice',['a','b','c'],{kind:'tag',add:true,name:'study'},()=>{auth.owner='bob';});
    expect(result.confirmed.map(c=>c.id)).toEqual(['a']);
    expect(result.skipped).toEqual(['b','c']);
    expect(writes.map(r=>r.id)).toEqual(['a']);
    expect(rows.x.tags).toEqual([]);
  });
  it('aborts before a mutation when account changes during read or a different owner is requested', async () => {
    switchDuringRead=true;
    const result=await mutateLibraryCards('alice',['a','b'],{kind:'favorite',add:true});
    expect(result.skipped).toEqual(['a','b']); expect(writes).toEqual([]);
    auth.owner='alice';switchDuringRead=false;
    await expect(getOwnedCard('alice','x')).rejects.toThrow('Card not found');
    expect(writes).toEqual([]);
  });
  it('validates bounded action size before any request', async () => {
    await expect(mutateLibraryCards('alice',Array.from({length:MAX_LIBRARY_SELECTION+1},(_,i)=>'id'+i),{kind:'favorite',add:true})).rejects.toThrow('Too many');
    await expect(mutateLibraryCards('alice',['a'],{kind:'deck',add:true,name:' '})).rejects.toThrow('Invalid deck');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('retains existing favorite and deck metadata when editing visible tags, and omits untouched category', async () => {
    const tags=mergeEditedTags(['old',FAVORITE_TAG,deckTag('Travel')],['grammar','favorite']);
    expect(tags).toEqual(['grammar','favorite',FAVORITE_TAG,deckTag('Travel')]);
    await updateCard('a',{notes:'new note'});
    expect(writes[0].body).toEqual({notes:'new note',user_id:'alice'});
    expect(rows.a.category).toBe('original category');
    expect(rows.a.en).toBe('cat');
  });
  it('difficult requires an owner-scoped, previously reviewed available direction currently rated Again', async () => {
    const states = [
      { ...scheduleRating(newStudyState('a','ja','en',100),'again',100), ownerId:'alice' },
      { ...newStudyState('b','ja','en',100), ownerId:'alice' },
      { ...scheduleRating(newStudyState('c','ja','en',100),'good',100), ownerId:'alice' },
      { ...scheduleRating(newStudyState('b','ja','en',100),'again',100), ownerId:'bob' },
      { ...scheduleRating(newStudyState('x','ja','en',100),'again',100), ownerId:'alice' },
      { ...scheduleRating(newStudyState('d','ja','es',100),'again',100), ownerId:'alice' },
    ];
    const cards=[card('a'),card('b'),card('c'),{...card('d'),esText:'',translations:{ja:'猫',en:'cat'}}];
    expect(difficultCardIds('alice',cards,states)).toEqual(new Set(['a']));
    await db.studyReviews.bulkPut(states);
    expect(await loadDifficultCardIds('alice',cards)).toEqual(new Set(['a']));
    auth.owner='bob';
    await expect(loadDifficultCardIds('alice',cards)).rejects.toThrow('Session changed');
  });
});
