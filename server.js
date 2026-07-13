require('dotenv').config();
const express = require('express');
const http = require('http');
const session = require('express-session');
const flash = require('connect-flash');
const path = require('path');

const { attachUserToLocals } = require('./middleware/auth');
const socketConfig = require('./config/socket');

const authRoutes = require('./routes/authRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const prescriptionRoutes = require('./routes/prescriptionRoutes');
const profileRoutes = require('./routes/profileRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const adminRoutes = require('./routes/adminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const app = express();
const server = http.createServer(app); // needed so Socket.io can attach (Feature 14)
const PORT = process.env.PORT || 3000;

// ---- View engine ----
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ---- Middleware ----
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads'))); // Feature 8: lab report files

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'fallback_secret_dev_only',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 4 }, // 4 hours
  })
);
app.use(flash());
app.use(attachUserToLocals);

// Make clinic info available to every view
app.use((req, res, next) => {
  res.locals.clinic = {
    name: process.env.CLINIC_NAME || 'ClinicConnect',
    address: process.env.CLINIC_ADDRESS || '',
    phone: process.env.CLINIC_PHONE || '',
  };
  next();
});

// ---- Routes ----
app.get('/', async (req, res) => {
  try {
    const pool = require('./config/db');
    const result = await pool.query(
      `SELECT u.full_name, d.specialization
       FROM doctors d JOIN users u ON d.user_id = u.id
       WHERE d.is_active = TRUE ORDER BY u.full_name LIMIT 6`
    );
    const countResult = await pool.query(`SELECT COUNT(*) FROM doctors WHERE is_active = TRUE`);
    res.render('index', {
      title: 'Home',
      featuredDoctors: result.rows,
      doctorCount: countResult.rows[0].count,
    });
  } catch (err) {
    console.error(err);
    res.render('index', { title: 'Home', featuredDoctors: [], doctorCount: 0 });
  }
});

app.use('/', authRoutes);
app.use('/doctors', doctorRoutes);
app.use('/appointments', appointmentRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/prescriptions', prescriptionRoutes);
app.use('/profile', profileRoutes);
app.use('/uploads', uploadRoutes);
app.use('/reviews', reviewRoutes);
app.use('/admin', adminRoutes);
app.use('/notifications', notificationRoutes);

// ---- 404 ----
app.use((req, res) => {
  res.status(404).render('404', { title: 'Not Found' });
});

// ---- Socket.io (Feature 14: real-time notifications) ----
socketConfig.init(server);

server.listen(PORT, () => {
  console.log(`🚑 ClinicConnect running at http://localhost:${PORT}`);
});
