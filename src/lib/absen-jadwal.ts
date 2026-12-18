import db from "./db";
import { getShiftAktif, getToleransi, jadwalDekat } from "./shift";
import {
  labelSegmen,
  pad2,
  tglStr,
  tambahHari,
  toMenit,
  type Segmen,
} from "./shift-core";

export type Kandidat = {
  segmen: Segmen;
  shiftNama: string;
  /** Tanggal mulai shift (segmen lintas tengah malam ikut tanggal mulai). */
  tanggal: string;
  startMs: number;
  endMs: number;
};

export type ModeAbsen =
  | "normal"
  | "terlambat"
  | "belum"
  | "ditutup"
  | "tidak_jadwal"
  | "tanpa_shift";

export type Evaluasi = {
  ok: boolean;
  mode: ModeAbsen;
  /** Pesan notif bila ditolak (null bila lolos). */
  pesan: string | null;
  /** Jam pembuka window absen (HH:MM), untuk pesan "belum bisa". */
  jamBuka: string | null;
  /** Menit keterlambatan bila mode "terlambat". */
  terlambatMenit: number | null;
};

export type InfoAbsen = {
  tanpaShift: boolean;
  adaJadwal: boolean;
  /** Tanggal record absen (tanggal shift yang relevan, atau hari ini). */
  tanggal: string;
  jadwal: {
    shift: string;
    segmen: string | null;
    jam_mulai: string;
    jam_selesai: string;
    tanggal: string;
  } | null;
  bisaMasuk: boolean;
  alasanMasuk: string | null;
  modeMasuk: ModeAbsen | null;
  terlambatMenit: number | null;
  bisaPulang: boolean;
  alasanPulang: string | null;
  modePulang: ModeAbsen | null;
};

