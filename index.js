const express = require('express');
const mongoose = require('mongoose');
const { connectToDb, getDb } = require('./db');
const bookController = require('./bookController');
const userController = require('./userController');
const upload = require('./fileUpload'); // Make sure this path is correct
const authController = require('./authController');
const borrowController = require('./borrowController');
const Borrow = require('./borrowController');
const authMiddleware = require('./middleware/auth');
const User = require('./models/user.js');
const Reservation = require('./models/reservation');
const cron = require('node-cron');




require('dotenv').config();
const Book = require('./models/book');
const app = express();

app.use(express.json());
const cors = require('cors');
app.use(cors());
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Start server after DB connection
connectToDb((err) => {
    if (!err) {
        // Start server after successful connection
        app.listen(3000, () => {
            console.log('Server running on port 3000');
            // Initialize your routes here
            app.get('/books', bookController.getAllBooks);
        });
    }
});

// Database middleware
app.use((req, res, next) => {
    req.db = getDb();
    next();
});
app.use(express.json({ limit: '10mb' })); // Increase from default 100kb

// Book routes - Fixed version
app.get('/books', bookController.getAllBooks);
app.get('/books/:id', bookController.getBookById);
app.post('/books', upload.single('bookCover'), bookController.createBook); // Fixed this line
app.delete('/books', bookController.deleteAllBooks);
app.delete('/books/delete-multiple', bookController.delete);
app.put('/books/:id', bookController.updateBook);
app.delete('/books/:id', bookController.deleteBook);
app.post('/books/:id/copies', bookController.addCopy);
app.get('/books/featured', bookController.getFeaturedBooks);
app.post('/books/:id/borrow', authMiddleware, bookController.borrowBook);
app.get('/users/:userId/recommendations', borrowController.getRecommendations);
app.get('/books/advanced/search', bookController.advancedBookSearch);

// User routes
app.get('/users', authController.authenticate, userController.getAllUsers);
app.post('/users', userController.createUser);
app.put('/users/:id', userController.updateUser);
app.delete('/users/delete-all', userController.deleteAllUsers);
app.delete('/users/delete-multiple', userController.deleteMultiple);
app.delete('/users/:id', userController.deleteUser);
app.get('/users/:userId/preferences', userController.getUserPreferences); 
app.get('/users/:id', userController.getUserById);
app.get('/users/:userId/borrows', userController.getUserBorrows);
app.put('/users/:id', userController.updateUser);
app.put('/users/:id/password', userController.updatePassword);


// Add to borrow route before processing
const checkReservationPriority = async (req, res, next) => {
    const book = await Book.findById(req.body.book)
        .populate({
            path: 'waitlist',
            match: { 
                fulfilled: false,
                reservationExpiry: { $gt: new Date() }
            },
            options: { sort: { date: 1 } }
        });

    if (book.waitlist.length > 0) {
        const hasValidReservation = book.waitlist.some(r => 
            r.user.equals(req.user.id) && r.reservationExpiry > new Date()
        );
        
        if (!hasValidReservation) {
            return res.status(403).json({
                message: 'This copy is reserved for waitlisted users'
            });
        }
    }
    next();
};

