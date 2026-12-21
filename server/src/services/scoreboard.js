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

export async function currentScoreboard(match) {
  const balls = await Ball.find({
    matchId: match._id, game: match.game, innings: match.innings,
  }).sort({ seq: 1 }).lean();

  let target = null;
  if (match.innings === 2) {
    const first = await Ball.find({
      matchId: match._id, game: match.game, innings: 1,
    }).lean();
    target = computeScoreboard(first).runs + 1;
  }

  return {
    game: match.game,
    innings: match.innings,
    battingTeam: match.teams[match.innings === 1 ? 'A' : 'B'].name,
    ...computeScoreboard(balls),
    target,
  };
}