// Feature 3: Profile edit page
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn } = require('../middleware/auth');

// ---- Show edit profile form ----
router.get('/', isLoggedIn, async (req, res) => {
  const { id, role, profileId } = req.session.user;
  try {
    const userResult = await pool.query('SELECT full_name, email, phone, two_factor_enabled FROM users WHERE id = $1', [id]);
    let extra = {};

    if (role === 'patient') {
      const p = await pool.query(
        'SELECT date_of_birth, gender, blood_group, address, emergency_contact FROM patients WHERE id = $1',
        [profileId]
      );
      extra = p.rows[0] || {};
    } else if (role === 'doctor') {
      const d = await pool.query(
        'SELECT specialization, qualification, experience_years, consultation_fee, bio FROM doctors WHERE id = $1',
        [profileId]
      );
      extra = d.rows[0] || {};
    }

    res.render('profile', { user: userResult.rows[0], extra, title: 'Edit Profile' });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not load profile');
    res.redirect('/dashboard');
  }
});

// ---- Update profile ----
router.post('/', isLoggedIn, async (req, res) => {
  const { id, role, profileId } = req.session.user;
  const { full_name, phone } = req.body;

  try {
    await pool.query('UPDATE users SET full_name = $1, phone = $2 WHERE id = $3', [full_name, phone, id]);
    req.session.user.full_name = full_name;

    if (role === 'patient') {
      const { date_of_birth, gender, blood_group, address, emergency_contact } = req.body;
      await pool.query(
        `UPDATE patients SET date_of_birth = $1, gender = $2, blood_group = $3, address = $4, emergency_contact = $5
         WHERE id = $6`,
        [date_of_birth || null, gender || null, blood_group || null, address || null, emergency_contact || null, profileId]
      );
    } else if (role === 'doctor') {
      const { qualification, experience_years, consultation_fee, bio } = req.body;
      await pool.query(
        `UPDATE doctors SET qualification = $1, experience_years = $2, consultation_fee = $3, bio = $4
         WHERE id = $5`,
        [qualification || null, experience_years || 0, consultation_fee || 0, bio || null, profileId]
      );
    }

    req.flash('success', 'Profile updated successfully');
    res.redirect('/profile');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not update profile');
    res.redirect('/profile');
  }
});

// ---- Feature 16: Toggle 2FA on/off (opt-in per account) ----
router.post('/two-factor', isLoggedIn, async (req, res) => {
  const { enabled } = req.body;
  try {
    await pool.query('UPDATE users SET two_factor_enabled = $1 WHERE id = $2', [enabled === 'on', req.session.user.id]);
    req.flash('success', enabled === 'on' ? 'Two-factor authentication enabled' : 'Two-factor authentication disabled');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not update security setting');
  }
  res.redirect('/profile');
});

module.exports = router;
