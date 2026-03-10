const { ObjectId } = require('mongodb');

module.exports = {
    // In your bookController.js
    getAllBooks: async (req, res) => {
    try {
        const books = await req.db.collection('books').aggregate([
            {
                $lookup: {
                    from: "reservations",
                    let: { bookId: "$_id" },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        { $eq: ["$book", "$$bookId"] },
                                        { $eq: ["$fulfilled", false] },
                                        { $gt: ["$reservationExpiry", new Date()] }
                                    ]
                                }
                            }
                        }
                    ],
                    as: "activeReservations"
                }
            },
            {
                $addFields: {
                    reservedCopies: { $size: "$activeReservations" },
                    availableCopies: {
                        $subtract: ["$copies", { $size: "$activeReservations" }]
                    }
                }
            },
            {
                $project: {
                    activeReservations: 0 // Remove the temporary array
                }
            },
            {
                $sort: { title: 1 }
            }
        ]).toArray();

        console.log('[SERVER] Books found with reservation data:', books.length);
        
        if (books.length === 0) {
            console.warn('[SERVER] No books found in database');
            return res.status(404).json({ message: 'No books found' });
        }

        res.status(200).json(books);
    } catch (err) {
        console.error('[SERVER] Database error:', err);
        res.status(500).json({ 
            error: 'Could not fetch books',
            details: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
    }
},
    getBookById: async (req, res) => {
        try {
            if (!ObjectId.isValid(req.params.id)) {
                return res.status(400).json({ error: 'Invalid ID' });
            }

            const book = await req.db.collection('books')
                .findOne({ _id: new ObjectId(req.params.id) });

            if (!book) {
                return res.status(404).json({ error: 'Book not found' });
            }

            res.status(200).json(book);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Could not fetch the book' });
        }
    },

    createBook: async (req, res) => {
        try {
            const { title, author, genre, copies } = req.body;
            
            // Convert copies to number with validation
            const parsedCopies = parseInt(copies, 10) || 1;  // Default to 1 if invalid
    
            // Handle file upload
            let bookCover = null;
            if (req.file) {
                bookCover = {
                    data: req.file.buffer.toString('base64'),
                    contentType: req.file.mimetype
                };
            }
            
            if (!title || !author || !genre) {
                return res.status(400).json({ 
                    error: 'Missing required fields: title, author, genre' 
                });
            }
    
            // Capitalization function
            const capitalizeWords = (str) => {
                if (!str) return '';
                return str.toLowerCase().split(' ')
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ');
            };
    
            const capitalizedTitle = capitalizeWords(title.trim());
            const capitalizedAuthor = capitalizeWords(author.trim());
            const capitalizedGenre = capitalizeWords(genre.trim());
    
            // Check for existing book with same title and author (case insensitive)
            const existingBook = await req.db.collection('books').findOne({
                $and: [
                    { title: { $regex: new RegExp(`^${capitalizedTitle}$`, 'i') }},
                    { author: { $regex: new RegExp(`^${capitalizedAuthor}$`, 'i') }}
                ]
            });
    
            if (existingBook) {
                // If book exists, increment copies by parsed value
                const result = await req.db.collection('books').updateOne(
                    { _id: existingBook._id },
                    { $inc: { copies: parsedCopies } }  // Use parsed value here
                );
                
                return res.status(200).json({
                    ...existingBook,
                    copies: existingBook.copies + parsedCopies,
                    message: `Added ${parsedCopies} copies to existing book. Total copies now ${existingBook.copies + parsedCopies}`
                });
            } else {
                // Create new book with specified copies
                const newBook = {
                    title: capitalizedTitle,
                    author: capitalizedAuthor,
                    genre: capitalizedGenre,
                    copies: parsedCopies >= 1 ? parsedCopies : 1,  // Ensure minimum 1 copy
                    bookCover: bookCover || null,
                    createdAt: new Date()
                };
                
                const result = await req.db.collection('books').insertOne(newBook);
                return res.status(201).json({
                    ...newBook,
                    _id: result.insertedId,
                    message: `New book added successfully with ${parsedCopies} copies!`
                });
            }
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Could not create book' });
        }
    },

    deleteAllBooks: async (req, res) => {
        try {
            const result = await req.db.collection('books').deleteMany({});
            res.status(200).json({ 
                message: `Deleted ${result.deletedCount} books`,
                deletedCount: result.deletedCount
            });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Could not delete books' });
        }
    },

    delete: async (req, res) => {
        try {
            const { ids } = req.body;
            
            if (!ids || !Array.isArray(ids)) {
                return res.status(400).json({ 
                    success: false,
                    error: 'Invalid book IDs provided' 
                });
            }
    
            // Convert string IDs to MongoDB ObjectId
            const objectIds = ids.map(id => {
                if (!ObjectId.isValid(id)) {
                    return res.status(400).json({
                        success: false,
                        error: `Invalid ID format: ${id}`
                    });
                }
                return new ObjectId(id);
            });
    
            const result = await req.db.collection('books')
                .deleteMany({ _id: { $in: objectIds } });
            
            if (result.deletedCount === 0) {
                return res.status(404).json({ 
                    success: false,
                    error: 'No matching books found to delete' 
                });
            }
    
            res.json({ 
                success: true, 
                deletedCount: result.deletedCount,
                message: `Deleted ${result.deletedCount} books successfully`
            });
        } catch (error) {
            console.error('Delete error:', error);
            res.status(500).json({ 
                success: false,
                error: error.message || 'Could not delete books' 
            });
        }
    },

    // Add to bookController.js
    updateBook: async (req, res) => {
    try {
        const { id } = req.params;
        const { title, author, genre, copies, bookCover } = req.body;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ error: 'Invalid ID' });
        }

        const updates = {};
        if (title) updates.title = title;
        if (author) updates.author = author;
        if (genre) updates.genre = genre;
        if (copies !== undefined) updates.copies = parseInt(copies) || 0;
        if (bookCover !== undefined) updates.bookCover = bookCover;

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'No valid fields to update' });
        }

        const result = await req.db.collection('books')
            .updateOne(
                { _id: new ObjectId(id) },
                { $set: updates }
            );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ error: 'Book not found or no changes made' });
        }

        res.status(200).json({ 
            success: true,
            message: 'Book updated successfully'
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Could not update book' });
    }
    },

    deleteBook: async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ error: 'Invalid ID' });
        }

        const result = await req.db.collection('books')
            .deleteOne({ _id: new ObjectId(id) });

        if (result.deletedCount === 0) {
            return res.status(404).json({ error: 'Book not found' });
        }

        res.status(200).json({
            success: true,
            message: 'Book deleted successfully'
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Could not delete book' });
    }
    },

    addCopy: async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ error: 'Invalid ID' });
        }

        const result = await req.db.collection('books')
            .updateOne(
                { _id: new ObjectId(id) },
                { $inc: { copies: 1 } }
            );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ error: 'Book not found' });
        }

        // Return the updated book
        const updatedBook = await req.db.collection('books')
            .findOne({ _id: new ObjectId(id) });

        res.status(200).json({
            success: true,
            copies: updatedBook.copies,
            message: 'Copy added successfully'
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Could not add copy' });
    }
    },

    //borrowBook
    borrowBook: async (req, res) => {
        try {
            const { id } = req.params;
            const userId = req.user.id;
    
            if (!ObjectId.isValid(id)) {
                return res.status(400).json({ error: 'Invalid book ID' });
            }
    
            const book = await req.db.collection('books').findOne({ 
                _id: new ObjectId(id) 
            });
            
            if (!book) {
                return res.status(404).json({ error: 'Book not found' });
            }
    
            if (book.copies < 1) {
                return res.status(400).json({ error: 'No available copies to borrow' });
            }
    
            // Calculate dates
            const borrowDate = new Date();
            const dueDate = new Date(borrowDate);
            dueDate.setDate(dueDate.getDate() + 14); // 14-day loan period
    
            // Create borrow record
            const borrowRecord = {
                bookId: new ObjectId(id),
                userId: new ObjectId(userId),
                borrowDate,
                dueDate,
                status: 'borrowed',
                createdAt: new Date()
            };
    
            const session = req.db.client.startSession();
            const result = await req.db.collection('books').updateOne(
                { _id: new ObjectId(id) },
                { 
                    $inc: { 
                        copies: -1,
                        borrowedCount: 1 // This increments the count
                    } 
                }
            );
    
            // Get updated book data
            const updatedBook = await req.db.collection('books').findOne({ 
                _id: new ObjectId(id) 
            });
    
            res.json({
                success: true,
                message: `Book borrowed successfully. Due ${dueDate.toLocaleDateString()}`,
                book: {
                    copies: updatedBook.copies,
                    borrowedCount: updatedBook.borrowedCount
                }
            });
            
    
        } catch (error) {
            console.error('Borrow error:', error);
            res.status(500).json({ 
                error: error.message || 'Failed to borrow book',
                stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
            });
        }
    },

    reserveBook: async (req, res) => {
        try {
            const { id } = req.params;
            const { userId } = req.body;

            const book = await req.db.collection('books').findOne({ _id: new ObjectId(id) });
            
            if (book.copies > 0) {
                return res.status(400).json({ error: 'Book is available for immediate borrowing' });
            }

            // Add reservation
            const result = await req.db.collection('books').updateOne(
                { _id: new ObjectId(id) },
                { $addToSet: { reservations: { userId: new ObjectId(userId), date: new Date() } } }
            );

            if (result.modifiedCount === 0) {
                return res.status(400).json({ error: 'You already reserved this book' });
            }

            res.json({
                success: true,
                position: book.reservations.length + 1,
                message: `You're #${book.reservations.length + 1} in the reservation queue`
            });

        } catch (error) {
            console.error('Reserve error:', error);
            res.status(500).json({ error: error.message || 'Failed to reserve book' });
        }
    },

    // Add to bookController.js
    getUserBorrows: async (req, res) => {
    try {
        const { userId } = req.params;
        const borrows = await req.db.collection('borrows')
            .find({ userId: new ObjectId(userId) })
            .sort({ dueDate: 1 })
            .toArray();

        res.json(borrows);
    } catch (error) {
        console.error('Get borrows error:', error);
        res.status(500).json({ error: 'Failed to get borrow records' });
    }
    },

    //bookDisplay
    getFeaturedBooks: async (req, res) => {
        try {
            const books = await req.db.collection('books')
                .find()
                .sort({ 
                    createdAt: -1,
                    borrowCount: -1 
                })
                .limit(6)
                .toArray();
    
            res.status(200).json(books);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Could not fetch featured books' });
        }
    },

    getRecommendedBooks: async (req, res) => {
        try {
            const userId = new ObjectId(req.params.userId);
            
            // Get user's borrowing history
            const borrowHistory = await req.db.collection('borrows')
                .find({ userId })
                .toArray();

            // Get user preferences
            const preferences = analyzeBorrowingPatterns(borrowHistory);

            let query = {};
            if (preferences.topGenre || preferences.topAuthor) {
                query = {
                    $or: [
                        { genre: preferences.topGenre },
                        { author: preferences.topAuthor }
                    ]
                };
            }

            const recommendedBooks = await req.db.collection('books')
                .find(query)
                .limit(6)
                .toArray();

            res.status(200).json(recommendedBooks);
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: 'Could not fetch recommendations' });
        }
    },

    // Add this with your other controller methods
    advancedBookSearch: async (req, res) => {
        try {
            const {
                title,
                author,
                genre,
                copies,
                borrowedCount,
                createdAt
            } = req.query;

            // Build filter object
            const filter = {};

            // Text search conditions
            if (title) filter.title = { $regex: title, $options: 'i' };
            if (author) filter.author = { $regex: author, $options: 'i' };

            // Exact matches
            if (genre) filter.genre = { $regex: new RegExp(`^${genre}$`, 'i') };

            // Numerical filters
            if (copies && copies > 0) filter.copies = { $gte: parseInt(copies) };
            if (borrowedCount && borrowedCount > 0) filter.borrowedCount = { $gte: parseInt(borrowedCount) };

            // Date filter
            if (createdAt) {
                filter.createdAt = { 
                    $gte: new Date(new Date(createdAt).setHours(0, 0, 0, 0))
                };
            }

            // Pagination
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 25;
            const skip = (page - 1) * limit;

            // Execute search with pagination
            const [books, total] = await Promise.all([
                req.db.collection('books')
                    .find(filter)
                    .skip(skip)
                    .limit(limit)
                    .sort({ createdAt: -1 })
                    .toArray(),
                    
                req.db.collection('books')
                    .countDocuments(filter)
            ]);

            res.status(200).json({
                results: books,
                pagination: {
                    page,
                    totalPages: Math.ceil(total / limit),
                    totalResults: total
                }
            });

        } catch (err) {
            console.error('Advanced search error:', err);
            res.status(500).json({ 
                error: 'Failed to perform advanced search',
                details: process.env.NODE_ENV === 'development' ? err.message : undefined
            });
        }
    },
};

function formatDate(date) {
    return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
}

// Helper function to analyze user preferences
function analyzeBorrowingPatterns(borrowHistory) {
    const genreCount = {};
    const authorCount = {};
    
    borrowHistory.forEach(record => {
        genreCount[record.book.genre] = (genreCount[record.book.genre] || 0) + 1;
        authorCount[record.book.author] = (authorCount[record.book.author] || 0) + 1;
    });

    return {
        topGenre: getMostFrequent(genreCount),
        topAuthor: getMostFrequent(authorCount)
    };
}

function getMostFrequent(obj) {
    let max = 0;
    let result;
    for (const [key, value] of Object.entries(obj)) {
        if (value > max) {
            max = value;
            result = key;
        }
    }
    return result;
}