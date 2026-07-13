// WhatsApp appointment notifications via Twilio's WhatsApp API.
// Uses the SAME Twilio account as SMS (config/sms.js) — just a different "from" number.
//
// For local testing: Twilio gives a free WhatsApp Sandbox number.
// For production: you'd apply for a WhatsApp Business-approved sender (takes a few days via Meta).
// See README.md → "WhatsApp Setup" for the exact steps.

let client = null;
if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
  const twilio = require('twilio');
  client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
}

// Formats a raw phone number into E.164 (e.g. "9876543210" -> "+919876543210"),
// which is what Twilio's WhatsApp/SMS APIs require. If it already looks
// international (starts with +), it's left as-is.
function toE164(rawPhone) {
  const digits = String(rawPhone).replace(/[^\d]/g, '');
  if (String(rawPhone).trim().startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`; // assume India if no country code given
  return `+${digits}`;
}

async function sendWhatsApp({ to, body }) {
  if (!client || !process.env.TWILIO_WHATSAPP_FROM) {
    console.log(`[WhatsApp skipped - not configured] To: ${to} | ${body}`);
    return;
  }
  try {
    const formatted = toE164(to);
    await client.messages.create({
      body,
      from: process.env.TWILIO_WHATSAPP_FROM,
      to: `whatsapp:${formatted}`,
    });
  } catch (err) {
    console.error('WhatsApp send failed:', err.message);
  }
}

module.exports = { sendWhatsApp };
