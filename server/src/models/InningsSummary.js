import mongoose from 'mongoose';

const inningsSummarySchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    game: { type: Number, required: true },
    innings: { type: Number, required: true },
    battingTeam: String,
    runs: Number,
    wickets: Number,
    overs: String,
    target: { type: Number, default: null },
    result: { type: String, default: null },
    headline: String,
    highlights: [String],
    source: { type: String, enum: ['llm', 'rules'], required: true },
  },
  { timestamps: { createdAt: 'ts', updatedAt: false } }
);

inningsSummarySchema.index({ matchId: 1, game: 1, innings: 1 }, { unique: true });

export const InningsSummary = mongoose.model('InningsSummary', inningsSummarySchema);
