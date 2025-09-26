const express = require('express');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// -------------------- Get all notifications --------------------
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

// -------------------- Snooze a notification --------------------
router.patch('/:id/snooze', auth, async (req, res) => {
  try {
    const { minutes = 5 } = req.body;
    await req.app.notificationService.snoozeNotification(req.params.id, minutes);
    res.json({ message: 'Notification snoozed' });
  } catch (error) {
    console.error('Error snoozing notification:', error);
    res.status(500).json({ message: error.message });
  }
});

// -------------------- Complete a notification --------------------
router.patch('/:id/complete', auth, async (req, res) => {
  try {
    await req.app.notificationService.completeNotification(req.params.id);
    res.json({ message: 'Notification completed' });
  } catch (error) {
    console.error('Error completing notification:', error);
    res.status(500).json({ message: error.message });
  }
});

// -------------------- Create a new notification --------------------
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
router.get('/debug/:id', auth, async (req, res) => {
  try {
    const notification = await Notification.findById(req.params.id)
      .populate('relatedItem.itemId');
    
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    // Check related item status
    let relatedItemStatus = null;
    if (notification.relatedItem?.itemId) {
      const Model = require(`../models/${notification.relatedItem.itemType}`);
      const item = await Model.findById(notification.relatedItem.itemId);
      relatedItemStatus = item ? item.status : 'DELETED';
    }

    res.json({
      notification: {
        id: notification._id,
        status: notification.status,
        title: notification.title,
        repeatCount: notification.repeatCount || 0,
        completedAt: notification.completedAt,
        scheduledFor: notification.scheduledFor
      },
      relatedItem: {
        type: notification.relatedItem?.itemType,
        id: notification.relatedItem?.itemId,
        status: relatedItemStatus
      }
    });
  } catch (error) {
    console.error('Debug endpoint error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;