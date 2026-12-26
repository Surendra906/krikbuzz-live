import { TEAMS } from '../data/teams.js';

const BANNED = /\b(average|strike[\s-]?rate|centur(?:y|ies)|fift(?:y|ies)|hundred|three[- ]figure|double[- ]centur(?:y|ies)|triple[- ]centur(?:y|ies)|half[- ]?centur(?:y|ies)|milestone|record|career|all[- ]time|highest|lowest|most|fastest|economy\s+rate|partnership|required\s+rate)\b/i;

export function describeOutcome(ball) {
  if (ball.wicket) return 'a wicket';
  if (ball.extraType === 'wide') return 'a wide';
  if (ball.extraType === 'noball') return 'a no-ball';
  if (ball.runs === 6) return 'a six';
  if (ball.runs === 4) return 'a four';
  if (!ball.runs) return 'no run';
  return `${ball.runs} ${ball.runs === 1 ? 'run' : 'runs'}`;
}

export function ballFacts(ball) {
  return {
    batter: ball.batter,
    bowler: ball.bowler,
    runs: Number(ball.runs) || 0,
    extras: Number(ball.extras) || 0,
    total: (Number(ball.runs) || 0) + (Number(ball.extras) || 0),
    extraType: ball.extraType ?? null,
    wicket: Boolean(ball.wicket),
    outcome: describeOutcome(ball),
  };
}

export function validateCommentary(text, ball, match) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const firstLine = text.trim().split(/\r?\n/, 1)[0];
  if (firstLine.length > 160 || BANNED.test(text)) return false;

  const allowedNumbers = new Set([
    Number(ball.runs) || 0,
    Number(ball.extras) || 0,
    (Number(ball.runs) || 0) + (Number(ball.extras) || 0),
  ].map(String));
  const numbers = text.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  if (numbers.some((number) => !allowedNumbers.has(number))) return false;

  const allowedNames = [ball.batter, ball.bowler].filter(Boolean).map((name) => name.toLowerCase());
  const players = new Set(Object.values(TEAMS).flatMap((team) => team.players));
  if (match?.teams) {
    for (const team of Object.values(match.teams)) {
      if (Array.isArray(team?.players)) for (const player of team.players) players.add(player);
    }
  }
  for (const player of players) {
    const escaped = player.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(text) &&
        !allowedNames.some((name) => name.toLowerCase() === player.toLowerCase()))
      return false;
  }
  return true;
}

export function templateCommentary(ball) {
  const facts = ballFacts(ball);
  const names = [facts.bowler, facts.batter].filter(Boolean).join(' to ');
  return `${names ? `${names}, ` : ''}${facts.outcome}${facts.wicket ? '!' : '.'}`;
}
