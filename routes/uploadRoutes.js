// Feature 8: File upload for lab reports/scans
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('../config/db');
const { isLoggedIn, hasRole } = require('../middleware/auth');

const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('Only images and PDF files are allowed'), ok);
  },
});

// ---- Patient: upload a lab report ----
router.post('/add', isLoggedIn, hasRole('patient'), upload.single('report'), async (req, res) => {
  if (!req.file) {
    req.flash('error', 'Please choose a file to upload (image or PDF, max 5MB)');
    return res.redirect('/dashboard');
  }
  try {
    await pool.query(
      `INSERT INTO lab_reports (patient_id, file_name, file_path, original_name)
       VALUES ($1, $2, $3, $4)`,
      [req.session.user.profileId, req.file.filename, `/uploads/${req.file.filename}`, req.file.originalname]
    );
    req.flash('success', 'Report uploaded successfully');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Upload failed. Please try again.');
  }
  res.redirect('/dashboard');
});

// ---- Patient: delete their own uploaded report ----
router.post('/:id/delete', isLoggedIn, hasRole('patient'), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query('SELECT * FROM lab_reports WHERE id = $1 AND patient_id = $2', [
      id,
      req.session.user.profileId,
    ]);
    if (result.rows.length === 0) {
      req.flash('error', 'File not found');
      return res.redirect('/dashboard');
    }
    const filePath = path.join(uploadsDir, result.rows[0].file_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    await pool.query('DELETE FROM lab_reports WHERE id = $1', [id]);
    req.flash('success', 'Report deleted');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Could not delete report');
  }
  res.redirect('/dashboard');
});

module.exports = router;
