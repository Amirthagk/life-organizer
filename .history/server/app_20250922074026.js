const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const cron = require('node-cron');
require('dotenv').config();

// Import existing routes
const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const diaryRoutes = require('./routes/diary');
const habitRoutes = require('./routes/habits');
const eventRoutes = require('./routes/events');

// NEW: Import notification routes and services
const notificationRoutes = require('./routes/notifications');
const SocketServer = require('./socket/socketServer');
const NotificationService = require('./services/NotificationService');

const { sendEventReminders, sendTaskReminders } = require('./utils/notifications');

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO server
const socketServer = new SocketServer(server);

// Initialize Notification Service
const notificationService = new NotificationService(socketServer);
app.notificationService = notificationService; // Make available to routes

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Database connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/life-organizer', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

mongoose.connection.on('connected', () => {
  console.log('✅ Connected to MongoDB');
});

mongoose.connection.on('error', (err) => {
  console.log('❌ MongoDB connection error:', err);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/diary', diaryRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/notifications', notificationRoutes); // NEW

// Enhanced scheduled reminders
console.log('📅 Setting up scheduled reminders...');

// Event reminders (runs every hour)
cron.schedule('0 * * * *', () => {
  console.log('🔔 Running event reminders...');
  sendEventReminders();
});

// Task deadline reminders (runs daily at 9 AM)
cron.schedule('0 9 * * *', () => {
  console.log('📋 Running task deadline reminders...');
  sendTaskReminders();
});

// NEW: Notification processor (runs every minute)
cron.schedule('* * * * *', async () => {
  await notificationService.processScheduledNotifications();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    smsProvider: process.env.SMS_PROVIDER || 'not configured'
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 SMS Provider: ${process.env.SMS_PROVIDER || 'not configured'}`);
  console.log(`🔌 Socket.IO server initialized`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('🔄 Graceful shutdown...');
  notificationService.cleanup();
  server.close();
});