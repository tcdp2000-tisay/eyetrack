BEGIN;

DELETE FROM payments;
DELETE FROM consultations;
DELETE FROM appointments;
DELETE FROM users
WHERE role NOT IN ('staff', 'doctor');
DELETE FROM patients;
DELETE FROM inventory;

COMMIT;
