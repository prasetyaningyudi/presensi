"use client";

import { useEffect, useState } from "react";
import { labelSegmen } from "@/lib/shift-core";
import type { Matriks, SelItem } from "@/lib/rekap";

type Shift = { id: number; nama: string; aktif: number };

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

const LEGENDA: { label: string; kelas: string }[] = [
  { label: "Hadir", kelas: "bg-ok/15 text-ok" },
  { label: "Terlambat", kelas: "bg-late/15 text-late" },
  { label: "Belum pulang", kelas: "bg-warn/15 text-warn" },
  { label: "Belum absen", kelas: "bg-miss/15 text-miss" },
  { label: "Dihapus", kelas: "bg-line/60 text-ink4" },
];

function tint(it: SelItem): string {
  if (it.dihapus) return LEGENDA[4].kelas;
  if (!it.jam_masuk) return LEGENDA[3].kelas;
  if (it.terlambat_menit != null) return LEGENDA[1].kelas;
  if (!it.jam_pulang) return LEGENDA[2].kelas;
  return LEGENDA[0].kelas;
}

function subLabel(it: SelItem): string {
  if (it.dihapus) return "dihapus";
  if (!it.jam_masuk) return "belum absen";
  if (it.terlambat_menit != null) return `telat ${it.terlambat_menit} mnt`;
  if (!it.jam_pulang) return `masuk ${it.jam_masuk.slice(0, 5)}`;
  return `pulang ${it.jam_pulang.slice(0, 5)}`;
}

function BadgeStatus({ it }: { it: SelItem }) {
  const kelas = it.dihapus
    ? "bg-line text-ink2"
    : !it.jam_masuk
      ? "bg-miss/15 text-miss"
      : it.terlambat_menit != null
        ? "bg-late/15 text-late"
        : !it.jam_pulang
          ? "bg-warn/15 text-warn"
          : "bg-ok/15 text-ok";
  const teks = it.dihapus
    ? "Dihapus"
    : !it.jam_masuk
      ? "Belum absen"
      : !it.jam_pulang
        ? "Belum pulang"
        : "Hadir";
  return <span className={`badge ${kelas}`}>{teks}</span>;
}

