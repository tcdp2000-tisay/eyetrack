CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('staff','doctor','patient')),
  patient_id INTEGER
);
CREATE TABLE IF NOT EXISTS patients (
  id SERIAL PRIMARY KEY,
  patient_no TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  age INTEGER NOT NULL DEFAULT 0,
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  concern TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  appointment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  appointment_time TIME NOT NULL DEFAULT '09:00',
  reason TEXT NOT NULL DEFAULT 'Eye check-up',
  ai_guidance TEXT NOT NULL DEFAULT '',
  rescheduled_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Waiting' CHECK (status IN ('Waiting','In exam','Done','Cancelled'))
);
CREATE TABLE IF NOT EXISTS inventory (
  id SERIAL PRIMARY KEY,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'pcs',
  reorder_level INTEGER NOT NULL DEFAULT 5
);
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id),
  amount NUMERIC(10,2) NOT NULL,
  method TEXT NOT NULL DEFAULT 'Cash',
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO patients (patient_no,full_name,age,phone,email,concern) VALUES
('ET-1024','Ava Santos',24,'0917 555 0101','ava@example.test','Blurry vision'),
('ET-1025','Noah Reyes',38,'0917 555 0102','noah@example.test','Routine check-up'),
('ET-1026','Mia Garcia',17,'0917 555 0103','mia@example.test','Eye irritation'),
('ET-1027','Ethan Cruz',52,'0917 555 0104','ethan@example.test','Follow-up')
ON CONFLICT (patient_no) DO NOTHING;
INSERT INTO appointments (patient_id,appointment_date,appointment_time,reason,status)
SELECT id,CURRENT_DATE,'08:30','Routine eye exam','Done' FROM patients WHERE patient_no='ET-1024'
AND NOT EXISTS (SELECT 1 FROM appointments WHERE patient_id=(SELECT id FROM patients WHERE patient_no='ET-1024') AND appointment_date=CURRENT_DATE);
INSERT INTO appointments (patient_id,appointment_date,appointment_time,reason,status)
SELECT id,CURRENT_DATE,'09:15','Vision consultation','In exam' FROM patients WHERE patient_no='ET-1025'
AND NOT EXISTS (SELECT 1 FROM appointments WHERE patient_id=(SELECT id FROM patients WHERE patient_no='ET-1025') AND appointment_date=CURRENT_DATE);
INSERT INTO appointments (patient_id,appointment_date,appointment_time,reason,status)
SELECT id,CURRENT_DATE,'10:00','Eye irritation','Waiting' FROM patients WHERE patient_no='ET-1026'
AND NOT EXISTS (SELECT 1 FROM appointments WHERE patient_id=(SELECT id FROM patients WHERE patient_no='ET-1026') AND appointment_date=CURRENT_DATE);
INSERT INTO appointments (patient_id,appointment_date,appointment_time,reason,status)
SELECT id,CURRENT_DATE,'10:45','Follow-up visit','Waiting' FROM patients WHERE patient_no='ET-1027'
AND NOT EXISTS (SELECT 1 FROM appointments WHERE patient_id=(SELECT id FROM patients WHERE patient_no='ET-1027') AND appointment_date=CURRENT_DATE);
INSERT INTO inventory (item_name,category,stock,unit,reorder_level)
SELECT * FROM (VALUES
('Classic frame','Eyeglasses',18,'pcs',5),
('Blue-light lens','Lenses',7,'pairs',4),
('Lubricating eye drops','Eye drops',3,'bottles',5),
('Daily contact lenses','Contact lenses',24,'boxes',6)
) AS v(item_name,category,stock,unit,reorder_level)
WHERE NOT EXISTS (SELECT 1 FROM inventory);
CREATE TABLE IF NOT EXISTS consultations (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  diagnosis TEXT NOT NULL,
  exam_notes TEXT NOT NULL DEFAULT '',
  prescription TEXT NOT NULL DEFAULT '',
  followup_date DATE,
  followup_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS clinic_schedule (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  working_days INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],
  start_time TIME NOT NULL DEFAULT '08:30',
  end_time TIME NOT NULL DEFAULT '16:00',
  slot_minutes INTEGER NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 10 AND 120)
);
INSERT INTO clinic_schedule DEFAULT VALUES;
