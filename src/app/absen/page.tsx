"use client";

import Link from "next/link";
import ThemeToggle from "@/components/theme-toggle";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type Status = "belum" | "sudah_masuk" | "selesai";
type SatpamInfo = { id: number; nama: string; no_hp: string | null };

type Verifikasi = {
  token: string;
  satpam: SatpamInfo;
  status: Status;
  jam_masuk: string | null;
  jam_pulang: string | null;
  jadwal: {
    shift: string;
    segmen: string | null;
    jam_mulai: string;
    jam_selesai: string;
    tanggal: string;
  } | null;
  bisa_masuk: boolean;
  alasan_masuk: string | null;
  mode_masuk: string | null;
  bisa_pulang: boolean;
  alasan_pulang: string | null;
  mode_pulang: string | null;
  fitur: { kamera: boolean; gps: boolean };
};

type Gps = { lat: number; lng: number; accuracy?: number };

type Screen = "kode" | "aksi" | "kamera" | "proses" | "sukses";

function todayIndo() {
  return new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const emptySubscribe = () => () => {};

const subscribeJam = (cb: () => void) => {
  const t = setInterval(cb, 1000);
  return () => clearInterval(t);
};

const getJamSekarang = () =>
  new Date().toLocaleTimeString("id-ID", { hour12: false });

function pesanKameraError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    name === "SecurityError"
  ) {
    return "Izin kamera ditolak. Izinkan kamera di pengaturan browser, lalu coba lagi.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Kamera tidak ditemukan di perangkat ini.";
  }
  if (
    name === "NotReadableError" ||
    name === "AbortError" ||
    name === "TrackStartError"
  ) {
    return "Kamera sedang dipakai aplikasi lain. Tutup aplikasi lain lalu coba lagi.";
  }
  if (name === "OverconstrainedError") {
    return "Pengaturan kamera tidak didukung perangkat ini.";
  }
  return "Kamera tidak dapat dibuka. Presensi tetap bisa dilanjutkan tanpa foto.";
}

