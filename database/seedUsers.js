// Run this once after creating the schema to insert demo accounts with
// PROPERLY hashed passwords (bcrypt), so login actually works.
//
// Usage:  node database/seedUsers.js
//
// Demo login credentials created by this script (password is the same for all): password123

require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');

// 10 doctors across a wide range of specialties, so /doctors has real variety to browse/search/filter.
const DOCTORS = [
  {
    name: 'Dr. Arun Kumar',
    email: 'arun.doctor@clinicconnect.com',
    phone: '9876543210',
    specialization: 'General Physician',
    qualification: 'MBBS, MD (General Medicine)',
    experience: 12,
    fee: 400,
    bio: 'Dr. Arun has 12 years of experience treating common illnesses and chronic conditions with a patient-first approach.',
  },
  {
    name: 'Dr. Priya Sharma',
    email: 'priya.doctor@clinicconnect.com',
    phone: '9876543211',
    specialization: 'Pediatrician',
    qualification: 'MBBS, DCH',
    experience: 8,
    fee: 350,
    bio: 'Dr. Priya specializes in child healthcare, vaccinations, and developmental checkups.',
  },
  {
    name: 'Dr. Kavitha Menon',
    email: 'kavitha.doctor@clinicconnect.com',
    phone: '9876543214',
    specialization: 'Dentist',
    qualification: 'BDS, MDS (Oral Surgery)',
    experience: 10,
    fee: 500,
    bio: 'Dr. Kavitha offers preventive, restorative, and cosmetic dental care with a gentle, modern approach.',
  },
  {
    name: 'Dr. Rajesh Sundaram',
    email: 'rajesh.doctor@clinicconnect.com',
    phone: '9876543215',
    specialization: 'Cardiologist',
    qualification: 'MBBS, MD, DM (Cardiology)',
    experience: 15,
    fee: 700,
    bio: 'Dr. Rajesh has treated over a thousand patients for heart conditions ranging from hypertension to post-surgical care.',
  },
  {
    name: 'Dr. Divya Nair',
    email: 'divya.doctor@clinicconnect.com',
    phone: '9876543216',
    specialization: 'Dermatologist',
    qualification: 'MBBS, MD (Dermatology)',
    experience: 7,
    fee: 450,
    bio: 'Dr. Divya treats skin, hair, and nail conditions, from acne and allergies to cosmetic dermatology.',
  },
  {
    name: 'Dr. Vikram Prasad',
    email: 'vikram.doctor@clinicconnect.com',
    phone: '9876543217',
    specialization: 'Orthopedic',
    qualification: 'MBBS, MS (Orthopedics)',
    experience: 14,
    fee: 550,
    bio: 'Dr. Vikram specializes in joint pain, fractures, and sports injuries, with a focus on non-surgical recovery first.',
  },
  {
    name: 'Dr. Meena Iyer',
    email: 'meena.doctor@clinicconnect.com',
    phone: '9876543218',
    specialization: 'Gynecologist',
    qualification: 'MBBS, MD (Obstetrics & Gynaecology)',
    experience: 11,
    fee: 500,
    bio: "Dr. Meena provides care across women's health, pregnancy, and gynaecological conditions.",
  },
  {
    name: 'Dr. Suresh Babu',
    email: 'suresh.doctor@clinicconnect.com',
    phone: '9876543219',
    specialization: 'ENT Specialist',
    qualification: 'MBBS, MS (ENT)',
    experience: 9,
    fee: 400,
    bio: 'Dr. Suresh treats ear, nose, and throat conditions including sinus issues, hearing concerns, and allergies.',
  },
  {
    name: 'Dr. Anjali Reddy',
    email: 'anjali.doctor@clinicconnect.com',
    phone: '9876543220',
    specialization: 'Ophthalmologist',
    qualification: 'MBBS, MS (Ophthalmology)',
    experience: 6,
    fee: 400,
    bio: 'Dr. Anjali handles eye checkups, vision correction, and common eye conditions like conjunctivitis and cataracts.',
  },
  {
    name: 'Dr. Karthik Raman',
    email: 'karthik.doctor@clinicconnect.com',
    phone: '9876543221',
    specialization: 'Psychiatrist',
    qualification: 'MBBS, MD (Psychiatry)',
    experience: 10,
    fee: 600,
    bio: 'Dr. Karthik supports patients through anxiety, depression, sleep issues, and other mental health concerns in a judgment-free space.',
  },
];

async function seed() {
  const password = 'password123';
  const hash = await bcrypt.hash(password, 10);

  try {
    // 1. Doctor user accounts
    const doctorUserIds = [];
    for (const doc of DOCTORS) {
      const result = await pool.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES ($1, $2, $3, $4, 'doctor') RETURNING id`,
        [doc.name, doc.email, doc.phone, hash]
      );
      doctorUserIds.push(result.rows[0].id);
    }

    // 2. Admin + demo patient
    const otherUsers = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role) VALUES
       ('Admin User', 'admin@clinicconnect.com', '9876543212', $1, 'admin'),
       ('Vignesh Raja', 'vignesh@example.com', '9876543213', $1, 'patient')
       RETURNING id, role`,
      [hash]
    );
    const adminUserId = otherUsers.rows[0].id;
    const patientUserId = otherUsers.rows[1].id;

    // 3. Doctor profiles
    const doctorIds = [];
    for (let i = 0; i < DOCTORS.length; i++) {
      const doc = DOCTORS[i];
      const result = await pool.query(
        `INSERT INTO doctors (user_id, specialization, qualification, experience_years, consultation_fee, bio)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [doctorUserIds[i], doc.specialization, doc.qualification, doc.experience, doc.fee, doc.bio]
      );
      doctorIds.push(result.rows[0].id);
    }

    // 4. Patient profile
    await pool.query(
      `INSERT INTO patients (user_id, date_of_birth, gender, blood_group, address) VALUES
       ($1, '1995-04-12', 'Male', 'O+', 'Avadi, Tamil Nadu')`,
      [patientUserId]
    );

    // 5. Sample open slots for every doctor across the next 3 days
    const times = ['10:00', '10:30', '11:00', '15:00', '15:30', '16:00'];
    for (const doctorId of doctorIds) {
      for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
        // pick 2 time slots per day so it's realistic, not overwhelming
        const dayTimes = dayOffset === 1 ? times.slice(0, 3) : times.slice(3, 5);
        for (const t of dayTimes) {
          await pool.query(
            `INSERT INTO doctor_slots (doctor_id, slot_date, slot_time)
             VALUES ($1, CURRENT_DATE + $2::int, $3)
             ON CONFLICT DO NOTHING`,
            [doctorId, dayOffset, t]
          );
        }
      }
    }

    console.log('✅ Seed data inserted successfully!');
    console.log('----------------------------------------------------');
    console.log(`Created ${DOCTORS.length} doctors across these specialties:`);
    DOCTORS.forEach((d) => console.log(`  - ${d.name} (${d.specialization})`));
    console.log('----------------------------------------------------');
    console.log('Demo Logins (password for all: password123)');
    console.log('  Doctor  : arun.doctor@clinicconnect.com  (or any *.doctor@clinicconnect.com above)');
    console.log('  Admin   : admin@clinicconnect.com');
    console.log('  Patient : vignesh@example.com');
    console.log('----------------------------------------------------');
  } catch (err) {
    console.error('❌ Seeding failed:', err.message);
  } finally {
    await pool.end();
  }
}

seed();
