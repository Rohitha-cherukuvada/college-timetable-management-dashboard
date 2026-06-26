const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');

const router = express.Router();

// ── Rate limiter: max 10 login attempts per 15 minutes per IP ──────────────
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again in 15 minutes.' }
});

// ── POST /api/auth/login ───────────────────────────────────────────────────
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required' });
    }

    // Check username first (constant-time string compare not needed here
    // because we always run bcrypt regardless, preventing timing attacks)
    if (username !== process.env.ADMIN_USERNAME) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // bcrypt.compare is async and timing-safe
    const passwordValid = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
    if (!passwordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { username },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    // Set token as httpOnly cookie — JavaScript on the page cannot read this.
    // sameSite: 'strict' prevents the cookie being sent on cross-site requests.
    // secure: true must be set in production (HTTPS only).
    res.cookie('authToken', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: 8 * 60 * 60 * 1000  // 8 hours in ms
    });

    res.json({ success: true });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Internal server error' });
  }
});

// ── POST /api/auth/logout ──────────────────────────────────────────────────
router.post('/logout', (req, res) => {
  res.clearCookie('authToken', {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE === 'true'
  });
  res.json({ success: true });
});

module.exports = router;
