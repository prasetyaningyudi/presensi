import db from "./db";
import {
  tglStr,
  tambahHari,
  toMenit,
  type Segmen,
  type ShiftHeader,
} from "./shift-core";

export * from "./shift-core";

const DEFAULT_TOLERANSI_MENIT = 15;

export function getToleransi(): number {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = 'shift_tolerance_menit'")
    .get() as { value: string } | undefined;
  if (!row || row.value === "") return DEFAULT_TOLERANSI_MENIT;
  const n = Number(row.value);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_TOLERANSI_MENIT;
}

export function setToleransi(menit: number) {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('shift_tolerance_menit', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(String(menit));
}

function withSegmen(row: {
  id: number;
  nama: string;
  aktif: number;
}): ShiftHeader {
  const segmen = db
    .prepare(
      "SELECT id, shift_id, nama, jam_mulai, jam_selesai FROM shift_segmen WHERE shift_id = ? ORDER BY jam_mulai"
    )
    .all(row.id) as Segmen[];
  return { ...row, segmen };
}

export function getSemuaShift(): ShiftHeader[] {
  const rows = db
    .prepare("SELECT id, nama, aktif FROM shift ORDER BY id")
    .all() as { id: number; nama: string; aktif: number }[];
  return rows.map(withSegmen);
}

export function getShiftAktif(): ShiftHeader | null {
  const row = db
    .prepare("SELECT id, nama, aktif FROM shift WHERE aktif = 1 LIMIT 1")
    .get() as { id: number; nama: string; aktif: number } | undefined;
  return row ? withSegmen(row) : null;
}

export function cekJadwal(
  segmenId: number,
  tanggal: string,
  satpamId: number
): boolean {
  const row = db
    .prepare(
      "SELECT 1 FROM shift_jadwal WHERE segmen_id = ? AND tanggal = ? AND satpam_id = ?"
    )
    .get(segmenId, tanggal, satpamId);
  return !!row;
}

export type JodohSegmen = {
  segmen: Segmen;
  tanggalShift: string;
  /** true bila jam berada persis di dalam rentang segmen (tanpa toleransi). */
  exact: boolean;
};

/**
 * Cari segmen shift aktif yang cocok untuk satpam pada waktu `now`, memakai
 * toleransi menit. Window tiap segmen diperluas `tol` menit ke awal & akhir,
 * dengan anchor tanggal mulai segmen (k ∈ {-1, 0, +1} hari).
 *
 * Kandidat "exact" (di dalam rentang segmen) diprioritaskan atas kandidat
 * toleransi; anchor hari ini diprioritaskan atas hari lain.
 */
export function jodohkanSegmen(
  shift: ShiftHeader,
  satpamId: number,
  now: Date,
  tol: number
): JodohSegmen | null {
  const jam = now.getHours() * 60 + now.getMinutes();
  let fallback: JodohSegmen | null = null;

  for (const s of shift.segmen) {
    const mulai = toMenit(s.jam_mulai);
    let selesai = toMenit(s.jam_selesai);
    if (selesai <= mulai) selesai += 1440;

    for (const k of [0, -1, 1]) {
      const tgl = tglStr(tambahHari(now, k));
      const wAwal = mulai - tol + 1440 * k;
      const wAkhir = selesai + tol + 1440 * k;
      if (jam >= wAwal && jam < wAkhir) {
        if (!cekJadwal(s.id, tgl, satpamId)) continue;
        const exact = jam >= mulai + 1440 * k && jam < selesai + 1440 * k;
        if (exact) return { segmen: s, tanggalShift: tgl, exact: true };
        if (!fallback) fallback = { segmen: s, tanggalShift: tgl, exact: false };
      }
    }
  }
  return fallback;
}

/** Segmen berjadwal satpam ±1 hari dari hari ini (untuk pesan error). */
export function jadwalDekat(
  shiftId: number,
  satpamId: number
): { nama: string | null; jam_mulai: string; jam_selesai: string }[] {
  const now = new Date();
  const dates = [-1, 0, 1].map((k) => tglStr(tambahHari(now, k)));
  const placeholders = dates.map(() => "?").join(",");
  return db
    .prepare(
      `SELECT DISTINCT s.nama, s.jam_mulai, s.jam_selesai
       FROM shift_jadwal j
       JOIN shift_segmen s ON s.id = j.segmen_id
       WHERE s.shift_id = ? AND j.satpam_id = ? AND j.tanggal IN (${placeholders})
       ORDER BY s.jam_mulai`
    )
    .all(shiftId, satpamId, ...dates) as {
    nama: string | null;
    jam_mulai: string;
    jam_selesai: string;
  }[];
}

/** Apakah satpam punya jadwal shift ini ±1 hari dari hari ini (untuk pesan error). */
export function punyaJadwalDekat(shiftId: number, satpamId: number): boolean {
  return jadwalDekat(shiftId, satpamId).length > 0;
}

/** Baris jadwal satu bulan (YYYY-MM) beserta nama satpam, terurut tanggal & nama. */
export function getJadwalBulan(bulan: string): {
  segmen_id: number;
  tanggal: string;
  satpam_id: number;
  nama: string;
}[] {
  return db
    .prepare(
      `SELECT j.segmen_id, j.tanggal, j.satpam_id, s.nama
       FROM shift_jadwal j
       JOIN satpam s ON s.id = j.satpam_id
       WHERE j.tanggal LIKE ? || '-%'
       ORDER BY j.tanggal, s.nama COLLATE NOCASE`
    )
    .all(bulan) as {
    segmen_id: number;
    tanggal: string;
    satpam_id: number;
    nama: string;
  }[];
}
