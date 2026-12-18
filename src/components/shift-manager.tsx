"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { labelSegmen, validasiSegmen, type ShiftHeader } from "@/lib/shift-core";

type Satpam = {
  id: number;
  nama: string;
  aktif: number;
};

type JadwalRow = {
  segmen_id: number;
  tanggal: string;
  satpam_id: number;
  nama: string;
};

type SegmenForm = {
  id?: number;
  nama: string;
  jam_mulai: string;
  jam_selesai: string;
};

const NAMA_HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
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

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
  return data;
}

function segmenAwal(): SegmenForm[] {
  return [
    { nama: "Pagi", jam_mulai: "06:00", jam_selesai: "14:00" },
    { nama: "Siang", jam_mulai: "14:00", jam_selesai: "22:00" },
    { nama: "Malam", jam_mulai: "22:00", jam_selesai: "06:00" },
  ];
}

export default function ShiftManager() {
  const [shifts, setShifts] = useState<ShiftHeader[]>([]);
  const [toleransi, setToleransi] = useState(15);
  const [satpam, setSatpam] = useState<Satpam[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Form shift (tambah/ubah)
  const [editId, setEditId] = useState<number | null>(null);
  const [nama, setNama] = useState("");
  const [segmen, setSegmen] = useState<SegmenForm[]>(segmenAwal());

  // Toleransi
  const [tolInput, setTolInput] = useState("15");

  // Jadwal
  const now = new Date();
  const [bulan, setBulan] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  );
  const [jadwalShiftId, setJadwalShiftId] = useState<number | null>(null);
  const [jadwal, setJadwal] = useState<Record<string, number[]>>({});
  const [editor, setEditor] = useState<{
    segmen_id: number;
    tanggal: string;
  } | null>(null);
  const [editorPilih, setEditorPilih] = useState<number[]>([]);

  const load = useCallback(async () => {
    try {
      const [d, s] = await Promise.all([
        api<{ data: ShiftHeader[]; toleransi: number }>("/api/admin/shift"),
        api<{ data: Satpam[] }>("/api/admin/satpam"),
      ]);
      setShifts(d.data);
      setToleransi(d.toleransi);
      setTolInput(String(d.toleransi));
      setSatpam(s.data);
      setJadwalShiftId((prev) => {
        if (prev !== null && d.data.some((x) => x.id === prev)) return prev;
        const aktif = d.data.find((x) => x.aktif);
        return aktif?.id ?? d.data[0]?.id ?? null;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<{ data: ShiftHeader[]; toleransi: number }>("/api/admin/shift"),
      api<{ data: Satpam[] }>("/api/admin/satpam"),
    ])
      .then(([d, s]) => {
        if (cancelled) return;
        setShifts(d.data);
        setToleransi(d.toleransi);
        setTolInput(String(d.toleransi));
        setSatpam(s.data);
        setJadwalShiftId((prev) => {
          if (prev !== null && d.data.some((x) => x.id === prev)) return prev;
          const aktif = d.data.find((x) => x.aktif);
          return aktif?.id ?? d.data[0]?.id ?? null;
        });
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Gagal memuat data.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api<{ data: JadwalRow[] }>(`/api/admin/shift/jadwal?bulan=${bulan}`)
      .then((d) => {
        if (cancelled) return;
        const map: Record<string, number[]> = {};
        for (const r of d.data) {
          const k = `${r.segmen_id}|${r.tanggal}`;
          (map[k] ||= []).push(r.satpam_id);
        }
        setJadwal(map);
      })
      .catch((e) => {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Gagal memuat jadwal.");
      });
    return () => {
      cancelled = true;
    };
  }, [bulan]);

  function pesan(e: unknown, fallback: string) {
    setError(e instanceof Error ? e.message : fallback);
    setOk(null);
  }

  async function simpanShift(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    const salah = validasiSegmen(segmen);
    if (salah) {
      setError(salah);
      return;
    }
    setBusy(true);
    try {
      if (editId === null) {
        await api("/api/admin/shift", {
          method: "POST",
          body: JSON.stringify({ nama, segmen }),
        });
        setOk("Shift baru tersimpan.");
      } else {
        await api(`/api/admin/shift/${editId}`, {
          method: "PUT",
          body: JSON.stringify({ nama, segmen }),
        });
        setOk("Shift tersimpan.");
      }
      setEditId(null);
      setNama("");
      setSegmen(segmenAwal());
      await load();
    } catch (err) {
      pesan(err, "Gagal menyimpan shift.");
    } finally {
      setBusy(false);
    }
  }

  async function aktifkan(s: ShiftHeader) {
    setError(null);
    setOk(null);
    setBusy(true);
    try {
      await api(`/api/admin/shift/${s.id}`, {
        method: "PUT",
        body: JSON.stringify({ aktif: true }),
      });
      setOk(`Shift "${s.nama}" diaktifkan untuk proses presensi.`);
      await load();
    } catch (err) {
      pesan(err, "Gagal mengaktifkan shift.");
    } finally {
      setBusy(false);
    }
  }

  async function nonaktifkan(s: ShiftHeader) {
    setError(null);
    setOk(null);
    setBusy(true);
    try {
      await api(`/api/admin/shift/${s.id}`, {
        method: "PUT",
        body: JSON.stringify({ aktif: false }),
      });
      await load();
    } catch (err) {
      pesan(err, "Gagal menonaktifkan shift.");
    } finally {
      setBusy(false);
    }
  }

  async function hapusShift(s: ShiftHeader) {
    if (
      !confirm(
        `Hapus shift "${s.nama}"? Seluruh jadwal berjaga pada shift ini ikut terhapus.`
      )
    )
      return;
    setError(null);
    setOk(null);
    setBusy(true);
    try {
      await api(`/api/admin/shift/${s.id}`, { method: "DELETE" });
      if (editId === s.id) {
        setEditId(null);
        setNama("");
        setSegmen(segmenAwal());
      }
      setOk("Shift dihapus.");
      await load();
    } catch (err) {
      pesan(err, "Gagal menghapus shift.");
    } finally {
      setBusy(false);
    }
  }

  async function simpanToleransi(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOk(null);
    setBusy(true);
    try {
      await api("/api/admin/shift/atur", {
        method: "PUT",
        body: JSON.stringify({ toleransi_menit: Number(tolInput) }),
      });
      setOk("Toleransi tersimpan.");
      await load();
    } catch (err) {
      pesan(err, "Gagal menyimpan toleransi.");
    } finally {
      setBusy(false);
    }
  }

  const shiftJadwal = useMemo(
    () => shifts.find((s) => s.id === jadwalShiftId) ?? null,
    [shifts, jadwalShiftId]
  );

  const tanggalBulan = useMemo(() => {
    const [y, m] = bulan.split("-").map(Number);
    const jumlah = new Date(y, m, 0).getDate();
    return Array.from({ length: jumlah }, (_, i) => {
      const d = new Date(y, m - 1, i + 1);
      return {
        tanggal: `${bulan}-${String(i + 1).padStart(2, "0")}`,
        hari: NAMA_HARI[(d.getDay() + 6) % 7],
        tgl: i + 1,
      };
    });
  }, [bulan]);

  function geserBulan(delta: number) {
    const [y, m] = bulan.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setBulan(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    );
  }

  function bukaEditor(segmenId: number, tanggal: string) {
    setEditor({ segmen_id: segmenId, tanggal });
    setEditorPilih(jadwal[`${segmenId}|${tanggal}`] ?? []);
  }

  async function simpanSel() {
    if (!editor) return;
    setError(null);
    setBusy(true);
    try {
      await api("/api/admin/shift/jadwal", {
        method: "PUT",
        body: JSON.stringify({
          segmen_id: editor.segmen_id,
          tanggal: editor.tanggal,
          satpam_ids: editorPilih,
        }),
      });
      const k = `${editor.segmen_id}|${editor.tanggal}`;
      setJadwal((p) => {
        const n = { ...p };
        if (editorPilih.length) n[k] = editorPilih;
        else delete n[k];
        return n;
      });
      setEditor(null);
    } catch (err) {
      pesan(err, "Gagal menyimpan jadwal.");
    } finally {
      setBusy(false);
    }
  }

  const satpamAktif = satpam.filter((s) => s.aktif);
  const [yBulan, mBulan] = bulan.split("-").map(Number);

  function ubahSegmen(idx: number, patch: Partial<SegmenForm>) {
    setSegmen((p) => p.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
          {error}
        </p>
      )}
      {ok && (
        <p className="rounded-lg bg-ok/15 px-3 py-2 text-sm text-ok">
          {ok}
        </p>
      )}

      {/* Daftar shift + form */}
      <div className="grid gap-4 lg:grid-cols-[1fr_480px]">
        <div className="card space-y-3">
          <div>
            <h2 className="font-semibold text-ink">Daftar Shift</h2>
            <p className="text-sm text-ink3">
              Satu shift aktif berlaku untuk proses presensi. Segmen jam harus
              total 24 jam.
            </p>
          </div>
          {shifts.length === 0 && (
            <p className="text-sm text-ink4">Belum ada shift.</p>
          )}
          {shifts.map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-line/70 bg-sunken p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{s.nama}</span>
                  {s.aktif ? (
                    <span className="badge bg-ok/20 text-ok">
                      AKTIF
                    </span>
                  ) : (
                    <span className="badge bg-line text-ink3">
                      nonaktif
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {!s.aktif ? (
                    <button
                      className="btn-primary !px-3 !py-1.5"
                      disabled={busy}
                      onClick={() => aktifkan(s)}
                    >
                      Aktifkan
                    </button>
                  ) : (
                    <button
                      className="btn-secondary !px-3 !py-1.5"
                      disabled={busy}
                      onClick={() => nonaktifkan(s)}
                    >
                      Nonaktifkan
                    </button>
                  )}
                  <button
                    className="btn-secondary !px-3 !py-1.5"
                    onClick={() => {
                      setEditId(s.id);
                      setNama(s.nama);
                      setSegmen(
                        s.segmen.map((x) => ({
                          id: x.id,
                          nama: x.nama ?? "",
                          jam_mulai: x.jam_mulai,
                          jam_selesai: x.jam_selesai,
                        }))
                      );
                      setError(null);
                      setOk(null);
                    }}
                  >
                    Ubah
                  </button>
                  <button
                    className="btn-danger !px-3 !py-1.5"
                    disabled={busy}
                    onClick={() => hapusShift(s)}
                  >
                    Hapus
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {s.segmen.map((x) => (
                  <span
                    key={x.id}
                    className="rounded-md bg-line px-2 py-0.5 font-mono text-xs text-ink2"
                  >
                    {labelSegmen(x)}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={simpanShift} className="card space-y-3 self-start">
          <div>
            <h2 className="font-semibold text-ink">
              {editId === null ? "Tambah Shift" : "Ubah Shift"}
            </h2>
            <p className="text-sm text-ink3">
              Bagi 24 jam menjadi segmen berjaga.
            </p>
          </div>
          <div>
            <label className="label">Nama shift</label>
            <input
              className="input"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Shift Harian"
              required
            />
          </div>
          <div>
            <label className="label">Segmen jam (total 24 jam)</label>
            <div className="space-y-2">
              {segmen.map((s, i) => (
                <div key={i} className="space-y-1.5 rounded-xl border border-line bg-sunken p-2">
                  <div className="flex items-center gap-2">
                    <label className="w-16 shrink-0 text-xs text-ink3" htmlFor={`segmen-nama-${i}`}>
                      Nama
                    </label>
                    <input
                      id={`segmen-nama-${i}`}
                      className="input !py-1.5 flex-1"
                      value={s.nama}
                      onChange={(e) => ubahSegmen(i, { nama: e.target.value })}
                      placeholder="Pagi / Siang / Malam (opsional)"
                      maxLength={40}
                    />
                    <button
                      type="button"
                      className="btn-danger !px-2.5 !py-1.5 text-xs"
                      onClick={() =>
                        setSegmen((p) => p.filter((_, j) => j !== i))
                      }
                      aria-label="Hapus segmen"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pl-[72px]">
                    <input
                      className="input font-mono !py-1.5"
                      type="time"
                      value={s.jam_mulai}
                      onChange={(e) => ubahSegmen(i, { jam_mulai: e.target.value })}
                      required
                    />
                    <span className="text-ink4">–</span>
                    <input
                      className="input font-mono !py-1.5"
                      type="time"
                      value={s.jam_selesai}
                      onChange={(e) =>
                        ubahSegmen(i, { jam_selesai: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn-secondary mt-2 !py-1.5 text-xs"
              onClick={() =>
                setSegmen((p) => [
                  ...p,
                  { nama: "", jam_mulai: "00:00", jam_selesai: "00:00" },
                ])
              }
            >
              + Tambah segmen
            </button>
            <p className="mt-1 text-xs text-ink4">
              Gunakan 00:00 sebagai akhir hari (mis. 18:00–00:00). Segmen lintas
              malam boleh (mis. 22:00–06:00).
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" disabled={busy}>
              {busy ? "Menyimpan..." : editId === null ? "Tambah Shift" : "Simpan"}
            </button>
            {editId !== null && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEditId(null);
                  setNama("");
                  setSegmen(segmenAwal());
                  setError(null);
                  setOk(null);
                }}
              >
                Batal
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Toleransi */}
      <form onSubmit={simpanToleransi} className="card flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label className="label">Toleransi absen (menit)</label>
          <input
            className="input"
            type="number"
            min={0}
            max={600}
            value={tolInput}
            onChange={(e) => setTolInput(e.target.value)}
          />
          <p className="mt-1 text-xs text-ink4">
            Absen masuk lebih awal / pulang lebih lambat masih diterima dalam
            rentang ini dari jadwal segmen.
          </p>
        </div>
        <button className="btn-primary" disabled={busy}>
          Simpan Toleransi
        </button>
        <p className="text-xs text-ink4">
          Berlaku sekarang: <span className="text-ink2">{toleransi} menit</span>
        </p>
      </form>

      {/* Jadwal berjaga */}
      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink">Jadwal Berjaga</h2>
            <p className="text-sm text-ink3">
              Klik sel untuk mengatur petugas per tanggal &amp; segmen.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="input !w-auto !py-2"
              value={jadwalShiftId ?? ""}
              onChange={(e) => setJadwalShiftId(Number(e.target.value))}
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
                {NAMA_BULAN[mBulan - 1]} {yBulan}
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
          </div>
        </div>

        {!shiftJadwal ? (
          <p className="text-sm text-ink4">
            Belum ada shift — buat shift terlebih dahulu.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-ink3">
                <tr>
                  <th className="px-3 py-2.5">Tanggal</th>
                  {shiftJadwal.segmen.map((s) => (
                    <th key={s.id} className="px-3 py-2.5 font-mono">
                      {labelSegmen(s)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tanggalBulan.map((t) => (
                  <tr
                    key={t.tanggal}
                    className="border-b border-line/60 last:border-0"
                  >
                    <td className="whitespace-nowrap px-3 py-2 text-ink2">
                      <span className="text-ink4">{t.hari},</span>{" "}
                      {t.tgl}
                    </td>
                    {shiftJadwal.segmen.map((s) => {
                      const ids = jadwal[`${s.id}|${t.tanggal}`] ?? [];
                      const names = ids
                        .map((id) => satpam.find((x) => x.id === id)?.nama)
                        .filter(Boolean);
                      return (
                        <td key={s.id} className="px-2 py-1.5 align-top">
                          <button
                            type="button"
                            onClick={() => bukaEditor(s.id, t.tanggal)}
                            className={`w-full rounded-lg px-2 py-1.5 text-left text-xs transition ${
                              ids.length
                                ? "bg-ok/15 text-ok hover:bg-ok/25"
                                : "border border-dashed border-line text-ink4 hover:border-ink4 hover:text-ink3"
                            }`}
                          >
                            {ids.length ? (
                              <span className="block leading-snug">
                                {names.join(", ")}
                              </span>
                            ) : (
                              "— kosong —"
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Editor sel */}
      {editor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setEditor(null)}
        >
          <div
            className="card w-full max-w-sm space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-semibold text-ink">Atur Petugas</h3>
              <p className="text-sm text-ink3">
                {editor.tanggal} ·{" "}
                {(() => {
                  const s = shiftJadwal?.segmen.find(
                    (x) => x.id === editor.segmen_id
                  );
                  return s ? labelSegmen(s) : "";
                })()}
              </p>
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {satpamAktif.length === 0 && (
                <p className="text-sm text-ink4">
                  Tidak ada satpam aktif.
                </p>
              )}
              {satpamAktif.map((s) => {
                const dicentang = editorPilih.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                      dicentang
                        ? "border-accent bg-ok/15 text-ok"
                        : "border-line bg-sunken text-ink2 hover:border-ink4"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={dicentang}
                      onChange={() =>
                        setEditorPilih((p) =>
                          dicentang
                            ? p.filter((x) => x !== s.id)
                            : [...p, s.id]
                        )
                      }
                    />
                    {s.nama}
                  </label>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                onClick={simpanSel}
                disabled={busy}
              >
                {busy ? "Menyimpan..." : "Simpan"}
              </button>
              <button
                className="btn-secondary"
                onClick={() => setEditor(null)}
                disabled={busy}
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
