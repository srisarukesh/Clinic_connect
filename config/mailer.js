const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

async function sendMail({ to, subject, text }) {
  // If email isn't configured, silently skip instead of crashing the app.
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log(`[email skipped - not configured] To: ${to} | Subject: ${subject}`);
    return;
  }
  return transporter.sendMail({
    from: `"ClinicConnect" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    text,
  });
}

module.exports = { sendMail };
