const mongoose = require('mongoose');

const contactSchema = new mongoose.Schema({
  name: {
    maxlength: 120,
    type: String,
    required: [true, 'Please provide your full name'],
    trim: true,
  },
  email: {
    maxlength: 254,
    type: String,
    required: [true, 'Please provide a valid email address'],
    trim: true,
    lowercase: true,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address.'],
  },
  phone: {
    maxlength: 32,
    type: String,
    trim: true,
    default: '',
  },
  address: {
    maxlength: 500,
    type: String,
    trim: true,
    default: '',
  },
  purpose: {
    type: String,
    enum: [
      'Pilgrimage & Darshan Guidance',
      'Daily Anna Daan Seva Sponsorship',
      'Diksha & Lineage Inquiries',
      'Festival Volunteer Participation',
      'General Inquiry',
      'Panjika',
      'Broto Panjika',
    ],
    default: 'General Inquiry',
  },
  message: {
    maxlength: 5000,
    type: String,
    required: [true, 'Please enter your message or prayer request'],
    trim: true,
  },
  status: {
    type: String,
    enum: ['New', 'In Progress', 'Responded', 'Archived'],
    default: 'New',
  },
  replyNotes: {
    type: String,
    default: '',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Contact', contactSchema);

