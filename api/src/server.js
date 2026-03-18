const fs = require("fs");
const path = require("path");
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const bcrypt = require("bcryptjs");
const sqlite3 = require("sqlite3").verbose();
const { open } = require("sqlite");

const PORT = Number(process.env.PORT || 3000);
const DB_PATH =
  process.env.DB_PATH || path.join(__dirname, "..", "data", "app.db");
const SESSION_SECRET = process.env.SESSION_SECRET || "change-me";
const SESSION_COOKIE_SECURE = process.env.SESSION_COOKIE_SECURE === "true";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@example.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "BitteAendern123!";
const VALID_STATUSES = ["neu", "bestaetigt", "erledigt", "storniert"];

const DEFAULT_SERVICES = [
  {
    title: "Pruefung von Leitern und Tritten",
    category: "Arbeitsmittel",
    legalBasis: "BetrSichV, TRBS 1201, DGUV Information 208-016"
  },
  {
    title: "Pruefung von Regalanlagen",
    category: "Arbeitsmittel",
    legalBasis: "BetrSichV, DIN EN 15635, DGUV Regel 108-007"
  },
  {
    title: "Sicht- und Funktionspruefung von Flurfoerderzeugen",
    category: "Foerdertechnik",
    legalBasis: "BetrSichV, DGUV Vorschrift 68, Herstellerangaben"
  },
  {
    title: "Pruefung von Lastaufnahmemitteln und Anschlagmitteln",
    category: "Hebetechnik",
    legalBasis: "BetrSichV, DGUV Regel 109-017, TRBS 1201"
  },
  {
    title: "Wiederkehrende Pruefungen sonstiger Arbeitsmittel",
    category: "Arbeitsmittel",
    legalBasis:
      "Nur im Rahmen nachweisbarer Befaehigung/Sachkunde und Herstellerangaben"
  }
];

const app = express();
app.set("trust proxy", 1);

app.use(express.json({ limit: "1mb" }));
app.use(
  session({
    store: new SQLiteStore({
      db: "sessions.db",
      dir: path.dirname(DB_PATH)
    }),
    name: "pruefservice.sid",
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: SESSION_COOKIE_SECURE,
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

let db;

function ensureDbDirectory(filePath) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
}

async function initializeDatabase() {
  ensureDbDirectory(DB_PATH);
  db = await open({ filename: DB_PATH, driver: sqlite3.Database });
  await db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      legal_basis TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      service_id INTEGER NOT NULL,
      preferred_date TEXT NOT NULL,
      message TEXT,
      status TEXT NOT NULL DEFAULT 'neu',
      assigned_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(service_id) REFERENCES services(id)
    );
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  for (const service of DEFAULT_SERVICES) {
    await db.run(
      `INSERT OR IGNORE INTO services (title, category, legal_basis, active)
       VALUES (?, ?, ?, 1)`,
      service.title,
      service.category,
      service.legalBasis
    );
  }

  const existingAdmin = await db.get(
    "SELECT id FROM admin_users WHERE email = ?",
    ADMIN_EMAIL
  );
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await db.run(
      "INSERT INTO admin_users (email, password_hash, role) VALUES (?, ?, 'admin')",
      ADMIN_EMAIL,
      passwordHash
    );
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Nicht authentifiziert." });
  }
  return next();
}

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/api/services", async (req, res, next) => {
  try {
    const rows = await db.all(
      `SELECT id, title, category, legal_basis AS legalBasis
       FROM services
       WHERE active = 1
       ORDER BY category ASC, title ASC`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

app.post("/api/appointments/request", async (req, res, next) => {
  try {
    const {
      company,
      contactName,
      email,
      phone,
      serviceId,
      preferredDate,
      message
    } = req.body || {};

    if (!company || !contactName || !email || !serviceId || !preferredDate) {
      return res.status(400).json({ error: "Pflichtfelder fehlen." });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "E-Mail ist ungueltig." });
    }

    const service = await db.get(
      "SELECT id FROM services WHERE id = ? AND active = 1",
      Number(serviceId)
    );
    if (!service) {
      return res.status(400).json({ error: "Leistung ist ungueltig." });
    }

    const result = await db.run(
      `INSERT INTO appointments
       (company, contact_name, email, phone, service_id, preferred_date, message, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'neu')`,
      String(company).trim(),
      String(contactName).trim(),
      String(email).trim().toLowerCase(),
      phone ? String(phone).trim() : null,
      Number(serviceId),
      String(preferredDate).trim(),
      message ? String(message).trim() : null
    );

    return res.status(201).json({
      id: result.lastID,
      message: "Terminanfrage wurde gespeichert."
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: "E-Mail und Passwort sind Pflicht." });
    }

    const user = await db.get(
      "SELECT id, email, password_hash, role FROM admin_users WHERE email = ?",
      String(email).trim().toLowerCase()
    );
    if (!user) {
      return res.status(401).json({ error: "Login fehlgeschlagen." });
    }

    const matches = await bcrypt.compare(String(password), user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: "Login fehlgeschlagen." });
    }

    req.session.userId = user.id;
    req.session.userRole = user.role;
    req.session.userEmail = user.email;

    return res.json({
      message: "Login erfolgreich.",
      user: { id: user.id, email: user.email, role: user.role }
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.session.userId,
      email: req.session.userEmail,
      role: req.session.userRole
    }
  });
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({ error: "Logout fehlgeschlagen." });
    }
    res.clearCookie("pruefservice.sid");
    return res.json({ message: "Logout erfolgreich." });
  });
});

