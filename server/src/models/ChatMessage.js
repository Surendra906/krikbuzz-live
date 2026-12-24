import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 280 },
  },
  { timestamps: { createdAt: 'ts', updatedAt: false } }
);
chatSchema.index({ matchId: 1, ts: -1 });

export const ChatMessage = mongoose.model('ChatMessage', chatSchema);

export const toPublicChat = (m) => ({
  id: String(m._id), matchId: m.matchId, userId: String(m.userId),
  name: m.name, text: m.text, ts: new Date(m.ts).toISOString(),
});
