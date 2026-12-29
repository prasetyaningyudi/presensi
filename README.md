# Presensi Satpam

Aplikasi presensi (absensi) berbasis web untuk petugas/satpam. Admin mengelola data, jadwal shift, dan rekap kehadiran; satpam melakukan absen masuk/pulang lewat HP/laptop dengan **kamera (foto)** dan **lokasi (GPS)** yang divalidasi terhadap geofence kantor dan jadwal shift.

## Fitur

**Halaman publik / satpam (`/absen`)**
- Absen dengan **kode unik 6 digit** per satpam (tanpa akun/password).
- Foto wajah via kamera browser + koordinat GPS.
- Validasi **geofence** (radius lokasi kantor) dan **jadwal shift** (window masuk/pulang, deteksi terlambat, lewat toleransi).
- Token absen 15 menit, rate-limit per IP, absen masuk maksimal 1×/hari.

**Panel admin (`/admin`, butuh login)**
- **Dashboard** — jadwal hari ini, aktivitas terakhir, statistik bulanan, tren 7 hari.
- **Rekap** — filter rentang tanggal/satpam/status (`hadir`, `terlambat`, `belum_pulang`, `belum_absen`), lihat foto, soft-delete & pulihkan, **export CSV**.
- **Rekap Bulanan** — matriks bulan × segmen shift, export CSV.
- **Satpam** — tambah/ubah/nonaktifkan, reset kode unik.
- **Shift** — kelola shift & segmen jam (termasuk lewat tengah malam), jadwal per satpam per bulan, toleransi keterlambatan (0–600 menit).
- **Pengaturan** — set lokasi geofence (pilih di peta Leaflet), radius, dan fitur kamera/GPS (on/off).

## Tech Stack

- **Next.js 16** (App Router, Turbopack, `output: standalone`), React 19, TypeScript
- **Tailwind CSS 4**
- **better-sqlite3** — database SQLite di `data/presensi.db` (WAL)
- **jose** (JWT session), **bcryptjs** (hash password), **leaflet** (peta pengaturan)
- **Docker**: app + **Caddy** sebagai TLS terminator di port 3700

## Persyaratan

- Node.js 22+
- [mkcert](https://github.com/FiloSottile/mkcert) **di mesin development/laptop** untuk HTTPS lokal (kamera & lokasi hanya jalan di secure context: HTTPS atau `localhost`). **Server produksi tidak perlu mkcert** — sertifikat dihasilkan di laptop lalu di-copy (lihat bagian Produksi).

```powershell
winget install FiloSottile.mkcert
mkcert -install
```

## Menjalankan (Development)

```powershell
npm install
npm run dev
```

`npm run dev` otomatis:
1. Menjalankan `scripts\gencert.ps1` — generate sertifikat ke `certs/` (IP LAN terdeteksi otomatis).
2. Start dev server HTTPS di port 3700.

Akses:
- `https://localhost:3700` (login admin)
- `https://<IP-LAN>:3700/absen` (absen satpam — kamera & GPS aktif)

> Sertifikat memakai local CA milik mkcert. Di laptop yang sama sudah tidak ada warning; di device lain install root CA (`%LOCALAPPDATA%\mkcert\rootCA.pem`) agar dipercaya.

## Login Admin

Buat pertama kali, akun admin otomatis dibuat (lihat `src/lib/db.ts`):

| Username | Password |
|----------|----------|
| `admin`  | `admin123` |

**Segera ganti password setelah login pertama.**

## Environment Variables

Salin `.env.example` → `.env`:

| Variabel | Keterangan |
|----------|------------|
| `SESSION_SECRET` | Secret JWT untuk session & token absen. **Wajib diganti di produksi** (`openssl rand -hex 48`) |
| `COOKIE_SECURE` | `true` = cookie session hanya dikirim via HTTPS |

## Menjalankan (Produksi / Docker)

> Deploy ke server **Zima OS**? Ikuti langkah lengkap di [`DEPLOY.md`](DEPLOY.md).

Server produksi **tidak perlu mkcert** — sertifikat dibuat di laptop lalu di-copy.

**1. Di laptop** (sudah punya mkcert), generate cert untuk **IP server**:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\gencert.ps1 -Ip <IP-server>
```

**2. Copy folder `certs/`** (`cert.pem` + `key.pem`) ke server, di direktori repo yang sama (sebelah `Caddyfile`).

**3. Di server:**

```powershell
docker compose up -d --build
```

Akses `https://<IP-server>:3700` — container `caddy` memegang TLS (port 3700) lalu meneruskan ke app (HTTP internal). Data persist di `./data` dan `./uploads`.

> Pastikan `SESSION_SECRET` di `.env` server sudah diganti (lihat bagian Environment Variables).

### Jika IP server berubah

1. Di laptop: jalankan ulang dengan IP baru — `scripts\gencert.ps1 -Ip <IP-baru>`
2. Copy lagi folder `certs/` ke server
3. `docker compose restart caddy`
4. Update IP di `allowedDevOrigins` (`next.config.ts`) — hanya berpengaruh untuk dev server

## Struktur Proyek

```
src/
├── app/
│   ├── login/          # Login admin
│   ├── absen/          # Halaman absen satpam (kamera + GPS)
│   ├── (panel)/        # Panel admin (dashboard, admin/*)
│   └── api/            # Route API: auth, absen, admin/*
├── components/         # UI (rekap, shift, satpam, peta, nav, ...)
├── lib/                # db, session, geofence, jadwal shift, rekap, dll.
└── proxy.ts            # Proteksi route (guard /admin & /api/admin)
data/presensi.db        # Database SQLite (dibuat otomatis)
uploads/                # Foto absen
certs/                  # Sertifikat TLS (gitignored; untuk prod: di-copy dari mesin yang punya mkcert)
scripts/gencert.ps1     # Generator sertifikat
Caddyfile               # Konfigurasi TLS terminator (Docker)
DEPLOY.md               # Panduan deploy ke server Zima OS
```

## Perintah Berguna

| Perintah | Fungsi |
|----------|--------|
| `npm run dev` | Dev server HTTPS (port 3700) |
| `npm run build` | Build produksi |
| `npm run start` | Jalankan hasil build (HTTP; produksi pakai Docker) |
| `npm run lint` | ESLint |
| `powershell -File scripts\gencert.ps1` | Generate ulang sertifikat TLS (dev: auto-detect IP; prod: tambah `-Ip <IP-server>`) |
