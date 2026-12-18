import db from "./db";
import { getShiftAktif, getToleransi } from "./shift";
import { hitungRentang } from "./absen-jadwal";
import { toMenit, labelSegmen } from "./shift-core";

export type StatusFilter =
  | "hadir"
  | "terlambat"
  | "belum_pulang"
  | "belum_absen";

export type RekapRow = {
  satpam_id: number;
  nama: string;
  tanggal: string;
  jadwal_masuk: string | null;
  jadwal_pulang: string | null;
  nama_segmen: string | null;
  jam_masuk: string | null;
  jam_pulang: string | null;
  foto_masuk: string | null;
  foto_pulang: string | null;
  lat_masuk: number | null;
  lng_masuk: number | null;
  lat_pulang: number | null;
  lng_pulang: number | null;
  catatan_masuk: string | null;
  catatan_pulang: string | null;
  terlambat_menit: number | null;
  dihapus: boolean;
  status: "Hadir" | "Belum pulang" | "Belum absen" | "Dihapus";
};

export type Ringkasan = {
  total: number;
  hadir: number;
  terlambat: number;
  belum_pulang: number;
  belum_absen: number;
  /** Persentase yang sudah absen masuk (dari total baris, tanpa baris terhapus). */
  persen_hadir: number;
};

export type RekapFilter = {
  dari: string;
  sampai: string;
  satpamId: number | null;
  tampilHapus: boolean;
  status?: StatusFilter | null;
};

type JadwalRow = {
  satpam_id: number;
  nama: string;
  tanggal: string;
  segmen_nama: string | null;
  jam_mulai: string;
  jam_selesai: string;
  shift_id: number;
};

type AttRow = {
  satpam_id: number;
  nama: string;
  tanggal: string;
  jam_masuk: string | null;
  jam_pulang: string | null;
  foto_masuk: string | null;
  foto_pulang: string | null;
  lat_masuk: number | null;
  lng_masuk: number | null;
  lat_pulang: number | null;
  lng_pulang: number | null;
  catatan_masuk: string | null;
  catatan_pulang: string | null;
  deleted_at: string | null;
};

/**
 * Menit keterlambatan absen masuk dibanding jam mulai jadwal; null bila
 * tidak terlambat (termasuk absen awal/tepat waktu).
 *
 * Jam masuk hanya "HH:MM:SS" tanpa tanggal — untuk segmen lintas tengah malam
 * absen bisa terjadi setelah tengah malam tanggal berikutnya; dipilih calon
 * tanggal (hari jadwal / hari berikutnya) yang paling dekat dengan jam mulai.
 * Batas: terlambat bila melewati jam mulai + toleransi (sama dengan mesin absen).
 */
export function hitungTerlambatMenit(
  jamMasuk: string,
  tanggal: string,
  jamMulai: string,
  jamSelesai: string,
  tol: number
): number | null {
  const { startMs } = hitungRentang(tanggal, jamMulai, jamSelesai);
  const menit = toMenit(jamMasuk.slice(0, 5));
  const hari0000 = startMs - toMenit(jamMulai) * 60000;
  const d1 = hari0000 + menit * 60000;
  const d2 = d1 + 1440 * 60000;
  const absenMs = Math.abs(d1 - startMs) <= Math.abs(d2 - startMs) ? d1 : d2;
  const diff = Math.round((absenMs - startMs) / 60000);
  return diff > tol ? diff : null;
}

function cocokStatus(r: RekapRow, status: StatusFilter): boolean {
  if (r.dihapus) return false;
  switch (status) {
    case "belum_absen":
      return !r.jam_masuk;
    case "terlambat":
      return r.terlambat_menit != null;
    case "belum_pulang":
      return !!r.jam_masuk && !r.jam_pulang && r.terlambat_menit == null;
    case "hadir":
      return !!r.jam_masuk && !!r.jam_pulang && r.terlambat_menit == null;
  }
}

/**
 * Bangun baris rekap: baris = jadwal shift pada rentang ∪ absensi pada rentang
 * yang tidak berjadwal. Ringkasan dihitung dari semua baris (tanpa yang
 * terhapus) sebagai partisi eksklusif: belum_absen + terlambat + belum_pulang +
 * hadir = total.
 */
