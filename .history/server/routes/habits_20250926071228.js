const express = require('express');
const Habit = require('../models/Habit');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all habits
router.get('/', auth, async (req, res) => {
  try {
    const habits = await Habit.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json(habits);
  } catch (error) {
    console.error('Error fetching habits:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create habit
router.post('/', auth, async (req, res) => {
  try {
    const habit = new Habit({
      ...req.body,
      user: req.user._id
    });
    await habit.save();
    
    // Create daily reminder notification for habit
    const now = new Date();
    const reminderTime = new Date();
    reminderTime.setHours(9, 0, 0, 0); // 9 AM reminder
    
    if (reminderTime <= now) {
      reminderTime.setDate(reminderTime.getDate() + 1); // Tomorrow if past 9 AM
    }

    const notification = new Notification({
      title: `Habit Reminder: ${habit.name}`,
      message: `Time to work on your habit: "${habit.name}"`,
      type: 'habit',
      priority: 'medium',
      user: req.user._id,
      relatedItem: {
        itemType: 'Habit',
        itemId: habit._id
      },
      scheduledFor: reminderTime
    });
    
    await notification.save();
    
    res.status(201).json(habit);
  } catch (error) {
    console.error('Error creating habit:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update habit completion
router.post('/:id/complete', auth, async (req, res) => {
  try {
    const { date = new Date(), count = 1 } = req.body;
    const habit = await Habit.findOne({ _id: req.params.id, user: req.user._id });
    
    if (!habit) {
      return res.status(404).json({ message: 'Habit not found' });
    }
    
    const completionDate = new Date(date).toDateString();
    const existingCompletion = habit.completions.find(
      comp => new Date(comp.date).toDateString() === completionDate
    );
    
    if (existingCompletion) {
      existingCompletion.count += count;
    } else {
      habit.completions.push({ date: new Date(date), count });
    }
    
    // Update streak calculation
    const sortedCompletions = habit.completions
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    
    let currentStreak = 0;
    let checkDate = new Date();
    
    for (let completion of sortedCompletions) {
      const compDate = new Date(completion.date).toDateString();
      const expectedDate = new Date(checkDate).toDateString();
      
      if (compDate === expectedDate) {
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }
    
    habit.streak.current = currentStreak;
    if (currentStreak > habit.streak.longest) {
      habit.streak.longest = currentStreak;
      
      // Award badges
      if (currentStreak >= 7 && !habit.badges.find(b => b.name === 'Week Warrior')) {
        habit.badges.push({
          name: 'Week Warrior',
          description: '7 day streak achieved!',
          earnedAt: new Date()
        });
      }
      if (currentStreak >= 30 && !habit.badges.find(b => b.name === 'Month Master')) {
        habit.badges.push({
          name: 'Month Master',
          description: '30 day streak achieved!',
          earnedAt: new Date()
        });
      }
    }
    
    await habit.save();

    // Complete today's habit reminder notifications
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    await Notification.updateMany(
      {
        'relatedItem.itemType': 'Habit',
        'relatedItem.itemId': habit._id,
        user: req.user._id,
        scheduledFor: { $gte: today, $lt: tomorrow },
        status: { $in: ['pending', 'sent', 'snoozed'] }
      },
      {
        status: 'completed',
        completedAt: new Date(),
        completionReason: 'Habit completed for today'
      }
    );

    res.json(habit);
  } catch (error) {
    console.error('Error completing habit:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete habit
router.delete('/:id', auth, async (req, res) => {
  try {
    const habit = await Habit.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!habit) {
      return res.status(404).json({ message: 'Habit not found' });
    }

    // Clean up related notifications
    if (req.app.notificationService) {
      await req.app.notificationService.completeAllNotificationsForItem('Habit', habit._id);
    }
    
    res.json({ message: 'Habit deleted' });
  } catch (error) {
    console.error('Error deleting habit:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;