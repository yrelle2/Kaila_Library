const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Title is required'],
        trim: true
    },
    author: {
        type: String,
        required: [true, 'Author is required'],
        trim: true
    },
    genre: {
        type: String,
        required: [true, 'Genre is required'],
        trim: true
    },
    bookCover: {
        type: String,
        default: 'default-cover.jpg'
    },
    copies: {
    type: Number,
    required: true,
    default: 1
    },
    borrowedCount: {
        type: Number,
        min: [0, 'Borrow count cannot be negative'],
        default: 0
    },
    createdAt: {
        type: Date,
        default: Date.now
    },

    waitlist: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Reservation'
    },

    reservedCopies: {
    type: Number,
    required: true,
    default: 0
   }
}, {
    timestamps: true // Adds createdAt and updatedAt fields
});

// Text index for search
bookSchema.index({ title: 'text', author: 'text', genre: 'text' });

module.exports = mongoose.model('Book', bookSchema);