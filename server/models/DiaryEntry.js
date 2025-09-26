const mongoose = require('mongoose');

const diaryEntrySchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  content: {
    type: String,
    required: true
  },
  mood: {
    type: String,
    enum: ['happy', 'sad', 'neutral', 'excited', 'angry', 'anxious', 'grateful'],
    default: 'neutral'
  },
  images: [{
    filename: String,
    path: String,
    mimetype: String
  }],
  tags: [String],
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

diaryEntrySchema.index({ title: 'text', content: 'text', tags: 'text' });

module.exports = mongoose.model('DiaryEntry', diaryEntrySchema);