// Apply to borrow route
//Borrow routes
app.get('/borrows', borrowController.getAllBorrows);
app.post('/borrows', authMiddleware, borrowController.createBorrow);
app.put('/borrows/:borrowId/return', borrowController.returnBook);
// In borrow route (POST /borrows)
app.post('/borrows', authMiddleware, async (req, res) => {
    try {
        const { book: bookId } = req.body;
        const userId = req.user.id;

        // Validate book ID format
        if (!mongoose.Types.ObjectId.isValid(bookId)) {
            return res.status(400).json({ message: 'Invalid book ID format' });
        }

        const book = await Book.findById(bookId);
        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        // Check for active reservation first
        const activeReservation = await Reservation.findOne({
            book: bookId,
            user: userId,
            fulfilled: false,
            reservationExpiry: { $gt: new Date() }
        });

        if (activeReservation) {
            if (book.reservedCopies < 1) {
                return res.status(400).json({ message: 'No reserved copy available' });
            }

            // Process reserved copy borrow
            activeReservation.fulfilled = true;
            book.reservedCopies -= 1;
            
            const borrow = new Borrow({
                book: bookId,
                user: userId,
                borrowDate: new Date(),
                dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
            });

            await Promise.all([
                activeReservation.save(),
                book.save(),
                borrow.save()
            ]);

            return res.status(201).json({
                message: 'Book borrowed using reservation',
                borrow,
                remainingReservedCopies: book.reservedCopies
            });
        }

        // Calculate available copies for non-reserved users
        const availableGeneralCopies = book.copies - book.reservedCopies;
        
        // Enforce reservation priority strictly
        if (book.reservedCopies > 0 || availableGeneralCopies <= 0) {
            // Add to waitlist if no general copies available
            const existingWaitlist = await Reservation.findOne({
                book: bookId,
                user: userId,
                fulfilled: false
            });

            if (!existingWaitlist) {
                await Reservation.create({
                    book: bookId,
                    user: userId,
                    date: new Date()
                });
            }

            return res.status(403).json({
                message: 'No available copies. Reserved copies must be claimed first'
            });
        }

        // STRICT COPY AVAILABILITY CHECK
        if (availableGeneralCopies <= 0) {
            return res.status(400).json({ 
                message: 'No available copies despite calculation' 
            });
        }

        // Process borrow ONLY if copies are truly available
        book.copies -= 1;
        await Promise.all([borrow.save(), book.save()]);

        const borrow = new Borrow({
            book: bookId,
            user: userId,
            borrowDate: new Date(),
            dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
        });

        book.copies -= 1;
        await Promise.all([borrow.save(), book.save()]);

        res.status(201).json({
            message: 'Book borrowed successfully',
            borrow,
            remainingCopies: book.copies
        });

    } catch (error) {
        console.error('Borrow Error:', error);
        res.status(500).json({
            message: 'Borrow failed',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});
app.post('/books/:id/copies', async (req, res) => {
    try {
        const book = await Book.findById(req.params.id);
        const addedCopies = parseInt(req.body.copies) || 1;
        
        book.copies += addedCopies;

        // Process waitlist for new copies
        const waitlist = await Reservation.find({
            book: req.params.id,
            fulfilled: false,
            reservationExpiry: { $exists: false }
        }).sort('date').limit(addedCopies);

        for (const reservation of waitlist) {
            if (book.copies > 0) {
                reservation.reservationExpiry = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
                await reservation.save();
                book.copies -= 1;
                book.reservedCopies += 1;
                sendReservationNotification(reservation.user, book);
            }
        }

        await book.save();
        res.json(book);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});
// In return book route (PUT /borrows/:borrowId/return)
// In return book route (PUT /borrows/:borrowId/return)
app.put('/borrows/:borrowId/return', async (req, res) => {
    try {
        const borrow = await Borrow.findByIdAndUpdate(
            req.params.borrowId,
            { returned: true, returnDate: new Date() },
            { new: true }
        );
        const book = await Book.findById(borrow.book);
        book.copies += 1;

        const waitlist = await Reservation.find({
            book: borrow.book,
            fulfilled: false,
            reservationExpiry: { $exists: false }
        }).sort('date');

        let allocated = 0;
        for (const reservation of waitlist) {
            if (book.copies - book.reservedCopies > 0) {
                reservation.reservationExpiry = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
                book.reservedCopies += 1;
                allocated++;
                await reservation.save();
            } else break;
        }

        await book.save();
        res.json(borrow);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});
//MiddleWare
// app/books.js
app.get('/users/:userId/recommendations', async (req, res) => {
  try {
      const userId = req.params.userId;
      
      // 1. Get user's borrowing history
      const userBorrows = await Borrow.find({ user: userId })
          .populate('book')
          .exec();

      // 2. Analyze preferences
      const genreCounts = {};
      const authorCounts = {};
      
      userBorrows.forEach(borrow => {
          const genre = borrow.book.genre;
          const author = borrow.book.author;
          
          genreCounts[genre] = (genreCounts[genre] || 0) + 1;
          authorCounts[author] = (authorCounts[author] || 0) + 1;
      });

      // 3. Get recommendations
      const recommendedBooks = await Book.find({
          $or: [
              { genre: { $in: Object.keys(genreCounts) }},
              { author: { $in: Object.keys(authorCounts) }}
          ]
      })
      .sort({ borrowedCount: -1, createdAt: -1 })
      .limit(12);

      res.json(recommendedBooks);

  } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

// Static files
app.use('/uploads', express.static('public/uploads'));

//Auth routes
app.post('/auth/login', authController.login);

// Password update route
app.put('/users/:id/password', userController.updatePassword);


// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Something went wrong!' });
});

async function updateExistingBooks() {
    await Book.updateMany(
      { borrowedCount: { $exists: false } }, // Find docs without the field
      { $set: { borrowedCount: 0 } }         // Initialize to 0
    );
  }
  
  // Call this once after schema change
  updateExistingBooks();

  app.post('/books', upload.single('bookCover'), (req, res, next) => {
    const copies = parseInt(req.body.copies) || 1;
    if (req.fileValidationError) {
        return res.status(400).json({ error: req.fileValidationError });
    }
    next();
}, bookController.createBook);

app.use('/books/advanced/search', (req, res, next) => {
    const { copies, borrowedCount } = req.query;
    
    // Validate numerical inputs
    if (copies && isNaN(copies)) {
        return res.status(400).json({ error: 'Invalid copies available value' });
    }
    
    if (borrowedCount && isNaN(borrowedCount)) {
        return res.status(400).json({ error: 'Invalid borrow count value' });
    }
    
    next();
});

// ===== Reservation routes =====
// Update the POST /reservations route
app.post('/reservations', authMiddleware, async (req, res) => {
    try {
        const { book: bookId } = req.body;
        const userId = req.user.id;

        // Validate book ID
        if (!mongoose.Types.ObjectId.isValid(bookId)) {
            return res.status(400).json({ message: 'Invalid book ID' });
        }

        // Find the book
        const book = await Book.findById(bookId);
        if (!book) {
            return res.status(404).json({ message: 'Book not found' });
        }

        // Check for existing active reservation
        const existingReservation = await Reservation.findOne({
            book: bookId,
            user: userId,
            fulfilled: false,
            reservationExpiry: { $gt: new Date() }
        });

        if (existingReservation) {
            return res.status(400).json({ 
                message: 'You already have an active reservation for this book' 
            });
        }

        // Create reservation
        const reservation = await Reservation.create({
            book: bookId,
            user: userId,
            reservationExpiry: new Date(Date.now() + 72 * 60 * 60 * 1000) // 3 days
        });

        // Update book's reserved copies
        const updatedBook = await Book.findByIdAndUpdate(
            bookId,
            { $inc: { reservedCopies: 1 } },
            { new: true }
        );

        res.status(201).json({
            message: 'Reservation created successfully',
            reservation,
            reservedCopies: updatedBook.reservedCopies
        });

    } catch (error) {
        console.error('Reservation error:', error);
        res.status(500).json({
            message: 'Failed to create reservation',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

app.get('/books/:id/waitlist', async (req, res) => {
    try {
        const waitlist = await Reservation.find({ book: req.params.id })
            .populate({
                path: 'user',
                select: 'firstName lastName email',
                model: 'User'
            })
            .sort('date')
            .lean();

        // Add formatted name to each entry
        const formattedWaitlist = waitlist.map(entry => ({
            ...entry,
            user: entry.user ? {
                name: `${entry.user.firstName} ${entry.user.lastName}`,
                email: entry.user.email
            } : null
        }));

        res.json(formattedWaitlist);
    } catch (error) {
        console.error('Waitlist Error:', error);
        res.status(500).json({ message: 'Failed to load waitlist' });
    }
});

// Get user's reservations
app.get('/users/:userId/reservations', authMiddleware, async (req, res) => {
    try {
        const reservations = await Reservation.find({ user: req.params.userId })
            .populate({
                path: 'book',
                select: 'title author copies',
                model: 'Book'
            })
            .sort('-date');

        // Filter out reservations for deleted books
        const validReservations = reservations.filter(res => res.book !== null);
            
        res.json(validReservations.map(res => ({
            _id: res._id,
            book: res.book ? {
                title: res.book.title,
                author: res.book.author,
                copies: res.book.copies
            } : null,
            date: res.date
        })));

    } catch (error) {
        res.status(500).json({ 
            message: 'Failed to load reservations',
            error: error.message 
        });
    }
});

app.delete('/reservations/:id', authMiddleware, async (req, res) => {
    try {
        const reservation = await Reservation.findByIdAndDelete(req.params.id);
        
        if (!reservation) {
            return res.status(404).json({ message: 'Reservation not found' });
        }

        // Update book's reserved copies
        const updatedBook = await Book.findByIdAndUpdate(
            reservation.book,
            { $inc: { reservedCopies: -1 } },
            { new: true }
        );

        res.json({
            message: 'Reservation cancelled successfully',
            reservedCopies: updatedBook.reservedCopies
        });

    } catch (error) {
        console.error('Cancellation error:', error);
        res.status(500).json({
            message: 'Failed to cancel reservation',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

//==Notification routes==
app.get('/users/:userId/reservations/notifications', authMiddleware, async (req, res) => {
    try {
        const reservations = await Reservation.find({
            user: req.params.userId,
            fulfilled: false
        }).populate({
            path: 'book',
            select: 'title author copies'
        });

        const availableBooks = reservations
            .filter(res => res.book?.copies > 0)
            .map(res => res.book);

        // Mark as fulfilled (optional)
        await Reservation.updateMany(
            { _id: { $in: availableBooks.map(b => b._id) } },
            { $set: { fulfilled: true } }
        );

        res.json(availableBooks);
    } catch (error) {
        res.status(500).json({ message: 'Failed to check availability' });
    }
});

cron.schedule('0 * * * *', async () => {
    const expiredReservations = await Reservation.find({
        reservationExpiry: { $lt: new Date() },
        fulfilled: false
    });

    for (const reservation of expiredReservations) {
        const book = await Book.findById(reservation.book);
        book.reservedCopies = Math.max(0, book.reservedCopies - 1);
        reservation.fulfilled = true;
        await Promise.all([book.save(), reservation.save()]);
    }
});
