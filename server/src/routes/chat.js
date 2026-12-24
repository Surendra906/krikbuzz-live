import { Router } from 'express';
import { Match } from '../models/Match.js';
import { User } from '../models/User.js';
import { ChatMessage, toPublicChat } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { createLimiter } from '../services/rateLimit.js';
import { moderate } from '../services/moderation.js';
import { bus } from '../services/bus.js';

const router = Router();
const limiter = createLimiter({ max: 5, windowMs: 10_000 });
const names = new Map();

async function nameOf(id) {
  if (names.has(id)) return names.get(id);
  const u = await User.findById(id).select('name').lean();
  if (!u) return null;
  names.set(id, u.name);
  return u.name;
}

router.get('/:id/chat', async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const rows = await ChatMessage.find({ matchId: req.params.id }).sort({ ts: -1 }).limit(limit).lean();
  res.json({ messages: rows.reverse().map(toPublicChat) });
});

router.post('/:id/chat', requireAuth, async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 280)
    return res.status(400).json({ error: 'Message must be 1 to 280 characters' });

  const rl = limiter.hit(req.user.id);
  if (!rl.ok) {
    const secs = Math.max(1, Math.ceil(rl.retryAfterMs / 1000));
    res.set('Retry-After', String(secs));
    return res.status(429).json({ error: `Too many messages. Try again in ${secs}s.`, retryAfter: secs });
  }

  const verdict = await moderate(text);
  if (!verdict.allowed)
    return res.status(422).json({ error: `Message blocked by moderation (${verdict.reason}).` });

  const name = await nameOf(req.user.id);
  if (!name) return res.status(401).json({ error: 'Unknown user' });

  const doc = await ChatMessage.create({ matchId: req.params.id, userId: req.user.id, name, text });
  const message = toPublicChat(doc);
  bus.emit('chat', message);
  res.status(201).json({ message });
});

export default router;
