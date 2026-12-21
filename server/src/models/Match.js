import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema({
  _id: { type: String }, // "demo"
  name: String,
  teams: { A: { name: String }, B: { name: String } },
  overs: Number,
  game: { type: Number, default: 0 },    // increments every time the demo match restarts
  innings: { type: Number, default: 1 },
  lastResult: { type: String, default: null },
});

export const Match = mongoose.model('Match', matchSchema);