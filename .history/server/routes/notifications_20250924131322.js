const express = require('express');
const { body, validationResult } = require('express-validator');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// -------------------- Get all notifications (with filters + pagination) --------------------
router.get('/', auth, async (req, res) => {
  try {
    const { status, type, page = 1, limit = 20 } = req.query;
    let filter = { user: req.user._id };

    if (status) filter.status = status;
    if (type) filter.type = type;

    const notifications = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * parseInt(limit))
      .limit(parseInt(limit));

    const total = await Notification.countDocuments(filter);

    res.json({
      success: true,
      page: parseInt(page),
      totalPages: Math.ceil(total / limit),
      data: notifications,
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// -------------------- Snooze a notification --------------------
router.patch('/:id/snooze', auth, async (req, res) => {
  try {
    const { minutes = 5 } = req.body;

    const notification = await Notification.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    await req.app.notificationService.snoozeNotification(notification._id, minutes);
    res.json({ success: true, message: 'Notification snoozed' });
  } catch (error) {
    console.error('Error snoozing notification:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// -------------------- Complete a notification --------------------
router.patch('/:id/complete', auth, async (req, res) => {
  try {
    const notification = await Notification.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    await req.app.notificationService.completeNotification(notification._id);
    res.json({ success: true, message: 'Notification completed' });
  } catch (error) {
    console.error('Error completing notification:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// -------------------- Create a new notification --------------------
router.post(
  '/',
  auth,
  [
    body('title').isString().notEmpty().withMessage('Title is required'),
    body('type').isIn(['event', 'reminder', 'task']).withMessage('Invalid type'),
    body('status').optional().isIn(['pending', 'completed', 'snoozed']),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, errors: errors.array() });
      }

      const notification = new Notification({
        ...req.body,
        user: req.user._id,
      });

      await notification.save();
      res.status(201).json({ success: true, data: notification });
    } catch (error) {
      console.error('Error creating notification:', error);
      res.status(500).json({ success: false, message: 'Server error' });
    }
  }
);

module.exports = router;
