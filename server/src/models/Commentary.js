import mongoose from 'mongoose';

const commentarySchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    seq: { type: Number, required: true },
    text: { type: String, required: true },
    source: { type: String, enum: ['llm', 'template'], required: true },
  },
  { timestamps: { createdAt: 'ts', updatedAt: false } }
);

commentarySchema.index({ matchId: 1, seq: 1 }, { unique: true });

export const Commentary = mongoose.model('Commentary', commentarySchema);

export const toPublicCommentary = (row) => ({
  type: 'commentary',
  matchId: row.matchId,
  seq: row.seq,
  text: row.text,
  source: row.source,
  ts: row.ts,
});
