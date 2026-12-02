const express = require("express");
const { Pool, types } = require("pg");
const crypto = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
// Keep PostgreSQL DATE values as ISO date strings so they compare consistently
// with the clinic's Asia/Manila date, regardless of the server's local timezone.
types.setTypeParser(1082, (value) => value);
const app = express();
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const sessions = new Map();
const PORT = Number(process.env.PORT || 3000);
const DEMO_PASSWORD = "eyeDemo123";

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));
require("./ai")(app);

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
async function ensureDemoUsers() {
  const people = [
    { name: "Clinic Staff", email: "staff@eyetrack.demo", role: "staff" },
    { name: "Dr. Alex Rivera", email: "doctor@eyetrack.demo", role: "doctor" },
  ];
  for (const person of people) {
    const salt = "eyetrack-student-demo";
    await pool.query(
      "INSERT INTO users(name,email,password_hash,role,patient_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash,role=EXCLUDED.role,patient_id=EXCLUDED.patient_id",
      [
        person.name,
        person.email,
        salt + ":" + hashPassword(DEMO_PASSWORD, salt),
        person.role,
        null,
      ],
    );
  }
}
function auth(req, res, next) {
  const token =
    req.headers.authorization &&
    req.headers.authorization.replace(/^Bearer\s+/i, "");
  const user = token && sessions.get(token);
  if (!user)
    return res.status(401).json({ error: "Please sign in to continue." });
  req.user = user;
  next();
}
function allow(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role)
      ? next()
      : res
          .status(403)
          .json({ error: "Your account cannot access this section." });
}
function clinicToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function validIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
}
async function lockAppointmentSlot(client, date, time, excludeId) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))", [date, time]);
  const conflict = await client.query(
    "SELECT id FROM appointments WHERE appointment_date=$1::date AND appointment_time=$2::time AND status<>'Cancelled' AND ($3::integer IS NULL OR id<>$3) LIMIT 1",
    [date, time, excludeId == null ? null : Number(excludeId)],
  );
  return conflict.rowCount > 0;
}

app.post("/api/register", async (req, res, next) => {
  const {
    fullName,
    age,
    phone,
    email,
    password,
    appointmentDate,
    appointmentTime,
    reason,
    concern,
    aiGuidance,
  } = req.body || {};
  const cleanName = String(fullName || "").trim();
  const cleanEmail = String(email || "")
    .trim()
    .toLowerCase();
  const cleanPhone = String(phone || "").trim();
  const cleanReason = String(reason || "General eye check-up").trim();
  const cleanConcern = String(concern || cleanReason)
      .trim()
      .slice(0, 500),
    cleanAiGuidance = String(aiGuidance || "")
      .trim()
      .slice(0, 1000);
  const allowedReasons = [
    "Eye checking",
    "Eye check-up",
    "General eye check-up",
    "Vision consultation",
    "Follow-up visit",
    "Eye drops / medication",
    "Eyeglasses / lenses",
    "Other",
  ];
  const ageNumber = Number(age),
    dateValue = String(appointmentDate || ""),
    timeValue = String(appointmentTime || "");
  if (
    cleanName.length < 2 ||
    !/^\S+@\S+\.\S+$/.test(cleanEmail) ||
    cleanPhone.length < 7 ||
    !Number.isInteger(ageNumber) ||
    ageNumber < 1 ||
    ageNumber > 120 ||
    String(password || "").length < 8 ||
    !allowedReasons.includes(cleanReason) ||
    !validIsoDate(dateValue) ||
    dateValue < clinicToday() ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue)
  )
    return res.status(400).json({
      error:
        "Please complete all fields with a valid future appointment and a password of at least 8 characters.",
    });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      "SELECT id FROM users WHERE lower(email)=lower($1)",
      [cleanEmail],
    );
    if (existing.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "An account already uses that email. Please sign in instead.",
      });
    }
    if (await lockAppointmentSlot(client, dateValue, timeValue)) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error:
          "That appointment time is already taken. Please choose another time.",
      });
    }
    const schedule=await client.query("SELECT working_days,start_time,end_time,slot_minutes FROM clinic_schedule WHERE doctor_id IS NULL LIMIT 1");
    if(schedule.rowCount){const s=schedule.rows[0],weekday=new Date(dateValue+"T00:00:00Z").getUTCDay(),minutes=Number(timeValue.slice(0,2))*60+Number(timeValue.slice(3,5)),start=Number(String(s.start_time).slice(0,2))*60+Number(String(s.start_time).slice(3,5));if(!s.working_days.includes(weekday)||timeValue<String(s.start_time).slice(0,5)||timeValue>=String(s.end_time).slice(0,5)||(minutes-start)%s.slot_minutes!==0){await client.query("ROLLBACK");return res.status(409).json({error:"Sarado o wala nang clinic schedule sa petsa/oras na ito."});}}
    const patientNo =
      "ET-" + crypto.randomBytes(3).toString("hex").toUpperCase();
    const patient = await client.query(
      "INSERT INTO patients(patient_no,full_name,age,phone,email,concern) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
      [patientNo, cleanName, ageNumber, cleanPhone, cleanEmail, cleanConcern],
    );
    const patientId = patient.rows[0].id,
      salt = crypto.randomBytes(16).toString("hex");
    const userResult = await client.query(
      "INSERT INTO users(name,email,password_hash,role,patient_id) VALUES($1,$2,$3,$4,$5) RETURNING id,name,email,role,patient_id",
      [
        cleanName,
        cleanEmail,
        salt + ":" + hashPassword(String(password), salt),
        "patient",
        patientId,
      ],
    );
    await client.query(
      "INSERT INTO appointments(patient_id,appointment_date,appointment_time,reason,ai_guidance) VALUES($1,$2,$3,$4,$5)",
      [patientId, dateValue, timeValue, cleanReason, cleanAiGuidance],
    );
    await client.query("COMMIT");
    const user = {
      id: userResult.rows[0].id,
      name: userResult.rows[0].name,
      email: userResult.rows[0].email,
      role: "patient",
      patientId,
    };
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, user);
    res.status(201).json({ token, user });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505")
      return res.status(409).json({
        error: "An account or patient record already uses those details.",
      });
    next(error);
  } finally {
    client.release();
  }
});
app.post("/api/login", async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id,name,email,password_hash,role,patient_id,profile_image FROM users WHERE lower(email)=lower($1)",
      [String(req.body.email || "")],
    );
    const user = result.rows[0];
    if (!user)
      return res.status(401).json({ error: "Email or password is incorrect." });
    const parts = user.password_hash.split(":");
    const actual = Buffer.from(
      hashPassword(String(req.body.password || ""), parts[0]),
      "hex",
    );
    const expected = Buffer.from(parts[1], "hex");
    if (
      actual.length !== expected.length ||
      !crypto.timingSafeEqual(actual, expected)
    )
      return res.status(401).json({ error: "Email or password is incorrect." });
    const token = crypto.randomBytes(32).toString("hex");
    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      patientId: user.patient_id,
      profileImage: user.profile_image,
    };
    sessions.set(token, safeUser);
    res.json({ token, user: safeUser });
  } catch (error) {
    next(error);
  }
});
app.get("/api/me", auth, (req, res) => res.json(req.user));
app.post("/api/logout", auth, (req, res) => {
  const token = req.headers.authorization.replace(/^Bearer\s+/i, "");
  sessions.delete(token);
  res.json({ ok: true });
});

