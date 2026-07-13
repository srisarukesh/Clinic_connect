// Feature 14: Real-time notifications - REST endpoints backing the bell icon dropdown
const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { isLoggedIn } = require('../middleware/auth');

// ---- Get recent notifications for the logged-in user (used by the bell icon) ----
router.get('/', isLoggedIn, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, message, link, is_read, created_at FROM notifications
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`,
      [req.session.user.id]
    );
    const unread = await pool.query(
      `SELECT COUNT(*) FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [req.session.user.id]
    );
    res.json({ notifications: result.rows, unreadCount: parseInt(unread.rows[0].count, 10) });
  } catch (err) {
    res.status(500).json({ notifications: [], unreadCount: 0 });
  }
});

// ---- Mark all as read ----
router.post('/mark-read', isLoggedIn, async (req, res) => {
  try {
    await pool.query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.session.user.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false });
  }
});

module.exports = router;
