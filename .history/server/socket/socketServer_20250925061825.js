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

module.exports = SocketServer;
