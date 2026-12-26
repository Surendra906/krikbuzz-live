import { Ball } from '../models/Ball.js';
import { Commentary } from '../models/Commentary.js';
import { InningsSummary } from '../models/InningsSummary.js';
import { ChatMessage } from '../models/ChatMessage.js';

export function startRetention(matchId, {
  keepBalls = 20_000,
  keepGames = 300,
  chatDays = 7,
  everyMs = 3_600_000,
} = {}) {
  async function prune() {
    try {
      const latest = await Ball.findOne({ matchId }).sort({ seq: -1 }).select('seq game').lean();
      if (!latest) return;
      const cutoff = latest.seq - keepBalls;
      if (cutoff > 0) {
        const [balls, commentary] = await Promise.all([
          Ball.deleteMany({ matchId, seq: { $lte: cutoff } }),
          Commentary.deleteMany({ matchId, seq: { $lte: cutoff } }),
        ]);
        if (balls.deletedCount)
          console.log(`[retention] pruned ${balls.deletedCount} balls and ${commentary.deletedCount} commentary lines`);
      }
      await InningsSummary.deleteMany({ matchId, game: { $lt: latest.game - keepGames } });
      await ChatMessage.deleteMany({
        matchId,
        ts: { $lt: new Date(Date.now() - chatDays * 86_400_000) },
      });
    } catch (error) {
      console.error('[retention]', error.message);
    }
  }

  setTimeout(prune, 60_000).unref();
  return setInterval(prune, everyMs).unref();
}
