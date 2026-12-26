import { Router } from 'express';
import { Match } from '../models/Match.js';
import { optionalAuth } from '../middleware/auth.js';
import { createLimiter } from '../services/rateLimit.js';
import { askMatch } from '../services/ask.js';

const router = Router();
const limiter = createLimiter({ max: 10, windowMs: 60_000 });

router.post('/:id/ask', optionalAuth, async (req, res) => {
  const result = limiter.hit(req.user?.id ?? req.ip);
  if (!result.ok) {
    const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    res.set('Retry-After', String(seconds));
    return res.status(429).json({ error: `Too many questions. Try again in ${seconds}s.`, retryAfter: seconds });
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 500)
    return res.status(400).json({ error: 'Question must be 1 to 500 characters' });
  const match = await Match.findById(req.params.id).lean();
  if (!match) return res.status(404).json({ error: 'Match not found' });
  const { answer } = await askMatch(match, question);
  res.json({ answer });
});

export default router;
