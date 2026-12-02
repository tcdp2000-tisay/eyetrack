# EyeTrack Clinic

A student project prototype for the Doctor E Eye Clinic. It uses fictional sample records. Do not enter real patient information.

## Start

1. Install and open Docker Desktop.
2. In this folder, run: docker compose up --build
3. Open http://localhost:3000 in a browser.
4. Stop with Ctrl+C. To start again, run: docker compose up

The first start initializes an empty PostgreSQL database. To clear existing local records while keeping staff and doctor accounts, run this in PowerShell while the database container is running:

```powershell
Get-Content src/clear-demo-records.sql | docker compose exec -T db psql -U eyetrack -d eyetrack
```

This removes patient accounts, patient records, appointments, consultation notes, payments, and inventory. It keeps staff and doctor accounts plus the clinic schedule settings.

## Demo accounts

All accounts use password eyeDemo123.

- Staff: staff@eyetrack.demo
- Doctor: doctor@eyetrack.demo

## Current features

- Role-based sign-in for staff, doctor, and patient
- New-patient registration with appointment request, visit type, date, and available time
- Patient list with search and staff patient registration
- Today's appointment queue and status updates
- AI-assisted visit intake that summarizes a concern and stores guidance with the appointment
- Staff appointment scheduling
- Doctor consultation notes, exam results, prescriptions, and follow-up dates
- Low-stock inventory with staff stock adjustments
- Staff payment entry and payment history
- Doctor E clinic logo, responsive desktop/tablet/mobile screens, logout confirmation, and Docker Compose setup

This is a learning prototype, not a production medical record system. The demo login uses a shared sample password and in-memory sessions; it is not intended for real users or sensitive data.
## AI visit intake setup

1. Copy .env.example to .env.
2. In .env, set OPENAI_API_KEY to an API key managed by your parent/guardian or project supervisor. Keep .env private; it is ignored by Git.
3. Run docker compose up --build.
4. Patients can enter a concern and click Get AI visit guidance. The app sends only that concern to the AI service; the generated note is saved with the appointment for clinic staff to review.

The app uses the OpenAI Responses API with a short output limit. The AI only summarizes the visit concern and suggests questions for clinic staff; it does not diagnose or recommend treatment. API calls may have a cost, so use the button only when needed. Do not enter real patient information.
