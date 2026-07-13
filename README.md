# 🩺 ClinicConnect

A real-world, professional **appointment booking + digital health records (EMR)** system built for small clinics. Patients book real open time slots online, doctors manage their day from a dashboard and write digital prescriptions, and admins onboard new doctors — all backed by **PostgreSQL**.

Built with: **Node.js, Express, PostgreSQL, EJS, vanilla CSS/JS** — no frontend build step, so you can clone it and run it in VS Code in minutes.

---

## ✨ Features

**Core:**
- **Patient side**: sign up/login, browse/search doctors, book real available slots (no double-booking — DB transaction with row locking), view appointment history, cancel appointments, view digital prescriptions/health records.
- **Doctor side**: dashboard of upcoming appointments, add new slots, write diagnosis + medicines + notes (digital prescription) which auto-marks the visit as completed.
- **Admin side**: dashboard with clinic-wide stats, add new doctors.
- Session-based authentication with **bcrypt** password hashing.
- Clean, professional, custom-designed UI — teal/mint clinical palette, warm amber accent, ECG pulse-line motif.

**v2 additions:**
1. **PDF prescription download** — patients can download any prescription as a PDF (via `pdfkit`).
2. **Search & filter doctors** — by name or specialization on `/doctors`.
3. **Profile edit page** — patients and doctors can update their own details at `/profile`.
4. **Forgot / reset password** — email a secure, expiring reset link.
5. **Dark mode** — toggle in the navbar, saved to `localStorage` and synced to the account.
6. **SMS appointment reminders** — via Twilio (optional; safely skips if not configured).
7. **Doctor availability calendar view** — weekly grid of open/booked slots on the doctor dashboard.
8. **Lab report / document upload** — patients can upload and manage scans/reports (image or PDF, 5MB max) via `multer`.
9. **Admin analytics dashboard** — Chart.js graphs: appointment trend, status breakdown, appointments per doctor.
10. **Ratings & reviews** — patients rate a doctor after a completed visit; average rating shown on the doctor listing.
14. **Real-time notifications** — a bell icon that live-updates via Socket.io when a new appointment is booked or a prescription is added.
15. **Receptionist role** — a front-desk staff account that can view/update appointments but cannot see prescriptions or health records.
16. **Two-factor authentication (2FA)** — every login sends a 6-digit email verification code as a second step.
17. **CSV export** — admins/receptionists can export all patients or all appointments as CSV.

---

## 📌 Notes on the new features

