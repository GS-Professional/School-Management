const mongoose = require('mongoose');

const aiChatSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, default: 'General' },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    source: { type: String, enum: ['openai', 'fallback'], default: 'fallback' },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AiChat', aiChatSchema);
