import { Ball } from '../models/Ball.js';
import { Commentary, toPublicCommentary } from '../models/Commentary.js';
import { Match } from '../models/Match.js';
import { config } from '../config.js';
import { bus } from './bus.js';
import { ballFacts, templateCommentary, validateCommentary } from './commentaryRules.js';
import { complete, llmEnabled } from './llm.js';
import { createQueue } from './queue.js';

const queue = createQueue({ concurrency: 2, maxQueue: 20 });
const attempts = [];
let breakerUntil = 0;
let initialized = false;

function takeBudget(now = Date.now()) {
  while (attempts.length && now - attempts[0] >= 60_000) attempts.shift();
  if (attempts.length >= config.commentaryPerMin) return false;
  attempts.push(now);
  return true;
}

async function makeCommentary(ball, { forceTemplate = false } = {}) {
  const existing = await Commentary.findOne({ matchId: ball.matchId, seq: ball.seq }).lean();
  if (existing) return toPublicCommentary(existing);

  let text;
  let source = 'template';
  const match = await Match.findById(ball.matchId).lean();
  if (!forceTemplate && llmEnabled() && Date.now() >= breakerUntil && takeBudget()) {
    try {
      const response = await complete({
        system: 'Write one concise, factual cricket commentary line for this delivery. Use only the supplied ball facts and player names. Do not mention cumulative statistics, milestones, or players not in the ball facts. Use no numbers except the listed runs, extras, or total. Keep the first line to 160 characters or fewer.',
        user: JSON.stringify(ballFacts(ball)),
        maxTokens: 64,
        temperature: 0.4,
      });
      if (!validateCommentary(response, ball, match)) throw new Error('LLM commentary failed validation');
      text = response.trim();
      source = 'llm';
    } catch (error) {
      breakerUntil = Date.now() + 30_000;
      console.error('[commentary] LLM failed; using template:', error.message);
    }
  }
  text ??= templateCommentary(ball);

  const row = await Commentary.findOneAndUpdate(
    { matchId: ball.matchId, seq: ball.seq },
    { $setOnInsert: { matchId: ball.matchId, seq: ball.seq, text, source } },
    { upsert: true, new: true, lean: true }
  );
  const message = toPublicCommentary(row);
  bus.emit('commentary', message);
  return message;
}

function enqueue(ball) {
  queue.add(() => makeCommentary(ball)).catch((error) => {
    if (error.code === 'QUEUE_FULL') {
      makeCommentary(ball, { forceTemplate: true })
        .catch((failure) => console.error('[commentary] template fallback failed:', failure.message));
    } else {
      console.error('[commentary] generation failed:', error.message);
    }
  });
}

export function initCommentary() {
  if (initialized) return;
  initialized = true;
  bus.on('ball', enqueue);
}

export async function backfillCommentary(matchId, limit = 500) {
  const count = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 5000) : 500;
  const balls = await Ball.find({ matchId }).sort({ seq: -1 }).limit(count).lean();
  for (const ball of balls.reverse()) await makeCommentary(ball);
}
