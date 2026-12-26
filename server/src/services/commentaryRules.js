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

export function normalizeCommentary(text) {
  if (typeof text !== 'string') return text;
  const lines = text.trim().split(/\r?\n/).filter((line) => line.trim());
  if (lines.length !== 1) return text.trim();

  let line = lines[0].trim();
  for (;;) {
    const previous = line;
    line = line.replace(/^>\s*/, '').replace(/^[-*]\s+/, '').trim();
    for (const [open, close] of [['**', '**'], ['__', '__'], ['"', '"'], ["'", "'"], ['`', '`'], ['*', '*'], ['_', '_']]) {
      if (line.startsWith(open) && line.endsWith(close) && line.length > open.length + close.length) {
        line = line.slice(open.length, -close.length).trim();
        break;
      }
    }
    if (line === previous) return line;
  }
}

export function commentaryRejectionReason(text, ball, match) {
  if (typeof text !== 'string') return 'not-text';
  const normalized = normalizeCommentary(text);
  if (!normalized) return 'empty';
  if (normalized.split(/\r?\n/).filter((line) => line.trim()).length > 1) return 'multiple-lines';
  const firstLine = normalized.split(/\r?\n/, 1)[0];
  if (firstLine.length > 160) return 'first-line-too-long';
  if (BANNED.test(normalized)) return 'banned-stat-or-milestone-term';

  const allowedNumbers = new Set([
    Number(ball.runs) || 0,
    Number(ball.extras) || 0,
    (Number(ball.runs) || 0) + (Number(ball.extras) || 0),
  ].map(String));
  const numbers = normalized.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  if (numbers.some((number) => !allowedNumbers.has(number))) return 'ungrounded-number';

  const allowedNames = [ball.batter, ball.bowler].filter(Boolean).map((name) => name.toLowerCase());
  const teamNames = new Set(Object.values(TEAMS).map((team) => team.name));
  if (match?.teams) {
    for (const team of Object.values(match.teams))
      if (typeof team?.name === 'string') teamNames.add(team.name);
  }
  for (const team of teamNames) {
    const escaped = team.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(normalized)) return 'team-name';
  }

  const players = new Set(Object.values(TEAMS).flatMap((team) => team.players));
  if (match?.teams) {
    for (const team of Object.values(match.teams)) {
      if (Array.isArray(team?.players)) for (const player of team.players) players.add(player);
    }
  }
  for (const player of players) {
    const escaped = player.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(normalized) &&
        !allowedNames.some((name) => name.toLowerCase() === player.toLowerCase()))
      return 'other-player-name';
  }
  return null;
}

export function validateCommentary(text, ball, match) {
  return commentaryRejectionReason(text, ball, match) === null;
}

export function templateCommentary(ball) {
  const facts = ballFacts(ball);
  const names = [facts.bowler, facts.batter].filter(Boolean).join(' to ');
  return `${names ? `${names}, ` : ''}${facts.outcome}${facts.wicket ? '!' : '.'}`;
}
