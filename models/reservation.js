const mongoose = require('mongoose');

const reservationSchema = new mongoose.Schema({
  book: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Book',
    required: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    default: Date.now
  },
  fulfilled: {
    type: Boolean,
    default: false
  },
  reservationExpiry: {
        type: Date,
        index: { expires: '0s' } // Auto-delete when expired
    }
});

module.exports = mongoose.model('Reservation', reservationSchema);