export function bangunRekap(f: RekapFilter): {
  data: RekapRow[];
  ringkasan: Ringkasan;
} {
  const tol = getToleransi();
  const shiftAktif = getShiftAktif();

  const jadwalRows = db
    .prepare(
      `SELECT j.satpam_id, sp.nama, j.tanggal, s.nama AS segmen_nama,
              s.jam_mulai, s.jam_selesai, s.shift_id
       FROM shift_jadwal j
       JOIN shift_segmen s ON s.id = j.segmen_id
       JOIN satpam sp ON sp.id = j.satpam_id
       WHERE j.tanggal BETWEEN ? AND ?
         ${f.satpamId ? "AND j.satpam_id = ?" : ""}
       ORDER BY j.tanggal, s.jam_mulai`
    )
    .all(
      ...(f.satpamId
        ? [f.dari, f.sampai, f.satpamId]
        : [f.dari, f.sampai])
    ) as JadwalRow[];

  const attRows = db
    .prepare(
      `SELECT a.satpam_id, s.nama, a.tanggal, a.jam_masuk, a.jam_pulang,
              a.foto_masuk, a.foto_pulang, a.lat_masuk, a.lng_masuk,
              a.lat_pulang, a.lng_pulang, a.catatan_masuk, a.catatan_pulang,
              a.deleted_at
       FROM attendance a JOIN satpam s ON s.id = a.satpam_id
       WHERE a.tanggal BETWEEN ? AND ?
         ${f.satpamId ? "AND a.satpam_id = ?" : ""}
         ${f.tampilHapus ? "" : "AND a.deleted_at IS NULL"}`
    )
    .all(
      ...(f.satpamId
        ? [f.dari, f.sampai, f.satpamId]
        : [f.dari, f.sampai])
    ) as AttRow[];

  const map = new Map<
    string,
    { jadwal?: JadwalRow; att?: AttRow }
  >();
  const key = (id: number, tgl: string) => `${id}|${tgl}`;

  // Absensi lebih dulu (data faktual), lalu jadwal menimpa bila belum ada —
  // untuk kunci yang sama; saat tampilHapus, absensi terhapus tetap masuk.
  for (const a of attRows) {
    map.set(key(a.satpam_id, a.tanggal), { att: a });
  }
  for (const j of jadwalRows) {
    const k = key(j.satpam_id, j.tanggal);
    const cur = map.get(k);
    if (!cur) {
      map.set(k, { jadwal: j });
    } else if (
      !cur.jadwal ||
      (shiftAktif &&
        cur.jadwal.shift_id !== shiftAktif.id &&
        j.shift_id === shiftAktif.id)
    ) {
      // Utamakan segmen milik shift aktif; selain itu pertahankan yang awal
      // (query terurut jam_mulai → segmen pertama dalam sehari).
      cur.jadwal = j;
    }
  }

  const data: RekapRow[] = [];
  for (const { jadwal, att } of map.values()) {
    const jam_masuk = att?.jam_masuk ?? null;
    const jam_pulang = att?.jam_pulang ?? null;
    const dihapus = !!att?.deleted_at;
    const status: RekapRow["status"] = dihapus
      ? "Dihapus"
      : !jam_masuk
        ? "Belum absen"
        : !jam_pulang
          ? "Belum pulang"
          : "Hadir";
    const terlambat_menit =
      jam_masuk && jadwal
        ? hitungTerlambatMenit(
            jam_masuk,
            jadwal.tanggal,
            jadwal.jam_mulai,
            jadwal.jam_selesai,
            tol
          )
        : null;

    data.push({
      satpam_id: jadwal?.satpam_id ?? att!.satpam_id,
      nama: jadwal?.nama ?? att!.nama,
      tanggal: jadwal?.tanggal ?? att!.tanggal,
      jadwal_masuk: jadwal?.jam_mulai ?? null,
      jadwal_pulang: jadwal?.jam_selesai ?? null,
      nama_segmen: jadwal?.segmen_nama ?? null,
      jam_masuk,
      jam_pulang,
      foto_masuk: att?.foto_masuk ?? null,
      foto_pulang: att?.foto_pulang ?? null,
      lat_masuk: att?.lat_masuk ?? null,
      lng_masuk: att?.lng_masuk ?? null,
      lat_pulang: att?.lat_pulang ?? null,
      lng_pulang: att?.lng_pulang ?? null,
      catatan_masuk: att?.catatan_masuk ?? null,
      catatan_pulang: att?.catatan_pulang ?? null,
      terlambat_menit,
      dihapus,
      status,
    });
  }

  data.sort(
    (a, b) =>
      a.nama.toLowerCase().localeCompare(b.nama.toLowerCase()) ||
      (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0)
  );

  const hitung = data.filter((r) => !r.dihapus);
  const ringkasan: Ringkasan = {
    total: hitung.length,
    belum_absen: hitung.filter((r) => !r.jam_masuk).length,
    terlambat: hitung.filter(
      (r) => r.jam_masuk && r.terlambat_menit != null
    ).length,
    belum_pulang: hitung.filter(
      (r) => r.jam_masuk && !r.jam_pulang && r.terlambat_menit == null
    ).length,
    hadir: hitung.filter(
      (r) => r.jam_masuk && r.jam_pulang && r.terlambat_menit == null
    ).length,
    persen_hadir: 0,
  };
  ringkasan.persen_hadir = ringkasan.total
    ? Math.round(
        ((ringkasan.total - ringkasan.belum_absen) / ringkasan.total) * 1000
      ) / 10
    : 0;

  const dataAkhir = f.status
    ? data.filter((r) => cocokStatus(r, f.status!))
    : data;

  return { data: dataAkhir, ringkasan };
}

