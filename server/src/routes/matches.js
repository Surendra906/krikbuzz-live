import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball, toPublicBall } from '../models/Ball.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { currentScoreboard } from '../services/scoreboard.js';
import { getSimulator } from '../services/simulator.js';
import { Commentary, toPublicCommentary } from '../models/Commentary.js';
import { InningsSummary } from '../models/InningsSummary.js';
import { toPublicSummary } from '../services/summary.js';

const router = Router();
const withCommentary = async (balls) => {
  if (!balls.length) return balls;
  const rows = await Commentary.find({
    matchId: balls[0].matchId,
    seq: { $in: balls.map((ball) => ball.seq) },
  }).lean();
  const bySeq = new Map(rows.map((row) => [row.seq, toPublicCommentary(row)]));
  return balls.map((ball) => ({ ...toPublicBall(ball), commentary: bySeq.get(ball.seq) ?? null }));
};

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
    return res.json({ balls: await withCommentary(rows.reverse()), hasMore: false });
  }

  // Contract: every ball after `since`
  const since = req.query.since === undefined ? 0 : Number(req.query.since);
  if (!Number.isInteger(since) || since < 0)
    return res.status(400).json({ error: 'since must be a non-negative integer' });

  const rows = await Ball.find({ matchId: req.params.id, seq: { $gt: since } })
    .sort({ seq: 1 }).limit(REPLAY_LIMIT + 1).lean();
  const hasMore = rows.length > REPLAY_LIMIT;
  res.json({ balls: await withCommentary(rows.slice(0, REPLAY_LIMIT)), hasMore });
});

router.get('/:id/commentary', async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });
  const tail = req.query.tail === undefined ? 50 : Number(req.query.tail);
  if (!Number.isInteger(tail) || tail < 1 || tail > 200)
    return res.status(400).json({ error: 'tail must be an integer between 1 and 200' });
  const rows = await Commentary.find({ matchId: req.params.id }).sort({ seq: -1 }).limit(tail).lean();
  res.json({ commentary: rows.reverse().map(toPublicCommentary) });
});

router.get('/:id/summaries', async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });
  const rows = await InningsSummary.find({ matchId: req.params.id })
    .sort({ game: -1, innings: -1 }).limit(4).lean();
  res.json({ summaries: rows.map(toPublicSummary) });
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