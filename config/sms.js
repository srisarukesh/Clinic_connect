// Feature 6: SMS reminders via Twilio
// If Twilio credentials aren't set in .env, this silently skips sending
// instead of crashing the app — so the project still runs without a Twilio account.

let client = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  const twilio = require('twilio');
  client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

// Formats a raw phone number into E.164 (e.g. "9876543210" -> "+919876543210"),
// which is what Twilio's SMS API requires. If it already looks
// international (starts with +), it's left as-is.
function toE164(rawPhone) {
  const digits = String(rawPhone).replace(/[^\d]/g, '');
  if (String(rawPhone).trim().startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`; // assume India if no country code given
  return `+${digits}`;
}

async function sendSMS({ to, body }) {
  if (!client || !process.env.TWILIO_PHONE_NUMBER) {
    console.log(`[SMS skipped - Twilio not configured] To: ${to} | ${body}`);
    return;
  }
  try {
    await client.messages.create({
      body,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: toE164(to),
    });
  } catch (err) {
    console.error('SMS send failed:', err.message);
  }
}

module.exports = { sendSMS };
