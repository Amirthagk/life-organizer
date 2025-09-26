const express = require('express');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all notifications for user
router.get('/', auth, async (req, res) => {
  try {
    const { status, type } = req.query;
    
    let filter = { user: req.user._id };
    if (status) filter.status = status;
    if (type) filter.type = type;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(20);

    res.json(notifications);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Snooze notification
router.patch('/:id/snooze', auth, async (req, res) => {
  try {
    console.log(`Snooze request for notification ${req.params.id}`);
    const { minutes = 5 } = req.body;
    
    // Check if notification exists and belongs to user
    const notification = await Notification.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!notification) {
      console.log(`Notification ${req.params.id} not found for user ${req.user._id}`);
      return res.status(404).json({ message: 'Notification not found' });
    }

    // Use notification service if available
    if (req.app.notificationService) {
      await req.app.notificationService.snoozeNotification(req.params.id, minutes);
    } else {
      // Fallback: manual update
      const snoozedUntil = new Date(Date.now() + minutes * 60000);
      await Notification.findByIdAndUpdate(req.params.id, {
        status: 'snoozed',
        snoozedUntil,
        $inc: { snoozeCount: 1 }
      });
    }

    console.log(`Notification ${req.params.id} snoozed for ${minutes} minutes`);
    res.json({ 
      message: 'Notification snoozed successfully',
      snoozedFor: minutes,
      snoozedUntil: new Date(Date.now() + minutes * 60000)
    });
  } catch (error) {
    console.error('Error snoozing notification:', error);
    res.status(500).json({ 
      message: 'Failed to snooze notification',
      error: error.message 
    });
  }
});

// Complete notification
router.patch('/:id/complete', auth, async (req, res) => {
  try {
    console.log(`Complete request for notification ${req.params.id}`);
    
    // Check if notification exists and belongs to user
    const notification = await Notification.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!notification) {
      console.log(`Notification ${req.params.id} not found for user ${req.user._id}`);
      return res.status(404).json({ message: 'Notification not found' });
    }

    // Use notification service if available
    if (req.app.notificationService) {
      await req.app.notificationService.completeNotification(req.params.id);
    } else {
      // Fallback: manual update
      await Notification.findByIdAndUpdate(req.params.id, {
        status: 'completed',
        completedAt: new Date()
      });
    }

    console.log(`Notification ${req.params.id} completed successfully`);
    res.json({ 
      message: 'Notification completed successfully',
      notificationId: req.params.id
    });
  } catch (error) {
    console.error('Error completing notification:', error);
    res.status(500).json({ 
      message: 'Failed to complete notification',
      error: error.message 
    });
  }
});

// Create notification (for testing)
router.post('/', auth, async (req, res) => {
  try {
    const notification = new Notification({
      ...req.body,
      user: req.user._id
    });
    await notification.save();
    res.status(201).json(notification);
  } catch (error) {
    console.error('Error creating notification:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Test endpoint to create a sample notification
router.post('/test', auth, async (req, res) => {
  try {
    const testNotification = new Notification({
      title: 'Test Notification',
      message: 'This is a test notification to verify the system works',
      type: 'reminder',
      priority: 'medium',
      user: req.user._id,
      scheduledFor: new Date(Date.now() + 30000) // 30 seconds from now
    });
    
    await testNotification.save();
    res.json({ 
      message: 'Test notification created',
      notification: testNotification
    });
  } catch (error) {
    console.error('Error creating test notification:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;