const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');
const { sendMail } = require('../config/mailer');
const { sendSMS } = require('../config/sms');
const { sendWhatsApp } = require('../config/whatsapp');
const { sendNotification } = require('../config/notify');

// ---- Show booking page for a specific doctor ----
router.get('/book/:doctorId', isLoggedIn, hasRole('patient'), async (req, res) => {
  const { doctorId } = req.params;
  try {
    const doctorResult = await pool.query(
      `SELECT d.id, d.specialization, d.consultation_fee, u.full_name
       FROM doctors d JOIN users u ON d.user_id = u.id WHERE d.id = $1`,
      [doctorId]
    );
    if (doctorResult.rows.length === 0) {
      req.flash('error', 'Doctor not found');
      return res.redirect('/doctors');
    }

    const slotsResult = await pool.query(
      `SELECT id, slot_date, slot_time FROM doctor_slots
       WHERE doctor_id = $1 AND is_booked = FALSE AND slot_date >= CURRENT_DATE
       ORDER BY slot_date, slot_time`,
      [doctorId]
    );

    res.render('book-appointment', {
      doctor: doctorResult.rows[0],
      slots: slotsResult.rows,
      title: 'Book Appointment',
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not load booking page');
    res.redirect('/doctors');
  }
});

// ---- Handle booking submission ----
router.post('/book/:doctorId', isLoggedIn, hasRole('patient'), async (req, res) => {
  const { doctorId } = req.params;
  const { slot_id, reason } = req.body;
  const patientId = req.session.user.profileId;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const slotResult = await client.query(
      `SELECT * FROM doctor_slots WHERE id = $1 AND is_booked = FALSE FOR UPDATE`,
      [slot_id]
    );

    if (slotResult.rows.length === 0) {
      await client.query('ROLLBACK');
      req.flash('error', 'Sorry, that slot was just booked by someone else. Please pick another.');
      return res.redirect(`/appointments/book/${doctorId}`);
    }

    const slot = slotResult.rows[0];

    const appointmentResult = await client.query(
      `INSERT INTO appointments (patient_id, doctor_id, slot_id, appointment_date, appointment_time, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'confirmed') RETURNING id`,
      [patientId, doctorId, slot_id, slot.slot_date, slot.slot_time, reason]
    );

    await client.query(`UPDATE doctor_slots SET is_booked = TRUE WHERE id = $1`, [slot_id]);

    await client.query('COMMIT');

    const dateStr = slot.slot_date.toDateString();

    // Fire-and-forget confirmation email (Feature: existing) — won't block booking if it fails
    sendMail({
      to: req.session.user.email,
      subject: 'Appointment Confirmed - ClinicConnect',
      text: `Hi ${req.session.user.full_name}, your appointment on ${dateStr} at ${slot.slot_time} has been confirmed.`,
    }).catch((e) => console.error('Email send failed:', e.message));

    // Feature 6: SMS reminder (skips silently if Twilio isn't configured)
    const phoneResult = await pool.query('SELECT phone FROM users WHERE id = $1', [req.session.user.id]);
    const doctorNameResult = await pool.query(
      `SELECT u.full_name FROM doctors d JOIN users u ON d.user_id = u.id WHERE d.id = $1`,
      [doctorId]
    );
    const doctorName = doctorNameResult.rows[0]?.full_name || 'your doctor';

    if (phoneResult.rows[0]?.phone) {
      const confirmationText = `ClinicConnect: Your appointment with ${doctorName} is confirmed for ${dateStr} at ${slot.slot_time}. See you then!`;

      sendSMS({
        to: phoneResult.rows[0].phone,
        body: confirmationText,
      }).catch((e) => console.error('SMS send failed:', e.message));

      // WhatsApp confirmation (same info, sent over WhatsApp via Twilio)
      sendWhatsApp({
        to: phoneResult.rows[0].phone,
        body: `*${res.locals.clinic.name}*\nYour appointment is confirmed ✅\n\n📅 ${dateStr}\n🕐 ${slot.slot_time}\n👨‍⚕️ ${doctorName}\n\nSee you then!`,
      }).catch((e) => console.error('WhatsApp send failed:', e.message));
    }

    // Feature 14: notify the doctor live that a new appointment came in
    const doctorUserResult = await pool.query('SELECT user_id FROM doctors WHERE id = $1', [doctorId]);
    if (doctorUserResult.rows[0]) {
      sendNotification(
        doctorUserResult.rows[0].user_id,
        `New appointment booked by ${req.session.user.full_name} for ${dateStr} at ${slot.slot_time}.`,
        '/dashboard'
      );
    }

    req.flash('success', 'Appointment booked successfully!');
    res.redirect('/dashboard');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    req.flash('error', 'Booking failed. Please try again.');
    res.redirect(`/appointments/book/${doctorId}`);
  } finally {
    client.release();
  }
});

// ---- Doctor/Admin: update appointment status ----
router.post('/:id/status', isLoggedIn, hasRole('doctor', 'admin', 'receptionist'), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    await pool.query(`UPDATE appointments SET status = $1 WHERE id = $2`, [status, id]);
    req.flash('success', 'Appointment updated');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not update appointment');
  }
  res.redirect('/dashboard');
});

// ---- Patient: cancel own appointment ----
router.post('/:id/cancel', isLoggedIn, hasRole('patient'), async (req, res) => {
  const { id } = req.params;
  try {
    const appt = await pool.query('SELECT slot_id FROM appointments WHERE id = $1 AND patient_id = $2', [id, req.session.user.profileId]);
    if (appt.rows.length === 0) {
      req.flash('error', 'Appointment not found');
      return res.redirect('/dashboard');
    }
    await pool.query(`UPDATE appointments SET status = 'cancelled' WHERE id = $1`, [id]);
    if (appt.rows[0].slot_id) {
      await pool.query(`UPDATE doctor_slots SET is_booked = FALSE WHERE id = $1`, [appt.rows[0].slot_id]);
    }
    req.flash('success', 'Appointment cancelled');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not cancel appointment');
  }
  res.redirect('/dashboard');
});

// ---- Doctor: add a new open slot ----
router.post('/slots/add', isLoggedIn, hasRole('doctor'), async (req, res) => {
  const { slot_date, slot_time } = req.body;
  try {
    await pool.query(
      `INSERT INTO doctor_slots (doctor_id, slot_date, slot_time) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [req.session.user.profileId, slot_date, slot_time]
    );
    req.flash('success', 'Slot added');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not add slot');
  }
  res.redirect('/dashboard');
});

module.exports = router;
