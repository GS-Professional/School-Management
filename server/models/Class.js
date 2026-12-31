const mongoose = require('mongoose');

const classSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    grade: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    roomId: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Class', classSchema);
