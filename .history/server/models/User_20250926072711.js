const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { parsePhoneNumber, isValidPhoneNumber } = require('libphonenumber-js');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  // NEW: Add phone number field
  phoneNumber: {
    type: String,
    trim: true,
    validate: {
      validator: function(phone) {
        if (!phone) return true; // Allow empty phone numbers
        try {
          return isValidPhoneNumber(phone);
        } catch (error) {
          return false;
        }
      },
      message: 'Please provide a valid phone number with country code (e.g., +1234567890)'
    }
  },
  preferences: {
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light'
    },
    notifications: {
      email: { type: Boolean, default: true },
      browser: { type: Boolean, default: true },
      sms: { type: Boolean, default: true } // NEW: Add SMS preference
    },
    voiceSettings: {
    voice: { type: String, default: '' },
    rate: { type: Number, default: 1, min: 0.5, max: 2 },
    volume: { type: Number, default: 0.8, min: 0, max: 1 }
  }
  },
  
}, {
  timestamps: true
});

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// NEW: Add phone number formatting middleware
userSchema.pre('save', function(next) {
  if (this.phoneNumber && this.isModified('phoneNumber')) {
    try {
      const phoneNumber = parsePhoneNumber(this.phoneNumber);
      if (phoneNumber.isValid()) {
        this.phoneNumber = phoneNumber.format('E.164'); // Format: +1234567890
      }
    } catch (error) {
      return next(new Error('Invalid phone number format'));
    }
  }
  next();
});

userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);