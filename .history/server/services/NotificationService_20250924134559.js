const schedule = require('node-schedule');
const Notification = require('../models/Notification');

class NotificationService {
  constructor(socketServer) {
    this.socketServer = socketServer;
    this.scheduledJobs = new Map();
  }

  async processScheduledNotifications() {
    try {
      const now = new Date();
      const notifications = await Notification.find({
        scheduledFor: { $lte: now },
        status: 'pending'
      }).populate('user');

      for (const notification of notifications) {
        await this.sendNotification(notification);
      }
    } catch (error) {
      console.error('Error processing notifications:', error);
    }
  }

  async sendNotification(notification) {
    try {
      // Send browser notification
      if (this.socketServer) {
        await this.socketServer.sendNotification(
          notification.user._id.toString(),
          {
            id: notification._id,
            title: notification.title,
            message: notification.message,
            type: notification.type,
            priority: notification.priority,
            timestamp: new Date(),
            actions: ['snooze', 'complete', 'dismiss']
          }
        );
      }

      // Update notification status
      await Notification.findByIdAndUpdate(notification._id, {
        status: 'sent',
        sentAt: new Date()
      });

      // Start repeat cycle if needed
      this.startRepeatCycle(notification);

    } catch (error) {
      console.error('Error sending notification:', error);
    }
  }

  startRepeatCycle(notification) {
    const repeatInterval = 5; // 5 minutes
    const maxRepeats = 3;

    if ((notification.repeatCount || 0) >= maxRepeats) {
      return;
    }

    const repeatJobId = `repeat_${notification._id}`;
    
    const repeatJob = schedule.scheduleJob(
      new Date(Date.now() + repeatInterval * 60000), 
      async () => {
        const currentNotification = await Notification.findById(notification._id);
        
        if (currentNotification && currentNotification.status === 'sent') {
          await Notification.findByIdAndUpdate(notification._id, {
            $inc: { repeatCount: 1 }
          });
          await this.sendNotification(currentNotification);
        }
      }
    );

    this.scheduledJobs.set(repeatJobId, repeatJob);
  }

  async snoozeNotification(notificationId, minutes) {
    try {
      const snoozedUntil = new Date(Date.now() + minutes * 60000);
      
      await Notification.findByIdAndUpdate(notificationId, {
        status: 'snoozed',
        snoozedUntil,
        $inc: { snoozeCount: 1 }
      });

      // Schedule wake up
      const wakeUpJob = schedule.scheduleJob(snoozedUntil, async () => {
        await Notification.findByIdAndUpdate(notificationId, {
          status: 'pending'
        });
      });

      this.scheduledJobs.set(`snooze_${notificationId}`, wakeUpJob);

    } catch (error) {
      console.error('Error snoozing notification:', error);
      throw error;
    }
  }

  async completeNotification(notificationId) {
    try {
      await Notification.findByIdAndUpdate(notificationId, {
        status: 'completed'
      });

      // Cancel repeat jobs
      const repeatJobId = `repeat_${notificationId}`;
      if (this.scheduledJobs.has(repeatJobId)) {
        this.scheduledJobs.get(repeatJobId).cancel();
        this.scheduledJobs.delete(repeatJobId);
      }
    } catch (error) {
      console.error('Error completing notification:', error);
      throw error;
    }
  }

  cleanup() {
    this.scheduledJobs.forEach(job => job.cancel());
    this.scheduledJobs.clear();
  }
}

module.exports = NotificationService;