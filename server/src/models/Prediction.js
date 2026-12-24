import mongoose from 'mongoose';
import { BUCKETS } from '../services/scoring.js';

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    game: { type: Number, required: true },
    innings: { type: Number, required: true },
    over: { type: Number, required: true },
    bucket: { type: String, enum: BUCKETS, required: true },
    scored: { type: Boolean, default: false },
    points: { type: Number, default: 0 },
    actualRuns: { type: Number, default: null },
  },
  { timestamps: true }
);

predictionSchema.index({ matchId: 1, userId: 1, game: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, game: 1, innings: 1, over: 1, scored: 1 });
predictionSchema.index({ matchId: 1, scored: 1, userId: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
