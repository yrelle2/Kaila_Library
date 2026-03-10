// models/Borrow.js
const mongoose = require('mongoose');

const borrowSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book' },
  dueDate: Date,
  status: {
    type: String,
    enum: ['active', 'returned'],
    default: 'active'
  }
}, { timestamps: true });

module.exports = mongoose.model('Borrow', borrowSchema);