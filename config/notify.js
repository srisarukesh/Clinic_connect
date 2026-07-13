// Combines: save notification to DB (so it survives even if the user is offline)
// + push it live via Socket.io (Feature 14) if they're currently connected.

const pool = require('./db');
const { notifyUser } = require('./socket');

async function sendNotification(userId, message, link = null) {
  try {
    const result = await pool.query(
      `INSERT INTO notifications (user_id, message, link) VALUES ($1, $2, $3) RETURNING id, created_at`,
      [userId, message, link]
    );
    notifyUser(userId, {
      id: result.rows[0].id,
      message,
      link,
      created_at: result.rows[0].created_at,
    });
  } catch (err) {
    console.error('Failed to send notification:', err.message);
  }
}

module.exports = { sendNotification };