- **Twilio (Feature 6)** is optional. Without `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/`TWILIO_PHONE_NUMBER` in `.env`, the app just logs `[SMS skipped]` and works normally.
- **2FA (Feature 16)** is currently mandatory for everyone (simplest, most secure default) — every login always asks for the emailed code. This means `EMAIL_USER`/`EMAIL_PASS` in `.env` **must** be configured for anyone to log in.
- **Real-time notifications (Feature 14)** use Socket.io, which is already wired into `server.js` — no extra setup needed, it works out of the box.
- **File uploads (Feature 8)** are saved to a local `/uploads` folder (auto-created on first run). For production deployment, swap this for S3/Cloudinary since most hosts don't persist local disk storage.

---

## 📁 Project Structure

```
clinic-connect/
├── config/
│   ├── db.js              # PostgreSQL connection pool
│   ├── mailer.js          # Nodemailer email setup (confirmations, OTP, password reset)
│   ├── sms.js              # Twilio SMS setup (Feature 6, optional)
│   ├── socket.js           # Socket.io singleton (Feature 14)
│   └── notify.js           # Saves + live-pushes a notification (Feature 14)
├── database/
│   ├── schema.sql         # Table definitions — run this first (drops & recreates all tables)
│   ├── seedUsers.js       # Node script to insert demo accounts (proper bcrypt hashing)
│   └── seed.sql           # Sample doctor time slots
├── middleware/
│   └── auth.js            # Login guards + role checks (patient/doctor/admin/receptionist)
├── routes/
│   ├── authRoutes.js       # Register / Login / 2FA OTP / Forgot & Reset Password / Logout
│   ├── doctorRoutes.js     # Doctor listing + search/filter + admin "add doctor"
│   ├── appointmentRoutes.js
│   ├── dashboardRoutes.js  # Role-based dashboard (patient/doctor/receptionist/admin)
│   ├── prescriptionRoutes.js  # Add prescription + PDF download
│   ├── profileRoutes.js    # Edit profile + save theme preference
│   ├── uploadRoutes.js     # Lab report uploads (multer)
│   ├── reviewRoutes.js     # Ratings & reviews
│   ├── adminRoutes.js      # Analytics data, receptionist management, CSV export
│   └── notificationRoutes.js  # Notification bell REST endpoints
├── uploads/                # Uploaded lab reports land here (auto-created)
├── views/                  # EJS templates (server-rendered HTML)
│   ├── partials/header.ejs, footer.ejs
│   ├── index.ejs, login.ejs, register.ejs, doctors.ejs, book-appointment.ejs
│   ├── verify-otp.ejs, forgot-password.ejs, reset-password.ejs, profile.ejs
│   └── patient-dashboard.ejs, doctor-dashboard.ejs, receptionist-dashboard.ejs, admin-dashboard.ejs
├── public/
│   ├── css/style.css       # All styling / color theme / dark mode
│   └── js/main.js          # Dark mode, live notifications, animations, star rating widget
├── server.js                # App entry point (Express + Socket.io)
├── package.json
└── .env.example              # Copy this to .env and fill in your values
```

---

## ⚠️ Upgrading from the earlier version? Read this first

The database schema changed (new columns on `users`, plus new `reviews`, `lab_reports`, and `notifications` tables). If you already had this project running:

1. **Stop the server** (`Ctrl + C`)
2. Replace **all** project files with this new version (routes, views, public, config, database, server.js, package.json)
3. Re-run the schema — this **drops and recreates every table**, so any test data you'd already entered will be wiped:
   ```bash
   psql -U postgres -d clinicconnect -f database/schema.sql
   ```
4. Reseed demo accounts:
   ```bash
   node database/seedUsers.js
   ```
5. Delete `node_modules` and reinstall (new packages were added: `multer`, `socket.io`, `twilio`):
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```
6. `EMAIL_USER` / `EMAIL_PASS` in `.env` are now **required**, not optional — every login sends a 2FA code by email (Feature 16). Without it configured, the OTP email silently fails and no one can log in.

---

## 🛠️ Prerequisites (install these first)

