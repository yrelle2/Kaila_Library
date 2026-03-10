const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');

module.exports = {
  login: async (req, res) => {
    try {
      const { email, password } = req.body;
      
      // 1. Log login attempt
      console.log('Login attempt received for email:', email);
  
      // 2. Find user
      const user = await req.db.collection('users').findOne({ email });
      console.log('Database query result:', user); // This shows if user was found
  
      if (!user) {
        console.log('No user found for email:', email);
        return res.status(401).json({ error: 'Invalid credentials' });
      }
  
      // 3. Verify password
      const validPassword = await bcrypt.compare(password, user.password);
      console.log('Password validation result:', validPassword); // Should be true/false
  
      if (!validPassword) {
        console.log('Invalid password for user:', user.email);
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      // 3. Create JWT token
      const token = jwt.sign(
        { 
          userId: user._id, 
          role: user.role,
          email: user.email
        },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );

      // 4. Remove sensitive data
      const { password: _, ...userData } = user;

      res.json({
        token,
        user: userData,
        message: 'Login successful'
      });

    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  },

  // Optional: Add middleware for protected routes
  authenticate: (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Access denied' });

    try {
      const verified = jwt.verify(token, process.env.JWT_SECRET);
      req.user = verified;
      next();
    } catch (err) {
      res.status(400).json({ error: 'Invalid token' });
    }
  }
};