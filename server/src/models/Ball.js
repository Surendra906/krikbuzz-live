import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    game: Number,
    innings: Number,
    over: Number,   // 0-based over number
    ball: Number,   // legal balls completed in this over after this delivery
    batter: String,
    bowler: String,
    runs: { type: Number, default: 0 },     // runs off the bat
    extras: { type: Number, default: 0 },   // wide / no-ball penalty
    extraType: { type: String, enum: ['wide', 'noball'], default: null },
    wicket: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: 'ts', updatedAt: false } }
);

// seq is unique per match: guarantees no duplicate sequence numbers
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, game: 1, innings: 1, seq: 1 });

export const Ball = mongoose.model('Ball', ballSchema);

// One shape used by REST now and WebSocket on Day 2
export function toPublicBall(b) {
  return {
    type: 'ball',
    matchId: b.matchId,
    seq: b.seq,
    game: b.game,
    innings: b.innings,
    over: b.over,
    ball: b.ball,
    batter: b.batter,
    bowler: b.bowler,
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType,
    wicket: b.wicket,
    total: b.runs + b.extras,
    legal: !b.extraType,
    ts: b.ts,
  };
}