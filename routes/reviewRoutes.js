// Feature 10: Rate/review system
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');

// ---- Patient: submit a review for a completed appointment ----
router.post('/add/:appointmentId', isLoggedIn, hasRole('patient'), async (req, res) => {
  const { appointmentId } = req.params;
  const { rating, comment } = req.body;
  const patientId = req.session.user.profileId;

  try {
    const appt = await pool.query(
      `SELECT doctor_id, status FROM appointments WHERE id = $1 AND patient_id = $2`,
      [appointmentId, patientId]
    );
    if (appt.rows.length === 0) {
      req.flash('error', 'Appointment not found');
      return res.redirect('/dashboard');
    }
    if (appt.rows[0].status !== 'completed') {
      req.flash('error', 'You can only review a completed appointment');
      return res.redirect('/dashboard');
    }

    await pool.query(
      `INSERT INTO reviews (appointment_id, doctor_id, patient_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (appointment_id) DO UPDATE SET rating = $4, comment = $5`,
      [appointmentId, appt.rows[0].doctor_id, patientId, rating, comment]
    );

    req.flash('success', 'Thanks for your feedback!');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not submit review');
  }
  res.redirect('/dashboard');
});

module.exports = router;
