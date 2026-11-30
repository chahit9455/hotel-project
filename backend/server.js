import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import mysql from "mysql2/promise";

const requiredEnvironment = ["DB_HOST", "DB_USER", "DB_NAME"];
const missingEnvironment = requiredEnvironment.filter((key) => !process.env[key]);
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "hotel_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true,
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
      error: `Backend setup is incomplete. Configure ${missingEnvironment.join(", ")} in the service environment. Start MySQL and create the database with backend/schema.sql.`,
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
    const [rows] = await pool.execute(
      `SELECT r.id, r.guest_name, r.room_number, r.check_in, r.check_out, r.reservation_date,
              DATEDIFF(r.check_out, r.check_in) * rm.price_night AS total_bill
       FROM reservation r JOIN room rm ON rm.room_number = r.room_number
       WHERE r.contact_number = ?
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
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rooms] = await connection.execute(
      "SELECT room_number, price_night FROM room WHERE room_number = ? FOR UPDATE",
      [roomNumber],
    );
    if (!rooms.length) {
      await connection.rollback();
      return res.status(400).json({ error: "Choose a valid room." });
    }

    const [overlaps] = await connection.execute(
      "SELECT id FROM reservation WHERE room_number = ? AND check_in < ? AND check_out > ? LIMIT 1",
      [roomNumber, checkOut, checkIn],
    );
    if (overlaps.length) {
      await connection.rollback();
      return res.status(409).json({ error: `Room ${roomNumber} is already booked for those dates.` });
    }

    const [result] = await connection.execute(
      "INSERT INTO reservation (guest_name, room_number, contact_number, check_in, check_out) VALUES (?, ?, ?, ?, ?)",
      [guestName.trim(), roomNumber, contact, checkIn, checkOut],
    );
    await connection.commit();
    const nights = (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000;
    return res.status(201).json({
      reservation: {
        id: result.insertId,
        guest_name: guestName.trim(),
        room_number: roomNumber,
        contact_number: contact,
        check_in: checkIn,
        check_out: checkOut,
        reservation_date: new Date().toISOString(),
      },
      total: nights * Number(rooms[0].price_night),
    });
  } catch (error) {
    if (connection) await connection.rollback();
    return next(error);
  } finally {
    connection?.release();
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API endpoint not found." }));
app.use((error, _req, res, _next) => {
  console.error("API request failed:", error.message);
  if (["ECONNREFUSED", "ENOTFOUND", "ER_ACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR"].includes(error.code)) {
    return res.status(503).json({
      error: "Cannot connect to MySQL. Check that MySQL is running and that DB_HOST, DB_USER, DB_PASSWORD, and DB_NAME in .env are correct.",
    });
  }
  return res.status(500).json({ error: "The server could not complete the request. Check the API/database configuration." });
});

app.listen(port, () => {
  console.log(`Veloura Stay API listening on port ${port}`);
  if (missingEnvironment.length) {
    console.warn(`API is running in setup mode. Configure .env values: ${missingEnvironment.join(", ")}`);
  }
});