app.get("/api/admin/appointments", requireAuth, async (req, res, next) => {
  try {
    const { status, dateFrom, dateTo } = req.query;
    const whereParts = [];
    const params = [];

    if (status && VALID_STATUSES.includes(String(status))) {
      whereParts.push("a.status = ?");
      params.push(String(status));
    }
    if (dateFrom) {
      whereParts.push("date(a.preferred_date) >= date(?)");
      params.push(String(dateFrom));
    }
    if (dateTo) {
      whereParts.push("date(a.preferred_date) <= date(?)");
      params.push(String(dateTo));
    }

    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";
    const query = `
      SELECT
        a.id,
        a.company,
        a.contact_name AS contactName,
        a.email,
        a.phone,
        a.preferred_date AS preferredDate,
        a.message,
        a.status,
        a.assigned_date AS assignedDate,
        a.notes,
        a.created_at AS createdAt,
        s.id AS serviceId,
        s.title AS serviceTitle,
        s.category AS serviceCategory
      FROM appointments a
      INNER JOIN services s ON s.id = a.service_id
      ${whereClause}
      ORDER BY
        CASE a.status
          WHEN 'neu' THEN 1
          WHEN 'bestaetigt' THEN 2
          WHEN 'erledigt' THEN 3
          WHEN 'storniert' THEN 4
          ELSE 5
        END,
        a.preferred_date ASC,
        a.created_at DESC
    `;
    const rows = await db.all(query, ...params);
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/admin/appointments/:id", requireAuth, async (req, res, next) => {
  try {
    const appointmentId = Number(req.params.id);
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      return res.status(400).json({ error: "Ungueltige Termin-ID." });
    }

    const { status, assignedDate, notes } = req.body || {};
    if (!status || !VALID_STATUSES.includes(String(status))) {
      return res.status(400).json({ error: "Ungueltiger Status." });
    }

    const existing = await db.get(
      "SELECT id FROM appointments WHERE id = ?",
      appointmentId
    );
    if (!existing) {
      return res.status(404).json({ error: "Termin nicht gefunden." });
    }

    await db.run(
      `UPDATE appointments
       SET status = ?, assigned_date = ?, notes = ?
       WHERE id = ?`,
      String(status),
      assignedDate ? String(assignedDate).trim() : null,
      notes ? String(notes).trim() : null,
      appointmentId
    );

    return res.json({ message: "Termin aktualisiert." });
  } catch (error) {
    return next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: "Interner Serverfehler." });
});

async function start() {
  await initializeDatabase();
  app.listen(PORT, () => {
    console.log(`API laeuft auf Port ${PORT}`);
  });
}

start().catch((error) => {
  console.error("API konnte nicht gestartet werden:", error);
  process.exit(1);
});