export default function AbsenPage() {
  const [screen, setScreen] = useState<Screen>("kode");
  const [kode, setKode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<Verifikasi | null>(null);
  const [jenis, setJenis] = useState<"masuk" | "pulang">("masuk");
  const [foto, setFoto] = useState<string | null>(null);
  const [gps, setGps] = useState<Gps | null>(null);
  const [gpsInfo, setGpsInfo] = useState<string | null>(null);
  const [pesan, setPesan] = useState<string | null>(null);
  const [hasilJam, setHasilJam] = useState<string | null>(null);
  const [terlambatMnt, setTerlambatMnt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [kameraDitolak, setKameraDitolak] = useState(false);
  const [kameraError, setKameraError] = useState<string | null>(null);
  const [camTick, setCamTick] = useState(0);

  const adaKamera = useSyncExternalStore(
    emptySubscribe,
    () =>
      typeof navigator !== "undefined" &&
      !!navigator.mediaDevices?.getUserMedia,
    () => false
  );
  const secure = useSyncExternalStore(
    emptySubscribe,
    () =>
      typeof window === "undefined" ||
      typeof window.isSecureContext === "undefined" ||
      window.isSecureContext,
    () => true
  );
  const adaGps = useSyncExternalStore(
    emptySubscribe,
    () => typeof navigator !== "undefined" && !!navigator.geolocation,
    () => false
  );
  const tanggal = useSyncExternalStore(
    emptySubscribe,
    () => todayIndo(),
    () => ""
  );

  // Jam live di layar aksi (server snapshot "" → tanpa hydration mismatch)
  const jamSekarang = useSyncExternalStore(
    subscribeJam,
    getJamSekarang,
    () => ""
  );

  const fitur = info?.fitur ?? { kamera: true, gps: true };
  const pakaiKamera = fitur.kamera && adaKamera && !kameraDitolak;
  const pakaiGps = fitur.gps && adaGps;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => stopCamera, [stopCamera]);

  // Attach stream ke <video> setelah elemen dirender (bukan rAF — bisa lebih
  // dulu dari commit React sehingga videoRef masih null dan layar jadi hitam).
  // camTick dihitung setiap stream baru siap, agar jalan juga saat layar kamera
  // sudah terbuka (ulang kamera tidak mengubah `screen`).
  useEffect(() => {
    if (screen !== "kamera" || foto) return;
    const v = videoRef.current;
    const s = streamRef.current;
    if (!v || !s) return;
    v.srcObject = s;
    v.play().catch(() => {});
  }, [screen, foto, camTick]);

  async function verifikasi(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/absen/verifikasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verifikasi gagal.");
        return;
      }
      setInfo(data as Verifikasi);
      setKode("");
      setFoto(null);
      setGps(null);
      setGpsInfo(null);
      setPesan(null);
      setTerlambatMnt(null);
      setKameraDitolak(false);
      setKameraError(null);
      setScreen("aksi");
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setBusy(false);
    }
  }

  async function bukaKamera(j: "masuk" | "pulang") {
    setError(null);
    setKameraError(null);
    setJenis(j);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        // Beberapa perangkat menolak constraint ideal — coba lagi tanpa syarat.
        if (e instanceof DOMException && e.name === "OverconstrainedError") {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw e;
        }
      }
      streamRef.current = stream;
      setScreen("kamera");
      setCamTick((t) => t + 1);
    } catch (e) {
      setKameraDitolak(true);
      setFoto(null);
      setKameraError(pesanKameraError(e));
    }
  }

  function jepret() {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      setKameraError(
        "Kamera belum siap. Tunggu gambar muncul, lalu tekan Ambil Foto."
      );
      setCamTick((t) => t + 1);
      return;
    }
    setKameraError(null);
    const w = video.videoWidth;
    const h = video.videoHeight;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    setFoto(canvas.toDataURL("image/jpeg", 0.85));
    stopCamera();
  }

  async function ambilGps(): Promise<Gps | null> {
    if (!fitur.gps) {
      setGpsInfo("GPS tidak diaktifkan admin — presensi tanpa lokasi.");
      return null;
    }
    if (!adaGps) {
      setGpsInfo("Perangkat tanpa GPS — presensi tanpa lokasi.");
      return null;
    }
    setGpsInfo("Mendapatkan lokasi GPS...");
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        setGpsInfo("GPS lambat merespons — presensi tanpa lokasi.");
        resolve(null);
      }, 12000);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timeout);
          const g: Gps = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          setGpsInfo(
            `Lokasi terdeteksi (akurasi ±${Math.round(pos.coords.accuracy)} m).`
          );
          resolve(g);
        },
        () => {
          clearTimeout(timeout);
          setGpsInfo("Lokasi tidak tersedia/ditolak — presensi tanpa GPS.");
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  async function konfirmasiAbsen(j: "masuk" | "pulang") {
    if (!info) return;
    setJenis(j);
    setError(null);
    setBusy(true);
    setScreen("proses");
    try {
      const lokasi = await ambilGps();
      setGps(lokasi);

      const res = await fetch("/api/absen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: info.token,
          jenis: j,
          foto,
          gps: lokasi,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setInfo(null);
          setScreen("kode");
          setError(
            data.error || "Sesi absen kedaluwarsa. Masukkan kode unik lagi."
          );
          return;
        }
        // Sudah absen masuk (status basi di layar) — samakan dengan server.
        if (res.status === 409 && j === "masuk" && data.jam_masuk) {
          setInfo((prev) =>
            prev
              ? { ...prev, status: "sudah_masuk", jam_masuk: data.jam_masuk }
              : prev
          );
        }
        setPesan(data.error || "Gagal menyimpan presensi.");
        setScreen("aksi");
        return;
      }
      setHasilJam(data.jam);
      setTerlambatMnt(
        typeof data.terlambat_menit === "number" ? data.terlambat_menit : null
      );
      setScreen("sukses");
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              status: j === "masuk" ? "sudah_masuk" : "selesai",
              jam_masuk: j === "masuk" ? data.jam : prev.jam_masuk,
              jam_pulang: j === "pulang" ? data.jam : prev.jam_pulang,
            }
          : prev
      );
    } catch {
      setPesan(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi."
      );
      setScreen("aksi");
    } finally {
      setBusy(false);
    }
  }

  function mulai(j: "masuk" | "pulang") {
    setJenis(j);
    setFoto(null);
    setGps(null);
    setGpsInfo(null);
    setPesan(null);
    setKameraError(null);
    if (pakaiKamera) {
      bukaKamera(j);
    } else {
      konfirmasiAbsen(j);
    }
  }

  function lanjutTanpaKamera() {
    stopCamera();
    setFoto(null);
    konfirmasiAbsen(jenis);
  }

  function ulangKamera() {
    setFoto(null);
    setKameraError(null);
    setTimeout(() => bukaKamera(jenis), 0);
  }

  function selesai() {
    setInfo(null);
    setFoto(null);
    setGps(null);
    setGpsInfo(null);
    setHasilJam(null);
    setTerlambatMnt(null);
    setPesan(null);
    setKameraDitolak(false);
    setKameraError(null);
    setScreen("kode");
  }

  const tombolMasuk = info && (info.status === "belum" || info.jam_masuk === null);
  // Setelah pulang pertama masih boleh diulang selama window pulang terbuka.
  const tombolPulang =
    info &&
    (info.status === "sudah_masuk" ||
      (info.status === "selesai" && info.bisa_pulang));
  const catatanSukses = [
    fitur.kamera && foto === null ? "tanpa foto" : null,
    fitur.gps && gps === null ? "tanpa gps" : null,
  ].filter(Boolean) as string[];

  return (
    <main className="flex flex-1 items-start justify-center p-4">
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-2xl font-bold text-white">
            S
          </div>
          <h1 className="text-2xl font-bold text-ink">Presensi Satpam</h1>
          <p className="mt-1 text-sm text-ink3">{tanggal}</p>
          <Link
            href="/"
            className="mt-2 inline-block text-sm font-medium text-ok hover:text-ok hover:underline"
          >
            Lihat jadwal shift →
          </Link>
        </div>

        {screen === "kode" && (
          <form onSubmit={verifikasi} className="card space-y-4">
            <div>
              <label className="label" htmlFor="kode">
                Masukkan kode unik Anda (6 angka)
              </label>
              <input
                id="kode"
                className="input text-center font-mono text-3xl tracking-[0.4em]"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="••••••"
                value={kode}
                onChange={(e) =>
                  setKode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                required
              />
            </div>
            {error && (
              <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
                {error}
              </p>
            )}
            <button className="btn-primary w-full !py-3 text-base" disabled={busy}>
              {busy ? "Memeriksa..." : "Lanjutkan"}
            </button>
            <p className="text-center text-xs text-ink4">
              Kode unik diberikan oleh admin. Hubungi admin jika lupa.
            </p>
          </form>
        )}

        {screen === "aksi" && info && (
          <div className="card space-y-4">
            <div className="rounded-xl bg-sunken p-4 text-center">
              <p className="text-xs uppercase tracking-wide text-ink3">
                Anda akan mempresensi
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">
                {info.satpam.nama}
              </p>
              {info.satpam.no_hp && (
                <p className="text-sm text-ink3">{info.satpam.no_hp}</p>
              )}
              <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs">
                <span className="badge bg-line text-ink">
                  Masuk: {info.jam_masuk || "belum"}
                </span>
                <span className="badge bg-line text-ink">
                  Pulang: {info.jam_pulang || "belum"}
                </span>
              </div>
              {info.jadwal && (
                <p className="mt-3 rounded-lg bg-sunken px-3 py-2 text-xs text-ink2">
                  Jadwal Anda:{" "}
                  <span className="font-medium text-ok">
                    {info.jadwal.shift}
                  </span>
                  {" · "}
                  {info.jadwal.segmen
                    ? `${info.jadwal.segmen} · `
                    : ""}
                  <span className="font-mono">
                    {info.jadwal.jam_mulai}–{info.jadwal.jam_selesai}
                  </span>
                </p>
              )}
              <div className="mt-3 rounded-lg bg-page/60 px-3 py-2">
                <p className="text-[11px] uppercase tracking-wide text-ink3">
                  Waktu sekarang
                </p>
                <p className="font-mono text-2xl font-bold tabular-nums text-ink">
                  {jamSekarang || "--.--.--"}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-ink3">
              <p>
                Kamera:{" "}
                {!fitur.kamera
                  ? "dimatikan admin — tanpa foto"
                  : !secure
                    ? "tidak tersedia — halaman harus dibuka lewat HTTPS"
                    : pakaiKamera
                      ? foto
                        ? "foto siap"
                        : "wajib selfie"
                      : (kameraError ??
                        (!adaKamera
                          ? "tidak tersedia — tanpa foto"
                          : "dilewati — tanpa foto"))}
              </p>
              <p>
                GPS:{" "}
                {!fitur.gps
                  ? "dimatikan admin — tanpa lokasi"
                  : pakaiGps
                    ? gpsInfo || "akan dicek otomatis"
                    : !secure
                      ? "tidak tersedia — halaman harus dibuka lewat HTTPS"
                      : "tidak tersedia — tanpa lokasi"}
              </p>
            </div>

            {kameraError && fitur.kamera && secure && adaKamera && (
              <div className="space-y-2">
                <p className="rounded-lg bg-warn/15 px-3 py-2 text-xs text-warn">
                  {kameraError}
                </p>
                <button
                  className="btn-secondary w-full"
                  onClick={() => {
                    setKameraDitolak(false);
                    setKameraError(null);
                    bukaKamera(jenis);
                  }}
                  disabled={busy}
                >
                  Coba buka kamera lagi
                </button>
              </div>
            )}

            {foto && (
              <img
                src={foto}
                alt="Foto selfie"
                className="mx-auto h-40 w-auto rounded-xl border border-line"
              />
            )}

            {pesan && (
              <p className="rounded-lg bg-miss/15 px-3 py-2 text-sm text-miss">
                {pesan}
              </p>
            )}

            {info.status === "belum" &&
              !info.bisa_masuk &&
              info.alasan_masuk && (
                <p className="rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
                  {info.alasan_masuk}
                </p>
              )}
            {info.status === "sudah_masuk" &&
              !info.bisa_pulang &&
              info.alasan_pulang && (
                <p className="rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
                  {info.alasan_pulang}
                </p>
              )}
            {info.status === "belum" &&
              info.bisa_masuk &&
              info.mode_masuk === "terlambat" && (
                <p className="rounded-lg bg-warn/15 px-3 py-2 text-xs text-warn">
                  Anda terlambat dari jam masuk — akan dicatat sebagai
                  terlambat.
                </p>
              )}

            <div className="space-y-2">
              {tombolMasuk && (
                <button
                  className="btn-primary w-full !py-3.5 text-base"
                  onClick={() => mulai("masuk")}
                  disabled={busy || !info.bisa_masuk}
                >
                  Absen Masuk
                </button>
              )}
              {tombolPulang && (
                <button
                  className="btn-primary w-full !py-3.5 text-base"
                  onClick={() => mulai("pulang")}
                  disabled={busy || !info.bisa_pulang}
                >
                  Absen Pulang
                </button>
              )}
              {info.status === "selesai" && !info.bisa_pulang && (
                <div className="rounded-xl bg-ok/15 p-4 text-center text-ok">
                  Presensi hari ini sudah lengkap.
                  <p className="mt-1 text-xs text-ok/80">
                    Masuk {info.jam_masuk} — Pulang {info.jam_pulang}
                  </p>
                </div>
              )}
              <button
                className="btn-secondary w-full"
                onClick={selesai}
                disabled={busy}
              >
                Ganti orang / selesai
              </button>
            </div>
          </div>
        )}

        {screen === "kamera" && (
          <div className="card space-y-4">
            <p className="text-center font-semibold text-ink">
              {foto ? "Periksa foto selfie" : "Ambil foto selfie"}
            </p>
            {foto ? (
              <img
                src={foto}
                alt="Preview foto selfie"
                className="mx-auto aspect-[3/4] w-full rounded-xl border border-line object-cover"
              />
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="mx-auto aspect-[3/4] w-full rounded-xl bg-black object-cover"
                style={{ transform: "scaleX(-1)" }}
              />
            )}
            {kameraError && !foto && (
              <p className="rounded-lg bg-warn/15 px-3 py-2 text-center text-xs text-warn">
                {kameraError}
              </p>
            )}
            <div className="flex gap-2">
              {foto ? (
                <>
                  <button className="btn-secondary flex-1" onClick={ulangKamera}>
                    Ambil Ulang
                  </button>
                  <button
                    className="btn-primary flex-1"
                    onClick={() => konfirmasiAbsen(jenis)}
                    disabled={busy}
                  >
                    Lanjutkan
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn-secondary flex-1"
                    onClick={lanjutTanpaKamera}
                  >
                    Lewati
                  </button>
                  <button className="btn-primary flex-1" onClick={jepret}>
                    Ambil Foto
                  </button>
                </>
              )}
            </div>
            <p className="text-center text-xs text-ink4">
              Jika kamera gagal, presensi tetap bisa dilanjutkan tanpa foto.
            </p>
          </div>
        )}

        {screen === "proses" && (
          <div className="card space-y-3 text-center">
            <p className="text-lg font-semibold text-ink">
              Menyimpan presensi...
            </p>
            <p className="text-sm text-ink3">{gpsInfo || "Mohon tunggu."}</p>
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        )}

        {screen === "sukses" && info && (
          <div className="card space-y-4 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent text-3xl text-white">
              ✓
            </div>
            <div>
              <p className="text-lg font-bold text-ink">
                {jenis === "masuk" ? "Berhasil absen masuk" : "Berhasil absen pulang"}
              </p>
              <p className="mt-1 text-sm text-ink3">{info.satpam.nama}</p>
              <p className="mt-3 font-mono text-4xl font-bold text-ok">
                {hasilJam}
              </p>
            </div>
            {terlambatMnt != null && terlambatMnt > 0 && (
              <p className="text-xs text-warn">
                Terlambat {terlambatMnt} menit dari jam masuk
              </p>
            )}
            {catatanSukses.length > 0 && (
              <p className="text-xs text-ink4">
                {catatanSukses.join(", ")}
              </p>
            )}
            <button className="btn-secondary w-full" onClick={selesai}>
              Selesai
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
