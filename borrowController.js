// borrowController.js
const { ObjectId } = require('mongodb');

module.exports = {
  // Get all borrow records
  getAllBorrows: async (req, res) => {
    try {
        const borrows = await req.db.collection('borrows').aggregate([
            {
                $lookup: {
                    from: "users",
                    localField: "user",
                    foreignField: "_id",
                    as: "user"
                }
            },
            { $unwind: "$user" },
            {
                $lookup: {
                    from: "books",
                    localField: "book",
                    foreignField: "_id",
                    as: "book"
                }
            },
            { $unwind: "$book" },
            {
                $project: {
                    "user.firstName": 1,
                    "user.lastName": 1,
                    "book.title": 1,
                    borrowDate: 1,
                    dueDate: 1,
                    returned: 1,
                    fine: 1
                }
            }
        ]).toArray();

        res.json(borrows);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch borrows' });
    }
  },

  // Create new borrow record
  createBorrow: async (req, res) => {
    try {
        const { book } = req.body;
        const userId = req.user.id;

        // Validate inputs
        if (!ObjectId.isValid(book)) {
            return res.status(400).json({ error: 'Invalid book ID' });
        }

        // Check book availability
        const bookRecord = await req.db.collection('books').findOne({ 
            _id: new ObjectId(book) 
        });

        if (!bookRecord) {
            return res.status(404).json({ error: 'Book not found' });
        }

        if (bookRecord.copies <= 0) {
            return res.status(400).json({ error: 'No copies available' });
        }

        // Create borrow record
        const newBorrow = {
            user: new ObjectId(userId),
            book: new ObjectId(book),
            borrowDate: new Date(),
            dueDate: new Date(Date.now() + 14 * 86400000),
            returned: false,
            fine: 0
        };

        // Update database - Added borrowedCount increment
        const [borrowResult, bookUpdate, userUpdate] = await Promise.all([
            req.db.collection('borrows').insertOne(newBorrow),
            req.db.collection('books').updateOne(
                { _id: new ObjectId(book) },
                { 
                $inc: { 
                    copies: -1,
                    borrowedCount: 1
                } 
                }
            ),
            req.db.collection('users').updateOne(
                { _id: new ObjectId(userId) },
                { $push: { borrowedBooks: new ObjectId(book) } }
            )
        ]);

        

        

        res.status(201).json({
            ...newBorrow,
            _id: borrowResult.insertedId
        });
    } catch (error) {
        console.error('Borrow error:', error);
        res.status(500).json({ 
            error: 'Failed to create borrow record',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
},

  // Mark book as returned
  returnBook: async (req, res) => {
    try {
        const { borrowId } = req.params;

        // 1. Validate borrowId format
        if (!ObjectId.isValid(borrowId)) {
            return res.status(400).json({ error: 'Invalid borrow ID format' });
        }

        // 2. Find borrow record
        const borrow = await req.db.collection('borrows').findOne({
            _id: new ObjectId(borrowId),
            returned: false // Only process active borrows
        });

        if (!borrow) {
            return res.status(404).json({ 
                error: 'Borrow record not found or already returned' 
            });
        }

        // 3. Calculate fine
        const dueDate = new Date(borrow.dueDate);
        const now = new Date();
        const daysOverdue = Math.ceil((now - dueDate) / (1000 * 60 * 60 * 24));
        const fine = Math.max(0, daysOverdue) * 2;

        // 4. Execute all updates
        const [borrowUpdate, bookUpdate, userUpdate] = await Promise.all([
            req.db.collection('borrows').updateOne(
                { _id: new ObjectId(borrowId) },
                { 
                    $set: { 
                        returned: true,
                        returnDate: new Date(),
                        fine: fine
                    } 
                }
            ),
            req.db.collection('books').updateOne(
                { _id: new ObjectId(borrow.book) },
                { $inc: { copies: 1 } }
            ),
            req.db.collection('users').updateOne(
                { _id: new ObjectId(borrow.user) },
                { $pull: { borrowedBooks: new ObjectId(borrow.book) } }
            )
        ]);

        // 5. Verify essential updates
        if (borrowUpdate.modifiedCount === 0 || bookUpdate.modifiedCount === 0) {
            throw new Error('Essential database updates failed');
        }

        // User update is considered non-critical
        if (userUpdate.modifiedCount === 0) {
            console.warn('User document not updated - book not in borrowed list');
        }

        res.json({
            message: 'Book returned successfully',
            fine,
            newCopiesCount: bookUpdate.modifiedCount,
            borrowId
        });

    } catch (error) {
        console.error('Return Error:', error);
        res.status(500).json({ 
            error: error.message || 'Failed to update borrow record',
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
},
  
  getRecommendations: async (req, res) => {
    try {
      const userId = new ObjectId(req.params.userId);
      const db = req.db;

      // 1. Get user's borrowed book IDs
      const user = await db.collection('users').findOne({ _id: userId });
      const borrowedBookIds = user.borrowedBooks.map(id => new ObjectId(id));

      // 2. Analyze borrowing history
      const borrowHistory = await db.collection('borrows').aggregate([
        { $match: { user: userId } },
        { $lookup: {
            from: "books",
            localField: "book",
            foreignField: "_id",
            as: "book"
        }},
        { $unwind: "$book" }
      ]).toArray();

      // 3. Calculate preferred genre and author
      const preferences = { genres: {}, authors: {} };
      
      borrowHistory.forEach(({ book }) => {
        preferences.genres[book.genre] = (preferences.genres[book.genre] || 0) + 1;
        preferences.authors[book.author] = (preferences.authors[book.author] || 0) + 1;
      });

      // 4. Get top preferences
      const topGenre = Object.entries(preferences.genres).sort((a, b) => b[1] - a[1])[0]?.[0];
      const topAuthor = Object.entries(preferences.authors).sort((a, b) => b[1] - a[1])[0]?.[0];

      // 5. Build recommendation query
      let query = { 
        _id: { $nin: borrowedBookIds },
        $or: []
      };

      if (topGenre) query.$or.push({ genre: topGenre });
      if (topAuthor) query.$or.push({ author: topAuthor });

      // If no preferences, fallback to popular books
      if (query.$or.length === 0) {
        delete query.$or;
        query = { _id: { $nin: borrowedBookIds } };
      }

      // 6. Fetch recommendations
      const recommendedBooks = await db.collection('books')
        .find(query)
        .sort({ borrowedCount: -1 })
        .limit(12)
        .toArray();

      // 7. Final fallback if no results
      if (recommendedBooks.length === 0) {
        const popularBooks = await db.collection('books')
          .find({ _id: { $nin: borrowedBookIds } })
          .sort({ borrowedCount: -1 })
          .limit(12)
          .toArray();
        return res.json(popularBooks);
      }

      res.json(recommendedBooks);

    } catch (error) {
      console.error('Recommendation error:', error);
      res.status(500).json({ 
        error: 'Failed to get recommendations',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }

    
};