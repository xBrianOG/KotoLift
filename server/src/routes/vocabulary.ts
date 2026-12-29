import { Router } from 'express';
import { getAccountStore } from '../services/accountStore.js';
import { requireSession, optionalSession, authenticatedUserId, optionalAuthenticatedUserId } from '../services/sessionAuth.js';

const router = Router();

function boundedInt(input: unknown, fallback: number, max: number): number | null {
  if (input === undefined) return fallback;
  if (typeof input !== 'string' || !/^\d+$/.test(input)) return null;
  const n = Number(input);
  return Number.isSafeInteger(n) && n <= max ? n : null;
}
async function readWord(owner: string | null, id: string) {
  const { data, error } = await getAccountStore().rpc('account_vocabulary_word', { p_owner: owner, p_word_id: id });
  if (error) throw error;
  return data;
}
router.get('/', optionalSession, async (req, res) => {
  try {
    const { level, category, search, limit, offset } = req.query;
    const pageSize = boundedInt(limit, 30, 100), pageOffset = boundedInt(offset, 0, 100000);
    if (pageSize === null || pageSize === 0 || pageOffset === null || (level !== undefined && (typeof level !== 'string' || !['A1','A2','B1','B2','C1','C2'].includes(level))) || (category !== undefined && (typeof category !== 'string' || category.length > 100)) || (search !== undefined && (typeof search !== 'string' || search.length > 200))) {
      return res.status(400).json({ error: 'Invalid vocabulary filters' });
    }
    const { data, error } = await getAccountStore().rpc('account_vocabulary_page', {
      p_owner: optionalAuthenticatedUserId(req) ?? null,
      p_level: level ?? null, p_category: category === 'all' ? null : category ?? null,
      p_search: search ?? null, p_limit: pageSize, p_offset: pageOffset,
    });
    if (error) throw error;
    res.json({ vocabulary: data || [] });
  } catch { res.status(500).json({ error: 'Failed to fetch vocabulary' }); }
});
router.get('/:id', optionalSession, async (req, res) => {
  try {
    const id = String(req.params.id);
    const data = await readWord(optionalAuthenticatedUserId(req) ?? null, id);
    if (!data) return res.status(404).json({ error: 'Word not found' });
    res.json({ vocabulary: data });
  } catch { res.status(500).json({ error: 'Failed to fetch word' }); }
});
async function ownedCategory(owner: string, name: string) {
  const { data, error } = await getAccountStore().from('study_categories').select('id').eq('owner_id', owner).eq('name', name).maybeSingle();
  if (error) throw error;
  return data;
}
router.post('/:id/categories', requireSession, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { category } = req.body || {};
    if (typeof category !== 'string' || !category || category.length > 100) return res.status(400).json({ error: 'Invalid category' });
    const owner = authenticatedUserId(req);
    const owned = await ownedCategory(owner, category);
    if (!owned) return res.status(404).json({ error: 'Category not found' });
    if (!await readWord(owner, id)) return res.status(404).json({ error: 'Word not found' });
    // Composite FK on (owner_id, category_id) enforces account ownership again in PostgreSQL.
    const { error } = await getAccountStore().from('study_vocabulary_categories').upsert({ owner_id: owner, category_id: owned.id, vocabulary_id: id }, { onConflict: 'owner_id,category_id,vocabulary_id', ignoreDuplicates: true });
    if (error) throw error;
    res.json({ vocabulary: await readWord(owner, id) });
  } catch { res.status(500).json({ error: 'Failed to add category' }); }
});
router.delete('/:id/categories/:category', requireSession, async (req, res) => {
  try {
    const owner = authenticatedUserId(req);
    const id = String(req.params.id);
    const owned = await ownedCategory(owner, String(req.params.category));
    if (!owned) return res.status(404).json({ error: 'Category not found' });
    if (!await readWord(owner, id)) return res.status(404).json({ error: 'Word not found' });
    const { error } = await getAccountStore().from('study_vocabulary_categories').delete().eq('owner_id', owner).eq('category_id', owned.id).eq('vocabulary_id', id);
    if (error) throw error;
    res.json({ vocabulary: await readWord(owner, id) });
  } catch { res.status(500).json({ error: 'Failed to remove category' }); }
});
export default router;
