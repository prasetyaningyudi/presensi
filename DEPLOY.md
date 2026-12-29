# Deploy ke Server Zima OS (Produksi)

Langkah deployment aplikasi presensi ke server **Zima OS** via Docker Compose.

```
Laptop (Windows)                Server Zima OS
├─ mkcert + generate certs  ──►  certs/ (scp)
├─ git tidak mengirim certs ──►  .env (dibuat manual)
                                 git clone kode
                                 docker compose up (app + Caddy TLS)
```

## Prasyarat

- IP server Zima OS dicatat (mis. `10.53.149.50`) — sebaiknya statis/DHCP reserved.
- SSH aktif di Zima OS: **Settings → Developer Mode → SSH Access → On** (ada juga web terminal bawaan).
- [mkcert](https://github.com/FiloSottile/mkcert) terpasang di **laptop** (bukan server):
  ```powershell
  winget install FiloSottile.mkcert
  mkcert -install
  ```
- Docker & Docker Compose sudah bawaan Zima OS.

## 1. Laptop: generate sertifikat untuk IP server

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\gencert.ps1 -Ip <IP-ZimaOS>
```

Menghasilkan `certs/cert.pem` + `certs/key.pem` yang valid untuk IP server.
Cert ini **tidak ikut di-git**, jadi wajib dikirim terpisah (langkah 3).

## 2. Zima OS: clone kode

Dari SSH / web terminal Zima OS:

```bash
git clone https://github.com/prasetyaningyudi/presensi.git /DATA/presensi
cd /DATA/presensi
```

> Kode ditaruh di `/DATA` (storage array) supaya database `data/presensi.db`
> dan foto `uploads/` tidak memenuhi system drive yang kecil.
> Jika path storage Anda berbeda, sesuaikan.

## 3. Kirim sertifikat dari laptop

Dari laptop (PowerShell), ganti IP & user sesuai Zima OS:

```powershell
scp -r certs user@<IP-ZimaOS>:/DATA/presensi/certs
```

## 4. Zima OS: buat `.env`

```bash
cd /DATA/presensi
cat > .env <<EOF
SESSION_SECRET=$(openssl rand -hex 48)
COOKIE_SECURE=true
EOF
```

> `openssl` tidak ada di Zima OS? Generate di laptop lalu salin nilainya ke `.env` server.
> `COOKIE_SECURE=true` wajib — produksi selalu HTTPS.

## 5. Jalankan

```bash
cd /DATA/presensi
docker compose up -d --build
```

Jika muncul error `mkdir /root/.docker: read-only file system` (quirk Zima OS — root FS read-only), jalankan lewat root shell dengan config yang bisa ditulis:

```bash
sudo -i
mkdir -p /var/lib/docker/.docker
export DOCKER_CONFIG=/var/lib/docker/.docker
cd /DATA/presensi
docker compose up -d --build
```

## 6. Verifikasi

1. Buka `https://<IP-ZimaOS>:3700` — harus muncul login (warning sertifikat normal sampai root CA di-trust, lihat langkah 7).
2. Login `admin` / `admin123` → **segera ganti password**.
3. Setting **Pengaturan** (geofence kantor + radius), **Shift**, lalu tambah **Satpam** (catat kode uniknya).
4. Tes absen di `https://<IP-ZimaOS>:3700/absen` — kamera & GPS aktif karena HTTPS.

## 7. Laptop client: trust root CA (sekali saja)

Agar browser tidak warning "Not Secure", install root CA mkcert di tiap laptop admin:

- File: `%LOCALAPPDATA%\mkcert\rootCA.pem` (di laptop yang menjalankan `mkcert -install`)
- Kirim ke laptop client, klik 2× → **Install Certificate → Local Machine → Trusted Root Certification Authorities**.

Tanpa ini pun aplikasi tetap jalan (user klik Advanced → Proceed), tapi lebih rapi kalau di-trust.

## Update aplikasi

```bash
cd /DATA/presensi
sudo -i   # jika perlu, lihat langkah 5
export DOCKER_CONFIG=/var/lib/docker/.docker
cd /DATA/presensi
git pull
docker compose up -d --build
```

## Troubleshooting

| Masalah | Solusi |
|---------|--------|
| `mkdir /root/.docker: read-only file system` | Pakai root shell + `export DOCKER_CONFIG=/var/lib/docker/.docker` (langkah 5) |
| Halaman gagal / cert error setelah IP server berubah | Regen di laptop: `gencert.ps1 -Ip <IP-baru>` → `scp` ulang `certs/` → `docker compose restart caddy` |
| Caddy tidak jalan / port tertutup | `docker compose logs caddy`; pastikan port 3700 terbuka di jaringan/firewall |
| Kamera/GPS minta izin tapi mati | Pastikan akses via **https://** (bukan http) dan sudah trust root CA |
| Lupa `.env` / `SESSION_SECRET` | App tetap jalan dengan secret default — **ganti segera** karena token bisa dipalsukan |
| Cek status container | `docker compose ps`, `docker compose logs -f presensi` |

## Ringkasan perintah (referensi cepat)

```powershell
# LAPTOP — sekali / saat IP berubah
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\gencert.ps1 -Ip <IP-ZimaOS>
scp -r certs user@<IP-ZimaOS>:/DATA/presensi/certs
```

```bash
# ZIMA OS
git clone https://github.com/prasetyaningyudi/presensi.git /DATA/presensi
cd /DATA/presensi && cat > .env <<EOF
SESSION_SECRET=<acak-64-hex>
COOKIE_SECURE=true
EOF
docker compose up -d --build
```
