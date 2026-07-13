const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const router = express.Router();
const pool = require('../config/db');
const { sendMail } = require('../config/mailer');

// ---- Show register form ----
router.get('/register', (req, res) => {
  res.render('register', { title: 'Sign Up' });
});

// ---- Handle registration (patients only sign up themselves; doctors/staff are added by admin) ----
router.post('/register', async (req, res) => {
  const { full_name, email, phone, password, confirm_password, date_of_birth, gender } = req.body;

  if (password !== confirm_password) {
    req.flash('error', 'Passwords do not match');
    return res.redirect('/register');
  }

  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      req.flash('error', 'An account with that email already exists');
      return res.redirect('/register');
    }

    const hash = await bcrypt.hash(password, 10);

    const userResult = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'patient') RETURNING id`,
      [full_name, email, phone, hash]
    );

    await pool.query(
      `INSERT INTO patients (user_id, date_of_birth, gender) VALUES ($1, $2, $3)`,
      [userResult.rows[0].id, date_of_birth || null, gender || null]
    );

    req.flash('success', 'Account created! Please log in.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Something went wrong while creating your account');
    res.redirect('/register');
  }
});

// ---- Show login form ----
router.get('/login', (req, res) => {
  res.render('login', { title: 'Login' });
});

// Shared helper: finish logging a user in (sets session, fetches profileId)
async function completeLogin(req, user) {
  let profileId = null;
  if (user.role === 'doctor') {
    const d = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [user.id]);
    profileId = d.rows[0]?.id;
  } else if (user.role === 'patient') {
    const p = await pool.query('SELECT id FROM patients WHERE user_id = $1', [user.id]);
    profileId = p.rows[0]?.id;
  }

  req.session.user = {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    profileId,
    theme: user.theme_preference || 'light',
  };
}

// ---- Handle login: verify password, then either log straight in or send an OTP (Feature 16: 2FA is opt-in per account) ----
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];

    if (!user) {
      req.flash('error', 'Invalid email or password');
      return res.redirect('/login');
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      req.flash('error', 'Invalid email or password');
      return res.redirect('/login');
    }

    // Feature 16: 2FA is OFF by default. Only step through the OTP screen if
    // the account explicitly turned it on from their Profile page.
    if (!user.two_factor_enabled) {
      await completeLogin(req, user);
      req.flash('success', `Welcome back, ${user.full_name.split(' ')[0]}!`);
      return res.redirect('/dashboard');
    }

    // Generate a 6-digit OTP, valid for 10 minutes
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await pool.query('UPDATE users SET otp_code = $1, otp_expires_at = $2 WHERE id = $3', [otp, expiresAt, user.id]);

    // Always log it to the server console too, so local testing never gets stuck
    // even if EMAIL_USER/EMAIL_PASS isn't configured correctly yet.
    console.log(`[2FA] Verification code for ${user.email}: ${otp}`);

    sendMail({
      to: user.email,
      subject: 'Your ClinicConnect verification code',
      text: `Your verification code is ${otp}. It expires in 10 minutes. If you did not try to log in, you can ignore this email.`,
    }).catch((e) => console.error('OTP email failed (check EMAIL_USER/EMAIL_PASS in .env):', e.message));

    // Stash pending login in session until OTP is verified
    req.session.pendingLogin = { userId: user.id, email: user.email };
    res.redirect('/verify-otp');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Login failed. Please try again.');

    res.redirect('/login');
  }
});

// ---- Feature 16: Show OTP verification form ----
router.get('/verify-otp', (req, res) => {
  if (!req.session.pendingLogin) return res.redirect('/login');
  res.render('verify-otp', { title: 'Verify Code', email: req.session.pendingLogin.email });
});

// ---- Feature 16: Verify the OTP and finish logging in ----
router.post('/verify-otp', async (req, res) => {
  if (!req.session.pendingLogin) return res.redirect('/login');
  const { otp } = req.body;
  const { userId } = req.session.pendingLogin;

  try {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    const user = result.rows[0];

    if (!user || user.otp_code !== otp || !user.otp_expires_at || new Date(user.otp_expires_at) < new Date()) {
      req.flash('error', 'That code is invalid or has expired. Please try again.');
      return res.redirect('/verify-otp');
    }

    // Clear the OTP so it can't be reused
    await pool.query('UPDATE users SET otp_code = NULL, otp_expires_at = NULL WHERE id = $1', [userId]);

    await completeLogin(req, user);
    delete req.session.pendingLogin;

    req.flash('success', `Welcome back, ${user.full_name.split(' ')[0]}!`);
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Verification failed. Please try again.');
    res.redirect('/verify-otp');
  }
});

// ---- Feature 16: Resend OTP ----
router.post('/resend-otp', async (req, res) => {
  if (!req.session.pendingLogin) return res.redirect('/login');
  const { userId, email } = req.session.pendingLogin;

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await pool.query('UPDATE users SET otp_code = $1, otp_expires_at = $2 WHERE id = $3', [otp, expiresAt, userId]);
  console.log(`[2FA] Resent verification code for ${email}: ${otp}`);

  sendMail({
    to: email,
    subject: 'Your ClinicConnect verification code',
    text: `Your new verification code is ${otp}. It expires in 10 minutes.`,
  }).catch((e) => console.error('OTP email failed:', e.message));

  req.flash('success', 'A new code has been sent to your email');
  res.redirect('/verify-otp');
});

// ---- Feature 4: Show forgot password form ----
router.get('/forgot-password', (req, res) => {
  res.render('forgot-password', { title: 'Forgot Password' });
});

// ---- Feature 4: Handle forgot password - email a reset link ----
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  try {
    const result = await pool.query('SELECT id, full_name FROM users WHERE email = $1', [email]);

    // Always show the same success message, even if the email doesn't exist,
    // so people can't use this form to check which emails are registered.
    if (result.rows.length > 0) {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await pool.query('UPDATE users SET reset_token = $1, reset_token_expires = $2 WHERE id = $3', [
        token,
        expiresAt,
        result.rows[0].id,
      ]);

      const resetLink = `${process.env.APP_URL || 'http://localhost:3000'}/reset-password/${token}`;
      sendMail({
        to: email,
        subject: 'Reset your ClinicConnect password',
        text: `Hi ${result.rows[0].full_name}, click this link to reset your password: ${resetLink}\nThis link expires in 1 hour. If you didn't request this, ignore this email.`,
      }).catch((e) => console.error('Reset email failed:', e.message));
    }

    req.flash('success', 'If that email is registered, a reset link has been sent.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Something went wrong. Please try again.');
    res.redirect('/forgot-password');
  }
});