export type MatriksSegmen = {
  id: number;
  nama: string | null;
  jam_mulai: string;
  jam_selesai: string;
};

export type MatriksHari = {
  tanggal: string;
  hari: string;
  tgl: number;
};

export type SelItem = {
  satpam_id: number;
  nama: string;
  status: "Hadir" | "Belum pulang" | "Belum absen" | "Dihapus";
  terlambat_menit: number | null;
  jam_masuk: string | null;
  jam_pulang: string | null;
  jadwal_masuk: string;
  jadwal_pulang: string;
  foto_masuk: string | null;
  foto_pulang: string | null;
  lat_masuk: number | null;
  lng_masuk: number | null;
  lat_pulang: number | null;
  lng_pulang: number | null;
  catatan_masuk: string | null;
  catatan_pulang: string | null;
  dihapus: boolean;
};

export type MatriksRingkasan = {
  total: number;
  hadir: number;
  terlambat: number;
  belum_pulang: number;
  belum_absen: number;
  dihapus: number;
};

export type Matriks = {
  bulan: string;
  shift_id: number;
  segmen: MatriksSegmen[];
  hari: MatriksHari[];
  /** Kunci `${segmen_id}|${tanggal}`. */
  sel: Record<string, SelItem[]>;
  ringkasan: MatriksRingkasan;
};

export type SusunJadwal = {
  segmen_id: number;
  tanggal: string;
  satpam_id: number;
  nama: string;
  jam_mulai: string;
  jam_selesai: string;
};

/**
 * Susun isi sel matriks: satu baris jadwal → satu item, status & keterlambatan
 * dihitung dari absensi pada (satpam, tanggal) terhadap jam segmen jadwal itu.
 * Absensi tanpa jadwal tidak pernah muncul (mesin absen menolaknya).
 */
export function susunSel(
  jadwal: SusunJadwal[],
  att: AttRow[],
  tol: number
): Record<string, SelItem[]> {
  const attMap = new Map<string, AttRow>();
  for (const a of att) attMap.set(`${a.satpam_id}|${a.tanggal}`, a);

  const sel: Record<string, SelItem[]> = {};
  for (const j of jadwal) {
    const a = attMap.get(`${j.satpam_id}|${j.tanggal}`);
    const dihapus = !!a?.deleted_at;
    const jam_masuk = a?.jam_masuk ?? null;
    const jam_pulang = a?.jam_pulang ?? null;
    const status: SelItem["status"] = dihapus
      ? "Dihapus"
      : !jam_masuk
        ? "Belum absen"
        : !jam_pulang
          ? "Belum pulang"
          : "Hadir";
    const terlambat_menit = jam_masuk
      ? hitungTerlambatMenit(
          jam_masuk,
          j.tanggal,
          j.jam_mulai,
          j.jam_selesai,
          tol
        )
      : null;

    const k = `${j.segmen_id}|${j.tanggal}`;
    (sel[k] ??= []).push({
      satpam_id: j.satpam_id,
      nama: j.nama,
      status,
      terlambat_menit,
      jam_masuk,
      jam_pulang,
      jadwal_masuk: j.jam_mulai,
      jadwal_pulang: j.jam_selesai,
      foto_masuk: a?.foto_masuk ?? null,
      foto_pulang: a?.foto_pulang ?? null,
      lat_masuk: a?.lat_masuk ?? null,
      lng_masuk: a?.lng_masuk ?? null,
      lat_pulang: a?.lat_pulang ?? null,
      lng_pulang: a?.lng_pulang ?? null,
      catatan_masuk: a?.catatan_masuk ?? null,
      catatan_pulang: a?.catatan_pulang ?? null,
      dihapus,
    });
  }
  for (const k of Object.keys(sel)) {
    sel[k].sort((a, b) =>
      a.nama.toLowerCase().localeCompare(b.nama.toLowerCase())
    );
  }
  return sel;
}

