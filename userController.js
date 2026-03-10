const { ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');


module.exports = {
  getAllUsers: async (req, res) => {
    try {
      // Add pagination, filtering, and sorting options
      const { page = 1, limit = 10, role, sortBy, sortOrder = 'asc' } = req.query;
      const skip = (page - 1) * limit;
      
      const query = {};
      if (role) query.role = role;
      
      // Validate sort fields
      const allowedSortFields = ['firstName', 'lastName', 'email', 'role', 'createdAt'];
      const sortField = allowedSortFields.includes(sortBy) ? sortBy : null;
      
      // Create sort object if valid sort field
      const sort = {};
      if (sortField) {
        sort[sortField] = sortOrder === 'asc' ? 1 : -1;
      }
      
      const users = await req.db.collection('users')
        .find(query)
        .sort(sort)
        .skip(parseInt(skip))
        .limit(parseInt(limit))
        .toArray();
        
      const totalUsers = await req.db.collection('users').countDocuments(query);
      
      res.status(200).json({
        data: users,
        pagination: {
          total: totalUsers,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(totalUsers / limit),
          sortBy: sortField,
          sortOrder
        }
      });
    } catch (err) {
      console.error('Error fetching users:', err);
      res.status(500).json({ error: 'Could not fetch users', details: err.message });
    }
  },

  //Create User
  createUser: async (req, res) => {
    try {
      const { firstName, lastName, email, password, role } = req.body;
  
      // Validate required fields
      if (!firstName || !lastName || !email || !password || !role) {
        return res.status(400).json({ error: 'Missing required fields' });
      }
  
      // Validate email format
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
      }
  
      // Check for existing user
      const existingUser = await req.db.collection('users').findOne({ email });
      if (existingUser) {
        return res.status(409).json({ error: 'Email already exists' });
      }
  
      // Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
  
      const newUser = {
        firstName,
        lastName,
        middleName: req.body.middleName || '',
        email,
        role,
        password: hashedPassword, // Store hashed password
        createdAt: new Date(),
        updatedAt: new Date(),
        borrowedBooks: []
      };
  
      // Insert into database
      const result = await req.db.collection('users').insertOne(newUser);
  
      // Omit password in response
      const { password: _, ...userWithoutPassword } = newUser;
      
      res.status(201).json({
        ...userWithoutPassword,
        _id: result.insertedId,
        message: 'User created successfully'
      });
  
    } catch (err) {
      console.error('Error creating user:', err);
      res.status(500).json({ 
        error: 'Could not create user',
        details: process.env.NODE_ENV === 'development' ? err.message : undefined
      });
    }
  },

  // Delete User
  deleteUser: async (req, res) => {
    try {
        const { id } = req.params;
        
        if (!ObjectId.isValid(id)) {
            return res.status(400).json({ 
                success: false,
                error: 'Invalid user ID format' 
            });
        }

        const result = await req.db.collection('users').deleteOne({ 
            _id: new ObjectId(id),
            role: { $ne: 'admin' } // Prevent deleting admin accounts
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({ 
                success: false,
                error: 'User not found or not deletable' 
            });
        }

        res.json({ 
            success: true,
            deletedCount: result.deletedCount,
            message: 'User deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting user:', error);
        res.status(500).json({ 
            success: false,
            error: 'Could not delete user',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
  },
  // DeleteAll
  deleteAllUsers: async (req, res) => {
    try {
        // Safety check - don't allow in production without proper authorization
        if (process.env.NODE_ENV === 'production' && !req.user?.isSuperAdmin) {
            return res.status(403).json({ 
                error: 'Bulk deletion requires super admin privileges in production',
                success: false
            });
        }

        // Delete all non-admin users
        const result = await req.db.collection('users').deleteMany({
            role: { $ne: 'admin' } // Protect admin accounts
        });
        
        res.json({
            success: true,
            deletedCount: result.deletedCount,
            message: `${result.deletedCount} users deleted`
        });
    } catch (error) {
        console.error('Error deleting all users:', error);
        res.status(500).json({ 
            success: false,
            error: 'Could not delete users',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
  },

  updatePassword: async (req, res) => {
    try {
        const userId = new ObjectId(req.params.id);
        const { currentPassword, newPassword } = req.body;

        // Validate input
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ 
                success: false,
                error: 'Both passwords are required',
                field: 'currentPassword'
            });
        }

        // Get user with password and change tracking fields
        const user = await req.db.collection('users').findOne(
            { _id: userId },
            { 
                projection: { 
                    password: 1,
                    passwordChangeCount: 1,
                    lastPasswordChange: 1
                }
            }
        );

        if (!user) return res.status(404).json({ 
            success: false,
            error: 'User not found' 
        });

        // Verify current password
        const validPassword = await bcrypt.compare(currentPassword, user.password);
        if (!validPassword) {
            return res.status(401).json({
                success: false,
                error: 'Current password is incorrect',
                field: 'currentPassword'
            });
        }

        // Prevent password reuse
        const samePassword = await bcrypt.compare(newPassword, user.password);
        if (samePassword) {
            return res.status(400).json({
                success: false,
                error: 'New password must be different',
                field: 'newPassword'
            });
        }

        // Check password change limit (3 per day)
        const now = new Date();
        const today = new Date(Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate()
        ));

        const lastChange = user.lastPasswordChange ? 
            new Date(Date.UTC(
                user.lastPasswordChange.getUTCFullYear(),
                user.lastPasswordChange.getUTCMonth(),
                user.lastPasswordChange.getUTCDate()
            )) : null;

        let newChangeCount = 1;
        if (lastChange && lastChange.getTime() === today.getTime()) {
            if (user.passwordChangeCount >= 3) {
                const nextDay = new Date();
                nextDay.setUTCHours(24, 0, 0, 0);
              
                return res.status(429).json({
                    success: false,
                    error: 'Maximum of 3 password changes per day reached'
                });
            }
            newChangeCount = user.passwordChangeCount + 1;
        }

        // Update password and tracking fields
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);
        
        const updateResult = await req.db.collection('users').updateOne(
            { _id: userId },
            { 
                $set: { 
                    password: hashedPassword,
                    passwordChangeCount: newChangeCount,
                    lastPasswordChange: now
                } 
            }
        );

        if (updateResult.modifiedCount === 0) {
            return res.status(500).json({
                success: false,
                error: 'Failed to update password'
            });
        }

        res.status(200).json({ 
            success: true,
            message: 'Password updated successfully',
            remainingChanges: 3 - newChangeCount
        });

    } catch (error) {
        console.error('Password update error:', error);
        res.status(500).json({ 
            success: false,
            error: 'Server error' 
        });
    }
  },
  //Delete Multiple
  // Add this to your userController exports
  deleteMultiple: async (req, res) => {
    try {
        const { ids } = req.body;
        
        if (!ids || !Array.isArray(ids)) {
            return res.status(400).json({ error: 'Invalid user IDs provided' });
        }

        // Convert string IDs to ObjectId
        const objectIds = ids.map(id => new ObjectId(id));
        
        // Prevent deleting admin users
        const result = await req.db.collection('users').deleteMany({
            _id: { $in: objectIds },
            role: { $ne: 'admin' } // Protect admin accounts
        });
        
        res.json({
            success: true,
            deletedCount: result.deletedCount,
            message: `${result.deletedCount} users deleted`
        });
    } catch (error) {
        console.error('Error deleting multiple users:', error);
        res.status(500).json({ 
            success: false,
            error: 'Could not delete users',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
  },

  updateUser: async (req, res) => {
    try {
      const { id } = req.params;
      
      // Validate ID
      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid user ID format' });
      }
      
      // Validate update fields
      const allowedUpdates = ['firstName', 'lastName', 'middleName', 'email', 'role'];
      const updates = Object.keys(req.body);
      const isValidUpdate = updates.every(update => allowedUpdates.includes(update));
      
      if (!isValidUpdate) {
        return res.status(400).json({ error: 'Invalid update fields' });
      }
      
      // Check if email is being updated and validate
      if (req.body.email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email)) {
          return res.status(400).json({ error: 'Invalid email format' });
        }
        
        // Check if new email already exists for another user
        const existingUser = await req.db.collection('users').findOne({ 
          email: req.body.email,
          _id: { $ne: new ObjectId(id) }
        });
        
        if (existingUser) {
          return res.status(409).json({ error: 'Email already in use by another user' });
        }
      }
      
      const result = await req.db.collection('users').updateOne(
        { _id: new ObjectId(id) },
        { $set: { ...req.body, updatedAt: new Date() } }
      );
      
      if (result.matchedCount === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      res.status(200).json({ 
        success: true,
        message: 'User updated successfully',
        modifiedCount: result.modifiedCount
      });
    } catch (err) {
      console.error('Error updating user:', err);
      res.status(500).json({ 
        error: 'Could not update user',
        details: process.env.NODE_ENV === 'development' ? err.message : undefined
      });
    }
  },

  //userPreference
  getUserPreferences: async (req, res) => { // ✅ Proper async function
    try {
        const userId = new ObjectId(req.params.userId);
        
        const db = req.db;
        const borrowHistory = await db.collection('borrows')
            .find({ userId })
            .toArray();

        const preferences = {
            genres: {},
            authors: {}
        };

        borrowHistory.forEach(record => {
            const genre = record.book.genre;
            const author = record.book.author;
            
            preferences.genres[genre] = (preferences.genres[genre] || 0) + 1;
            preferences.authors[author] = (preferences.authors[author] || 0) + 1;
        });

        res.json({
            success: true,
            preferences
        });
        
    } catch (error) {
        console.error('Error getting preferences:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get user preferences'
        });
    }
  },

  getUserById: async (req, res) => {
    try {
      const userId = new ObjectId(req.params.id);
      const user = await req.db.collection('users').findOne({ _id: userId });
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Remove sensitive data
      const { password, ...userData } = user;
      
      res.status(200).json(userData);
    } catch (error) {
      console.error('Error fetching user:', error);
      res.status(500).json({ error: 'Failed to fetch user' });
    }
  },

  // Add to userController exports
  getUserBorrows: async (req, res) => {
    try {
        const userId = req.params.userId;
        const borrows = await req.db.collection('borrows').aggregate([
            {
                $match: { user: new ObjectId(userId) }
            },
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
        res.status(500).json({ error: 'Failed to fetch borrow history' });
    }
  },
 

};