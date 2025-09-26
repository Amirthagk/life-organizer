const schedule = require('node-schedule');
const Notification = require('../models/Notification');
const Task = require('../models/Task');
const Event = require('../models/Event');

class NotificationService {
  constructor(socketServer) {
    this.socketServer = socketServer;
    this.scheduledJobs = new Map();
    this.repeatJobs = new Map();
    this.completedItems = new Map(); // Track completed items with timestamp
    this.processedNotifications = new Set(); // Prevent reprocessing
  }

  async processScheduledNotifications() {
  try {
    const now = new Date();
    const notifications = await Notification.find({
      scheduledFor: { $lte: now },
      status: 'pending'
    }).populate('user');

    console.log(`[NotificationService] Processing ${notifications.length} scheduled notifications at ${now}`);

    for (const notification of notifications) {
      const notificationKey = `${notification._id}`;
      
      console.log(`[NotificationService] Processing notification: ${notification.title} (${notification.type})`);
      
      // Skip if already processed
      if (this.processedNotifications.has(notificationKey)) {
        console.log(`[NotificationService] Skipping already processed: ${notificationKey}`);
        continue;
      }

      // Check if related item is completed
      if (await this.isItemCompleted(notification)) {
        console.log(`[NotificationService] Related item completed for: ${notificationKey}`);
        await this.markNotificationCompleted(notification._id, 'Item already completed');
        continue;
      }

      // Check if we recently completed this type of notification for this item
      if (this.isRecentlyCompleted(notification)) {
        console.log(`[NotificationService] Recently completed duplicate: ${notificationKey}`);
        await this.markNotificationCompleted(notification._id, 'Recently completed duplicate');
        continue;
      }

      // Mark as processed to prevent reprocessing
      this.processedNotifications.add(notificationKey);
      console.log(`[NotificationService] Sending notification: ${notificationKey}`);

      await this.sendNotification(notification);
    }
  } catch (error) {
    console.error('[NotificationService] Error processing notifications:', error);
  }
}

  isRecentlyCompleted(notification) {
    if (!notification.relatedItem?.itemId) return false;

    const itemKey = `${notification.relatedItem.itemType}_${notification.relatedItem.itemId}_${notification.user}`;
    const completedTime = this.completedItems.get(itemKey);
    
    if (completedTime) {
      // Consider recently completed if within last 30 minutes
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
      return completedTime > thirtyMinutesAgo;
    }
    
    return false;
  }

  async sendNotification(notification) {
    try {
      console.log(`Sending notification: ${notification.title}`);

      // Double-check item completion before sending
      if (await this.isItemCompleted(notification)) {
        await this.markNotificationCompleted(notification._id, 'Item completed before send');
        return;
      }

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

      // Start repeat cycle with proper checks
      this.startRepeatCycle(notification);

    } catch (error) {
      console.error('Error sending notification:', error);
    }
  }

