"use client";

import { useEffect, useState } from "react";

type Row = {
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
  status: string;
};

type Ringkasan = {
  total: number;
  hadir: number;
  terlambat: number;
  belum_pulang: number;
  belum_absen: number;
  persen_hadir: number;
};

const OPSI_STATUS: { v: string; label: string }[] = [
  { v: "", label: "Semua status" },
  { v: "hadir", label: "Hadir" },
  { v: "terlambat", label: "Terlambat" },
  { v: "belum_pulang", label: "Belum pulang" },
  { v: "belum_absen", label: "Belum absen" },
];

function p2(n: number) {
  return String(n).padStart(2, "0");
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

function tanggalStr(d: Date) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

function Badge({ status }: { status: string }) {
  const style =
    status === "Hadir"
      ? "bg-ok/15 text-ok"
      : status === "Belum pulang"
        ? "bg-warn/15 text-warn"
        : status === "Dihapus"
          ? "bg-miss/15 text-miss"
          : "bg-line text-ink3";
  return <span className={`badge ${style}`}>{status}</span>;
}

function petaUrl(lat: number, lng: number) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

async function ambilRekap(
  d: string,
  s: string,
  fs: string,
  st: string,
  hs: boolean
): Promise<{ data: Row[]; ringkasan: Ringkasan }> {
  const qs = new URLSearchParams({ dari: d, sampai: s });
  if (fs) qs.set("satpam_id", fs);
  if (st) qs.set("status", st);
  if (hs) qs.set("hapus", "1");
  const res = await fetch(`/api/admin/rekap?${qs.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Gagal memuat rekap.");
  return data;
}

function qsRekap(
  d: string,
  s: string,
  fs: string,
  st: string,
  hs: boolean,
  csv: boolean
) {
  const qs = new URLSearchParams({ dari: d, sampai: s });
  if (fs) qs.set("satpam_id", fs);
  if (st) qs.set("status", st);
  if (hs) qs.set("hapus", "1");
  if (csv) qs.set("format", "csv");
  return qs.toString();
}

export default function RekapClient({
  satpam,
}: {
  satpam: { id: number; nama: string }[];
}) {
  const [dari, setDari] = useState(todayStr());
  const [sampai, setSampai] = useState(todayStr());
  const [filterSatpam, setFilterSatpam] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [tampilHapus, setTampilHapus] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [ringkasan, setRingkasan] = useState<Ringkasan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [foto, setFoto] = useState<{ url: string; label: string } | null>(
    null
  );

  async function muat(
    d: string,
    s: string,
    fs: string,
    st: string,
    hs: boolean
  ) {
    setLoading(true);
    setError(null);
    try {
      const r = await ambilRekap(d, s, fs, st, hs);
      setRows(r.data);
      setRingkasan(r.ringkasan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat rekap.");
    } finally {
      setLoading(false);
    }
  }

  function muatSekarang() {
    muat(dari, sampai, filterSatpam, filterStatus, tampilHapus);
  }

  function setRentang(d: string, s: string) {
    setDari(d);
    setSampai(s);
    muat(d, s, filterSatpam, filterStatus, tampilHapus);
  }

  function quickRange(jenis: "hari" | "7hari" | "bulan") {
    const now = new Date();
    if (jenis === "hari") {
      const t = tanggalStr(now);
      setRentang(t, t);
    } else if (jenis === "7hari") {
      const mulai = new Date(now);
      mulai.setDate(mulai.getDate() - 6);
      setRentang(tanggalStr(mulai), tanggalStr(now));
    } else {
      const mulai = new Date(now.getFullYear(), now.getMonth(), 1);
      setRentang(tanggalStr(mulai), tanggalStr(now));
    }
  }

  async function hapusAbsen(r: Row) {
    if (
      !confirm(
        `Hapus absensi ${r.nama} tanggal ${r.tanggal}? Data disimpan sebagai terhapus dan bisa dipulihkan.`
      )
    )
      return;
    setError(null);
    try {
      const res = await fetch("/api/admin/absen", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ satpam_id: r.satpam_id, tanggal: r.tanggal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus absensi.");
      await muat(dari, sampai, filterSatpam, filterStatus, tampilHapus);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus absensi.");
    }
  }

  async function pulihkanAbsen(r: Row) {
    setError(null);
    try {
      const res = await fetch("/api/admin/absen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ satpam_id: r.satpam_id, tanggal: r.tanggal }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memulihkan absensi.");
      await muat(dari, sampai, filterSatpam, filterStatus, tampilHapus);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memulihkan absensi."
      );
    }
  }

  useEffect(() => {
    let cancelled = false;
    ambilRekap(todayStr(), todayStr(), "", "", false)
      .then((r) => {
        if (cancelled) return;
        setRows(r.data);
        setRingkasan(r.ringkasan);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Gagal memuat rekap.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const kartu = ringkasan
    ? [
        { label: "Hadir", value: ringkasan.hadir, tone: "text-ok" },
        {
          label: "Terlambat",
          value: ringkasan.terlambat,
          tone: "text-late",
        },
        {
          label: "Belum pulang",
          value: ringkasan.belum_pulang,
          tone: "text-warn",
        },
        {
          label: "Belum absen",
          value: ringkasan.belum_absen,
          tone: "text-ink3",
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <form
        className="card space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          muatSekarang();
        }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="label">Dari tanggal</label>
            <input
              type="date"
              className="input"
              value={dari}
              onChange={(e) => setDari(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Sampai tanggal</label>
            <input
              type="date"
              className="input"
              value={sampai}
              onChange={(e) => setSampai(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Satpam</label>
            <select
              className="input"
              value={filterSatpam}
              onChange={(e) => setFilterSatpam(e.target.value)}
            >
              <option value="">Semua satpam</option>
              {satpam.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                muat(dari, sampai, filterSatpam, e.target.value, tampilHapus);
              }}
            >
              {OPSI_STATUS.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-ink2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-emerald-600"
              checked={tampilHapus}
              onChange={(e) => {
                setTampilHapus(e.target.checked);
                muat(dari, sampai, filterSatpam, filterStatus, e.target.checked);
              }}
            />
            Tampilkan yang dihapus
          </label>
          <button className="btn-primary" disabled={loading}>
            {loading ? "Memuat..." : "Tampilkan"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink4">Cepat:</span>
          <button
            type="button"
            className="btn-secondary !px-2.5 !py-1 text-xs"
            onClick={() => quickRange("hari")}
            disabled={loading}
          >
            Hari ini
          </button>
          <button
            type="button"
            className="btn-secondary !px-2.5 !py-1 text-xs"
            onClick={() => quickRange("7hari")}
            disabled={loading}
          >
            7 hari
          </button>
          <button
            type="button"
            className="btn-secondary !px-2.5 !py-1 text-xs"
            onClick={() => quickRange("bulan")}
            disabled={loading}
          >
            Bulan ini
          </button>
          <a
            className="btn-secondary !px-2.5 !py-1 text-xs"
            href={`/api/admin/rekap?${qsRekap(
              dari,
              sampai,
              filterSatpam,
              filterStatus,
              tampilHapus,
              true
            )}`}
          >
            Export CSV
          </a>
        </div>
      </form>

      {error && (
        <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
          {error}
        </p>
      )}

      {ringkasan && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kartu.map((s) => (
              <div key={s.label} className="card !p-4">
                <p className="text-xs text-ink3">{s.label}</p>
                <p className={`mt-1 text-3xl font-bold ${s.tone}`}>
                  {s.value}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink4">
            Total {ringkasan.total} baris berjadwal · Kehadiran{" "}
            {ringkasan.persen_hadir}%
            {filterStatus
              ? " · ringkasan dihitung dari semua baris tanpa filter status"
              : ""}
          </p>
        </div>
      )}

      <div className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[1040px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-ink3">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">Tanggal</th>
              <th className="px-4 py-3">Jadwal</th>
              <th className="px-4 py-3">Masuk</th>
              <th className="px-4 py-3">Foto</th>
              <th className="px-4 py-3">Pulang</th>
              <th className="px-4 py-3">Foto</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-ink4">
                  Tidak ada data.
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr
                key={`${r.satpam_id}-${r.tanggal}-${i}`}
                className={`border-b border-line/60 last:border-0 ${
                  r.dihapus ? "opacity-50" : ""
                }`}
              >
                <td className="px-4 py-3 font-medium text-ink">{r.nama}</td>
                <td className="px-4 py-3 text-ink2">
                  {new Date(r.tanggal + "T00:00:00").toLocaleDateString(
                    "id-ID",
                    { day: "2-digit", month: "short", year: "numeric" }
                  )}
                </td>
                <td className="px-4 py-3 text-ink2">
                  {r.jadwal_masuk ? (
                    <>
                      {r.nama_segmen && (
                        <span className="block text-xs text-ink4">
                          {r.nama_segmen}
                        </span>
                      )}
                      <span className="font-mono text-xs">
                        {r.jadwal_masuk}–{r.jadwal_pulang}
                      </span>
                    </>
                  ) : (
                    <span className="text-ink4">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-ink2">
                  <span className="font-mono">{r.jam_masuk || "-"}</span>
                  {r.terlambat_menit != null && (
                    <span className="badge ml-1.5 bg-late/15 text-late">
                      Telat {r.terlambat_menit} mnt
                    </span>
                  )}
                  {r.lat_masuk != null && r.lng_masuk != null && (
                    <a
                      href={petaUrl(r.lat_masuk, r.lng_masuk)}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-1.5 text-xs text-info hover:underline"
                    >
                      peta
                    </a>
                  )}
                  {r.catatan_masuk && (
                    <span className="block text-xs text-ink4">
                      {r.catatan_masuk}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {r.foto_masuk ? (
                    <button
                      className="text-ok underline hover:text-ok"
                      onClick={() =>
                        setFoto({
                          url: `/api/admin/foto/${r.foto_masuk}`,
                          label: `Foto masuk — ${r.nama}, ${r.tanggal}`,
                        })
                      }
                    >
                      lihat
                    </button>
                  ) : (
                    <span className="text-ink4">-</span>
                  )}
                </td>
                <td className="px-4 py-3 text-ink2">
                  <span className="font-mono">{r.jam_pulang || "-"}</span>
                  {r.lat_pulang != null && r.lng_pulang != null && (
                    <a
                      href={petaUrl(r.lat_pulang, r.lng_pulang)}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-1.5 text-xs text-info hover:underline"
                    >
                      peta
                    </a>
                  )}
                  {r.catatan_pulang && (
                    <span className="block text-xs text-ink4">
                      {r.catatan_pulang}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {r.foto_pulang ? (
                    <button
                      className="text-ok underline hover:text-ok"
                      onClick={() =>
                        setFoto({
                          url: `/api/admin/foto/${r.foto_pulang}`,
                          label: `Foto pulang — ${r.nama}, ${r.tanggal}`,
                        })
                      }
                    >
                      lihat
                    </button>
                  ) : (
                    <span className="text-ink4">-</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge status={r.dihapus ? "Dihapus" : r.status} />
                </td>
                <td className="px-4 py-3">
                  {r.dihapus ? (
                    <button
                      className="btn-secondary !px-2.5 !py-1 text-xs"
                      disabled={loading}
                      onClick={() => pulihkanAbsen(r)}
                    >
                      Pulihkan
                    </button>
                  ) : r.jam_masuk || r.jam_pulang ? (
                    <button
                      className="btn-danger !px-2.5 !py-1 text-xs"
                      disabled={loading}
                      onClick={() => hapusAbsen(r)}
                    >
                      Hapus
                    </button>
                  ) : (
                    <span className="text-ink4">-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {foto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setFoto(null)}
        >
          <div
            className="card max-h-full w-full max-w-lg space-y-3 overflow-y-auto !p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm text-ink2">{foto.label}</p>
            <img
              src={foto.url}
              alt={foto.label}
              className="mx-auto max-h-[70vh] w-auto rounded-lg"
            />
            <button className="btn-secondary w-full" onClick={() => setFoto(null)}>
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
