import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball, toPublicBall } from '../models/Ball.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { currentScoreboard } from '../services/scoreboard.js';
import { getSimulator } from '../services/simulator.js';

const router = Router();

const summary = async (m) => ({
  id: m._id, name: m.name, teams: m.teams, overs: m.overs,
  lastResult: m.lastResult, scoreboard: await currentScoreboard(m),
});

router.get('/', async (req, res) => {
  const matches = await Match.find().lean();
  res.json(await Promise.all(matches.map(summary)));
});

router.get('/:id', async (req, res) => {
  const m = await Match.findById(req.params.id).lean();
  if (!m) return res.status(404).json({ error: 'Match not found' });
  res.json(await summary(m));
});

const REPLAY_LIMIT = 5000;

router.get('/:id/balls', async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });

  // Extension for first page load: the last N balls, oldest first
  if (req.query.tail !== undefined) {
    const n = Number(req.query.tail);
    if (!Number.isInteger(n) || n < 1 || n > 200)
      return res.status(400).json({ error: 'tail must be an integer between 1 and 200' });
    const rows = await Ball.find({ matchId: req.params.id }).sort({ seq: -1 }).limit(n).lean();
    return res.json({ balls: rows.reverse().map(toPublicBall), hasMore: false });
  }

  // Contract: every ball after `since`
  const since = req.query.since === undefined ? 0 : Number(req.query.since);
  if (!Number.isInteger(since) || since < 0)
    return res.status(400).json({ error: 'since must be a non-negative integer' });

  const rows = await Ball.find({ matchId: req.params.id, seq: { $gt: since } })
    .sort({ seq: 1 }).limit(REPLAY_LIMIT + 1).lean();
  const hasMore = rows.length > REPLAY_LIMIT;
  res.json({ balls: rows.slice(0, REPLAY_LIMIT).map(toPublicBall), hasMore });
});

// Admin only: force extra balls on top of the automatic loop
router.post('/:id/simulate', requireAuth, requireRole('admin'), async (req, res) => {
  const sim = getSimulator(req.params.id);
  if (!sim) return res.status(404).json({ error: 'No simulator for this match' });
  const count = Math.min(Math.max(parseInt(req.body?.count ?? 1, 10) || 1, 1), 60);
  const balls = [];
  for (let i = 0; i < count; i++) balls.push(toPublicBall(await sim.step()));
  res.json({ balls });
});

export default router;