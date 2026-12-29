import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { getAccountStore } from '../services/accountStore.js';
import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';

const router = Router();
router.use(requireSession);
const columns = 'id, name, description, color';
function categoryName(name: unknown): string | null {
  return typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 100 && name.trim().toLowerCase() !== 'all' ? name.trim() : null;
}
function validDetails(description: unknown, color: unknown): boolean {
  return (description === undefined || description === null || typeof description === 'string' && description.length <= 1000)
    && (color === undefined || typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color));
}

router.get('/', async (req, res) => {
  try {
    const { data, error } = await getAccountStore().from('study_categories').select(columns).eq('owner_id', authenticatedUserId(req)).order('name');
    if (error) throw error;
    res.json({ categories: data || [] });
  } catch { res.status(500).json({ error: 'Failed to fetch categories' }); }
});
router.post('/', async (req, res) => {
  try {
    const { name, description, color } = req.body || {};
    const cleaned = categoryName(name);
    if (!cleaned || !validDetails(description, color)) return res.status(400).json({ error: 'Invalid category' });
    const { data, error } = await getAccountStore().from('study_categories').insert({ id: `cat-${randomUUID()}`, owner_id: authenticatedUserId(req), name: cleaned, description: description ?? null, color: color ?? '#6366f1' }).select(columns).single();
    if (error?.code === '23505') return res.status(409).json({ error: 'This category already exists' });
    if (error) throw error;
    res.json({ category: data });
  } catch { res.status(500).json({ error: 'Failed to create category' }); }
});
router.put('/:id', async (req, res) => {
  try {
    const { name, description, color } = req.body || {};
    const cleaned = name === undefined ? undefined : categoryName(name);
    if (cleaned === null || !validDetails(description, color)) return res.status(400).json({ error: 'Invalid category' });
    const changes: Record<string, unknown> = {};
    if (cleaned !== undefined) changes.name = cleaned;
    if (description !== undefined) changes.description = description;
    if (color !== undefined) changes.color = color;
    if (!Object.keys(changes).length) return res.status(400).json({ error: 'No changes provided' });
    const { data, error } = await getAccountStore().from('study_categories').update(changes)
      .eq('owner_id', authenticatedUserId(req)).eq('id', req.params.id).select(columns).maybeSingle();
    if (error?.code === '23505') return res.status(409).json({ error: 'This category already exists' });
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Category not found' });
    res.json({ category: data });
  } catch { res.status(500).json({ error: 'Failed to update category' }); }
});
router.delete('/:id', async (req, res) => {
  try {
    const { data, error } = await getAccountStore().from('study_categories').delete().eq('owner_id', authenticatedUserId(req)).eq('id', req.params.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Category not found' });
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed to delete category' }); }
});
export default router;
