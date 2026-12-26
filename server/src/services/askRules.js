export const REFUSAL = 'I can only answer questions about this match.';
export const UNVERIFIED = 'I cannot verify that from the available match data.';
export const UNAVAILABLE = 'Match answers are temporarily unavailable. Please try again shortly.';

export function validateAnswer(answer, facts) {
  if (typeof answer !== 'string' || !answer.trim()) return false;
  const numbers = answer.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const factNumbers = new Set(JSON.stringify(facts).match(/\b\d+(?:\.\d+)?\b/g) ?? []);
  if (numbers.some((number) => !factNumbers.has(number))) return false;

  const names = answer.match(/\b[A-Z]\.\s+[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?\b/gi) ?? [];
  const factText = JSON.stringify(facts).toLowerCase();
  return names.every((name) => factText.includes(name.toLowerCase()));
}

export function parseAnswer(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed.answer === 'string') return parsed.answer.trim();
  } catch {
    // The model may return a plain-text answer.
  }
  return trimmed;
}

export function answerFromRules(question, facts) {
  const q = String(question).toLowerCase();
  const current = facts.inningsTotals.find((innings) => innings.innings === facts.currentInnings);
  if (/\blast ball\b|\blast delivery\b/.test(q))
    return facts.lastBall
      ? `${facts.lastBall.bowler} to ${facts.lastBall.batter}: ${facts.lastBall.outcome}.`
      : UNVERIFIED;
  const batter = facts.batters.find((player) => q.includes(player.name.toLowerCase()));
  if (batter && /runs|score/.test(q)) return `${batter.name} has ${batter.runs} runs.`;
  const bowler = facts.bowlers.find((player) => q.includes(player.name.toLowerCase()));
  if (bowler && /wickets/.test(q)) return `${bowler.name} has ${bowler.wickets} wickets.`;
  if (/\b(who|which).*(batting|team|at the crease)|\bbatting team\b/.test(q))
    return current ? `The ${current.battingTeam} are batting.` : UNVERIFIED;
  if (/\bscore\b|how many runs|total runs/.test(q))
    return current ? `${current.battingTeam} have ${current.runs} runs for ${current.wickets} wickets.` : UNVERIFIED;
  if (/target|chasing/.test(q))
    return facts.chase ? `The target is ${facts.chase.target}.` : UNVERIFIED;
  if (/runs needed|need to win/.test(q))
    return facts.chase ? `${facts.chase.runsNeeded} runs are needed from ${facts.chase.ballsRemaining} balls.` : UNVERIFIED;
  if (/top scorer|most runs|leading scorer/.test(q))
    return facts.leaders.topScorer
      ? `${facts.leaders.topScorer.name} leads with ${facts.leaders.topScorer.runs} runs.` : UNVERIFIED;
  if (/most wickets|leading wicket|top bowler/.test(q))
    return facts.leaders.topWicketTaker
      ? `${facts.leaders.topWicketTaker.name} leads with ${facts.leaders.topWicketTaker.wickets} wickets.` : UNVERIFIED;
  return REFUSAL;
}
