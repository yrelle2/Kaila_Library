const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
   firstName: String,
  middleName: String, // Added field
  lastName: String,
  email: { type: String, unique: true },
  password: String,
  role: { type: String, enum: ['member', 'librarian', 'admin'] },
   passwordChangeCount: { 
    type: Number, 
    default: 0 
  },
  lastPasswordChange: { 
    type: Date,
    default: null 
  },
  borrowedBooks: [{
    book: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: 'Book' 
    },
    borrowedAt: {
      type: Date,
      default: Date.now
    }
  }]
  
});

// Proper model registration
module.exports = mongoose.model('User', userSchema);