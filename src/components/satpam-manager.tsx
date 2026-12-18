"use client";

import { useCallback, useState } from "react";

type Satpam = {
  id: number;
  nama: string;
  no_hp: string | null;
  kode_unik: string;
  aktif: number;
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
  return data;
}

export default function SatpamManager({ initial }: { initial: Satpam[] }) {
  const [rows, setRows] = useState<Satpam[]>(initial);
  const [nama, setNama] = useState("");
  const [noHp, setNoHp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editHp, setEditHp] = useState("");
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);

  async function salinKode(s: Satpam) {
    let ok = false;
    // Clipboard API hanya ada di konteks aman (https/localhost) — lewat IP http
    // tidak tersedia, jadi siapkan fallback execCommand.
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(s.kode_unik);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = s.kode_unik;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, s.kode_unik.length);
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      document.body.removeChild(ta);
    }
    if (ok) {
      setCopiedId(s.id);
      setTimeout(() => setCopiedId((c) => (c === s.id ? null : c)), 1500);
    } else {
      window.prompt("Salin manual:", s.kode_unik);
    }
  }

  const load = useCallback(async () => {
    try {
      const data = await api<{ data: Satpam[] }>("/api/admin/satpam");
      setRows(data.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat data.");
    }
  }, []);

  async function tambah(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/satpam", {
        method: "POST",
        body: JSON.stringify({ nama, no_hp: noHp }),
      });
      setNama("");
      setNoHp("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function simpanEdit(id: number) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/satpam/${id}`, {
        method: "PUT",
        body: JSON.stringify({ nama: editNama, no_hp: editHp }),
      });
      setEditId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleAktif(s: Satpam) {
    setError(null);
    try {
      await api(`/api/admin/satpam/${s.id}`, {
        method: "PUT",
        body: JSON.stringify({
          nama: s.nama,
          no_hp: s.no_hp,
          aktif: !s.aktif,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status.");
    }
  }

  async function resetKode(s: Satpam) {
    if (!confirm(`Reset kode unik ${s.nama}? Kode lama tidak berlaku lagi.`))
      return;
    setError(null);
    try {
      await api(`/api/admin/satpam/${s.id}/reset-kode`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal reset kode.");
    }
  }

  async function hapus(s: Satpam) {
    if (!confirm(`Hapus data ${s.nama}? Riwayat presensinya ikut terhapus.`))
      return;
    setError(null);
    try {
      await api(`/api/admin/satpam/${s.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={tambah} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="label">Nama satpam</label>
          <input
            className="input"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Budi Santoso"
            required
          />
        </div>
        <div>
          <label className="label">Nomor HP</label>
          <input
            className="input"
            value={noHp}
            onChange={(e) => setNoHp(e.target.value)}
            placeholder="08xxxxxxxxxx"
          />
        </div>
        <button className="btn-primary" disabled={busy}>
          {busy ? "Menyimpan..." : "Tambah Satpam"}
        </button>
      </form>

      {error && (
        <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
          {error}
        </p>
      )}

      <div className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase text-ink3">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">No. HP</th>
              <th className="px-4 py-3">Kode unik</th>
              <th className="px-4 py-3">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-ink4">
                  Belum ada satpam.
                </td>
              </tr>
            )}
            {rows.map((s) => {
              const editing = editId === s.id;
              return (
                <tr key={s.id} className="border-b border-line/60 last:border-0 align-top">
                  <td className="px-4 py-3">
                    {editing ? (
                      <input
                        className="input !py-1.5"
                        value={editNama}
                        onChange={(e) => setEditNama(e.target.value)}
                      />
                    ) : (
                      <span className="font-medium text-ink">{s.nama}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-ink2">
                    {editing ? (
                      <input
                        className="input !py-1.5"
                        value={editHp}
                        onChange={(e) => setEditHp(e.target.value)}
                      />
                    ) : (
                      s.no_hp || "-"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-base tracking-widest text-ok">
                      {shown[s.id] ? s.kode_unik : "••••••"}
                    </span>
                    <div className="mt-1 flex gap-2 text-xs">
                      <button
                        className="text-ink3 underline hover:text-ink"
                        onClick={() =>
                          setShown((p) => ({ ...p, [s.id]: !p[s.id] }))
                        }
                      >
                        {shown[s.id] ? "Sembunyikan" : "Tampilkan"}
                      </button>
                      <button
                        className="text-ink3 underline hover:text-ink"
                        onClick={() => salinKode(s)}
                      >
                        {copiedId === s.id ? "Tersalin" : "Salin"}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2 text-xs">
                      {editing ? (
                        <>
                          <button
                            className="btn-primary !px-3 !py-1.5"
                            onClick={() => simpanEdit(s.id)}
                            disabled={busy}
                          >
                            Simpan
                          </button>
                          <button
                            className="btn-secondary !px-3 !py-1.5"
                            onClick={() => setEditId(null)}
                          >
                            Batal
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="btn-secondary !px-3 !py-1.5"
                            onClick={() => {
                              setEditId(s.id);
                              setEditNama(s.nama);
                              setEditHp(s.no_hp || "");
                            }}
                          >
                            Ubah
                          </button>
                          <button
                            className="btn-secondary !px-3 !py-1.5"
                            onClick={() => resetKode(s)}
                          >
                            Reset kode
                          </button>
                          <button
                            className="btn-secondary !px-3 !py-1.5"
                            onClick={() => toggleAktif(s)}
                          >
                            {s.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            className="btn-danger !px-3 !py-1.5"
                            onClick={() => hapus(s)}
                          >
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
