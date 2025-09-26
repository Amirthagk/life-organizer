const mongoose = require('mongoose');

app.get('/api/notifications/test', async (req, res) => {
  try {
    const userId = 'YOUR_USER_ID_HERE'; // Replace with your MongoDB user _id
    const testNotification = {
      id: 'test123',
      title: 'Test Notification',
      message: 'This is a test notification!',
      type: 'default',
      priority: 'medium'
    };

    // Send via NotificationService
    await req.app.notificationService.sendNotification(userId, testNotification);

    res.json({ message: 'Test notification sent!' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to send test notification' });
  }
});

const notificationSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  message: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['task', 'event', 'habit', 'reminder'],
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  relatedItem: {
    itemType: {
      type: String,
      enum: ['Task', 'Event', 'Habit']
    },
    itemId: mongoose.Schema.Types.ObjectId
  },
  scheduledFor: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'sent', 'read', 'snoozed', 'completed'],
    default: 'pending'
  },
  snoozedUntil: Date,
  snoozeCount: { type: Number, default: 0 },
  repeatCount: { type: Number, default: 0 },
  sentAt: Date
}, {
  timestamps: true
});

notificationSchema.index({ user: 1, scheduledFor: 1, status: 1 });

module.exports = mongoose.model('Notification', notificationSchema);