function fmtJam(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function labelJadwal(k: Kandidat): string {
  return `${k.shiftNama}, ${labelSegmen(k.segmen)}`;
}

/** "…(besok)" bila jam jatuh di hari lain dari hari ini. */
function penandaHari(ms: number, now: Date): string {
  return tglStr(new Date(ms)) === tglStr(now) ? "" : " (besok)";
}

export function pesanTanpaShift(): string {
  return "Belum ada shift aktif. Presensi hanya bisa dilakukan sesuai jadwal shift — hubungi admin.";
}

export function pesanTidakJadwal(shiftId: number, satpamId: number): string {
  const dekat = jadwalDekat(shiftId, satpamId);
  let daftar = "";
  if (dekat.length > 0) {
    const list = dekat
      .map((d) =>
        d.nama
          ? `${d.nama} (${d.jam_mulai}–${d.jam_selesai})`
          : `${d.jam_mulai}–${d.jam_selesai}`
      )
      .join(", ");
    daftar = ` Jadwal terdekat Anda: ${list}.`;
  }
  return `Anda tidak memiliki jadwal shift hari ini.${daftar} Hubungi admin.`;
}

/**
 * Absolut (ms) jam mulai & selesai sebuah jadwal. Segmen lintas tengah malam
 * (jam_selesai <= jam_mulai, mis. 23:00–07:00) berakhir pada hari berikutnya;
 * "24:00" dihitung sebagai tengah malam hari yang sama.
 */
export function hitungRentang(
  tanggal: string,
  jamMulai: string,
  jamSelesai: string
): { startMs: number; endMs: number } {
  const [th, tm, td] = tanggal.split("-").map(Number);
  const start = new Date(th, tm - 1, td);
  const mulai = toMenit(jamMulai);
  start.setHours(0, 0, 0, 0);
  start.setMinutes(mulai);
  let durasi = toMenit(jamSelesai) - mulai;
  if (durasi <= 0) durasi += 1440;
  const startMs = start.getTime();
  return { startMs, endMs: startMs + durasi * 60000 };
}

/** Baris jadwal satpam ±1 hari pada shift aktif, beserta rentang absolutnya. */
export function kandidatJadwal(
  satpamId: number,
  now: Date,
  shiftId: number
): Kandidat[] {
  const dates = [-1, 0, 1].map((k) => tglStr(tambahHari(now, k)));
  const rows = db
    .prepare(
      `SELECT s.id, s.shift_id, s.nama, s.jam_mulai, s.jam_selesai, sh.nama AS shift_nama, j.tanggal
       FROM shift_jadwal j
       JOIN shift_segmen s ON s.id = j.segmen_id
       JOIN shift sh ON sh.id = s.shift_id
       WHERE j.satpam_id = ? AND s.shift_id = ? AND j.tanggal IN (?,?,?)
       ORDER BY j.tanggal, s.jam_mulai`
    )
    .all(satpamId, shiftId, ...dates) as {
    id: number;
    shift_id: number;
    nama: string | null;
    jam_mulai: string;
    jam_selesai: string;
    shift_nama: string;
    tanggal: string;
  }[];

  return rows.map((r) => {
    const segmen: Segmen = {
      id: r.id,
      shift_id: r.shift_id,
      nama: r.nama,
      jam_mulai: r.jam_mulai,
      jam_selesai: r.jam_selesai,
    };
    return {
      segmen,
      shiftNama: r.shift_nama,
      tanggal: r.tanggal,
      ...hitungRentang(r.tanggal, r.jam_mulai, r.jam_selesai),
    };
  });
}

/**
 * Pilih jadwal yang relevan dengan waktu sekarang di antara jadwal yang
 * memotong hari ini: yang memuat sekarang → yang akan datang → yang terakhir
 * lewat. Bila tidak ada yang memotong hari ini → null (tidak ada jadwal).
 */
export function pilihRelevan(kandidat: Kandidat[], now: Date): Kandidat | null {
  const nowMs = now.getTime();
  const hari0 = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const besok0 = hari0 + 86400000;
  const hariIni = kandidat.filter(
    (k) => k.startMs < besok0 && k.endMs > hari0
  );
  if (hariIni.length === 0) return null;

  const mencakup = hariIni.find((k) => nowMs >= k.startMs && nowMs < k.endMs);
  if (mencakup) return mencakup;

  const akanDatang = hariIni
    .filter((k) => k.startMs > nowMs)
    .sort((a, b) => a.startMs - b.startMs);
  if (akanDatang.length > 0) return akanDatang[0];

  const lewat = hariIni
    .filter((k) => k.endMs <= nowMs)
    .sort((a, b) => b.endMs - a.endMs);
  return lewat[0] ?? null;
}

/** Window absen masuk: jam mulai shift ± toleransi; setelah itu terlambat
 *  selama shift masih berjalan, lalu ditutup. */
export function evaluasiMasuk(k: Kandidat, now: Date, tol: number): Evaluasi {
  const nowMs = now.getTime();
  const buka = k.startMs - tol * 60000;
  const tutup = k.startMs + tol * 60000;
  const jamBuka = fmtJam(k.startMs);

  if (nowMs < buka) {
    return {
      ok: false,
      mode: "belum",
      jamBuka,
      terlambatMenit: null,
      pesan: `Belum bisa absen masuk. Jadwal Anda: ${labelJadwal(
        k
      )} — absen masuk dibuka pukul ${jamBuka}${penandaHari(
        k.startMs,
        now
      )} (±${tol} menit).`,
    };
  }
  if (nowMs <= tutup) {
    return { ok: true, mode: "normal", pesan: null, jamBuka, terlambatMenit: null };
  }
  if (nowMs < k.endMs) {
    return {
      ok: true,
      mode: "terlambat",
      pesan: null,
      jamBuka,
      terlambatMenit: Math.floor((nowMs - k.startMs) / 60000),
    };
  }
  return {
    ok: false,
    mode: "ditutup",
    pesan: `Jam shift Anda sudah berakhir (${fmtJam(
      k.endMs
    )}). Absen masuk sudah ditutup — hubungi admin untuk koreksi.`,
    jamBuka: null,
    terlambatMenit: null,
  };
}

/** Window absen pulang: jam selesai shift ± toleransi; boleh berulang,
 *  terakhir yang menang. */
export function evaluasiPulang(k: Kandidat, now: Date, tol: number): Evaluasi {
  const nowMs = now.getTime();
  const buka = k.endMs - tol * 60000;
  const tutup = k.endMs + tol * 60000;
  const jamBuka = fmtJam(k.endMs);

  if (nowMs < buka) {
    return {
      ok: false,
      mode: "belum",
      jamBuka,
      terlambatMenit: null,
      pesan: `Belum bisa absen pulang. Jadwal Anda: ${labelJadwal(
        k
      )} — absen pulang dibuka pukul ${jamBuka}${penandaHari(
        k.endMs,
        now
      )} (±${tol} menit).`,
    };
  }
  if (nowMs <= tutup) {
    return { ok: true, mode: "normal", pesan: null, jamBuka, terlambatMenit: null };
  }
  return {
    ok: false,
    mode: "ditutup",
    pesan: `Absen pulang sudah ditutup (batas ${jamBuka} + ${tol} menit). Hubungi admin untuk koreksi.`,
    jamBuka: null,
    terlambatMenit: null,
  };
}

/** Info kelayakan absen satpam pada waktu `now` — dipakai verifikasi & POST. */
export function infoAbsen(satpamId: number, now: Date): InfoAbsen {
  const shift = getShiftAktif();
  if (!shift || shift.segmen.length === 0) {
    const p = pesanTanpaShift();
    return {
      tanpaShift: true,
      adaJadwal: false,
      tanggal: tglStr(now),
      jadwal: null,
      bisaMasuk: false,
      alasanMasuk: p,
      modeMasuk: "tanpa_shift",
      terlambatMenit: null,
      bisaPulang: false,
      alasanPulang: p,
      modePulang: "tanpa_shift",
    };
  }

  const tol = getToleransi();
  const relevan = pilihRelevan(kandidatJadwal(satpamId, now, shift.id), now);
  if (!relevan) {
    const p = pesanTidakJadwal(shift.id, satpamId);
    return {
      tanpaShift: false,
      adaJadwal: false,
      tanggal: tglStr(now),
      jadwal: null,
      bisaMasuk: false,
      alasanMasuk: p,
      modeMasuk: "tidak_jadwal",
      terlambatMenit: null,
      bisaPulang: false,
      alasanPulang: p,
      modePulang: "tidak_jadwal",
    };
  }

  const em = evaluasiMasuk(relevan, now, tol);
  const ep = evaluasiPulang(relevan, now, tol);
  return {
    tanpaShift: false,
    adaJadwal: true,
    tanggal: relevan.tanggal,
    jadwal: {
      shift: shift.nama,
      segmen: relevan.segmen.nama?.trim() || null,
      jam_mulai: relevan.segmen.jam_mulai,
      jam_selesai: relevan.segmen.jam_selesai,
      tanggal: relevan.tanggal,
    },
    bisaMasuk: em.ok,
    alasanMasuk: em.pesan,
    modeMasuk: em.mode,
    terlambatMenit: em.terlambatMenit,
    bisaPulang: ep.ok,
    alasanPulang: ep.pesan,
    modePulang: ep.mode,
  };
}
