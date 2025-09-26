const nodemailer = require('nodemailer');
const Event = require('../models/Event');
const User = require('../models/User');
const { sendSMS } = require('./sms');

// Configure email transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

const sendEventReminders = async () => {
  try {
    const now = new Date();
    const twoDaysFromNow = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    const oneDayFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000);
    const thirtyMinFromNow = new Date(now.getTime() + 30 * 60 * 1000);

    // Find events that need reminders
    const events = await Event.find({
      $or: [
        { date: { $lte: twoDaysFromNow, $gte: now }, 'reminders.time': '2days', 'reminders.sent': false },
        { date: { $lte: oneDayFromNow, $gte: now }, 'reminders.time': '1day', 'reminders.sent': false },
        { date: { $lte: oneHourFromNow, $gte: now }, 'reminders.time': '1hour', 'reminders.sent': false },
        { date: { $lte: thirtyMinFromNow, $gte: now }, 'reminders.time': '30min', 'reminders.sent': false }
      ]
    }).populate('user');

    for (const event of events) {
      const user = event.user;
      
      // Send email reminder (existing code)
      if (user.preferences.notifications.email) {
        try {
          await sendReminderEmail(event);
        } catch (error) {
          console.error(`Failed to send email reminder:`, error);
        }
      }

      // NEW: Send SMS reminder
      if (user.preferences.notifications.sms && user.phoneNumber) {
        try {
          await sendReminderSMS(event);
        } catch (error) {
          console.error(`Failed to send SMS reminder:`, error);
        }
      }
    }
  } catch (error) {
    console.error('Error sending reminders:', error);
  }
};

const sendReminderEmail = async (event) => {
  try {
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: event.user.email,
      subject: `Reminder: ${event.title}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #4f46e5;">Event Reminder</h2>
          <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin: 0 0 10px 0; color: #1e293b;">${event.title}</h3>
            <p style="color: #64748b; margin: 5px 0;"><strong>Date:</strong> ${event.date.toLocaleDateString()}</p>
            <p style="color: #64748b; margin: 5px 0;"><strong>Time:</strong> ${event.date.toLocaleTimeString()}</p>
            ${event.description ? `<p style="color: #64748b; margin: 10px 0;"><strong>Description:</strong> ${event.description}</p>` : ''}
          </div>
          <p style="color: #64748b;">Don't forget about your upcoming event!</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
    // Mark reminder as sent
    const reminder = event.reminders.find(r => !r.sent);
    if (reminder) {
      reminder.sent = true;
      await event.save();
    }
  } catch (error) {
    console.error('Error sending email:', error);
  }
};
/**
 * Send SMS reminder for event
 */
const sendReminderSMS = async (event) => {
  try {
    const timeUntilEvent = getTimeUntilEvent(event.date);
    const message = `📅 Event Reminder: "${event.title}" is ${timeUntilEvent}. ${event.date.toLocaleDateString()} at ${event.date.toLocaleTimeString()}`;

    await sendSMS(event.user.phoneNumber, message);
    console.log(`SMS reminder sent for event: ${event.title}`);
  } catch (error) {
    console.error('Error sending SMS reminder:', error);
    throw error;
  }
};

/**
 * Helper function to get time until event
 */
const getTimeUntilEvent = (eventDate) => {
  const now = new Date();
  const timeDiff = eventDate.getTime() - now.getTime();
  
  const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  
  if (days > 0) return `in ${days} day${days > 1 ? 's' : ''}`;
  if (hours > 0) return `in ${hours} hour${hours > 1 ? 's' : ''}`;
  return 'starting soon';
};

module.exports = { 
  sendEventReminders, 
  sendReminderEmail,
  sendReminderSMS
};