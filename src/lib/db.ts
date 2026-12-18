import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import bcrypt from "bcryptjs";

const dataDir = path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "presensi.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nama TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS satpam (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  no_hp TEXT,
  kode_unik TEXT NOT NULL UNIQUE,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  satpam_id INTEGER NOT NULL REFERENCES satpam(id) ON DELETE CASCADE,
  tanggal TEXT NOT NULL,
  jam_masuk TEXT,
  foto_masuk TEXT,
  lat_masuk REAL,
  lng_masuk REAL,
  catatan_masuk TEXT,
  jam_pulang TEXT,
  foto_pulang TEXT,
  lat_pulang REAL,
  lng_pulang REAL,
  catatan_pulang TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE(satpam_id, tanggal)
);

CREATE TABLE IF NOT EXISTS shift (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS shift_segmen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shift_id INTEGER NOT NULL REFERENCES shift(id) ON DELETE CASCADE,
  nama TEXT,
  jam_mulai TEXT NOT NULL,
  jam_selesai TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shift_jadwal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  segmen_id INTEGER NOT NULL REFERENCES shift_segmen(id) ON DELETE CASCADE,
  tanggal TEXT NOT NULL,
  satpam_id INTEGER NOT NULL REFERENCES satpam(id) ON DELETE CASCADE,
  UNIQUE(segmen_id, tanggal, satpam_id)
);
`);

// Migrasi: kolom nama pada shift_segmen (DB lama tidak kena CREATE IF NOT EXISTS).
const kolomSegmen = db
  .prepare("PRAGMA table_info(shift_segmen)")
  .all() as { name: string }[];
if (!kolomSegmen.some((c) => c.name === "nama")) {
  db.exec("ALTER TABLE shift_segmen ADD COLUMN nama TEXT");
}

// Migrasi: kolom deleted_at pada attendance (soft delete absensi).
const kolomAbsen = db
  .prepare("PRAGMA table_info(attendance)")
  .all() as { name: string }[];
if (!kolomAbsen.some((c) => c.name === "deleted_at")) {
  db.exec("ALTER TABLE attendance ADD COLUMN deleted_at TEXT");
}

const adminCount = db
  .prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'")
  .get() as { n: number };
if (adminCount.n === 0) {
  db.prepare(
    "INSERT OR IGNORE INTO users (username, password_hash, nama, role) VALUES (?, ?, ?, 'admin')"
  ).run("admin", bcrypt.hashSync("admin123", 10), "Administrator");
}

export default db;

export function todayStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function nowTimeStr(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
