const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');

// ---- Feature 9: Analytics data for the admin dashboard charts (Chart.js reads this) ----
router.get('/analytics-data', isLoggedIn, hasRole('admin'), async (req, res) => {
  try {
    const monthlyTrend = await pool.query(`
      SELECT TO_CHAR(appointment_date, 'Mon YYYY') AS month, COUNT(*) AS total
      FROM appointments
      WHERE appointment_date >= CURRENT_DATE - INTERVAL '6 months'
      GROUP BY DATE_TRUNC('month', appointment_date), TO_CHAR(appointment_date, 'Mon YYYY')
      ORDER BY DATE_TRUNC('month', appointment_date)
    `);

    const byDoctor = await pool.query(`
      SELECT u.full_name, COUNT(a.id) AS total
      FROM doctors d
      JOIN users u ON d.user_id = u.id
      LEFT JOIN appointments a ON a.doctor_id = d.id
      GROUP BY u.full_name
      ORDER BY total DESC
    `);

    const byStatus = await pool.query(`
      SELECT status, COUNT(*) AS total FROM appointments GROUP BY status
    `);

    res.json({
      monthlyTrend: monthlyTrend.rows,
      byDoctor: byDoctor.rows,
      byStatus: byStatus.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not load analytics' });
  }
});

// ---- Feature 15: Admin adds a receptionist account ----
router.post('/receptionists/add', isLoggedIn, hasRole('admin'), async (req, res) => {
  const { full_name, email, phone, password } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, 'receptionist')`,
      [full_name, email, phone, hash]
    );
    req.flash('success', `Receptionist ${full_name} added`);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not add receptionist. Email may already be in use.');
  }
  res.redirect('/dashboard');
});

// ---- Feature 17: Export all patients as CSV ----
router.get('/export/patients', isLoggedIn, hasRole('admin', 'receptionist'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT u.full_name, u.email, u.phone, p.date_of_birth, p.gender, p.blood_group, p.address
      FROM patients p JOIN users u ON p.user_id = u.id
      ORDER BY u.full_name
    `);

    const header = ['Full Name', 'Email', 'Phone', 'Date of Birth', 'Gender', 'Blood Group', 'Address'];
    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = result.rows.map((r) =>
      [r.full_name, r.email, r.phone, r.date_of_birth ? r.date_of_birth.toISOString().slice(0, 10) : '', r.gender, r.blood_group, r.address]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="patients.csv"');
    res.send(csv);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not export patients');
    res.redirect('/dashboard');
  }
});

// ---- Feature 17: Export all appointments as CSV ----
router.get('/export/appointments', isLoggedIn, hasRole('admin', 'receptionist'), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT a.appointment_date, a.appointment_time, up.full_name AS patient_name,
             ud.full_name AS doctor_name, a.status, a.reason
      FROM appointments a
      JOIN patients p ON a.patient_id = p.id JOIN users up ON p.user_id = up.id
      JOIN doctors d ON a.doctor_id = d.id JOIN users ud ON d.user_id = ud.id
      ORDER BY a.appointment_date DESC
    `);

    const header = ['Date', 'Time', 'Patient', 'Doctor', 'Status', 'Reason'];
    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '';
      const str = String(val);
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const rows = result.rows.map((r) =>
      [r.appointment_date.toISOString().slice(0, 10), r.appointment_time, r.patient_name, r.doctor_name, r.status, r.reason]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="appointments.csv"');
    res.send(csv);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not export appointments');
    res.redirect('/dashboard');
  }
});

module.exports = router;
