import { TEAMS } from '../data/teams.js';
import { ballFacts } from './commentaryRules.js';

const legal = (ball) => ball.extraType !== 'wide' && ball.extraType !== 'noball';
const overText = (legalBalls) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

export function buildFacts(balls, match) {
  const game = match.game ?? Math.max(0, ...balls.map((ball) => ball.game ?? 0));
  const currentBalls = balls.filter((ball) => ball.game === undefined || ball.game === game);
  const teams = match.teams ?? { A: { name: TEAMS.A.name }, B: { name: TEAMS.B.name } };
  const inningsData = new Map();
  for (const innings of [1, 2]) {
    const battingKey = innings === 1 ? 'A' : 'B';
    inningsData.set(innings, {
      innings,
      battingTeam: teams[battingKey]?.name ?? battingKey,
      runs: 0, wickets: 0, extras: 0, legalBalls: 0,
    });
  }
  const batters = new Map();
  const bowlers = new Map();
  const overByOver = new Map();

  for (const ball of currentBalls) {
    if (!inningsData.has(ball.innings)) {
      const battingKey = ball.innings === 1 ? 'A' : 'B';
      inningsData.set(ball.innings, {
        innings: ball.innings,
        battingTeam: teams[battingKey]?.name ?? battingKey,
        runs: 0, wickets: 0, extras: 0, legalBalls: 0,
      });
    }
    const innings = inningsData.get(ball.innings);
    const total = (Number(ball.runs) || 0) + (Number(ball.extras) || 0);
    innings.runs += total;
    innings.extras += Number(ball.extras) || 0;
    innings.wickets += ball.wicket ? 1 : 0;
    innings.legalBalls += legal(ball) ? 1 : 0;

    const batter = batters.get(ball.batter) ?? {
      name: ball.batter, runs: 0, balls: 0, fours: 0, sixes: 0,
      out: false, innings: ball.innings,
    };
    const batterRuns = Number(ball.runs) || 0;
    batter.runs += batterRuns;
    if (ball.extraType !== 'wide') batter.balls++;
    if (batterRuns === 4) batter.fours++;
    if (batterRuns === 6) batter.sixes++;
    if (ball.wicket) batter.out = true;
    batters.set(ball.batter, batter);

    const bowler = bowlers.get(ball.bowler) ?? {
      name: ball.bowler, runs: 0, runsConceded: 0, wickets: 0, legalBalls: 0, innings: ball.innings,
    };
    bowler.runs += total;
    bowler.runsConceded += total;
    bowler.wickets += ball.wicket ? 1 : 0;
    bowler.legalBalls += legal(ball) ? 1 : 0;
    bowlers.set(ball.bowler, bowler);

    const overNo = (Number(ball.over) || 0) + 1;
    const key = `${ball.innings}:${overNo}`;
    const over = overByOver.get(key) ?? {
      innings: ball.innings, over: overNo, overNumber: overNo,
      battingTeam: innings.battingTeam, runs: 0, wickets: 0, legalBalls: 0,
    };
    over.runs += total;
    over.wickets += ball.wicket ? 1 : 0;
    over.legalBalls += legal(ball) ? 1 : 0;
    overByOver.set(key, over);
  }

  const inningsTotals = [...inningsData.values()].sort((a, b) => a.innings - b.innings);
  for (const inning of inningsTotals) inning.overs = overText(inning.legalBalls);
  const currentInnings = match.innings ?? Math.max(1, ...currentBalls.map((ball) => ball.innings ?? 1));
  const first = inningsTotals.find((inning) => inning.innings === 1);
  const second = inningsTotals.find((inning) => inning.innings === 2);
  const hasFirstInnings = currentBalls.some((ball) => ball.innings === 1);
  const target = hasFirstInnings ? first.runs + 1 : null;
  const chase = currentInnings === 2 && target !== null ? {
    target,
    runs: second?.runs ?? 0,
    runsNeeded: Math.max(0, target - (second?.runs ?? 0)),
    ballsRemaining: Math.max(0, (match.overs ?? 0) * 6 - (second?.legalBalls ?? 0)),
  } : null;
  for (const inning of inningsTotals) {
    inning.runRate = inning.legalBalls
      ? Number((inning.runs / (inning.legalBalls / 6)).toFixed(2))
      : 0;
    inning.batters = [...batters.values()]
      .filter((player) => player.innings === inning.innings)
      .sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name));
    inning.bowlers = [...bowlers.values()]
      .filter((player) => player.innings === inning.innings)
      .map((player) => ({ ...player, overs: overText(player.legalBalls) }))
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
    inning.overByOver = [...overByOver.values()]
      .filter((over) => over.innings === inning.innings)
      .sort((a, b) => a.over - b.over);
    if (inning.innings === 2 && target !== null) inning.target = target;
  }
  const latestBall = [...currentBalls].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))[0];

  return {
    scope: 'current game only',
    match: { id: match._id ?? match.id, name: match.name, game, overs: match.overs },
    currentInnings,
    inningsTotals,
    innings: inningsTotals,
    batters: [...batters.values()],
    bowlers: [...bowlers.values()],
    overByOver: [...overByOver.values()].sort((a, b) => a.innings - b.innings || a.over - b.over),
    lastBall: latestBall ? {
      ...ballFacts(latestBall),
      innings: latestBall.innings,
      over: (Number(latestBall.over) || 0) + 1,
      ball: latestBall.ball,
    } : null,
    leaders: {
      topScorer: [...batters.values()].sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name))[0] ?? null,
      topWicketTaker: [...bowlers.values()].sort((a, b) => b.wickets - a.wickets || a.name.localeCompare(b.name))[0] ?? null,
    },
    chase,
  };
}