// ---- Feature 4: Show reset password form ----
router.get('/reset-password/:token', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires > NOW()',
      [req.params.token]
    );
    if (result.rows.length === 0) {
      req.flash('error', 'This reset link is invalid or has expired. Please request a new one.');
      return res.redirect('/forgot-password');
    }
    res.render('reset-password', { title: 'Reset Password', token: req.params.token });
  } catch (err) {
    console.error(err);
    res.redirect('/forgot-password');
  }
});

// ---- Feature 4: Handle password reset ----
router.post('/reset-password/:token', async (req, res) => {
  const { password, confirm_password } = req.body;
  if (password !== confirm_password) {
    req.flash('error', 'Passwords do not match');
    return res.redirect(`/reset-password/${req.params.token}`);
  }
  try {
    const result = await pool.query(
      'SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires > NOW()',
      [req.params.token]
    );
    if (result.rows.length === 0) {
      req.flash('error', 'This reset link is invalid or has expired. Please request a new one.');
      return res.redirect('/forgot-password');
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL WHERE id = $2', [
      hash,
      result.rows[0].id,
    ]);

    req.flash('success', 'Password updated! Please log in with your new password.');
    res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not reset password. Please try again.');
    res.redirect('/forgot-password');
  }
});

// ---- Logout ----
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
