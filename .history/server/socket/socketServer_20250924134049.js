const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

class SocketServer {
  constructor(server) {
    this.io = socketIo(server, {
      cors: { origin: process.env.CLIENT_URL || 'http://localhost:3000', methods: ['GET', 'POST'] }
    });
    this.connectedUsers = new Map();
    this.setupMiddleware();
    this.setupHandlers();
  }

  setupMiddleware() {
    this.io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth.token;
        if (!token) throw new Error('No token');

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.userId);
        if (!user) throw new Error('Invalid token');

        socket.userId = user._id.toString();
        socket.user = user;
        next();
      } catch (err) {
        next(new Error('Authentication error'));
      }
    });
  }

  setupHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`User ${socket.user.name} connected`);
      this.connectedUsers.set(socket.userId, { socketId: socket.id, user: socket.user });
      socket.join(`user:${socket.userId}`);

      socket.on('disconnect', () => {
        console.log(`User ${socket.user.name} disconnected`);
        this.connectedUsers.delete(socket.userId);
      });

      socket.on('notification:snooze', (data) => {
        socket.emit('notification:snoozed', data);
      });

      socket.on('notification:complete', (data) => {
        this.io.to(`user:${socket.userId}`).emit('notification:completed', data);
      });
    });
  }

  async sendNotification(userId, notification) {
    this.io.to(`user:${userId}`).emit('notification:new', notification);
  }
}

module.exports = SocketServer;
