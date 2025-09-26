const express = require('express');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { validatePhoneNumber } = require('../utils/sms');

const router = express.Router();

// Register
router.post('/register', [
  body('name').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('phoneNumber').optional().custom((value) => {
    if (value) {
      const validation = validatePhoneNumber(value);
      if (!validation.valid) {
        throw new Error(validation.message);
      }
    }
    return true;
  })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password, phoneNumber } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const user = new User({ name, email, password, phoneNumber });
    await user.save();

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        preferences: user.preferences
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').exists()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        preferences: user.preferences
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get current user
router.get('/me', auth, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      phoneNumber: req.user.phoneNumber,
      preferences: req.user.preferences
    }
  });
});

// Update preferences
router.patch('/preferences', auth, async (req, res) => {
  try {
    const { theme, notifications, phoneNumber } = req.body;
    
    if (theme) req.user.preferences.theme = theme;
    if (notifications) {
      req.user.preferences.notifications = { 
        ...req.user.preferences.notifications, 
        ...notifications 
      };
    }
    if (phoneNumber !== undefined) req.user.phoneNumber = phoneNumber;
    
    await req.user.save();
    
    res.json({ 
      preferences: req.user.preferences,
      phoneNumber: req.user.phoneNumber
    });
  } catch (error) {
    console.error('Preferences update error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Test SMS endpoint (for development)
router.post('/test-sms', auth, async (req, res) => {
  try {
    if (!req.user.phoneNumber) {
      return res.status(400).json({ message: 'No phone number registered' });
    }

    const { sendSMS } = require('../utils/sms');
    const message = 'Test SMS from Life Organizer! 📱';
    
    await sendSMS(req.user.phoneNumber, message);
    res.json({ message: 'Test SMS sent successfully' });
  } catch (error) {
    console.error('Test SMS error:', error);
    res.status(500).json({ message: 'Failed to send test SMS' });
  }
});

module.exports = router;