/** Partisi eksklusif dari isi sel (tanpa baris terhapus) + jumlah terhapus. */
export function hitungRingkasanSel(
  sel: Record<string, SelItem[]>
): MatriksRingkasan {
  const items = Object.values(sel).flat();
  const hitung = items.filter((i) => !i.dihapus);
  const r: MatriksRingkasan = {
    total: hitung.length,
    belum_absen: hitung.filter((i) => !i.jam_masuk).length,
    terlambat: hitung.filter(
      (i) => i.jam_masuk && i.terlambat_menit != null
    ).length,
    belum_pulang: hitung.filter(
      (i) => i.jam_masuk && !i.jam_pulang && i.terlambat_menit == null
    ).length,
    hadir: hitung.filter(
      (i) => i.jam_masuk && i.jam_pulang && i.terlambat_menit == null
    ).length,
    dihapus: items.length - hitung.length,
  };
  return r;
}

const NAMA_HARI_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

/**
 * Matriks bulanan: baris = tanggal, kolom = segmen shift terpilih, sel = petugas
 * jadwal + status absensi. Mengembalikan null bila shift tidak ditemukan.
 */export function bangunMatriks(bulan: string, shiftId: number): Matriks | null {
  const shift = db
    .prepare("SELECT id FROM shift WHERE id = ?")
    .get(shiftId) as { id: number } | undefined;
  if (!shift) return null;

  const segmen = (
    db
      .prepare(
        `SELECT id, nama, jam_mulai, jam_selesai FROM shift_segmen
         WHERE shift_id = ?`
      )
      .all(shiftId) as MatriksSegmen[]
  ).sort((a, b) => toMenit(a.jam_mulai) - toMenit(b.jam_mulai));

  const [y, m] = bulan.split("-").map(Number);
  const jumlah = new Date(y, m, 0).getDate();
  const hari: MatriksHari[] = Array.from({ length: jumlah }, (_, i) => {
    const d = new Date(y, m - 1, i + 1);
    return {
      tanggal: `${bulan}-${String(i + 1).padStart(2, "0")}`,
      hari: NAMA_HARI_ID[d.getDay()],
      tgl: i + 1,
    };
  });

  const dari = `${bulan}-01`;
  const sampai = `${bulan}-${String(jumlah).padStart(2, "0")}`;

  const jadwal = db
    .prepare(
      `SELECT j.segmen_id, j.tanggal, j.satpam_id, sp.nama,
              g.jam_mulai, g.jam_selesai
       FROM shift_jadwal j
       JOIN shift_segmen g ON g.id = j.segmen_id
       JOIN satpam sp ON sp.id = j.satpam_id
       WHERE g.shift_id = ? AND j.tanggal BETWEEN ? AND ?
       ORDER BY j.tanggal, g.jam_mulai, sp.nama COLLATE NOCASE`
    )
    .all(shiftId, dari, sampai) as SusunJadwal[];

  const att = db
    .prepare(
      `SELECT a.satpam_id, s.nama, a.tanggal, a.jam_masuk, a.jam_pulang,
              a.foto_masuk, a.foto_pulang, a.lat_masuk, a.lng_masuk,
              a.lat_pulang, a.lng_pulang, a.catatan_masuk, a.catatan_pulang,
              a.deleted_at
       FROM attendance a JOIN satpam s ON s.id = a.satpam_id
       WHERE a.tanggal BETWEEN ? AND ?`
    )
    .all(dari, sampai) as AttRow[];

  const sel = susunSel(jadwal, att, getToleransi());

  return {
    bulan,
    shift_id: shiftId,
    segmen,
    hari,
    sel,
    ringkasan: hitungRingkasanSel(sel),
  };
}