function bulanIni(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type Detail = {
  item: SelItem;
  tanggal: string;
  hari: string;
  segmenId: number;
};

export default function RekapBulananClient({
  shifts,
  initial,
}: {
  shifts: Shift[];
  initial: { bulan: string; shiftId: number | null; data: Matriks | null };
}) {
  const [bulan, setBulan] = useState(initial.bulan);
  const [shiftId, setShiftId] = useState<number | null>(initial.shiftId);
  const [data, setData] = useState<Matriks | null>(initial.data);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [fotoTampil, setFotoTampil] = useState<"masuk" | "pulang" | null>(
    null
  );

  const sinkron =
    !!data && data.bulan === bulan && data.shift_id === shiftId;

  useEffect(() => {
    if (shiftId == null || sinkron) return;
    let cancelled = false;
    fetch(`/api/admin/rekap-bulanan?bulan=${bulan}&shift_id=${shiftId}`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Gagal memuat rekap.");
        if (!cancelled) {
          setError(null);
          setData(body);
        }
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Gagal memuat rekap.");
      });
    return () => {
      cancelled = true;
    };
  }, [bulan, shiftId, sinkron]);

  function geserBulan(delta: number) {
    const [y, m] = bulan.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setBulan(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    );
  }

  const [yB, mB] = bulan.split("-").map(Number);
  const hariIniStr = bulanIni() === bulan ? new Date().getDate() : -1;

  function bukaDetail(item: SelItem, tanggal: string, hari: string, segmenId: number) {
    setFotoTampil(null);
    setDetail({ item, tanggal, hari, segmenId });
  }

  const segmenDetail = detail
    ? data?.segmen.find((s) => s.id === detail.segmenId)
    : undefined;

  if (shifts.length === 0) {
    return (
      <div className="card">
        <p className="text-sm text-ink4">
          Belum ada shift — buat shift terlebih dahulu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
          {error}
        </p>
      )}

      {/* Kontrol + legenda */}
      <div className="card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink4">Status:</span>
          {LEGENDA.map((l) => (
            <span key={l.label} className={`badge ${l.kelas}`}>
              {l.label}
            </span>
          ))}
          <span className="text-xs text-ink4">klik sel untuk detail</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="input !w-auto !py-2"
            value={shiftId ?? ""}
            onChange={(e) => setShiftId(Number(e.target.value))}
          >
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nama}
                {s.aktif ? " (aktif)" : ""}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn-secondary !px-3 !py-1.5"
              onClick={() => geserBulan(-1)}
              aria-label="Bulan sebelumnya"
            >
              «
            </button>
            <span className="min-w-[130px] text-center text-sm font-medium text-ink">
              {NAMA_BULAN[mB - 1]} {yB}
            </span>
            <button
              type="button"
              className="btn-secondary !px-3 !py-1.5"
              onClick={() => geserBulan(1)}
              aria-label="Bulan berikutnya"
            >
              »
            </button>
          </div>
          <a
            className="btn-secondary !px-2.5 !py-1.5 text-xs"
            href={`/api/admin/rekap-bulanan?bulan=${bulan}${
              shiftId != null ? `&shift_id=${shiftId}` : ""
            }&format=csv`}
          >
            Export CSV
          </a>
        </div>
      </div>

      {data && (
        <p className="text-xs text-ink4">
          Hadir {data.ringkasan.hadir} · Terlambat{" "}
          {data.ringkasan.terlambat} · Belum pulang{" "}
          {data.ringkasan.belum_pulang} · Belum absen{" "}
          {data.ringkasan.belum_absen}
          {data.ringkasan.dihapus > 0
            ? ` · Dihapus ${data.ringkasan.dihapus}`
            : ""}
          {` · Total jadwal ${data.ringkasan.total}`}
        </p>
      )}

      <div className="card overflow-x-auto !p-0">
        {!sinkron && !error ? (
          <p className="px-4 py-6 text-center text-sm text-ink4">
            Memuat...
          </p>
        ) : !sinkron ? (
          <p className="px-4 py-6 text-center text-sm text-ink4">
            Data gagal dimuat — lihat pesan di atas.
          </p>
        ) : data.segmen.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink4">
            Tidak ada segmen shift untuk ditampilkan.
          </p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-ink3">
              <tr>
                <th className="px-3 py-2.5">Tanggal</th>
                {data.segmen.map((s) => (
                  <th key={s.id} className="px-3 py-2.5 font-mono">
                    {labelSegmen(s)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.hari.map((t) => {
                const ini = t.tgl === hariIniStr;
                return (
                  <tr
                    key={t.tanggal}
                    className={`border-b border-line/60 last:border-0 ${
                      ini ? "bg-sunken" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-3 py-2 align-top text-ink2">
                      <span className="text-ink4">{t.hari},</span>{" "}
                      {t.tgl}
                      {ini && (
                        <span className="badge ml-1.5 bg-ok/20 text-ok">
                          hari ini
                        </span>
                      )}
                    </td>
                    {data.segmen.map((s) => {
                      const items = data.sel[`${s.id}|${t.tanggal}`];
                      return (
                        <td key={s.id} className="px-2 py-1.5 align-top">
                          {items && items.length ? (
                            <div className="space-y-1">
                              {items.map((it) => (
                                <button
                                  key={it.satpam_id}
                                  type="button"
                                  onClick={() =>
                                    bukaDetail(it, t.tanggal, t.hari, s.id)
                                  }
                                  className={`w-full rounded-lg px-2 py-1 text-left text-xs transition-opacity duration-100 hover:opacity-80 ${tint(it)}`}
                                >
                                  <span className="block font-medium leading-snug">
                                    {it.nama}
                                  </span>
                                  <span className="block text-[10px] opacity-80">
                                    {subLabel(it)}
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="block rounded-lg border border-dashed border-line px-2 py-1 text-center text-xs text-ink4">
                              —
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal detail */}
      {detail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setDetail(null)}
        >
          <div
            className="card max-h-full w-full max-w-md space-y-3 overflow-y-auto !p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-ink">
                  {detail.item.nama}
                </h3>
                <p className="text-xs text-ink3">
                  {detail.hari}, {detail.tanggal}
                  {segmenDetail
                    ? ` · ${labelSegmen(segmenDetail)}`
                    : ""}
                </p>
              </div>
              <BadgeStatus it={detail.item} />
            </div>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-ink4">Jadwal</dt>
              <dd className="font-mono text-ink2">
                {detail.item.jadwal_masuk}–{detail.item.jadwal_pulang}
              </dd>
              <dt className="text-ink4">Jam masuk</dt>
              <dd className="font-mono text-ink2">
                {detail.item.jam_masuk || "-"}
              </dd>
              <dt className="text-ink4">Jam pulang</dt>
              <dd className="font-mono text-ink2">
                {detail.item.jam_pulang || "-"}
              </dd>
              <dt className="text-ink4">Telat</dt>
              <dd
                className={
                  detail.item.terlambat_menit != null
                    ? "font-medium text-late"
                    : "text-ink2"
                }
              >
                {detail.item.terlambat_menit != null
                  ? `${detail.item.terlambat_menit} menit`
                  : "-"}
              </dd>
              {detail.item.catatan_masuk && (
                <>
                  <dt className="text-ink4">Catatan masuk</dt>
                  <dd className="text-ink2">
                    {detail.item.catatan_masuk}
                  </dd>
                </>
              )}
              {detail.item.catatan_pulang && (
                <>
                  <dt className="text-ink4">Catatan pulang</dt>
                  <dd className="text-ink2">
                    {detail.item.catatan_pulang}
                  </dd>
                </>
              )}
            </dl>

            <div className="flex flex-wrap gap-2">
              {detail.item.foto_masuk && (
                <button
                  type="button"
                  className="btn-secondary !px-2.5 !py-1 text-xs"
                  onClick={() =>
                    setFotoTampil(fotoTampil === "masuk" ? null : "masuk")
                  }
                >
                  {fotoTampil === "masuk" ? "Sembunyikan foto" : "Foto masuk"}
                </button>
              )}
              {detail.item.foto_pulang && (
                <button
                  type="button"
                  className="btn-secondary !px-2.5 !py-1 text-xs"
                  onClick={() =>
                    setFotoTampil(fotoTampil === "pulang" ? null : "pulang")
                  }
                >
                  {fotoTampil === "pulang" ? "Sembunyikan foto" : "Foto pulang"}
                </button>
              )}
              {detail.item.lat_masuk != null &&
                detail.item.lng_masuk != null && (
                  <a
                    href={`https://www.google.com/maps?q=${detail.item.lat_masuk},${detail.item.lng_masuk}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary !px-2.5 !py-1 text-xs"
                  >
                    Peta masuk
                  </a>
                )}
              {detail.item.lat_pulang != null &&
                detail.item.lng_pulang != null && (
                  <a
                    href={`https://www.google.com/maps?q=${detail.item.lat_pulang},${detail.item.lng_pulang}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary !px-2.5 !py-1 text-xs"
                  >
                    Peta pulang
                  </a>
                )}
            </div>

            {fotoTampil &&
              (fotoTampil === "masuk"
                ? detail.item.foto_masuk
                : detail.item.foto_pulang) && (
                <img
                  src={`/api/admin/foto/${
                    fotoTampil === "masuk"
                      ? detail.item.foto_masuk
                      : detail.item.foto_pulang
                  }`}
                  alt={`Foto ${fotoTampil}`}
                  className="mx-auto max-h-[50vh] w-auto rounded-lg"
                />
              )}

            <button
              type="button"
              className="btn-secondary w-full"
              onClick={() => setDetail(null)}
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
