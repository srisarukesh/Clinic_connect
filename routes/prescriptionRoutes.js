const express = require('express');
const router = express.Router();
const PDFDocument = require('pdfkit');
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');
const { sendNotification } = require('../config/notify');

// ---- Doctor: add a prescription for a completed appointment ----
router.post('/add/:appointmentId', isLoggedIn, hasRole('doctor'), async (req, res) => {
  const { appointmentId } = req.params;
  const { diagnosis, medicines, notes } = req.body;
  const doctorId = req.session.user.profileId;

  try {
    const appt = await pool.query(
      `SELECT a.patient_id, u.id AS patient_user_id FROM appointments a
       JOIN patients p ON a.patient_id = p.id
       JOIN users u ON p.user_id = u.id
       WHERE a.id = $1 AND a.doctor_id = $2`,
      [appointmentId, doctorId]
    );
    if (appt.rows.length === 0) {
      req.flash('error', 'Appointment not found');
      return res.redirect('/dashboard');
    }

    await pool.query(
      `INSERT INTO prescriptions (appointment_id, doctor_id, patient_id, diagnosis, medicines, notes)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [appointmentId, doctorId, appt.rows[0].patient_id, diagnosis, medicines, notes]
    );

    await pool.query(`UPDATE appointments SET status = 'completed' WHERE id = $1`, [appointmentId]);

    // Feature 14: live notify the patient that a new prescription is ready
    sendNotification(appt.rows[0].patient_user_id, `Dr. added a new prescription for your recent visit.`, '/dashboard');

    req.flash('success', 'Prescription saved and appointment marked completed');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not save prescription');
  }
  res.redirect('/dashboard');
});

// ---- Feature 1: Download a prescription as PDF ----
router.get('/:id/download', isLoggedIn, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      `SELECT rx.diagnosis, rx.medicines, rx.notes, rx.created_at,
              up.full_name AS patient_name, ud.full_name AS doctor_name, d.specialization
       FROM prescriptions rx
       JOIN patients p ON rx.patient_id = p.id JOIN users up ON p.user_id = up.id
       JOIN doctors d ON rx.doctor_id = d.id JOIN users ud ON d.user_id = ud.id
       WHERE rx.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      req.flash('error', 'Prescription not found');
      return res.redirect('/dashboard');
    }

    const rx = result.rows[0];
    const { role, profileId, full_name } = req.session.user;

    // Basic access control: only the treating doctor or the patient themselves can download it
    const owns = await pool.query(
      `SELECT 1 FROM prescriptions WHERE id = $1 AND ((doctor_id = $2 AND $3 = 'doctor') OR (patient_id = $2 AND $3 = 'patient'))`,
      [id, profileId, role]
    );
    if (role !== 'admin' && owns.rows.length === 0) {
      req.flash('error', 'You do not have access to that prescription');
      return res.redirect('/dashboard');
    }

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="prescription-${id}.pdf"`);
    doc.pipe(res);

    doc.fontSize(20).fillColor('#0E5C56').text(res.locals.clinic.name, { align: 'left' });
    doc.fontSize(10).fillColor('#555').text(res.locals.clinic.address);
    doc.text(res.locals.clinic.phone);
    doc.moveDown(1.5);

    doc.fontSize(14).fillColor('#000').text('Digital Prescription', { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(11).fillColor('#333');
    doc.text(`Patient: ${rx.patient_name}`);
    doc.text(`Doctor: ${rx.doctor_name} (${rx.specialization})`);
    doc.text(`Date: ${new Date(rx.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`);
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#0E5C56').text('Diagnosis');
    doc.fontSize(11).fillColor('#333').text(rx.diagnosis || '-');
    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0E5C56').text('Medicines');
    doc.fontSize(11).fillColor('#333').text(rx.medicines || '-');
    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0E5C56').text('Notes');
    doc.fontSize(11).fillColor('#333').text(rx.notes || '-');

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#888').text('This is a digitally generated prescription from ' + res.locals.clinic.name + '.');

    doc.end();
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not generate PDF');
    res.redirect('/dashboard');
  }
});

module.exports = router;
