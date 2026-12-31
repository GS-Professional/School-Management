const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'teacher', 'student'], required: true },
    classId: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', default: null },
    rollNumber: { type: String, trim: true, default: null, index: true },
    subject: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    avatarColor: { type: String, default: '#4f46e5' },
    lastActive: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
