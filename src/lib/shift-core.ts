export type Segmen = {
  id: number;
  shift_id: number;
  nama: string | null;
  jam_mulai: string;
  jam_selesai: string;
};

export type ShiftHeader = {
  id: number;
  nama: string;
  aktif: number;
  segmen: Segmen[];
};

/** 'HH:MM' atau '24:00' → menit sejak tengah malam. */
export function toMenit(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Label segmen: "Pagi · 06:00–14:00", atau hanya jam bila nama kosong. */
export function labelSegmen(s: {
  nama?: string | null;
  jam_mulai: string;
  jam_selesai: string;
}): string {
  const jam = `${s.jam_mulai}–${s.jam_selesai}`;
  const nama = s.nama?.trim();
  return nama ? `${nama} · ${jam}` : jam;
}

/** Tanggal (YYYY-MM-DD) dari Date. */
export function tglStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function tambahHari(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/**
 * Cari segmen yang mencakup jam sekarang pada shift aktif.
 *
 * Segmen lintas tengah malam (jam_selesai <= jam_mulai, mis. 22:00-06:00)
 * dihitung mencakup [mulai, 1440) hari ini ATAU [0, selesai) yang dimulai
 * kemarin — sehingga `tanggalShift` = tanggal mulai segmen (tanggal shift).
 */
export function segmenAktif(
  shift: ShiftHeader,
  now: Date = new Date()
): { segmen: Segmen; tanggalShift: string } | null {
  const jam = now.getHours() * 60 + now.getMinutes();
  const kemarin = tambahHari(now, -1);

  for (const s of shift.segmen) {
    const mulai = toMenit(s.jam_mulai);
    const selesai = toMenit(s.jam_selesai);

    if (mulai < selesai) {
      if (jam >= mulai && jam < selesai) {
        return { segmen: s, tanggalShift: tglStr(now) };
      }
    } else if (mulai > selesai) {
      if (jam >= mulai) {
        return { segmen: s, tanggalShift: tglStr(now) };
      }
      if (jam < selesai) {
        return { segmen: s, tanggalShift: tglStr(kemarin) };
      }
    } else {
      return { segmen: s, tanggalShift: tglStr(now) };
    }
  }
  return null;
}

const RE_HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/;

/**
 * Validasi daftar segmen: format HH:MM, setiap segmen menyambung ke segmen
 * berikutnya secara siklik (end → start berikutnya), dan total tepat 24 jam
 * (tanpa celah maupun tumpang-tindih). Mendukung segmen lintas tengah malam
 * di posisi akhir (mis. 06:00-14:00, 14:00-22:00, 22:00-06:00).
 */
export function validasiSegmen(
  segmen: { nama?: string | null; jam_mulai: string; jam_selesai: string }[]
): string | null {
  if (segmen.length === 0) return "Minimal satu segmen jam wajib diisi.";

  for (const s of segmen) {
    if (s.nama && s.nama.trim().length > 40) {
      return "Nama segmen maksimal 40 karakter.";
    }
    if (!RE_HHMM.test(s.jam_mulai) || !RE_HHMM.test(s.jam_selesai)) {
      return "Format jam harus HH:MM (contoh 06:00, atau 24:00).";
    }
    if (s.jam_mulai === "24:00") {
      return "Jam mulai tidak boleh 24:00.";
    }
    const mulai = toMenit(s.jam_mulai) % 1440;
    const selesai = toMenit(s.jam_selesai) % 1440;
    if (mulai === selesai) {
      const penuh =
        s.jam_mulai === "00:00" &&
        (s.jam_selesai === "24:00" || s.jam_selesai === "00:00") &&
        segmen.length === 1;
      if (penuh) continue;
      if (s.jam_mulai === "00:00" && s.jam_selesai === "00:00") {
        return "Segmen 00:00-00:00 tidak valid (hanya bila satu-satunya segmen).";
      }
      return `Segmen ${s.jam_mulai} tidak boleh berdurasi nol.`;
    }
  }

  const urut = [...segmen].sort(
    (a, b) => toMenit(a.jam_mulai) - toMenit(b.jam_mulai)
  );

  // Total durasi tepat 24 jam.
  let total = 0;
  for (const s of urut) {
    const mulai = toMenit(s.jam_mulai) % 1440;
    const selesai = toMenit(s.jam_selesai) % 1440;
    total += selesai > mulai ? selesai - mulai : 1440 - mulai + selesai;
  }
  if (total !== 1440) {
    const j = Math.floor(total / 60);
    const m = total % 60;
    return `Total jam segmen harus tepat 24 jam (sekarang ${j} jam ${m} menit).`;
  }

  // Menyambung secara siklik: selesai[i] == mulai[i+1], selesai terakhir == mulai pertama.
  for (let i = 0; i < urut.length; i++) {
    const s = urut[i];
    const next = urut[(i + 1) % urut.length];
    const selesai = toMenit(s.jam_selesai) % 1440;
    const nextMulai = toMenit(next.jam_mulai) % 1440;
    if (selesai !== nextMulai) {
      if (urut.length === 1) break;
      return `Ada celah/tumpang-tindih antara ${s.jam_selesai} dan ${next.jam_mulai}.`;
    }
  }

  return null;
}
