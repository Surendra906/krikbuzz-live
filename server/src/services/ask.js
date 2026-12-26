import { Ball } from '../models/Ball.js';
import { buildFacts } from './facts.js';
import { complete, llmEnabled } from './llm.js';
import { answerFromRules, parseAnswer, REFUSAL, UNAVAILABLE, UNVERIFIED, validateAnswer } from './askRules.js';

export async function askMatch(match, question) {
  const balls = await Ball.find({ matchId: match._id, game: match.game }).sort({ seq: 1 }).lean();
  const facts = buildFacts(balls, match);
  const rulesAnswer = answerFromRules(question, facts);
  if (rulesAnswer !== REFUSAL) return { answer: rulesAnswer };
  if (!llmEnabled()) return { answer: rulesAnswer };

  try {
    const raw = await complete({
      system: 'Answer only using the supplied current-game cricket facts. If the question is outside the match or cannot be answered from those facts, say so. Do not introduce any number or player name not present in the facts. Return only a concise answer.',
      user: JSON.stringify({ question, facts }),
      maxTokens: 120,
      temperature: 0,
    });
    const answer = parseAnswer(raw);
    if (!validateAnswer(answer, facts)) return { answer: UNVERIFIED };
    return { answer };
  } catch {
    return { answer: UNAVAILABLE };
  }
}
