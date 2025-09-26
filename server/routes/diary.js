const express = require('express');
const multer = require('multer');
const path = require('path');
const DiaryEntry = require('../models/DiaryEntry');
const auth = require('../middleware/auth');

const router = express.Router();

// Configure multer for image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/diary/');
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only images allowed'), false);
    }
  }
});

// Get diary entries
router.get('/', auth, async (req, res) => {
  try {
    const { search, mood, startDate, endDate, page = 1, limit = 10 } = req.query;
    
    let filter = { user: req.user._id };
    
    if (mood) filter.mood = mood;
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }
    
    let query = DiaryEntry.find(filter);
    
    if (search) {
      query = DiaryEntry.find({
        ...filter,
        $text: { $search: search }
      });
    }
    
    const entries = await query
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await DiaryEntry.countDocuments(filter);
    
    res.json({
      entries,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Create diary entry
router.post('/', auth, upload.array('images', 5), async (req, res) => {
  try {
    const entry = new DiaryEntry({
      ...req.body,
      tags: req.body.tags ? req.body.tags.split(',').map(tag => tag.trim()) : [],
      images: req.files ? req.files.map(file => ({
        filename: file.filename,
        path: file.path,
        mimetype: file.mimetype
      })) : [],
      user: req.user._id
    });
    
    await entry.save();
    res.status(201).json(entry);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Update diary entry
router.patch('/:id', auth, upload.array('images', 5), async (req, res) => {
  try {
    const updateData = {
      ...req.body,
      tags: req.body.tags ? req.body.tags.split(',').map(tag => tag.trim()) : []
    };
    
    if (req.files && req.files.length > 0) {
      updateData.images = req.files.map(file => ({
        filename: file.filename,
        path: file.path,
        mimetype: file.mimetype
      }));
    }
    
    const entry = await DiaryEntry.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      updateData,
      { new: true }
    );
    
    if (!entry) {
      return res.status(404).json({ message: 'Entry not found' });
    }
    
    res.json(entry);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete diary entry
router.delete('/:id', auth, async (req, res) => {
  try {
    const entry = await DiaryEntry.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!entry) {
      return res.status(404).json({ message: 'Entry not found' });
    }
    
    res.json({ message: 'Entry deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Export diary entries
router.get('/export/:format', auth, async (req, res) => {
  try {
    const { format } = req.params;
    const entries = await DiaryEntry.find({ user: req.user._id }).sort({ createdAt: -1 });
    
    if (format === 'csv') {
      const csv = [
        'Date,Title,Content,Mood,Tags',
        ...entries.map(entry => [
          entry.createdAt.toISOString(),
          `"${entry.title}"`,
          `"${entry.content.replace(/"/g, '""')}"`,
          entry.mood,
          `"${entry.tags.join(', ')}"`
        ].join(','))
      ].join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="diary-export.csv"');
      res.send(csv);
    } else {
      res.status(400).json({ message: 'Unsupported format' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;