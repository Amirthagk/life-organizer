const express = require('express');
const Habit = require('../models/Habit');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all habits
router.get('/', auth, async (req, res) => {
  try {
    const habits = await Habit.find({ user: req.user._id }).sort({ createdAt: -1 });

    // add completedToday flag for each habit
    const todayStr = new Date().toDateString();
    const habitsWithStatus = habits.map(h => {
      const doneToday = h.completions.some(c => new Date(c.date).toDateString() === todayStr);
      return {
        ...h.toObject(),
        completedToday: doneToday
      };
    });

    res.json(habitsWithStatus);
  } catch (error) {
    console.error(error);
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
    res.status(201).json(habit);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update habit completion
router.post('/:id/complete', auth, async (req, res) => {
  try {
    const { date = new Date(), count = 1 } = req.body;

    const habit = await Habit.findOne({ _id: req.params.id, user: req.user._id });
    if (!habit) return res.status(404).json({ message: 'Habit not found' });

    const completionDate = new Date(date).toDateString();

    const existingCompletion = habit.completions.find(
      comp => new Date(comp.date).toDateString() === completionDate
    );

    if (existingCompletion) {
      existingCompletion.count += count;
    } else {
      habit.completions.push({ date: new Date(date), count });
    }

    // Update streak
    const sortedCompletions = habit.completions
      .sort((a, b) => new Date(b.date) - new Date(a.date));

    let currentStreak = 0;
    let checkDate = new Date();

    for (let completion of sortedCompletions) {
      if (new Date(completion.date).toDateString() === new Date(checkDate).toDateString()) {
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
      if (currentStreak >= 7 && !habit.badges.some(b => b.name === 'Week Warrior')) {
        habit.badges.push({
          name: 'Week Warrior',
          description: '7 day streak achieved!',
          earnedAt: new Date()
        });
      }
      if (currentStreak >= 30 && !habit.badges.some(b => b.name === 'Month Master')) {
        habit.badges.push({
          name: 'Month Master',
          description: '30 day streak achieved!',
          earnedAt: new Date()
        });
      }
    }

    await habit.save();

    // Add completedToday flag for frontend
    const doneToday = habit.completions.some(
      c => new Date(c.date).toDateString() === new Date().toDateString()
    );

    res.json({ ...habit.toObject(), completedToday: doneToday });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get habit statistics
router.get('/:id/stats', auth, async (req, res) => {
  try {
    const habit = await Habit.findOne({ _id: req.params.id, user: req.user._id });
    if (!habit) return res.status(404).json({ message: 'Habit not found' });

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const recentCompletions = habit.completions.filter(
      comp => new Date(comp.date) >= thirtyDaysAgo
    );

    const weeklyProgress = [];
    for (let i = 0; i < 4; i++) {
      const weekStart = new Date(now.getTime() - (i + 1) * 7 * 24 * 60 * 60 * 1000);
      const weekEnd = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);

      const weekCompletions = recentCompletions.filter(comp => {
        const compDate = new Date(comp.date);
        return compDate >= weekStart && compDate <= weekEnd;
      });

      weeklyProgress.unshift({
        week: `Week ${4 - i}`,
        completions: weekCompletions.reduce((sum, comp) => sum + comp.count, 0)
      });
    }

    res.json({
      totalCompletions: habit.completions.reduce((sum, comp) => sum + comp.count, 0),
      currentStreak: habit.streak.current,
      longestStreak: habit.streak.longest,
      weeklyProgress,
      badges: habit.badges
    });
  } catch (error) {
    console.error(error);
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

    if (!habit) return res.status(404).json({ message: 'Habit not found' });

    res.json({ message: 'Habit deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
