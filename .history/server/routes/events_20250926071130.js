const express = require('express');
const Event = require('../models/Event');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all events
router.get('/', auth, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    let filter = { user: req.user._id };
    
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }
    
    const events = await Event.find(filter).sort({ date: 1 });
    res.json(events);
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create event
router.post('/', auth, async (req, res) => {
  try {
    console.log('Creating event with data:', req.body);
    
    const event = new Event({
      ...req.body,
      user: req.user._id
    });
    
    await event.save();

    // Create notification for event reminder
    if (event.date) {
      const reminderTime = new Date(event.date.getTime() - 60 * 60 * 1000); // 1 hour before
      
      const notification = new Notification({
        title: `Event Reminder: ${event.title}`,
        message: `Don't forget about "${event.title}" at ${event.date.toLocaleString()}`,
        type: 'event',
        priority: 'medium',
        user: req.user._id,
        relatedItem: {
          itemType: 'Event',
          itemId: event._id
        },
        scheduledFor: reminderTime
      });
      
      await notification.save();
      console.log(`Created notification for event ${event._id}`);
    }
    
    console.log('Event created successfully:', event);
    res.status(201).json(event);
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ message: error.message || 'Failed to create event' });
  }
});

// Update event
router.patch('/:id', auth, async (req, res) => {
  try {
    const event = await Event.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      req.body,
      { new: true }
    );
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // If event completed, stop all notifications
    if (req.body.completed === true) {
      console.log(`Event ${event._id} completed, stopping all notifications`);
      
      if (req.app.notificationService) {
        await req.app.notificationService.completeAllNotificationsForItem('Event', event._id);
      }
    }
    
    res.json(event);
  } catch (error) {
    console.error('Error updating event:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete event
router.delete('/:id', auth, async (req, res) => {
  try {
    const event = await Event.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Clean up related notifications when event is deleted
    if (req.app.notificationService) {
      await req.app.notificationService.completeAllNotificationsForItem('Event', event._id);
    }
    
    res.json({ message: 'Event deleted' });
  } catch (error) {
    console.error('Error deleting event:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// NEW: Complete event endpoint
router.patch('/:id/complete', auth, async (req, res) => {
  try {
    console.log(`Completing event ${req.params.id}`);

    const event = await Event.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { 
        completed: true,
        completedAt: new Date()
      },
      { new: true }
    );
    
    if (!event) {
      return res.status(404).json({ message: 'Event not found' });
    }

    // Stop all notifications using service
    if (req.app.notificationService) {
      await req.app.notificationService.completeAllNotificationsForItem('Event', event._id);
    }

    console.log(`Event ${event._id} completed successfully`);
    res.json(event);
  } catch (error) {
    console.error('Error completing event:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;