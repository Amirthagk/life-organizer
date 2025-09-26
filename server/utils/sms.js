const validatePhoneNumber = (phoneNumber) => {
  const { isValidPhoneNumber, parsePhoneNumber } = require('libphonenumber-js');
  
  try {
    if (!phoneNumber) return { valid: false, message: 'Phone number is required' };
    
    const isValid = isValidPhoneNumber(phoneNumber);
    if (!isValid) return { valid: false, message: 'Invalid phone number format' };
    
    const parsed = parsePhoneNumber(phoneNumber);
    return { 
      valid: true, 
      formatted: parsed.format('E.164'),
      country: parsed.country
    };
  } catch (error) {
    return { valid: false, message: 'Invalid phone number format' };
  }
};

// Initialize Twilio client only if credentials are properly configured
let twilioClient = null;
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;

// Check if credentials are valid before initializing
if (accountSid && authToken && accountSid.startsWith('AC') && authToken.length > 10) {
  try {
    const twilio = require('twilio');
    twilioClient = twilio(accountSid, authToken);
    console.log('✅ Twilio SMS service initialized');
  } catch (error) {
    console.log('❌ Failed to initialize Twilio:', error.message);
  }
} else {
  console.log('⚠️  SMS service disabled - Twilio credentials not configured');
}

const sendSMS = async (to, message) => {
  // If Twilio is not configured, just log the message instead of sending
  if (!twilioClient) {
    console.log(`📱 SMS would be sent to ${to}: ${message}`);
    console.log('⚠️  To enable SMS, configure TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in .env');
    return {
      success: true,
      messageId: 'mock-' + Date.now(),
      to,
      message,
      mock: true
    };
  }

  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: to
    });

    console.log(`✅ SMS sent successfully: ${result.sid}`);
    return {
      success: true,
      messageId: result.sid,
      to,
      message
    };
  } catch (error) {
    console.error('❌ SMS sending failed:', error);
    throw error;
  }
};

module.exports = {
  sendSMS,
  validatePhoneNumber
};