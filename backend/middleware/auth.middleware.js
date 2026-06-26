const jwt = require('jsonwebtoken');

function verifyAdmin(req, res, next) {
  // Token now lives in an httpOnly cookie — not in a header or localStorage
  const token = req.cookies?.authToken;

  if (!token) {
    return res.status(401).json({ message: 'Not authenticated' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    // Covers TokenExpiredError, JsonWebTokenError, etc.
    return res.status(401).json({ message: 'Session expired. Please log in again.' });
  }
}

module.exports = verifyAdmin;
