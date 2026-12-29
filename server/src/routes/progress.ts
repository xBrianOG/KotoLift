import { Router } from 'express';
import { getAccountStore } from '../services/accountStore.js';
import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';

const router = Router();
router.use(requireSession);

// Get user progress
router.get('/', async (req, res) => {
  try {
    const user_id = authenticatedUserId(req);


    const { data, error } = await getAccountStore()
      .from('user_progress')
      .select('*')
      .eq('user_id', user_id);

    if (error) throw error;
    res.json({ progress: data || [] });
  } catch (err: any) {
    console.error('Progress fetch error');
    res.status(500).json({ error: 'Failed to fetch progress' });
  }
});

// Get progress for specific lesson
router.get('/lesson/:lessonId', async (req, res) => {
  try {
    const user_id = authenticatedUserId(req);
    const { lessonId } = req.params;


    const { data, error } = await getAccountStore()
      .from('user_progress')
      .select('*')
      .eq('user_id', user_id)
      .eq('lesson_id', lessonId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    res.json({ progress: data });
  } catch (err: any) {
    console.error('Progress fetch error');
    res.status(500).json({ error: 'Failed to fetch progress' });
  }
});

// These legacy write routes were never compatible with the installed SQL schema.
// Keep them fail-closed until lesson/vocabulary progress has a dedicated migration.
router.post('/lesson/:lessonId', (_req, res) => {
  res.status(503).json({ error: 'Lesson progress updates are temporarily unavailable' });
});
router.post('/vocabulary/:vocabId', (_req, res) => {
  res.status(503).json({ error: 'Vocabulary progress updates are temporarily unavailable' });
});
router.get('/vocabulary/learned', (_req, res) => {
  res.status(503).json({ error: 'Vocabulary progress is temporarily unavailable' });
});

// Get user stats
router.get('/stats', async (req, res) => {
  try {
    const user_id = authenticatedUserId(req);


    const { data, error } = await getAccountStore()
      .from('user_progress')
      .select('completed_at, xp_earned')
      .eq('user_id', user_id);

    if (error) throw error;

    const lessonsCompleted = data.filter(p => p.completed_at !== null && p.completed_at !== undefined).length;
    const totalXp = data.reduce((sum: number, p: any) => sum + (p.xp_earned || 0), 0);
    // The installed table holds lesson progress only.
    const vocabularyLearned = 0;

    res.json({ 
      stats: {
        lessonsCompleted,
        totalXp,
        vocabularyLearned
      }
    });
  } catch (err: any) {
    console.error('Stats fetch error');
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

export default router;