  startRepeatCycle(notification) {
    const repeatInterval = 5; // 5 minutes
    const maxRepeats = 3;
    const notificationId = notification._id.toString();

    // Don't start repeat if already completed
    if (notification.status === 'completed' || (notification.repeatCount || 0) >= maxRepeats) {
      return;
    }

    const repeatJobId = `repeat_${notificationId}`;
    
    // Cancel existing repeat job
    if (this.repeatJobs.has(repeatJobId)) {
      this.repeatJobs.get(repeatJobId).cancel();
      this.repeatJobs.delete(repeatJobId);
    }
    
    const repeatJob = schedule.scheduleJob(
      new Date(Date.now() + repeatInterval * 60000), 
      async () => {
        try {
          console.log(`Repeat job triggered for notification ${notificationId}`);

          const currentNotification = await Notification.findById(notificationId);
          
          // Check if notification still exists and is not completed
          if (!currentNotification || currentNotification.status === 'completed') {
            console.log(`Notification ${notificationId} completed or deleted, stopping repeats`);
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Check if related item is completed
          if (await this.isItemCompleted(currentNotification)) {
            console.log(`Related item completed for notification ${notificationId}, stopping repeats`);
            await this.markNotificationCompleted(notificationId, 'Related item completed');
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Check repeat count
          if ((currentNotification.repeatCount || 0) >= maxRepeats) {
            console.log(`Max repeats reached for notification ${notificationId}`);
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Update repeat count and send again
          await Notification.findByIdAndUpdate(notificationId, {
            $inc: { repeatCount: 1 },
            lastRepeated: new Date()
          });

          // Re-fetch notification with updated data
          const updatedNotification = await Notification.findById(notificationId).populate('user');
          await this.sendNotification(updatedNotification);
          
        } catch (error) {
          console.error('Error in repeat cycle:', error);
          this.repeatJobs.delete(repeatJobId);
        }
      }
    );

    this.repeatJobs.set(repeatJobId, repeatJob);
    console.log(`Started repeat cycle for notification ${notificationId}`);
  }

  async snoozeNotification(notificationId, minutes) {
    try {
      console.log(`Snoozing notification ${notificationId} for ${minutes} minutes`);

      const snoozedUntil = new Date(Date.now() + minutes * 60000);
      
      await Notification.findByIdAndUpdate(notificationId, {
        status: 'snoozed',
        snoozedUntil,
        $inc: { snoozeCount: 1 }
      });

      // Cancel current repeat job immediately
      const repeatJobId = `repeat_${notificationId}`;
      if (this.repeatJobs.has(repeatJobId)) {
        this.repeatJobs.get(repeatJobId).cancel();
        this.repeatJobs.delete(repeatJobId);
        console.log(`Cancelled repeat job ${repeatJobId}`);
      }

      // Remove from processed set to allow rescheduling
      this.processedNotifications.delete(notificationId);

      // Schedule wake up
      const wakeUpJob = schedule.scheduleJob(snoozedUntil, async () => {
        console.log(`Waking up notification ${notificationId}`);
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
      console.log(`Completing notification ${notificationId}`);

      const notification = await Notification.findById(notificationId);

      if (!notification) {
        throw new Error('Notification not found');
      }

      await this.markNotificationCompleted(notificationId, 'User completed');

      // Track completion to prevent duplicates
      if (notification.relatedItem?.itemId) {
        const itemKey = `${notification.relatedItem.itemType}_${notification.relatedItem.itemId}_${notification.user}`;
        this.completedItems.set(itemKey, new Date());
        
        // Clean up old entries after 1 hour
        setTimeout(() => {
          this.completedItems.delete(itemKey);
        }, 60 * 60 * 1000);
      }

      return notification;
    } catch (error) {
      console.error('Error completing notification:', error);
      throw error;
    }
  }

  async markNotificationCompleted(notificationId, reason = '') {
    try {
      console.log(`Marking notification ${notificationId} as completed: ${reason}`);

      // Mark notification as completed
      await Notification.findByIdAndUpdate(notificationId, {
        status: 'completed',
        completedAt: new Date(),
        completionReason: reason
      });

      // Cancel ALL related jobs immediately
      const jobIds = [
        notificationId,
        `repeat_${notificationId}`,
        `snooze_${notificationId}`
      ];

      jobIds.forEach(jobId => {
        if (this.scheduledJobs.has(jobId)) {
          this.scheduledJobs.get(jobId).cancel();
          this.scheduledJobs.delete(jobId);
          console.log(`Cancelled scheduled job ${jobId}`);
        }
        if (this.repeatJobs.has(jobId)) {
          this.repeatJobs.get(jobId).cancel();
          this.repeatJobs.delete(jobId);
          console.log(`Cancelled repeat job ${jobId}`);
        }
      });

      // Remove from processed set
      this.processedNotifications.delete(notificationId);

    } catch (error) {
      console.error('Error marking notification completed:', error);
    }
  }

  async completeAllNotificationsForItem(itemType, itemId) {
    try {
      console.log(`Completing all notifications for ${itemType} ${itemId}`);

      // Find all pending/sent notifications for this item
      const notifications = await Notification.find({
        'relatedItem.itemType': itemType,
        'relatedItem.itemId': itemId,
        status: { $in: ['pending', 'sent', 'snoozed'] }
      });

      console.log(`Found ${notifications.length} notifications to complete`);

      // Complete each notification
      for (const notification of notifications) {
        await this.markNotificationCompleted(notification._id, `${itemType} completed`);
      }

      // Bulk update in database
      const updateResult = await Notification.updateMany(
        {
          'relatedItem.itemType': itemType,
          'relatedItem.itemId': itemId,
          status: { $in: ['pending', 'sent', 'snoozed'] }
        },
        { 
          status: 'completed',
          completedAt: new Date(),
          completionReason: `${itemType} completed`
        }
      );

      console.log(`Bulk completed ${updateResult.modifiedCount} notifications`);

    } catch (error) {
      console.error('Error completing notifications for item:', error);
    }
  }

  async isItemCompleted(notification) {
    if (!notification.relatedItem || !notification.relatedItem.itemType || !notification.relatedItem.itemId) {
      return false;
    }

    try {
      let item;
      
      if (notification.relatedItem.itemType === 'Task') {
        item = await Task.findById(notification.relatedItem.itemId);
      } else if (notification.relatedItem.itemType === 'Event') {
        item = await Event.findById(notification.relatedItem.itemId);
      }
      
      if (!item) {
        console.log(`Item ${notification.relatedItem.itemId} not found, considering completed`);
        return true; // Item was deleted, consider completed
      }
      
      const isCompleted = item.status === 'completed' || item.completed === true;
      console.log(`Item ${notification.relatedItem.itemId} completed status: ${isCompleted}`);
      
      return isCompleted;
    } catch (error) {
      console.error('Error checking item completion:', error);
      return false;
    }
  }

  cleanup() {
    console.log('Cleaning up notification service');
    
    // Cancel all scheduled jobs
    this.scheduledJobs.forEach((job, id) => {
      job.cancel();
      console.log(`Cancelled scheduled job ${id}`);
    });
    
    this.repeatJobs.forEach((job, id) => {
      job.cancel();
      console.log(`Cancelled repeat job ${id}`);
    });
    
    this.scheduledJobs.clear();
    this.repeatJobs.clear();
    this.completedItems.clear();
    this.processedNotifications.clear();
  }
}

module.exports = NotificationService;