const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');

// ---- Public: list all active doctors, with search/filter (Feature 2) ----
router.get('/', async (req, res) => {
  const { q, specialization } = req.query;
  try {
    const conditions = ['d.is_active = TRUE'];
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      conditions.push(`(u.full_name ILIKE $${params.length} OR d.specialization ILIKE $${params.length})`);
    }
    if (specialization) {
      params.push(specialization);
      conditions.push(`d.specialization = $${params.length}`);
    }

    const result = await pool.query(
      `SELECT d.id, d.specialization, d.qualification, d.experience_years,
              d.consultation_fee, d.bio, d.photo_url, u.full_name,
              COALESCE(ROUND(AVG(r.rating)::numeric, 1), 0) AS avg_rating,
              COUNT(r.id) AS review_count
       FROM doctors d
       JOIN users u ON d.user_id = u.id
       LEFT JOIN reviews r ON r.doctor_id = d.id
       WHERE ${conditions.join(' AND ')}
       GROUP BY d.id, u.full_name
       ORDER BY u.full_name`,
      params
    );

    const specResult = await pool.query(
      `SELECT DISTINCT specialization FROM doctors WHERE is_active = TRUE ORDER BY specialization`
    );

    res.render('doctors', {
      doctors: result.rows,
      specializations: specResult.rows.map((r) => r.specialization),
      filters: { q: q || '', specialization: specialization || '' },
      title: 'Find a Doctor',
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not load doctors list');
    res.redirect('/');
  }
});

// ---- Admin: add a new doctor ----
router.post('/add', isLoggedIn, hasRole('admin'), async (req, res) => {
  const bcrypt = require('bcryptjs');
  const { full_name, email, phone, password, specialization, qualification, experience_years, consultation_fee, bio } = req.body;

  try {
    const hash = await bcrypt.hash(password, 10);
    const userResult = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'doctor') RETURNING id`,
      [full_name, email, phone, hash]
    );

    await pool.query(
      `INSERT INTO doctors (user_id, specialization, qualification, experience_years, consultation_fee, bio)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userResult.rows[0].id, specialization, qualification, experience_years || 0, consultation_fee || 0, bio]
    );

    req.flash('success', `Dr. ${full_name} added successfully`);
    res.redirect('/dashboard');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not add doctor. Email may already be in use.');
    res.redirect('/dashboard');
  }
});

module.exports = router;
