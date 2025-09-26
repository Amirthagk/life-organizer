const express = require('express');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const auth = require('../middleware/auth');

const router = express.Router();

// Get all tasks
router.get('/', auth, async (req, res) => {
  try {
    const { status, priority, sort = 'dueDate' } = req.query;
    
    let filter = { user: req.user._id };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const tasks = await Task.find(filter).sort({ [sort]: 1, order: 1 });
    res.json(tasks);
  } catch (error) {
    console.error('Error fetching tasks:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Create task
router.post('/', auth, async (req, res) => {
  try {
    const task = new Task({
      ...req.body,
      user: req.user._id
    });
    await task.save();

    // Create notification for task reminder
    if (task.dueDate) {
      const reminderTime = new Date(task.dueDate.getTime() - 60 * 60 * 1000); // 1 hour before
      
      const notification = new Notification({
        title: `Task Reminder: ${task.title}`,
        message: `Don't forget to complete "${task.title}" by ${task.dueDate.toLocaleString()}`,
        type: 'task',
        priority: task.priority,
        user: req.user._id,
        relatedItem: {
          itemType: 'Task',
          itemId: task._id
        },
        scheduledFor: reminderTime
      });
      
      await notification.save();
    }

    res.status(201).json(task);
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update task
router.patch('/:id', auth, async (req, res) => {
  try {
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      req.body,
      { new: true }
    );
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // If task completed, immediately stop all notifications
    if (req.body.status === 'completed') {
      console.log(`Task ${task._id} completed, stopping all notifications`);
      
      // Use notification service to properly complete notifications
      if (req.app.notificationService) {
        await req.app.notificationService.completeAllNotificationsForItem('Task', task._id);
      }
    }
    
    res.json(task);
  } catch (error) {
    console.error('Error updating task:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete task
router.delete('/:id', auth, async (req, res) => {
  try {
    const task = await Task.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Clean up related notifications when task is deleted
    if (req.app.notificationService) {
      await req.app.notificationService.completeAllNotificationsForItem('Task', task._id);
    }
    
    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.error('Error deleting task:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Quick complete task endpoint
router.patch('/:id/complete', auth, async (req, res) => {
  try {
    console.log(`Quick completing task ${req.params.id}`);

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { 
        status: 'completed',
        completedAt: new Date()
      },
      { new: true }
    );
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    // Immediately stop all notifications using service
    if (req.app.notificationService) {
      await req.app.notificationService.completeAllNotificationsForItem('Task', task._id);
    }

    console.log(`Task ${task._id} completed successfully`);
    res.json(task);
  } catch (error) {
    console.error('Error completing task:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Reorder tasks
router.patch('/reorder', auth, async (req, res) => {
  try {
    const { taskOrders } = req.body; // Array of { id, order }
    
    const updates = taskOrders.map(({ id, order }) =>
      Task.updateOne({ _id: id, user: req.user._id }, { order })
    );
    
    await Promise.all(updates);
    res.json({ message: 'Tasks reordered' });
  } catch (error) {
    console.error('Error reordering tasks:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
