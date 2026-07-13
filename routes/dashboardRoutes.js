const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn } = require('../middleware/auth');

router.get('/', isLoggedIn, async (req, res) => {
  const { role, profileId } = req.session.user;

  try {
    // ---------------- PATIENT ----------------
    if (role === 'patient') {
      const appointments = await pool.query(
        `SELECT a.id, a.appointment_date, a.appointment_time, a.reason, a.status,
                u.full_name AS doctor_name, d.specialization,
                (SELECT id FROM reviews WHERE appointment_id = a.id) AS review_id
         FROM appointments a
         JOIN doctors d ON a.doctor_id = d.id
         JOIN users u ON d.user_id = u.id
         WHERE a.patient_id = $1
         ORDER BY a.appointment_date DESC, a.appointment_time DESC`,
        [profileId]
      );

      const records = await pool.query(
        `SELECT p.id, p.diagnosis, p.medicines, p.notes, p.created_at,
                u.full_name AS doctor_name
         FROM prescriptions p
         JOIN doctors d ON p.doctor_id = d.id
         JOIN users u ON d.user_id = u.id
         WHERE p.patient_id = $1
         ORDER BY p.created_at DESC`,
        [profileId]
      );

      // Feature 8: uploaded lab reports
      const reports = await pool.query(
        `SELECT id, file_path, original_name, uploaded_at FROM lab_reports
         WHERE patient_id = $1 ORDER BY uploaded_at DESC`,
        [profileId]
      );

      return res.render('patient-dashboard', {
        appointments: appointments.rows,
        records: records.rows,
        reports: reports.rows,
        title: 'Dashboard',
      });
    }

    // ---------------- DOCTOR ----------------
    if (role === 'doctor') {
      const doctorProfile = await pool.query(`SELECT specialization FROM doctors WHERE id = $1`, [profileId]);
      const specialization = doctorProfile.rows[0]?.specialization || 'General Physician';

      const appointments = await pool.query(
        `SELECT a.id, a.appointment_date, a.appointment_time, a.reason, a.status,
                a.patient_id, u.full_name AS patient_name
         FROM appointments a
         JOIN patients p ON a.patient_id = p.id
         JOIN users u ON p.user_id = u.id
         WHERE a.doctor_id = $1
         ORDER BY a.appointment_date, a.appointment_time`,
        [profileId]
      );

      const slots = await pool.query(
        `SELECT id, slot_date, slot_time, is_booked FROM doctor_slots
         WHERE doctor_id = $1 AND slot_date >= CURRENT_DATE
         ORDER BY slot_date, slot_time`,
        [profileId]
      );

      // Feature 7: group slots by date for a weekly calendar-style view
      const calendarMap = {};
      slots.rows.forEach((s) => {
        const key = new Date(s.slot_date).toISOString().slice(0, 10);
        if (!calendarMap[key]) calendarMap[key] = [];
        calendarMap[key].push(s);
      });
      const calendarDays = Object.keys(calendarMap)
        .sort()
        .slice(0, 7)
        .map((dateKey) => ({ date: dateKey, slots: calendarMap[dateKey] }));

      // Feature 10: reviews received
      const reviews = await pool.query(
        `SELECT r.rating, r.comment, r.created_at, u.full_name AS patient_name
         FROM reviews r
         JOIN patients p ON r.patient_id = p.id
         JOIN users u ON p.user_id = u.id
         WHERE r.doctor_id = $1
         ORDER BY r.created_at DESC LIMIT 10`,
        [profileId]
      );
      const avgRating = await pool.query(
        `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0) AS avg, COUNT(*) AS total FROM reviews WHERE doctor_id = $1`,
        [profileId]
      );

      return res.render('doctor-dashboard', {
        appointments: appointments.rows,
        slots: slots.rows,
        calendarDays,
        specialization,
        reviews: reviews.rows,
        avgRating: avgRating.rows[0],
        title: 'Dashboard',
      });
    }

    // ---------------- RECEPTIONIST (Feature 15) ----------------
    if (role === 'receptionist') {
      const appointments = await pool.query(`
        SELECT a.id, a.appointment_date, a.appointment_time, a.status,
               up.full_name AS patient_name, ud.full_name AS doctor_name
        FROM appointments a
        JOIN patients p ON a.patient_id = p.id JOIN users up ON p.user_id = up.id
        JOIN doctors d ON a.doctor_id = d.id JOIN users ud ON d.user_id = ud.id
        WHERE a.appointment_date >= CURRENT_DATE
        ORDER BY a.appointment_date, a.appointment_time
        LIMIT 50
      `);

      return res.render('receptionist-dashboard', {
        appointments: appointments.rows,
        title: 'Dashboard',
      });
    }

    // ---------------- ADMIN ----------------
    if (role === 'admin') {
      const doctors = await pool.query(
        `SELECT d.id, d.specialization, d.experience_years, u.full_name, u.email
         FROM doctors d JOIN users u ON d.user_id = u.id ORDER BY u.full_name`
      );
      const receptionists = await pool.query(
        `SELECT id, full_name, email, phone FROM users WHERE role = 'receptionist' ORDER BY full_name`
      );
      const stats = await pool.query(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE role = 'patient') AS total_patients,
          (SELECT COUNT(*) FROM users WHERE role = 'doctor') AS total_doctors,
          (SELECT COUNT(*) FROM appointments WHERE status = 'confirmed') AS confirmed_appts,
          (SELECT COUNT(*) FROM appointments WHERE appointment_date = CURRENT_DATE) AS today_appts
      `);

      return res.render('admin-dashboard', {
        doctors: doctors.rows,
        receptionists: receptionists.rows,
        stats: stats.rows[0],
        title: 'Admin Dashboard',
      });
    }

    res.redirect('/');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not load dashboard');
    res.redirect('/');
  }
});

module.exports = router;