/** CSV dengan BOM UTF-8 (Excel) — kolom mengikuti baris rekap yang tampil. */
function escCsv(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function keCsv(rows: RekapRow[]): string {
  const header = [
    "Nama",
    "Tanggal",
    "Segmen",
    "Jadwal Masuk",
    "Jam Masuk",
    "Telat (mnt)",
    "Jadwal Pulang",
    "Jam Pulang",
    "Status",
    "Catatan Masuk",
    "Catatan Pulang",
    "Dihapus",
  ];
  const lines = [header.map(escCsv).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.nama,
        r.tanggal,
        r.nama_segmen ?? "",
        r.jadwal_masuk ?? "",
        r.jam_masuk ?? "",
        r.terlambat_menit ?? "",
        r.jadwal_pulang ?? "",
        r.jam_pulang ?? "",
        r.status,
        r.catatan_masuk ?? "",
        r.catatan_pulang ?? "",
        r.dihapus ? "ya" : "",
      ]
        .map(escCsv)
        .join(",")
    );
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/**
 * CSV matriks bulanan: header = Tanggal, Hari, per segmen; isi sel =
 * "Nama (Status, telat N mnt)" dipisah "; " untuk banyak petugas.
 */
export function keCsvMatriks(m: Matriks): string {
  const header = ["Tanggal", "Hari", ...m.segmen.map(labelSegmen)];
  const lines = [header.map(escCsv).join(",")];
  for (const t of m.hari) {
    const cells = m.segmen.map((s) => {
      const items = m.sel[`${s.id}|${t.tanggal}`] ?? [];
      return items
        .map((it) => {
          const status = it.dihapus ? "Dihapus" : it.status;
          const telat =
            it.terlambat_menit != null ? `, telat ${it.terlambat_menit} mnt` : "";
          return `${it.nama} (${status}${telat})`;
        })
        .join("; ");
    });
    lines.push([t.tanggal, t.hari, ...cells].map(escCsv).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

export type StatHariIni = {
  aktif: number;
  berjadwal: number;
  sudahAbsen: number;
  terlambat: number;
  belumPulang: number;
  belumAbsen: number;
};

/**
 * Statistik hari ini dari isi matriks (yang berjadwal), bukan semua satpam —
 * tanpa jadwal satpam tidak bisa absen. Partisi: sudahAbsen + belumAbsen =
 * berjadwal; terlambat ⊆ sudahAbsen; belumPulang ⊆ sudahAbsen.
 */
export function statHariIni(
  items: SelItem[],
  satpamAktif: number
): StatHariIni {
  const hitung = items.filter((i) => !i.dihapus);
  return {
    aktif: satpamAktif,
    berjadwal: hitung.length,
    sudahAbsen: hitung.filter((i) => i.jam_masuk).length,
    terlambat: hitung.filter((i) => i.jam_masuk && i.terlambat_menit != null)
      .length,
    belumPulang: hitung.filter((i) => i.jam_masuk && !i.jam_pulang).length,
    belumAbsen: hitung.filter((i) => !i.jam_masuk).length,
  };
}

export type AktivitasItem = {
  jam: string;
  nama: string;
  tipe: "masuk" | "pulang";
  terlambat_menit: number | null;
};

/**
 * Feed "aktivitas terakhir": event masuk & pulang dari item matriks hari ini,
 * urut jam terbaru, dibatasi `batas` baris. Yang dihapus tidak ikut.
 */
export function susunAktivitas(
  items: SelItem[],
  batas: number
): AktivitasItem[] {
  const events: AktivitasItem[] = [];
  for (const it of items) {
    if (it.dihapus) continue;
    if (it.jam_masuk) {
      events.push({
        jam: it.jam_masuk,
        nama: it.nama,
        tipe: "masuk",
        terlambat_menit: it.terlambat_menit,
      });
    }
    if (it.jam_pulang) {
      events.push({
        jam: it.jam_pulang,
        nama: it.nama,
        tipe: "pulang",
        terlambat_menit: null,
      });
    }
  }
  events.sort(
    (a, b) =>
      b.jam.localeCompare(a.jam) || a.nama.localeCompare(b.nama)
  );
  return events.slice(0, batas);
}
