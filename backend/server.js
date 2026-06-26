require('dotenv').config();

const express      = require('express');
const path         = require('path');
const cors         = require('cors');
const helmet       = require('helmet');
const cookieParser = require('cookie-parser');

const connectDB = require('./config/db');

// ── Route modules ──────────────────────────────────────────────────
const authRoutes       = require('./routes/auth.routes');
const departmentRoutes = require('./routes/department.routes');
const sectionRoutes    = require('./routes/section.routes');
const facultyRoutes    = require('./routes/faculty.routes');
const subjectRoutes    = require('./routes/subject.routes');
const timetableRoutes  = require('./routes/timetable.routes');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Security middleware ────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'script-src': ["'self'", 'cdnjs.cloudflare.com']
    }
  }
}));

app.use(cors({
  origin: process.env.ALLOWED_ORIGIN || 'http://localhost:3000',
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// ── Public pages ───────────────────────────────────────────────────
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, '../public/login.html'))
);
app.get('/dashboard', (req, res) =>
  res.sendFile(path.join(__dirname, '../public/index.html'))
);
app.use(express.static(path.join(__dirname, '../public')));

// ── API routes ─────────────────────────────────────────────────────
app.use('/api/auth',       authRoutes);
app.use('/api/department', departmentRoutes);
app.use('/api/section',    sectionRoutes);
app.use('/api/faculty',    facultyRoutes);
app.use('/api/subject',    subjectRoutes);
app.use('/api/timetable',  timetableRoutes);

// ── Global error handler ───────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.path} —`, err.message);
  res.status(500).json({ message: 'Internal server error' });
});

// ── Start ──────────────────────────────────────────────────────────
connectDB();
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
