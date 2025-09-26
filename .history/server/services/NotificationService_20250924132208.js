class NotificationService {
  constructor(socketServer) {
    this.socketServer = socketServer;
    this.scheduledJobs = new Map();
    this.repeatJobs = new Map();
    this.completedItems = new Set(); // NEW: Track completed items
  }

  async processScheduledNotifications() {
    try {
      const now = new Date();
      const notifications = await Notification.find({
        scheduledFor: { $lte: now },
        status: 'pending'
      }).populate('user relatedItem.itemId');

      for (const notification of notifications) {
        // Check if related item is completed
        if (await this.isItemCompleted(notification)) {
          await this.completeNotification(notification._id);
          continue;
        }

        // Check if notification was already sent recently (prevent duplicates)
        const recentKey = `${notification.user._id}_${notification.relatedItem?.itemId}_${notification.type}`;
        if (this.completedItems.has(recentKey)) {
          continue;
        }

        await this.sendNotification(notification);
      }
    } catch (error) {
      console.error('Error processing notifications:', error);
    }
  }

  async completeNotification(notificationId) {
    try {
      const notification = await Notification.findById(notificationId)
        .populate('relatedItem.itemId');

      if (!notification) {
        throw new Error('Notification not found');
      }

      // Mark notification as completed
      await Notification.findByIdAndUpdate(notificationId, {
        status: 'completed',
        completedAt: new Date()
      });

      // Create completion key to prevent duplicates
      if (notification.relatedItem?.itemId) {
        const completionKey = `${notification.user}_${notification.relatedItem.itemId}_${notification.type}`;
        this.completedItems.add(completionKey);
        
        // Remove from completed items after 1 hour to allow for new notifications if item becomes pending again
        setTimeout(() => {
          this.completedItems.delete(completionKey);
        }, 60 * 60 * 1000);
      }

      // Cancel ALL related jobs immediately
      await this.cancelAllRelatedJobs(notification);

      // Stop any other notifications for the same item
      if (notification.relatedItem?.itemId) {
        await Notification.updateMany(
          {
            'relatedItem.itemType': notification.relatedItem.itemType,
            'relatedItem.itemId': notification.relatedItem.itemId,
            status: { $in: ['pending', 'sent', 'snoozed'] },
            _id: { $ne: notificationId }
          },
          { 
            status: 'completed',
            completedAt: new Date()
          }
        );
      }

      return notification;
    } catch (error) {
      console.error('Error completing notification:', error);
      throw error;
    }
  }

  async cancelAllRelatedJobs(notification) {
    const notificationId = notification._id.toString();
    const relatedItemId = notification.relatedItem?.itemId?.toString();
    
    // Job IDs to cancel
    const jobIds = [
      notificationId,
      `repeat_${notificationId}`,
      `snooze_${notificationId}`
    ];

    // If we have related item, also cancel jobs for that item
    if (relatedItemId) {
      jobIds.push(
        `item_${relatedItemId}`,
        `repeat_item_${relatedItemId}`
      );
    }

    // Cancel all jobs
    jobIds.forEach(jobId => {
      if (this.scheduledJobs.has(jobId)) {
        this.scheduledJobs.get(jobId).cancel();
        this.scheduledJobs.delete(jobId);
      }
      if (this.repeatJobs.has(jobId)) {
        this.repeatJobs.get(jobId).cancel();
        this.repeatJobs.delete(jobId);
      }
    });

    console.log(`Cancelled ${jobIds.length} jobs for notification ${notificationId}`);
  }

  async isItemCompleted(notification) {
    if (!notification.relatedItem || !notification.relatedItem.itemType || !notification.relatedItem.itemId) {
      return false;
    }

    try {
      const Model = require(`../models/${notification.relatedItem.itemType}`);
      const item = await Model.findById(notification.relatedItem.itemId);
      
      if (!item) return true; // Item was deleted, consider completed
      
      return item.status === 'completed' || item.completed === true;
    } catch (error) {
      console.error('Error checking item completion:', error);
      return false;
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
    }
    
    const repeatJob = schedule.scheduleJob(
      new Date(Date.now() + repeatInterval * 60000), 
      async () => {
        try {
          const currentNotification = await Notification.findById(notificationId);
          
          // Check if notification still exists and is not completed
          if (!currentNotification || currentNotification.status === 'completed') {
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Check if related item is completed
          if (await this.isItemCompleted(currentNotification)) {
            await this.completeNotification(notificationId);
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Check repeat count
          if ((currentNotification.repeatCount || 0) >= maxRepeats) {
            this.repeatJobs.delete(repeatJobId);
            return;
          }

          // Update repeat count and send again
          await Notification.findByIdAndUpdate(notificationId, {
            $inc: { repeatCount: 1 },
            lastRepeated: new Date()
          });

          await this.sendNotification(currentNotification);
        } catch (error) {
          console.error('Error in repeat cycle:', error);
          this.repeatJobs.delete(repeatJobId);
        }