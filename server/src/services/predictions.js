import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';
import { bus } from './bus.js';
import { scorePrediction } from './scoring.js';

const cache = new Map();

export async function refreshLeaderboard(matchId, limit = 50) {
  const rows = await Prediction.aggregate([
    { $match: { matchId, scored: true } },
    { $group: {
        _id: '$userId',
        points: { $sum: '$points' },
        played: { $sum: 1 },
        correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
    } },
    { $sort: { points: -1, correct: -1, _id: 1 } },
    { $limit: limit },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
    { $unwind: '$u' },
  ]);
  const entries = rows.map((r, i) => ({
    rank: i + 1,
    userId: String(r._id),
    name: r.u.name,
    points: r.points,
    score: r.points,
    predictions: r.played,
    correct: r.correct,
  }));
  cache.set(matchId, entries);
  return entries;
}

export const getLeaderboard = (matchId) =>
  cache.has(matchId) ? cache.get(matchId) : refreshLeaderboard(matchId);

export async function scoreOver(matchId, game, innings, over) {
  const balls = await Ball.find({ matchId, game, innings, over }).lean();
  if (!balls.length) return;
  const actual = balls.reduce((s, b) => s + b.runs + b.extras, 0);

  const pending = await Prediction.find({ matchId, game, innings, over, scored: false }).lean();
  if (!pending.length) return;

  await Prediction.bulkWrite(
    pending.map((p) => ({
      updateOne: {
        filter: { _id: p._id, scored: false },
        update: { $set: { scored: true, points: scorePrediction(p.bucket, actual), actualRuns: actual } },
      },
    }))
  );
  const entries = await refreshLeaderboard(matchId);
  bus.emit('leaderboard', { matchId, entries });
}

export function initPredictionScorer() {
  const run = (p) => p.catch((e) => console.error('[predictions] scoring failed:', e.message));

  bus.on('ball', (b) => {
    if (b.legal && b.ball === 6) run(scoreOver(b.matchId, b.game, b.innings, b.over));
  });

  bus.on('innings_end', (e) =>
    run((async () => {
      const last = await Ball.findOne({ matchId: e.matchId, game: e.game, innings: e.innings })
        .sort({ seq: -1 }).lean();
      if (last) await scoreOver(e.matchId, e.game, e.innings, last.over);
    })())
  );
}
