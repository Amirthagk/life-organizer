const Notification = require('../models/Notification'); // your Mongoose model
const { io } = require('../app'); // make sure this path points to your app.js

class NotificationService {
  // Create a new notification and emit it to the frontend
  static async sendNotification(userId, title, message, priority = 'medium') {
    try {
      const notification = await Notification.create({
        user: userId,
        title,
        message,
        priority,
        completed: false
      });

      // Emit notification to the user via Socket.IO
      io.to(userId.toString()).emit('notification:new', {
        id: notification._id,
        title: notification.title,
        message: notification.message,
        priority: notification.priority,
        createdAt: notification.createdAt
      });

      return notification;
    } catch (err) {
      console.error('Error sending notification:', err);
      throw err;
    }
  }

  // Mark a notification as completed
  static async completeNotification(notificationId) {
    try {
      const notification = await Notification.findByIdAndUpdate(
        notificationId,
        { completed: true },
        { new: true }
      );

      if (!notification) throw new Error('Notification not found');

      // Emit completion event
      io.to(notification.user.toString()).emit('notification:completed', {
        notificationId: notification._id,
        acknowledged: true
      });

      return notification;
    } catch (err) {
      console.error('Error completing notification:', err);
      throw err;
    }
  }

  // Snooze a notification
  static async snoozeNotification(notificationId, minutes = 5) {
    try {
      const notification = await Notification.findById(notificationId);
      if (!notification) throw new Error('Notification not found');

      const snoozedUntil = new Date(Date.now() + minutes * 60 * 1000);
      notification.snoozedUntil = snoozedUntil;
      await notification.save();

      // Emit snooze event
      io.to(notification.user.toString()).emit('notification:snoozed', {
        notificationId: notification._id,
        snoozedUntil
      });

      return notification;
    } catch (err) {
      console.error('Error snoozing notification:', err);
      throw err;
    }
  }

  // Fetch all notifications for a user
  static async getUserNotifications(userId) {
    return Notification.find({ user: userId }).sort({ createdAt: -1 });
  }
}

module.exports = NotificationService;
