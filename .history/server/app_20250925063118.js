const notificationRoutes = require('./routes/notifications');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const cron = require('node-cron');
require('dotenv').config();

// -------------------- Routes --------------------
const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');
const diaryRoutes = require('./routes/diary');
const habitRoutes = require('./routes/habits');
const eventRoutes = require('./routes/events');
const notificationRoutes = require('./routes/notifications');

// -------------------- Services --------------------
const SocketServer = require('./socket/socketServer');
const NotificationService = require('./services/NotificationService');
const { sendEventReminders, sendTaskReminders } = require('./utils/notifications');

const app = express();
const server = http.createServer(app);

// -------------------- Initialize Socket --------------------
const socketServer = new SocketServer(server);

// -------------------- Initialize Notification Service --------------------
const notificationService = new NotificationService(socketServer);
app.notificationService = notificationService; // attach BEFORE routes

// -------------------- Middleware --------------------
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// -------------------- Database --------------------
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/life-organizer', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

mongoose.connection.on('connected', () => console.log('✅ Connected to MongoDB'));
mongoose.connection.on('error', (err) => console.log('❌ MongoDB connection error:', err));

// -------------------- Routes --------------------
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/diary', diaryRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/notifications', notificationRoutes); // safe now

// -------------------- Scheduled Jobs --------------------
console.log('📅 Setting up scheduled reminders...');

// Event reminders every hour
cron.schedule('0 * * * *', () => {
  console.log('🔔 Running event reminders...');
  sendEventReminders();
});

// Task reminders daily at 9 AM
cron.schedule('0 9 * * *', () => {
  console.log('📋 Running task deadline reminders...');
  sendTaskReminders();
});

// Notification processor every minute
cron.schedule('* * * * *', async () => {
  await notificationService.processScheduledNotifications();
});

// -------------------- Health Check --------------------
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK',
    timestamp: new Date().toISOString(),
    smsProvider: process.env.SMS_PROVIDER || 'not configured'
  });
});

// -------------------- Start Server --------------------
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 SMS Provider: ${process.env.SMS_PROVIDER || 'not configured'}`);
  console.log('🔌 Socket.IO server initialized');
});

// -------------------- Graceful Shutdown --------------------
process.on('SIGTERM', () => {
  console.log('🔄 Graceful shutdown...');
  notificationService.cleanup();
  server.close();
});

app.get('/api/notifications/test', async (req, res) => {
  try {
    const userId = 'YOUR_USER_ID_HERE'; // Replace with your MongoDB user _id
    const testNotification = {
      id: 'test123',
      title: 'Test Notification',
      message: 'This is a test notification!',
      type: 'default',
      priority: 'medium'
    };

    // Send via NotificationService
    await req.app.notificationService.sendNotification(userId, testNotification);

    res.json({ message: 'Test notification sent!' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to send test notification' });
  }
});

module.exports = app;
