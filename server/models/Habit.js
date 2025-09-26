const mongoose = require('mongoose');

const habitSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  frequency: {
    type: String,
    enum: ['daily', 'weekly'],
    default: 'daily'
  },
  targetCount: {
    type: Number,
    default: 1
  },
  completions: [{
    date: { type: Date, required: true },
    count: { type: Number, default: 1 }
  }],
  streak: {
    current: { type: Number, default: 0 },
    longest: { type: Number, default: 0 }
  },
  badges: [{
    name: String,
    earnedAt: Date,
    description: String
  }],
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Habit', habitSchema);