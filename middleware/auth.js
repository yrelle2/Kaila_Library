const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    const authHeader = req.header('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No valid token provided' });
    }

    const token = authHeader.split(' ')[1];
    
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Add expiration check
        if (Date.now() >= decoded.exp * 1000) {
            return res.status(401).json({ error: 'Token expired' });
        }

        req.user = {
            id: decoded.userId,
            role: decoded.role
        };
        next();
    } catch (err) {
        console.error('JWT Error:', err.message);
        return res.status(401).json({ 
            error: 'Invalid token',
            details: err.message 
        });
    }
};

module.exports = authMiddleware;