app.get("/api/accounts", auth, allow("staff"), async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT p.id,p.patient_no,p.full_name,p.phone,p.email,u.email AS login_email,(u.id IS NOT NULL) AS has_account FROM patients p LEFT JOIN users u ON u.patient_id=p.id AND u.role=$1 ORDER BY p.full_name",
      ["patient"],
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});
app.patch(
  "/api/accounts/:patientId",
  auth,
  allow("staff"),
  async (req, res, next) => {
    const fullName = String(req.body.fullName || "").trim(),
      newPassword = String(req.body.newPassword || "");
    const patientId = Number(req.params.patientId);
    if (fullName.length < 2 || fullName.length > 120)
      return res
        .status(400)
        .json({ error: "Enter a patient name between 2 and 120 characters." });
    if (newPassword && (newPassword.length < 8 || newPassword.length > 128))
      return res
        .status(400)
        .json({ error: "A new password must contain 8 to 128 characters." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const patient = await client.query(
        "SELECT id FROM patients WHERE id=$1",
        [patientId],
      );
      if (!patient.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Patient was not found." });
      }
      const account = await client.query(
        "SELECT id FROM users WHERE patient_id=$1 AND role=$2",
        [patientId, "patient"],
      );
      if (newPassword && !account.rowCount) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "This patient does not have a login account yet." });
      }
      await client.query("UPDATE patients SET full_name=$1 WHERE id=$2", [
        fullName,
        patientId,
      ]);
      if (account.rowCount) {
        if (newPassword) {
          const salt = crypto.randomBytes(16).toString("hex");
          await client.query(
            "UPDATE users SET name=$1,password_hash=$2 WHERE patient_id=$3 AND role=$4",
            [
              fullName,
              salt + ":" + hashPassword(newPassword, salt),
              patientId,
              "patient",
            ],
          );
        } else
          await client.query(
            "UPDATE users SET name=$1 WHERE patient_id=$2 AND role=$3",
            [fullName, patientId, "patient"],
          );
      }
      await client.query("COMMIT");
      res.json({ ok: true });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      next(error);
    } finally {
      client.release();
    }
  },
);
app.post("/api/accounts/:patientId", auth, allow("staff"), async (req, res, next) => {
  const patientId = Number(req.params.patientId), fullName = String(req.body.fullName || "").trim(), email = String(req.body.email || "").trim().toLowerCase(), password = String(req.body.password || "");
  if (fullName.length < 2 || fullName.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: "Enter the patient's name, a valid email, and a password with at least 8 characters." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const patient = await client.query("SELECT id FROM patients WHERE id=$1 FOR UPDATE", [patientId]);
    if (!patient.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Patient was not found." }); }
    const linked = await client.query("SELECT id FROM users WHERE patient_id=$1 AND role='patient'", [patientId]);
    if (linked.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ error: "This patient already has a login account." }); }
    const existing = await client.query("SELECT id FROM users WHERE lower(email)=lower($1)", [email]);
    if (existing.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ error: "That email is already used by an account." }); }
    const salt = crypto.randomBytes(16).toString("hex");
    await client.query("UPDATE patients SET full_name=$1,email=$2 WHERE id=$3", [fullName, email, patientId]);
    await client.query("INSERT INTO users(name,email,password_hash,role,patient_id) VALUES($1,$2,$3,'patient',$4)", [fullName, email, salt + ":" + hashPassword(password, salt), patientId]);
    await client.query("COMMIT");
    res.status(201).json({ ok: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error.code === "23505") return res.status(409).json({ error: "That email is already used by an account." });
    next(error);
  } finally { client.release(); }
});
app.patch("/api/profile", auth, async (req, res, next) => {
  const fullName = String(req.body.fullName || "").trim();
  const currentPassword = String(req.body.currentPassword || "");
  const newPassword = String(req.body.newPassword || "");
  let profileImage =
    req.body.profileImage === undefined
      ? req.user.profileImage
      : req.body.profileImage;
  if (fullName.length < 2 || fullName.length > 120)
    return res
      .status(400)
      .json({ error: "Enter a name between 2 and 120 characters." });
  if (newPassword && (newPassword.length < 8 || newPassword.length > 128))
    return res
      .status(400)
      .json({ error: "A new password must contain 8 to 128 characters." });
  if (profileImage === "") profileImage = null;
  if (
    profileImage !== null &&
    (typeof profileImage !== "string" ||
      profileImage.length > 1500000 ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(
        profileImage,
      ))
  )
    return res
      .status(400)
      .json({ error: "Choose a PNG, JPG, or WEBP image smaller than 1 MB." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let passwordHash = null;
    if (newPassword) {
      const record = await client.query(
        "SELECT password_hash FROM users WHERE id=$1",
        [req.user.id],
      );
      const parts = (record.rows[0]?.password_hash || "").split(":");
      const actual = Buffer.from(
        hashPassword(currentPassword, parts[0] || ""),
        "hex",
      );
      const expected = Buffer.from(parts[1] || "", "hex");
      if (
        !currentPassword ||
        actual.length !== expected.length ||
        !expected.length ||
        !crypto.timingSafeEqual(actual, expected)
      ) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "Current password is incorrect." });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      passwordHash = salt + ":" + hashPassword(newPassword, salt);
    }
    const result = await client.query(
      "UPDATE users SET name=$1,password_hash=COALESCE($2,password_hash),profile_image=$3 WHERE id=$4 RETURNING id,name,email,role,patient_id,profile_image",
      [fullName, passwordHash, profileImage, req.user.id],
    );
    if (req.user.role === "patient" && req.user.patientId)
      await client.query("UPDATE patients SET full_name=$1 WHERE id=$2", [
        fullName,
        req.user.patientId,
      ]);
    await client.query("COMMIT");
    const user = result.rows[0];
    Object.assign(req.user, {
      name: user.name,
      email: user.email,
      role: user.role,
      patientId: user.patient_id,
      profileImage: user.profile_image,
    });
    res.json(req.user);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.get("/api/dashboard", auth, async (req, res, next) => {
  try {
    const dateFilter =
      req.user.role === "patient"
        ? "a.appointment_date>=(NOW() AT TIME ZONE 'Asia/Manila')::date AND a.patient_id=$1"
        : "a.appointment_date>=(NOW() AT TIME ZONE 'Asia/Manila')::date";
    const params = req.user.role === "patient" ? [req.user.patientId] : [];
    const queue = await pool.query(
      "SELECT a.id,a.appointment_date,a.appointment_time,a.status,a.reason,a.ai_guidance,p.id AS patient_id,p.patient_no,p.full_name,p.age,ROW_NUMBER() OVER (PARTITION BY a.appointment_date ORDER BY a.appointment_time,a.id)::int AS queue_number FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE " +
        dateFilter +
        " ORDER BY a.appointment_date,a.appointment_time,a.id",
      params,
    );
    const visitHistory = req.user.role === "patient"
      ? await pool.query(
          "SELECT a.id,a.appointment_date,a.appointment_time,a.rescheduled_at,CASE WHEN a.appointment_date < (NOW() AT TIME ZONE 'Asia/Manila')::date AND a.status='Waiting' THEN 'No-show' ELSE a.status END AS status,a.reason,c.id AS consultation_id,c.diagnosis,c.exam_notes,c.prescription,c.followup_date,c.followup_time,c.created_at AS consultation_created_at,ROW_NUMBER() OVER (PARTITION BY a.appointment_date ORDER BY a.appointment_time,a.id)::int AS queue_number FROM appointments a LEFT JOIN consultations c ON c.appointment_id=a.id WHERE a.patient_id=$1 ORDER BY a.appointment_date DESC,a.appointment_time DESC,a.id DESC",
          [req.user.patientId],
        )
      : { rows: [] };
    const monthlyPatients = req.user.role === "patient" ? [] : (await pool.query("SELECT to_char(created_at,'YYYY-MM') AS month,COUNT(*)::int AS total FROM patients WHERE created_at >= date_trunc('month',CURRENT_DATE)-interval '11 months' GROUP BY 1 ORDER BY 1")).rows;
    let liveQueue = null;
    if (req.user.role === "patient") {
      const today = await pool.query(
        "SELECT a.id,a.patient_id,a.status,a.appointment_date,a.appointment_time,ROW_NUMBER() OVER (ORDER BY a.appointment_time,a.id)::int AS queue_number FROM appointments a WHERE a.appointment_date=(NOW() AT TIME ZONE 'Asia/Manila')::date ORDER BY a.appointment_time,a.id",
      );
      const mine = today.rows.find(
        (row) => Number(row.patient_id) === Number(req.user.patientId),
      );
      const serving = today.rows.find((row) => row.status === "In exam");
      liveQueue = {
        appointmentId: mine?.id || null,
        status: mine?.status || null,
        queueNumber: mine ? Number(mine.queue_number) : null,
        current: serving
          ? {
              queueNumber: Number(serving.queue_number),
              appointmentDate: serving.appointment_date,
              appointmentTime: serving.appointment_time,
            }
          : null,
      };
    }
    const counts =
      req.user.role === "patient"
        ? { rows: [] }
        : await pool.query(
            "SELECT (SELECT COUNT(*) FROM patients) AS patients,(SELECT COUNT(*) FROM appointments WHERE appointment_date>=(NOW() AT TIME ZONE 'Asia/Manila')::date AND status=$1) AS waiting,(SELECT COUNT(*) FROM appointments WHERE appointment_date=(NOW() AT TIME ZONE 'Asia/Manila')::date) AS today,(SELECT COUNT(*) FROM inventory WHERE stock<=reorder_level) AS low_stock",
            ["Waiting"],
          );
    const patients =
      req.user.role === "patient"
        ? await pool.query(
            "SELECT id,patient_no,full_name,age,phone,email,concern FROM patients WHERE id=$1",
            [req.user.patientId],
          )
        : await pool.query(
            "SELECT id,patient_no,full_name,age,phone,email,concern FROM patients ORDER BY created_at DESC LIMIT 100",
          );
    const inventory =
      req.user.role === "patient"
        ? { rows: [] }
        : await pool.query(
            "SELECT id,item_name,category,stock,unit,reorder_level FROM inventory ORDER BY item_name",
          );
    const payments =
      req.user.role === "patient"
        ? await pool.query(
            "SELECT amount,method,paid_at FROM payments WHERE patient_id=$1 ORDER BY paid_at DESC LIMIT 8",
            [req.user.patientId],
          )
        : req.user.role === "staff"
          ? await pool.query(
              "SELECT pay.amount,pay.method,pay.paid_at,p.full_name FROM payments pay JOIN patients p ON p.id=pay.patient_id ORDER BY pay.paid_at DESC LIMIT 8",
            )
          : { rows: [] };
    const paymentTotal =
      req.user.role === "staff"
        ? await pool.query(
            "SELECT COALESCE(SUM(amount),0) AS total FROM payments",
          )
        : { rows: [{ total: 0 }] };
    res.json({
      counts: counts.rows[0] || null,
      queue: queue.rows,
      visitHistory: visitHistory.rows,
      liveQueue,
      patients: patients.rows,
      inventory: inventory.rows,
      payments: payments.rows,
      paymentTotal: paymentTotal.rows[0].total,
      monthlyPatients,
    });
  } catch (error) {
    next(error);
  }
});
app.get("/api/analytics/patients", auth, allow("staff", "doctor"), async (req, res, next) => {
  const month=String(req.query.month||""),parts=/^(\d{4})-(\d{2})$/.exec(month);
  if(!parts||Number(parts[2])<1||Number(parts[2])>12)return res.status(400).json({error:"Choose a valid month and year."});
  const start=month+"-01",end=new Date(Date.UTC(Number(parts[1]),Number(parts[2]),1)).toISOString().slice(0,10);
  try{
    const result=await pool.query("SELECT to_char(d.day,'YYYY-MM-DD') AS date,COUNT(p.id)::int AS total FROM generate_series($1::date,($2::date - interval '1 day'),'1 day'::interval) AS d(day) LEFT JOIN patients p ON p.created_at::date=d.day::date GROUP BY d.day ORDER BY d.day",[start,end]);
    res.json(result.rows);
  }catch(error){next(error)}
});
app.get("/api/payments", auth, allow("staff"), async (req, res, next) => {
  const month=String(req.query.month||""),parts=/^(\d{4})-(\d{2})$/.exec(month);
  if(!parts||Number(parts[2])<1||Number(parts[2])>12)return res.status(400).json({error:"Choose a valid month and year."});
  const start=month+"-01",end=new Date(Date.UTC(Number(parts[1]),Number(parts[2]),1)).toISOString().slice(0,10);
  try{
    const result=await pool.query("SELECT pay.amount,pay.method,pay.paid_at,p.full_name FROM payments pay JOIN patients p ON p.id=pay.patient_id WHERE pay.paid_at >= $1::date AND pay.paid_at < $2::date ORDER BY pay.paid_at DESC",[start,end]);
    const total=result.rows.reduce((sum,row)=>sum+Number(row.amount||0),0);
    res.json({payments:result.rows,total});
  }catch(error){next(error)}
});
app.post("/api/patients", auth, allow("staff"), async (req, res, next) => {
  try {
    const {
      fullName,
      age,
      phone = "",
      email = "",
      concern = "",
    } = req.body || {};
    if (!String(fullName || "").trim())
      return res.status(400).json({ error: "Patient name is required." });
    const inserted = await pool.query(
      "INSERT INTO patients(patient_no,full_name,age,phone,email,concern) VALUES('ET-' || LPAD(nextval(pg_get_serial_sequence('patients','id'))::text,4,'0'),$1,$2,$3,$4,$5) RETURNING id,patient_no,full_name,age,phone,email,concern",
      [
        String(fullName).trim(),
        Math.max(0, Math.min(120, Number(age) || 0)),
        String(phone).trim(),
        String(email).trim(),
        String(concern).trim(),
      ],
    );
    res.status(201).json(inserted.rows[0]);
  } catch (error) {
    next(error);
  }
});
app.post("/api/appointments", auth, allow("staff", "patient"), async (req, res, next) => {
  const { patientId, appointmentDate, appointmentTime, reason, aiGuidance } = req.body || {};
  const targetPatient = req.user.role === "patient" ? req.user.patientId : Number(patientId);
  const dateValue = String(appointmentDate || ""), timeValue = String(appointmentTime || ""), reasonValue = String(reason || "General eye check-up").trim();
  const allowedReasons = ["Eye checking", "Eye check-up", "General eye check-up", "Vision consultation", "Follow-up visit", "Eye drops / medication", "Eyeglasses / lenses", "Other"];
  if (!targetPatient || !validIsoDate(dateValue) || dateValue < clinicToday() || !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue) || !allowedReasons.includes(reasonValue))
    return res.status(400).json({ error: "Choose a valid future date, time, and visit reason." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (await lockAppointmentSlot(client, dateValue, timeValue)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "That appointment time is already taken. Please choose another time." });
    }
    const schedule = await client.query("SELECT working_days,start_time,end_time,slot_minutes FROM clinic_schedule WHERE doctor_id IS NULL LIMIT 1");
    if (schedule.rowCount) {
      const s = schedule.rows[0], weekday = new Date(dateValue + "T00:00:00Z").getUTCDay();
      const working = Array.isArray(s.working_days) ? s.working_days.includes(weekday) : true;
      const minutes = Number(timeValue.slice(0, 2)) * 60 + Number(timeValue.slice(3, 5)), start = Number(String(s.start_time).slice(0, 2)) * 60 + Number(String(s.start_time).slice(3, 5));
      if (!working || timeValue < String(s.start_time).slice(0, 5) || timeValue >= String(s.end_time).slice(0, 5) || (minutes - start) % s.slot_minutes !== 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Sarado o wala nang clinic schedule sa petsa/oras na ito." });
      }
    }
    const result = await client.query(
      "INSERT INTO appointments(patient_id,appointment_date,appointment_time,reason,ai_guidance) VALUES($1,$2,$3,$4,$5) RETURNING id,patient_id,appointment_date,appointment_time,reason,status,ai_guidance",
      [targetPatient, dateValue, timeValue, reasonValue, String(aiGuidance || "").trim().slice(0, 1000)],
    );
    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.get(
  "/api/appointments/calendar",
  auth,
  allow("staff", "doctor"),
  async (req, res, next) => {
    const month = String(req.query.month || ""),
      parts = /^(\d{4})-(\d{2})$/.exec(month);
    if (!parts || Number(parts[2]) < 1 || Number(parts[2]) > 12)
      return res.status(400).json({ error: "Choose a valid calendar month." });
    const start = month + "-01",
      end = new Date(Date.UTC(Number(parts[1]), Number(parts[2]), 1))
        .toISOString()
        .slice(0, 10);
    try {
      const result = await pool.query(
        "SELECT to_char(appointment_date,'YYYY-MM-DD') AS date,COUNT(*)::int AS total FROM appointments WHERE appointment_date >= $1::date AND appointment_date < $2::date GROUP BY appointment_date ORDER BY appointment_date",
        [start, end],
      );
      res.json(result.rows);
    } catch (error) {
      next(error);
    }
  },
);
app.get("/api/appointments/availability", async (req,res,next)=>{
  try { const result=await pool.query("SELECT working_days,start_time,end_time,slot_minutes FROM clinic_schedule WHERE doctor_id IS NULL LIMIT 1");const s=result.rows[0]||{working_days:[1,2,3,4,5],start_time:"08:30",end_time:"16:00",slot_minutes:30};res.json({workingDays:s.working_days,startTime:String(s.start_time).slice(0,5),endTime:String(s.end_time).slice(0,5),slotMinutes:s.slot_minutes}); } catch(e){next(e)}
});
app.get("/api/appointments/availability/by-date", async (req,res,next)=>{
  const date=String(req.query.date||"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)return res.status(400).json({error:"Choose a valid appointment date."});
  try{const q=await pool.query("SELECT appointment_time FROM appointments WHERE appointment_date=$1::date AND status<>'Cancelled' ORDER BY appointment_time",[date]);res.json(q.rows);}catch(e){next(e)}
});
app.get("/api/appointments/availability/month", async (req,res,next)=>{
  const month=String(req.query.month||""),parts=/^(\d{4})-(\d{2})$/.exec(month);
  if(!parts||Number(parts[2])<1||Number(parts[2])>12)return res.status(400).json({error:"Choose a valid calendar month."});
  try{
    const q=await pool.query("SELECT working_days,start_time,end_time,slot_minutes FROM clinic_schedule WHERE doctor_id IS NULL LIMIT 1"),s=q.rows[0]||{working_days:[1,2,3,4,5],start_time:"08:30",end_time:"16:00",slot_minutes:30};
    const start=month+"-01",end=new Date(Date.UTC(Number(parts[1]),Number(parts[2]),1)).toISOString().slice(0,10),booked=await pool.query("SELECT to_char(appointment_date,'YYYY-MM-DD') AS date,COUNT(*)::int AS total FROM appointments WHERE appointment_date >= $1::date AND appointment_date < $2::date AND status<>'Cancelled' GROUP BY appointment_date",[start,end]);
    const counts=Object.fromEntries(booked.rows.map(r=>[r.date,Number(r.total)])),open=Number(String(s.end_time).slice(0,2))*60+Number(String(s.end_time).slice(3,5)),begin=Number(String(s.start_time).slice(0,2))*60+Number(String(s.start_time).slice(3,5)),capacity=Math.max(0,Math.ceil((open-begin)/Number(s.slot_minutes))),today=clinicToday(),dates={};
    for(let day=1;day<=new Date(Date.UTC(Number(parts[1]),Number(parts[2]),0)).getUTCDate();day++){const date=month+"-"+String(day).padStart(2,"0"),weekday=new Date(date+"T00:00:00Z").getUTCDay();dates[date]=date<today||!s.working_days.includes(weekday)?"unavailable":(counts[date]||0)>=capacity?"full":"available";}
    res.json({dates});
  }catch(e){next(e)}
});
app.put("/api/appointments/availability", auth, allow("staff"), async (req,res,next)=>{
  try {const days=Array.isArray(req.body.workingDays)?req.body.workingDays.map(Number).filter(d=>Number.isInteger(d)&&d>=0&&d<=6):[],start=String(req.body.startTime||""),end=String(req.body.endTime||""),minutes=Number(req.body.slotMinutes||30);if(!days.length||!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end||!Number.isInteger(minutes)||minutes<10||minutes>120)return res.status(400).json({error:"Pumili ng valid na araw, oras, at pagitan ng appointment."});const q=await pool.query("INSERT INTO clinic_schedule(working_days,start_time,end_time,slot_minutes) SELECT $1,$2,$3,$4 WHERE NOT EXISTS(SELECT 1 FROM clinic_schedule WHERE doctor_id IS NULL) RETURNING id",[days,start,end,minutes]);if(!q.rowCount)await pool.query("UPDATE clinic_schedule SET working_days=$1,start_time=$2,end_time=$3,slot_minutes=$4 WHERE doctor_id IS NULL",[days,start,end,minutes]);res.json({ok:true});}catch(e){next(e)}
});
app.get(
  "/api/appointments/by-date",
  auth,
  allow("staff", "doctor", "patient"),
  async (req, res, next) => {
    const date = String(req.query.date || "");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date + "T00:00:00Z")) ||
      new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
    )
      return res
        .status(400)
        .json({ error: "Choose a valid appointment date." });
    try {
      const result = req.user.role === "patient"
        ? await pool.query("SELECT appointment_time FROM appointments WHERE appointment_date=$1::date AND status<>'Cancelled' ORDER BY appointment_time", [date])
        : await pool.query(
        "SELECT a.id,a.appointment_date,a.appointment_time,CASE WHEN a.appointment_date < (NOW() AT TIME ZONE 'Asia/Manila')::date AND a.status='Waiting' THEN 'No-show' ELSE a.status END AS status,a.reason,p.patient_no,p.full_name,ROW_NUMBER() OVER (ORDER BY a.appointment_time,a.id)::int AS queue_number FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE a.appointment_date=$1::date ORDER BY a.appointment_time,a.id",
            [date],
          );
      res.json(result.rows);
    } catch (error) {
      next(error);
    }
  },
);
app.get(
  "/api/appointments/history",
  auth,
  allow("staff", "doctor"),
  async (req, res, next) => {
    const from = String(req.query.from || ""),
      to = String(req.query.to || ""),
      valid = (value) =>
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
        new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
    if (!valid(from) || !valid(to) || from > to)
      return res.status(400).json({ error: "Choose a valid date range." });
    try {
      const result = await pool.query(
        "SELECT a.id,a.appointment_date,a.appointment_time,CASE WHEN a.appointment_date < (NOW() AT TIME ZONE 'Asia/Manila')::date AND a.status='Waiting' THEN 'No-show' ELSE a.status END AS status,a.reason,p.patient_no,p.full_name,ROW_NUMBER() OVER (PARTITION BY a.appointment_date ORDER BY a.appointment_time,a.id)::int AS queue_number FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE a.appointment_date BETWEEN $1::date AND $2::date AND a.appointment_date < (NOW() AT TIME ZONE 'Asia/Manila')::date ORDER BY a.appointment_date,a.appointment_time,a.id",
        [from, to],
      );
      res.json(result.rows);
    } catch (error) {
      next(error);
    }
  },
);
app.patch(
  "/api/appointments/:id/status",
  auth,
  allow("staff", "doctor"),
  async (req, res, next) => {
    try {
      const { status } = req.body || {};
      if (!["Waiting", "In exam", "Done", "Cancelled"].includes(status))
        return res.status(400).json({ error: "Invalid appointment status." });
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const current = await client.query("SELECT id,status,appointment_date FROM appointments WHERE id=$1 FOR UPDATE", [Number(req.params.id)]);
        if (!current.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Appointment was not found." }); }
        const visit = current.rows[0];
        if (String(visit.appointment_date).slice(0, 10) < clinicToday()) { await client.query("ROLLBACK"); return res.status(409).json({ error: "Past appointments cannot change status." }); }
        if (req.user.role === "doctor" && !(visit.status === "Waiting" && status === "In exam")) { await client.query("ROLLBACK"); return res.status(403).json({ error: "Doctors can start an exam only for a waiting appointment." }); }
        if (status === "In exam" && String(visit.appointment_date).slice(0, 10) !== clinicToday()) { await client.query("ROLLBACK"); return res.status(409).json({ error: "An exam can only start on the appointment date." }); }
        const transitions = { Waiting: ["Waiting", "In exam", "Cancelled"], "In exam": ["In exam", "Waiting", "Cancelled"], Done: ["Done"], Cancelled: ["Cancelled"] };
        if (!transitions[visit.status]?.includes(status)) { await client.query("ROLLBACK"); return res.status(409).json({ error: "This appointment status cannot move to that state." }); }
        if (status === "Done") {
          const note = await client.query("SELECT id FROM consultations WHERE appointment_id=$1", [visit.id]);
          if (!note.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ error: "Record the doctor exam before marking this appointment done." }); }
        }
        const result = await client.query("UPDATE appointments SET status=$1 WHERE id=$2 RETURNING id,status", [status, visit.id]);
        await client.query("COMMIT");
        res.json(result.rows[0]);
      } catch (error) { await client.query("ROLLBACK").catch(() => {}); throw error; }
      finally { client.release(); }
    } catch (error) {
      next(error);
    }
  },
);
app.patch("/api/appointments/:id/reschedule", auth, allow("doctor"), async (req, res, next) => {
  const date = String(req.body.appointmentDate || ""), time = String(req.body.appointmentTime || ""), id = Number(req.params.id);
  if (!validIsoDate(date) || date < clinicToday() || !Number.isInteger(id) || id < 1 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    return res.status(400).json({ error: "Pumili ng valid na future date at oras." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query("SELECT id,status,appointment_date FROM appointments WHERE id=$1 FOR UPDATE", [id]);
    if (!current.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Appointment not found." }); }
    const appointment = current.rows[0];
    if (appointment.status !== "Waiting" || String(appointment.appointment_date).slice(0, 10) < clinicToday()) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Only a current or upcoming waiting appointment can be rescheduled." });
    }
    if (await lockAppointmentSlot(client, date, time, id)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "May naka-book na sa oras na ito. Pumili ng ibang slot." });
    }
    const schedule = await client.query("SELECT working_days,start_time,end_time,slot_minutes FROM clinic_schedule WHERE doctor_id IS NULL LIMIT 1");
    if (schedule.rowCount) {
      const s = schedule.rows[0], weekday = new Date(date + "T00:00:00Z").getUTCDay();
      const minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)), start = Number(String(s.start_time).slice(0, 2)) * 60 + Number(String(s.start_time).slice(3, 5));
      if (!s.working_days.includes(weekday) || time < String(s.start_time).slice(0, 5) || time >= String(s.end_time).slice(0, 5) || (minutes - start) % s.slot_minutes !== 0) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "Sarado o wala nang clinic schedule sa petsa/oras na ito." });
      }
    }
    const result = await client.query("UPDATE appointments SET appointment_date=$1,appointment_time=$2,status='Waiting',rescheduled_at=NOW() WHERE id=$3 RETURNING id,appointment_date,appointment_time,status,rescheduled_at", [date, time, id]);
    await client.query("COMMIT");
    res.json({ ok: true, appointment: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally { client.release(); }
});
app.get(
  "/api/consultations",
  auth,
  allow("doctor", "patient"),
  async (req, res, next) => {
    try {
      const filter = req.user.role === "patient" ? " WHERE p.id=$1" : "";
      const params = req.user.role === "patient" ? [req.user.patientId] : [];
      const result = await pool.query(
        "SELECT c.id,c.appointment_id,c.diagnosis,c.exam_notes,c.prescription,c.followup_date,c.followup_time,c.created_at,a.appointment_date,a.appointment_time,a.reason,a.status,ROW_NUMBER() OVER (PARTITION BY a.appointment_date ORDER BY a.appointment_time,a.id)::int AS queue_number,p.full_name,p.patient_no FROM consultations c JOIN appointments a ON a.id=c.appointment_id JOIN patients p ON p.id=a.patient_id" +
          filter +
          " ORDER BY c.created_at DESC LIMIT 50",
        params,
      );
      res.json(result.rows);
    } catch (error) {
      next(error);
    }
  },
);
app.post(
  "/api/consultations",
  auth,
  allow("doctor"),
  async (req, res, next) => {
    let client;
    try {
      const {
        appointmentId,
        diagnosis,
        examNotes = "",
        prescription = "",
        followupDate = "",
        followupTime = "",
      } = req.body || {};
      if (!appointmentId || !String(diagnosis || "").trim())
        return res
          .status(400)
          .json({ error: "Appointment and diagnosis are required." });
      client = await pool.connect();
      await client.query("BEGIN");
      const appointment = await client.query("SELECT id,status FROM appointments WHERE id=$1 FOR UPDATE", [Number(appointmentId)]);
      if (!appointment.rowCount) { await client.query("ROLLBACK"); client.release(); return res.status(404).json({ error: "Appointment was not found." }); }
      if (!["In exam", "Done"].includes(appointment.rows[0].status)) {
        await client.query("ROLLBACK");
        client.release();
        return res.status(409).json({ error: "Start the exam before saving its doctor record." });
      }
      const saved = await client.query(
        "INSERT INTO consultations(appointment_id,diagnosis,exam_notes,prescription,followup_date,followup_time) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(appointment_id) DO UPDATE SET diagnosis=EXCLUDED.diagnosis,exam_notes=EXCLUDED.exam_notes,prescription=EXCLUDED.prescription,followup_date=EXCLUDED.followup_date,followup_time=EXCLUDED.followup_time,created_at=NOW() RETURNING id,appointment_id,diagnosis,exam_notes,prescription,followup_date,followup_time",
        [
          Number(appointmentId),
          String(diagnosis).trim(),
          String(examNotes).trim(),
          String(prescription).trim(),
          followupDate || null,
          followupTime || null,
        ],
      );
      await client.query("UPDATE appointments SET status='Done' WHERE id=$1", [Number(appointmentId)]);
      await client.query("COMMIT");
      client.release();
      res.status(201).json(saved.rows[0]);
    } catch (error) {
      if (client) { await client.query("ROLLBACK").catch(() => {}); client.release(); }
      next(error);
    }
  },
);
app.post("/api/payments", auth, allow("staff"), async (req, res, next) => {
  try {
    const { patientId, amount, method = "Cash" } = req.body || {};
    const value = Number(amount);
    if (!patientId || !Number.isFinite(value) || value <= 0)
      return res
        .status(400)
        .json({ error: "Choose a patient and enter a valid amount." });
    const result = await pool.query(
      "INSERT INTO payments(patient_id,amount,method) VALUES($1,$2,$3) RETURNING id,patient_id,amount,method,paid_at",
      [Number(patientId), value, String(method)],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});
app.post("/api/inventory", auth, allow("staff"), async (req, res, next) => {
  try {
    const itemName = String(req.body.itemName || "").trim();
    const category = String(req.body.category || "").trim();
    const unit = String(req.body.unit || "pcs").trim();
    const stock = Number(req.body.stock);
    const reorderLevel = Number(req.body.reorderLevel);
    if (
      !itemName || itemName.length > 120 ||
      !category || category.length > 80 ||
      !unit || unit.length > 30 ||
      !Number.isInteger(stock) || stock < 0 ||
      !Number.isInteger(reorderLevel) || reorderLevel < 0
    )
      return res.status(400).json({ error: "Enter a valid item, category, unit, and whole-number stock levels." });
    const result = await pool.query(
      "INSERT INTO inventory(item_name,category,stock,unit,reorder_level) VALUES($1,$2,$3,$4,$5) RETURNING id,item_name,category,stock,unit,reorder_level",
      [itemName, category, stock, unit, reorderLevel],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});
app.patch(
  "/api/inventory/:id",
  auth,
  allow("staff"),
  async (req, res, next) => {
    try {
      const stock = Number(req.body.stock);
      if (!Number.isInteger(stock) || stock < 0)
        return res
          .status(400)
          .json({ error: "Stock must be a whole number of zero or more." });
      const result = await pool.query(
        "UPDATE inventory SET stock=$1 WHERE id=$2 RETURNING id,item_name,stock,unit,reorder_level",
        [stock, Number(req.params.id)],
      );
      if (!result.rowCount)
        return res.status(404).json({ error: "Item was not found." });
      res.json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  },
);
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});
app.use((req, res) =>
  res.sendFile(path.join(__dirname, "..", "public", "index.html")),
);
async function start() {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await pool.query("SELECT 1");
      await pool.query(
        fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"),
      );
      await pool.query(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image TEXT",
      );
      await pool.query(
        "ALTER TABLE appointments ADD COLUMN IF NOT EXISTS ai_guidance TEXT NOT NULL DEFAULT ''",
      );
      await pool.query("ALTER TABLE appointments ADD COLUMN IF NOT EXISTS rescheduled_at TIMESTAMPTZ");
      await pool.query("ALTER TABLE consultations ADD COLUMN IF NOT EXISTS followup_time TIME");
      await pool.query("CREATE TABLE IF NOT EXISTS clinic_schedule (id SERIAL PRIMARY KEY,doctor_id INTEGER REFERENCES users(id) ON DELETE CASCADE,working_days INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],start_time TIME NOT NULL DEFAULT '08:30',end_time TIME NOT NULL DEFAULT '16:00',slot_minutes INTEGER NOT NULL DEFAULT 30 CHECK(slot_minutes BETWEEN 10 AND 120))");
      await pool.query("INSERT INTO clinic_schedule DEFAULT VALUES ON CONFLICT DO NOTHING");
      await pool.query("ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_appointment_date_appointment_time_key");
      await ensureDemoUsers();
      app.listen(PORT, "0.0.0.0", () =>
        console.log("EyeTrack ready on port " + PORT),
      );
      return;
    } catch (error) {
      if (attempt === 29) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}
start().catch((error) => {
  console.error("Could not connect to the database.", error);
  process.exit(1);
});
