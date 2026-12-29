import Link from "next/link";
import { connection } from "next/server";
import db, { todayStr } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getShiftAktif } from "@/lib/shift";
import { labelSegmen, tglStr } from "@/lib/shift-core";
import {
  bangunMatriks,
  bangunRekap,
  statHariIni,
  susunAktivitas,
} from "@/lib/rekap";
import JadwalPublik from "@/components/jadwal-publik";

export const instant = false;

const RE_BULAN = /^\d{4}-(0[1-9]|1[0-2])$/;
const NAMA_HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function Badge({ status }: { status: string }) {
  const style =
    status === "Hadir"
      ? "bg-ok/15 text-ok"
      : status === "Belum pulang"
        ? "bg-warn/15 text-warn"
        : status === "Belum absen"
          ? "bg-miss/15 text-miss"
          : "bg-line text-ink3";
  return <span className={`badge ${style}`}>{status}</span>;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string }>;
}) {
  // Tanggal hari ini harus dibaca saat request, bukan saat prerender
  // (cacheComponents melarang new Date() di prerender — lihat db.ts todayStr).
  await connection();
  const session = await getSession();
  if (!session) {
    const params = await searchParams;
    const bulan =
      typeof params.bulan === "string" && RE_BULAN.test(params.bulan)
        ? params.bulan
        : todayStr().slice(0, 7);
    return <JadwalPublik bulan={bulan} />;
  }

  const tanggal = todayStr();
  const bulan = tanggal.slice(0, 7);
  const [yBulan, mBulan] = bulan.split("-").map(Number);

  const satpamAktif = (
    db.prepare("SELECT COUNT(*) AS jml FROM satpam WHERE aktif = 1").get() as {
      jml: number;
    }
  ).jml;

  // Jadwal + status hari ini (reuse matriks bulanan)
  const shift = getShiftAktif();
  const matriks = shift ? bangunMatriks(bulan, shift.id) : null;
  const itemsHariIni = matriks
    ? matriks.segmen.flatMap((s) => matriks.sel[`${s.id}|${tanggal}`] ?? [])
    : [];
  const stat = statHariIni(itemsHariIni, satpamAktif);
  const aktivitas = susunAktivitas(itemsHariIni, 8);
  const berjadwalIds = new Set(itemsHariIni.map((i) => i.satpam_id));
  const tidakBerjadwal = Math.max(0, satpamAktif - berjadwalIds.size);

  // Rekap bulan berjalan s/d hari ini (jadwal masa depan tidak dihitung)
  const rekap = bangunRekap({
    dari: `${bulan}-01`,
    sampai: tanggal,
    satpamId: null,
    tampilHapus: false,
  });

  // Tren 7 hari: berjadwal vs absen masuk per hari
  const d0 = new Date(tanggal + "T00:00:00");
  d0.setDate(d0.getDate() - 6);
  const hari0 = tglStr(d0);
  const berjadwalRows = db
    .prepare(
      `SELECT tanggal, COUNT(DISTINCT satpam_id) AS jml FROM shift_jadwal
       WHERE tanggal BETWEEN ? AND ? GROUP BY tanggal`
    )
    .all(hari0, tanggal) as { tanggal: string; jml: number }[];
  const absenRows = db
    .prepare(
      `SELECT tanggal, COUNT(*) AS jml FROM attendance
       WHERE tanggal BETWEEN ? AND ? AND deleted_at IS NULL
         AND jam_masuk IS NOT NULL
       GROUP BY tanggal`
    )
    .all(hari0, tanggal) as { tanggal: string; jml: number }[];
  const mapB = new Map(berjadwalRows.map((r) => [r.tanggal, r.jml]));
  const mapA = new Map(absenRows.map((r) => [r.tanggal, r.jml]));
  const tren = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(
      d0.getFullYear(),
      d0.getMonth(),
      d0.getDate() + i
    );
    const tgl = tglStr(d);
    const berjadwal = mapB.get(tgl) ?? 0;
    const absen = mapA.get(tgl) ?? 0;
    const pct =
      berjadwal > 0
        ? Math.min(100, Math.round((absen / berjadwal) * 100))
        : null;
    return {
      tgl,
      hari: NAMA_HARI[d.getDay()],
      tglNum: d.getDate(),
      berjadwal,
      absen,
      pct,
    };
  });

  const cards = [
    { label: "Satpam aktif", value: stat.aktif, tone: "text-ink" },
    {
      label: "Berjadwal hari ini",
      value: stat.berjadwal,
      tone: "text-ink",
    },
    { label: "Sudah absen", value: stat.sudahAbsen, tone: "text-ok" },
    { label: "Terlambat", value: stat.terlambat, tone: "text-late" },
    {
      label: "Belum pulang",
      value: stat.belumPulang,
      tone: "text-warn",
    },
    { label: "Belum absen", value: stat.belumAbsen, tone: "text-miss" },
  ];

  const ringkasanBulan = [
    { label: "Hadir", v: rekap.ringkasan.hadir, tone: "text-ok" },
    {
      label: "Terlambat",
      v: rekap.ringkasan.terlambat,
      tone: "text-late",
    },
    {
      label: "Belum pulang",
      v: rekap.ringkasan.belum_pulang,
      tone: "text-warn",
    },
    {
      label: "Belum absen",
      v: rekap.ringkasan.belum_absen,
      tone: "text-miss",
    },
  ];

  const tanggalIndo = new Date(tanggal + "T00:00:00").toLocaleDateString(
    "id-ID",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" }
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Dashboard</h1>
        <p className="text-sm text-ink3">{tanggalIndo}</p>
      </div>

      {/* Statistik hari ini */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((s) => (
          <div key={s.label} className="card !p-4">
            <p className="text-xs text-ink3">{s.label}</p>
            <p className={`mt-1 text-3xl font-bold ${s.tone}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Jadwal hari ini + aktivitas terakhir */}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="card space-y-3">
          <div>
            <h2 className="font-semibold text-ink">Jadwal Hari Ini</h2>
            <p className="text-sm text-ink3">
              Status absen petugas per segmen shift.
            </p>
          </div>
          {!matriks || matriks.segmen.length === 0 ? (
            <p className="text-sm text-ink4">
              Belum ada shift aktif — buat shift di menu Shift.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {matriks.segmen.map((s) => {
                const items = matriks.sel[`${s.id}|${tanggal}`] ?? [];
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-line/70 bg-sunken p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-mono text-ink3">
                        {labelSegmen(s)}
                      </p>
                      <span className="text-[11px] text-ink4">
                        {items.length} petugas
                      </span>
                    </div>
                    <ul className="mt-2 space-y-2">
                      {items.length === 0 && (
                        <li className="text-xs text-ink4">
                          Tidak ada petugas.
                        </li>
                      )}
                      {items.map((it) => (
                        <li
                          key={it.satpam_id}
                          className="rounded-lg bg-sunken px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-ink">
                              {it.nama}
                            </span>
                            <span className="flex items-center gap-1">
                              {it.terlambat_menit != null && (
                                <span className="badge bg-late/15 text-late">
                                  telat {it.terlambat_menit}
                                </span>
                              )}
                              <Badge
                                status={it.dihapus ? "Dihapus" : it.status}
                              />
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink4">
                            {it.jam_masuk
                              ? `masuk ${it.jam_masuk.slice(0, 5)}`
                              : "belum masuk"}
                            {it.jam_pulang
                              ? ` · pulang ${it.jam_pulang.slice(0, 5)}`
                              : ""}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-xs text-ink4">
            {tidakBerjadwal} satpam tidak berjadwal hari ini.
          </p>
        </div>

        <div className="card space-y-3">
          <div>
            <h2 className="font-semibold text-ink">Aktivitas Terakhir</h2>
            <p className="text-sm text-ink3">Absen terbaru hari ini.</p>
          </div>
          {aktivitas.length === 0 ? (
            <p className="text-sm text-ink4">
              Belum ada aktivitas hari ini.
            </p>
          ) : (
            <ul className="space-y-2">
              {aktivitas.map((a, i) => (
                <li
                  key={`${a.jam}-${a.nama}-${a.tipe}-${i}`}
                  className="flex flex-wrap items-center gap-1.5 text-sm"
                >
                  <span className="font-mono text-xs text-ink4">
                    {a.jam.slice(0, 5)}
                  </span>
                  <span className="text-ink">{a.nama}</span>
                  <span
                    className={`badge ${
                      a.tipe === "masuk"
                        ? "bg-ok/15 text-ok"
                        : "bg-info/15 text-info"
                    }`}
                  >
                    {a.tipe}
                  </span>
                  {a.tipe === "masuk" && a.terlambat_menit != null && (
                    <span className="badge bg-late/15 text-late">
                      telat {a.terlambat_menit}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Rekap bulan berjalan + tren 7 hari */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-ink">
                Rekap {NAMA_BULAN[mBulan - 1]} {yBulan}
              </h2>
              <p className="text-sm text-ink3">
                Ringkasan bulan berjalan s/d hari ini.
              </p>
            </div>
            <Link
              href="/admin/rekap-bulanan"
              className="text-xs font-medium text-ok hover:text-ok"
            >
              Rekap Bulanan →
            </Link>
          </div>
          <p className="text-4xl font-bold text-ok">
            {rekap.ringkasan.persen_hadir}
            <span className="text-xl">%</span>
            <span className="ml-2 align-middle text-xs font-normal text-ink4">
              kehadiran
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {ringkasanBulan.map((s) => (
              <div
                key={s.label}
                className="rounded-lg bg-sunken px-3 py-2"
              >
                <p className="text-[11px] text-ink4">{s.label}</p>
                <p className={`text-lg font-bold ${s.tone}`}>{s.v}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink4">
            Total {rekap.ringkasan.total} jadwal s/d {tanggal}.
          </p>
        </div>

        <div className="card space-y-3">
          <div>
            <h2 className="font-semibold text-ink">Kehadiran 7 Hari</h2>
            <p className="text-sm text-ink3">
              Persentase yang berjadwal sudah absen masuk.
            </p>
          </div>
          <div className="flex items-end gap-1.5">
            {tren.map((t) => (
              <div
                key={t.tgl}
                className="flex flex-1 flex-col items-center gap-1"
              >
                <span className="text-[10px] text-ink3">
                  {t.berjadwal ? `${t.absen}/${t.berjadwal}` : "–"}
                </span>
                <div className="flex h-24 w-full items-end justify-center">
                  {t.pct != null && (
                    <div
                      className="w-full max-w-[32px] rounded-t bg-ok/40"
                      style={{ height: `${Math.max(t.pct, 3)}%` }}
                      title={`${t.pct}%`}
                    />
                  )}
                </div>
                <span className="text-[10px] text-ink4">{t.hari}</span>
                <span className="text-[10px] text-ink4">{t.tglNum}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-ink4">
            Angka di atas bar = absen/berjadwal per hari.
          </p>
        </div>
      </div>
    </div>
  );
}
