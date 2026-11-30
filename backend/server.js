import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { Pool } from "pg";

const requiredEnvironment = ["DATABASE_URL"];
const missingEnvironment = requiredEnvironment.filter((key) => !process.env[key]);
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const pool = new Pool({
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  max: 10,
});

const app = express();
const port = Number(process.env.PORT || 3001);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : false }));
app.use(express.json({ limit: "10kb" }));

const historyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many history searches. Try again in 15 minutes." },
});

const requireConfiguration = (_req, res, next) => {
  if (missingEnvironment.length) {
    return res.status(503).json({
      error: `Backend setup is incomplete. Configure ${missingEnvironment.join(", ")} in the service environment and run backend/schema.sql against your PostgreSQL database.`,
    });
  }
  next();
};

const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.use("/api", requireConfiguration);

app.get("/api/reservations/history", historyLimiter, async (req, res, next) => {
  const contact = typeof req.query.contact_number === "string" ? req.query.contact_number : "";
  if (!/^[6-9]\d{9}$/.test(contact)) {
    return res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
  }

  try {
    const { rows } = await pool.query(
      `SELECT r.id, r.guest_name, r.room_number, r.check_in, r.check_out, r.reservation_date,
              (r.check_out - r.check_in) * rm.price_night AS total_bill
       FROM reservation r JOIN room rm ON rm.room_number = r.room_number
       WHERE r.contact_number = $1
       ORDER BY r.reservation_date DESC, r.id DESC`,
      [contact],
    );
    res.set("Cache-Control", "no-store");
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

app.post("/api/reservations", async (req, res, next) => {
  const { guest_name: guestName, contact_number: contact, room_number: rawRoom, check_in: checkIn, check_out: checkOut } = req.body || {};
  const roomNumber = Number(rawRoom);

  if (typeof guestName !== "string" || !/^[A-Za-z][A-Za-z .'-]{1,254}$/.test(guestName.trim())) {
    return res.status(400).json({ error: "Enter a valid guest name." });
  }
  if (typeof contact !== "string" || !/^[6-9]\d{9}$/.test(contact)) {
    return res.status(400).json({ error: "Enter a valid 10-digit mobile number." });
  }
  if (!Number.isInteger(roomNumber) || !validDate(checkIn) || !validDate(checkOut)
    || checkIn < new Date().toISOString().slice(0, 10) || checkOut <= checkIn) {
    return res.status(400).json({ error: "Choose valid check-in and check-out dates." });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.connect();
    await connection.query("BEGIN");
    transactionStarted = true;
    const { rows: rooms } = await connection.query(
      "SELECT room_number, price_night FROM room WHERE room_number = $1 FOR UPDATE",
      [roomNumber],
    );
    if (!rooms.length) {
      await connection.query("ROLLBACK");
      transactionStarted = false;
      return res.status(400).json({ error: "Choose a valid room." });
    }

    const { rows: overlaps } = await connection.query(
      "SELECT id FROM reservation WHERE room_number = $1 AND check_in < $2 AND check_out > $3 LIMIT 1",
      [roomNumber, checkOut, checkIn],
    );
    if (overlaps.length) {
      await connection.query("ROLLBACK");
      transactionStarted = false;
      return res.status(409).json({ error: `Room ${roomNumber} is already booked for those dates.` });
    }

    const { rows: [reservation] } = await connection.query(
      "INSERT INTO reservation (guest_name, room_number, contact_number, check_in, check_out) VALUES ($1, $2, $3, $4, $5) RETURNING id, reservation_date",
      [guestName.trim(), roomNumber, contact, checkIn, checkOut],
    );
    await connection.query("COMMIT");
    transactionStarted = false;
    const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
    return res.status(201).json({
      reservation: {
        id: reservation.id,
        guest_name: guestName.trim(),
        room_number: roomNumber,
        contact_number: contact,
        check_in: checkIn,
        check_out: checkOut,
        reservation_date: reservation.reservation_date,
      },
      total: nights * Number(rooms[0].price_night),
    });
  } catch (error) {
    if (transactionStarted) await connection.query("ROLLBACK");
    return next(error);
  } finally {
    connection?.release();
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API endpoint not found." }));
app.use((error, _req, res, _next) => {
  console.error("API request failed:", error.message);
  if (["ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ETIMEDOUT", "28P01", "3D000", "08001", "08006"].includes(error.code)) {
    return res.status(503).json({
      error: "Cannot connect to PostgreSQL. Check that DATABASE_URL is correct and that your PostgreSQL provider allows connections from Render.",
    });
  }
  return res.status(500).json({ error: "The server could not complete the request. Check the API/database configuration." });
});

app.listen(port, () => {
  console.log(`Veloura Stay API listening on port ${port}`);
  if (missingEnvironment.length) {
    console.warn(`API is running in setup mode. Configure environment variables: ${missingEnvironment.join(", ")}`);
  }
});
