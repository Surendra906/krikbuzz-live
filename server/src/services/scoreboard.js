import { Ball } from '../models/Ball.js';

export const isLegal = (b) => b.extraType !== 'wide' && b.extraType !== 'noball';

// Pure function: balls of ONE innings in, scoreboard out
export function computeScoreboard(balls) {
  let runs = 0, wickets = 0, legalBalls = 0, extras = 0;
  for (const b of balls) {
    runs += b.runs + b.extras;
    extras += b.extras;
    if (b.wicket) wickets++;
    if (isLegal(b)) legalBalls++;
  }
  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls ? Number((runs / (legalBalls / 6)).toFixed(2)) : 0;
  return { runs, wickets, legalBalls, overs, runRate, extras };
}

// Scoreboard of one innings, optionally only up to (and including) a given seq
export async function buildScoreboard(match, game, innings, uptoSeq = null) {
  const q = { matchId: match._id, game, innings };
  if (uptoSeq !== null) q.seq = { $lte: uptoSeq };
  const balls = await Ball.find(q).sort({ seq: 1 }).lean();

  let target = null;
  if (innings === 2) {
    const first = await Ball.find({ matchId: match._id, game, innings: 1 }).lean();
    target = computeScoreboard(first).runs + 1;
  }
  return {
    game,
    innings,
    battingTeam: match.teams[innings === 1 ? 'A' : 'B'].name,
    maxOvers: match.overs,
    ...computeScoreboard(balls),
    target,
  };
}

export const currentScoreboard = (match) => buildScoreboard(match, match.game, match.innings);