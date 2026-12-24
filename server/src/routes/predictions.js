import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { requireAuth } from '../middleware/auth.js';
import { BUCKETS } from '../services/scoring.js';
import { getLeaderboard } from '../services/predictions.js';

const router = Router();

const toInt = (v) =>
  typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN;

const view = (p) => ({
  innings: p.innings, over: p.over, bucket: p.bucket,
  scored: p.scored, points: p.points, actualRuns: p.actualRuns,
});

const isLocked = async (match, innings, over) =>
  innings < match.innings ||
  Boolean(await Ball.exists({ matchId: match._id, game: match.game, innings, over }));

router.post('/:id/predictions', requireAuth, async (req, res) => {
  const { bucket } = req.body ?? {};
  const innings = toInt(req.body?.innings);
  const over = toInt(req.body?.over);

  if (!BUCKETS.includes(bucket))
    return res.status(400).json({ error: `bucket must be one of ${BUCKETS.join(', ')}` });
  if (![1, 2].includes(innings) || !Number.isInteger(over) || over < 0)
    return res.status(400).json({ error: 'innings must be 1 or 2 and over a non-negative integer' });

  const match = await Match.findById(req.params.id).lean();
  if (!match) return res.status(404).json({ error: 'Match not found' });
  if (over >= match.overs) return res.status(400).json({ error: `over must be below ${match.overs}` });

  if (await isLocked(match, innings, over))
    return res.status(409).json({ error: 'Predictions for this over are locked' });

  let doc;
  try {
    doc = await Prediction.create({
      matchId: match._id, userId: req.user.id, game: match.game, innings, over, bucket,
    });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'You already predicted this over' });
    throw e;
  }

  if (await isLocked(match, innings, over)) {
    await Prediction.deleteOne({ _id: doc._id });
    return res.status(409).json({ error: 'Predictions for this over are locked' });
  }
  res.status(201).json({ prediction: view(doc) });
});

router.get('/:id/predictions/mine', requireAuth, async (req, res) => {
  const match = await Match.findById(req.params.id).lean();
  if (!match) return res.status(404).json({ error: 'Match not found' });
  const rows = await Prediction.find({ matchId: match._id, userId: req.user.id, game: match.game })
    .sort({ createdAt: -1 }).limit(100).lean();
  res.json({ predictions: rows.map(view) });
});

router.get('/:id/leaderboard', async (req, res) => {
  if (!(await Match.exists({ _id: req.params.id })))
    return res.status(404).json({ error: 'Match not found' });
  res.json({ leaderboard: await getLeaderboard(req.params.id) });
});

export default router;