1. **Node.js** (v18 or higher) — [nodejs.org](https://nodejs.org)
2. **PostgreSQL** (v13+) — [postgresql.org/download](https://www.postgresql.org/download/)
   - Windows: use the installer, remember the password you set for the `postgres` user.
   - Mac: `brew install postgresql@15` then `brew services start postgresql@15`
   - Linux: `sudo apt install postgresql postgresql-contrib`
3. **VS Code** with these extensions recommended (optional but helpful):
   - PostgreSQL (by Chris Kolkman) or SQLTools — to view your DB inside VS Code
   - ESLint / Prettier — code formatting

---

## 🚀 Setup Instructions (step-by-step)

### 1. Open the project in VS Code
Unzip the folder, then in VS Code: `File → Open Folder` → select `clinic-connect`.

### 2. Install dependencies
Open the built-in terminal (`` Ctrl+` ``) and run:
```bash
npm install
```

### 3. Create the PostgreSQL database
In the terminal:
```bash
# Log into postgres (it will ask for the password you set during install)
psql -U postgres

# Inside the psql prompt, run:
CREATE DATABASE clinicconnect;
\q
```

### 4. Configure environment variables
Copy `.env.example` to a new file named `.env`:
```bash
cp .env.example .env
```
Then open `.env` and fill in:
- `DB_PASSWORD` → the postgres password you set in step 3
- `SESSION_SECRET` → any long random string
- `EMAIL_USER` / `EMAIL_PASS` → **required** since every login sends a 2FA verification code by email (Feature 16), and password reset links (Feature 4) also go by email. Use a Gmail address + an [App Password](https://myaccount.google.com/apppasswords) (not your normal Gmail password). Without this, nobody can log in.
- `APP_URL` → leave as `http://localhost:3000` for local dev; set to your real domain when deployed (used in password reset email links)
- `TWILIO_*` → **optional**. Leave blank to skip SMS reminders entirely (the app just logs it and works fine). To enable, sign up free at [twilio.com/try-twilio](https://www.twilio.com/try-twilio) and paste your Account SID, Auth Token, and Twilio phone number.

### 5. Create the tables
```bash
psql -U postgres -d clinicconnect -f database/schema.sql
```

### 6. Load demo data (optional but recommended for testing)
```bash
node database/seedUsers.js
psql -U postgres -d clinicconnect -f database/seed.sql
```
This creates demo login accounts (password for all: `password123`):
| Role    | Email                             |
|---------|------------------------------------|
| Patient | vignesh@example.com               |
| Doctor  | arun.doctor@clinicconnect.com      |
| Doctor  | priya.doctor@clinicconnect.com     |
| Admin   | admin@clinicconnect.com            |

### 7. Run the app
```bash
npm run dev
```
(uses `nodemon`, auto-restarts on file changes — or use `npm start` for a plain run)

Open your browser at **http://localhost:3000** 🎉

---

## 🌐 Domain name suggestions (for when you deploy this for real)

Since this is meant to look like a real clinic product, here are domain ideas depending on positioning:
- `clinicconnect.in` / `clinicconnect.app` — generic SaaS-style name (matches this project)
- `mychamber.in` — friendly, local-clinic feel (India-focused)
- `bookmydoc.in` — booking-focused, easy to remember
- `doctokan.com` — Tamil-friendly hybrid ("doctor" + "token", referencing the token/queue system clinics use)
- `clinicpulse.io` — pairs well with the ECG pulse-line visual theme used in the UI

For a college/portfolio project, `.app` or `.in` domains are cheap (~₹700–1500/year) on providers like Namecheap, GoDaddy, or BigRock — but you don't need to actually buy one to demo this locally.

---

## 🚢 Deploying it live later (optional, for your resume/portfolio link)

- **Database**: [Neon](https://neon.tech) or [Supabase](https://supabase.com) — free-tier managed PostgreSQL
- **App hosting**: [Render](https://render.com) or [Railway](https://railway.app) — free/cheap Node.js hosting, just point `DB_HOST` etc. in your `.env` to the hosted DB's credentials
- Remember to set the same environment variables from `.env` in your hosting provider's dashboard (never commit `.env` to GitHub — it's already in `.gitignore`)

---

## 🔧 Ideas to extend this further (all 17 core ideas are now built — here's what's next)

- **Video consultation** — WebRTC or Twilio Video for remote appointments
- **Payment gateway** — Razorpay/Stripe to collect advance booking fees online
- **Multi-clinic / multi-branch support** — turn this into a multi-tenant SaaS
- **SMS-based OTP** — swap the email OTP for SMS using the Twilio setup that's already wired in (`config/sms.js`)
- **Doctor deactivation / soft delete** — let admins temporarily hide a doctor without deleting their history
- **Appointment reminders 24h before** — a scheduled cron job (e.g. `node-cron`) that emails/SMS's patients the day before their visit

---

## 🐛 Troubleshooting

- **`ECONNREFUSED` on startup** → PostgreSQL isn't running. Start it (`brew services start postgresql` / `sudo service postgresql start` / check Windows Services).
- **`password authentication failed`** → double-check `DB_PASSWORD` in `.env` matches your actual postgres password.
- **Login doesn't work with seed accounts** → make sure you ran `node database/seedUsers.js` (not just `seed.sql` — that file only adds slots, not users, since passwords need real bcrypt hashing).
- **Port 3000 already in use** → change `PORT` in `.env` to something else, e.g. `3001`.
