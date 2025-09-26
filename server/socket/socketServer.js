const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

class SocketServer {
  constructor(server) {
    this.io = socketIo(server, {
      cors: {
        origin: process.env.CLIENT_URL || "http://localhost:3000",
        methods: ["GET", "POST"]
      }
    });
    
    this.connectedUsers = new Map();
    this.setupMiddleware();
    this.setupEventHandlers();
  }

  setupMiddleware() {
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;
        if (!token) {
          throw new Error('No token provided');
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId);
        
        if (!user) {
          throw new Error('Invalid token');
        }

        socket.userId = user._id.toString();
        socket.user = user;
        next();
      } catch (error) {
        next(new Error('Authentication error'));
      }
    });
  }

  setupEventHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`User ${socket.user.name} connected: ${socket.id}`);
      
      this.connectedUsers.set(socket.userId, {
        socketId: socket.id,
        user: socket.user,
        connectedAt: new Date()
      });

      socket.join(`user:${socket.userId}`);

      // Handle real-time events
      socket.on('task:update', async (data) => {
        console.log('Task update received:', data);
        socket.broadcast.to(`user:${socket.userId}`).emit('task:updated', data);
      });

      // Enhanced notification completion handling
      socket.on('notification:complete', async (data) => {
        console.log('Notification completion received via socket:', data);
        
        try {
          // Immediately acknowledge to sender
          socket.emit('notification:completed', {
            notificationId: data.notificationId,
            acknowledged: true,
            timestamp: new Date()
          });
          
          // Broadcast to all user devices
          socket.broadcast.to(`user:${socket.userId}`).emit('notification:completed', data);
          
        } catch (error) {
          console.error('Error handling notification completion:', error);
          socket.emit('notification:error', {
            notificationId: data.notificationId,
            error: error.message
          });
        }
      });

      socket.on('notification:snooze', async (data) => {
        console.log('Notification snooze received:', data);
        
        // Acknowledge snooze
        socket.emit('notification:snoozed', {
          notificationId: data.notificationId,
          snoozedUntil: new Date(Date.now() + data.minutes * 60000),
          acknowledged: true
        });
        
        // Broadcast to other devices
        socket.broadcast.to(`user:${socket.userId}`).emit('notification:snoozed', data);
      });

      socket.on('disconnect', () => {
        console.log(`User ${socket.user.name} disconnected`);
        this.connectedUsers.delete(socket.userId);
      });
    });
  }

  async sendNotification(userId, notification) {
    const user = this.connectedUsers.get(userId);
    if (user) {
      console.log(`Sending notification to user ${userId}: ${notification.title}`);
      this.io.to(user.socketId).emit('notification:new', notification);
    } else {
      console.log(`User ${userId} not connected for notification: ${notification.title}`);
    }
  }
}
const completeNotification = async (notificationId) => {
  // Prevent double-completion
  if (completingNotifications.current.has(notificationId)) {
    console.log('Notification already being completed:', notificationId);
    return;
  }

  console.log('Completing notification:', notificationId);
  completingNotifications.current.add(notificationId);

  // Remove from UI immediately for better UX
  setNotifications(prev => prev.filter(n => n.id !== notificationId));
  toast.dismiss(`toast-${notificationId}`);

  try {
    const token = localStorage.getItem('token');
    
    console.log('Making API call to complete notification...');
    
    const response = await fetch(`/api/notifications/${notificationId}/complete`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('API Response status:', response.status);
    
    if (!response.ok) {
      const errorData = await response.text();
      console.error('API Error:', errorData);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Completion successful:', result);

    // Emit socket event for real-time updates
    if (socket) {
      socket.emit('notification:complete', { notificationId });
    }

    toast.success('✅ Notification completed!');

  } catch (error) {
    console.error('Error completing notification:', error);
    toast.error(`Failed to complete notification: ${error.message}`);
    
    // Remove from completing set on error
    completingNotifications.current.delete(notificationId);
    
    // Re-add to notifications on error (optional)
    const notification = notifications.find(n => n.id === notificationId);
    if (notification) {
      setNotifications(prev => [notification, ...prev]);
    }
  }
};

const snoozeNotification = async (notificationId, minutes = 5) => {
  console.log(`Snoozing notification ${notificationId} for ${minutes} minutes`);

  // Remove from UI immediately
  setNotifications(prev => prev.filter(n => n.id !== notificationId));
  toast.dismiss(`toast-${notificationId}`);

  try {
    const token = localStorage.getItem('token');
    
    console.log('Making API call to snooze notification...');
    
    const response = await fetch(`/api/notifications/${notificationId}/snooze`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ minutes })
    });

    console.log('Snooze API Response status:', response.status);

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Snooze API Error:', errorData);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    console.log('Snooze successful:', result);

    if (socket) {
      socket.emit('notification:snooze', { notificationId, minutes });
    }

    toast.success(`😴 Snoozed for ${minutes} minutes!`);
    
  } catch (error) {
    console.error('Error snoozing notification:', error);
    toast.error(`Failed to snooze notification: ${error.message}`);
    
    // Re-add to notifications on error (optional)
    const notification = notifications.find(n => n.id === notificationId);
    if (notification) {
      setNotifications(prev => [notification, ...prev]);
    }
  }
};
module.exports = SocketServer;
