const plural = (count, word) => {
  if (word === 'six') return `${count} ${count === 1 ? 'six' : 'sixes'}`;
  return `${count} ${word}${count === 1 ? '' : 's'}`;
};

export function deterministicHighlights(innings) {
  const highlights = [];
  const batters = innings.batters ?? [];
  const bowlers = innings.bowlers ?? [];
  const overs = innings.overByOver ?? [];
  const top = [...batters].sort((a, b) => b.runs - a.runs)[0];
  const bestBowler = [...bowlers]
    .filter((bowler) => bowler.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
  const bestOver = [...overs].sort((a, b) => b.runs - a.runs || a.overNumber - b.overNumber)[0];
  const fours = batters.reduce((sum, batter) => sum + (batter.fours ?? 0), 0);
  const sixes = batters.reduce((sum, batter) => sum + (batter.sixes ?? 0), 0);

  highlights.push(top
    ? `${top.name} top-scored with ${plural(top.runs, 'run')} from ${plural(top.balls, 'ball')} (${top.fours ?? 0} fours, ${top.sixes ?? 0} sixes).`
    : `${innings.battingTeam} scored ${plural(innings.runs, 'run')} in the innings.`);
  if (bestBowler)
    highlights.push(`${bestBowler.name} led the bowling with ${plural(bestBowler.wickets, 'wicket')} for ${plural(bestBowler.runsConceded, 'run')}.`);
  if (bestOver)
    highlights.push(`Over ${bestOver.overNumber} was the most productive, going for ${plural(bestOver.runs, 'run')}.`);
  highlights.push(`${plural(fours, 'four')} and ${plural(sixes, 'six')} were hit in the innings.`);

  while (highlights.length < 3)
    highlights.push(`${innings.battingTeam} finished on ${innings.runs} runs for ${innings.wickets} wickets.`);
  return highlights.slice(0, 3);
}

export const headlineOf = (innings) =>
  `${innings.battingTeam} finished on ${innings.runs}/${innings.wickets} in ${innings.overs} overs (run rate ${innings.runRate.toFixed(2)}).`;

export function parseHighlights(raw) {
  const match = /\{[\s\S]*\}/.exec(String(raw ?? ''));
  if (!match) return null;
  try {
    const highlights = JSON.parse(match[0]).highlights;
    if (!Array.isArray(highlights) || highlights.length !== 3) return null;
    const clean = highlights.map((line) => (typeof line === 'string' ? line.trim() : ''));
    return clean.every((line) => line && line.length <= 200) ? clean : null;
  } catch {
    return null;
  }
}
