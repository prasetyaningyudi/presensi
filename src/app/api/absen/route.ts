import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import db, { nowTimeStr } from "@/lib/db";
import { verifyAbsenToken } from "@/lib/absen-token";
import { getOffice, distanceMeter } from "@/lib/geofence";
import { getFitur } from "@/lib/settings";
import { infoAbsen } from "@/lib/absen-jadwal";

const MAX_FOTO_BYTES = 3 * 1024 * 1024;

async function saveFoto(
  dataUrl: string,
  prefix: string
): Promise<string | null> {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (buf.length === 0 || buf.length > MAX_FOTO_BYTES) return null;
  const nama = `${prefix}_${Date.now()}.jpg`;
  const dir = path.join(process.cwd(), "uploads");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, nama), buf);
  return nama;
}

type Gps = { lat: number; lng: number; accuracy?: number } | null;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const token = await verifyAbsenToken(body?.token);
  if (!token) {
    return NextResponse.json(
      { error: "Sesi absen tidak valid atau sudah kedaluwarsa. Masukkan kode unik lagi." },
      { status: 401 }
    );
  }

  const jenis = body?.jenis;
  if (jenis !== "masuk" && jenis !== "pulang") {
    return NextResponse.json({ error: "Jenis absen tidak valid." }, { status: 400 });
  }

  const fitur = getFitur();

  const satpam = db
    .prepare("SELECT id, nama, aktif FROM satpam WHERE id = ?")
    .get(token.satpamId) as
    | { id: number; nama: string; aktif: number }
    | undefined;
  if (!satpam || !satpam.aktif) {
    return NextResponse.json(
      { error: "Data satpam tidak aktif." },
      { status: 403 }
    );
  }

  let foto: string | null =
    typeof body?.foto === "string" && body.foto.startsWith("data:image/")
      ? body.foto
      : null;
  if (!fitur.kamera) foto = null;

  let gps: Gps = null;
  if (
    fitur.gps &&
    body?.gps &&
    Number.isFinite(Number(body.gps.lat)) &&
    Number.isFinite(Number(body.gps.lng))
  ) {
    gps = {
      lat: Number(body.gps.lat),
      lng: Number(body.gps.lng),
      accuracy:
        Number.isFinite(Number(body.gps.accuracy)) && body.gps.accuracy != null
          ? Number(body.gps.accuracy)
          : undefined,
    };
  }

  const office = getOffice();
  if (
    gps &&
    office.lat !== null &&
    office.lng !== null &&
    office.radius > 0
  ) {
    const jarak = distanceMeter(office.lat, office.lng, gps.lat, gps.lng);
    if (jarak > office.radius) {
      return NextResponse.json(
        {
          error: `Lokasi Anda di luar area kantor (jarak ${Math.round(
            jarak
          )} m, maksimal ${office.radius} m).`,
        },
        { status: 403 }
      );
    }
  }

  // Kelayakan absen: wajib ada shift aktif + jadwal satpam, window masuk
  // (jam mulai ± toleransi, boleh terlambat selama shift berjalan) dan
  // window pulang (jam selesai ± toleransi, boleh berulang).
  const info = infoAbsen(satpam.id, new Date());

  const existing = db
    .prepare(
      "SELECT id, jam_masuk, jam_pulang FROM attendance WHERE satpam_id = ? AND tanggal = ? AND deleted_at IS NULL"
    )
    .get(satpam.id, info.tanggal) as
    | { id: number; jam_masuk: string | null; jam_pulang: string | null }
    | undefined;

  const jam = nowTimeStr();

  if (jenis === "masuk") {
    if (existing?.jam_masuk) {
      return NextResponse.json(
        { error: "Anda sudah absen masuk hari ini.", jam_masuk: existing.jam_masuk },
        { status: 409 }
      );
    }
    if (!info.bisaMasuk) {
      return NextResponse.json({ error: info.alasanMasuk }, { status: 403 });
    }

    const catatanParts: string[] = [];
    if (fitur.kamera && !foto) catatanParts.push("tanpa foto");
    if (fitur.gps && !gps) catatanParts.push("tanpa gps");
    if (info.modeMasuk === "terlambat" && info.terlambatMenit != null) {
      catatanParts.push(`terlambat ${info.terlambatMenit} menit`);
    }
    const catatan = catatanParts.length ? catatanParts.join(", ") : null;

    const namaFoto = foto
      ? await saveFoto(foto, `masuk_${satpam.id}_${info.tanggal.replace(/-/g, "")}`)
      : null;

    if (existing) {
      db.prepare(
        `UPDATE attendance SET jam_masuk = ?, foto_masuk = ?, lat_masuk = ?, lng_masuk = ?, catatan_masuk = ? WHERE id = ?`
      ).run(jam, namaFoto, gps?.lat ?? null, gps?.lng ?? null, catatan, existing.id);
    } else {
      // Baris lama mungkin masih ada dalam status terhapus (soft delete) —
      // UNIQUE(satpam_id, tanggal) melarang INSERT baru, jadi aktifkan ulang.
      const terhapus = db
        .prepare(
          "SELECT id FROM attendance WHERE satpam_id = ? AND tanggal = ?"
        )
        .get(satpam.id, info.tanggal) as { id: number } | undefined;
      if (terhapus) {
        db.prepare(
          `UPDATE attendance SET jam_masuk = ?, foto_masuk = ?, lat_masuk = ?, lng_masuk = ?, catatan_masuk = ?,
                  jam_pulang = NULL, foto_pulang = NULL, lat_pulang = NULL, lng_pulang = NULL, catatan_pulang = NULL,
                  deleted_at = NULL
           WHERE id = ?`
        ).run(
          jam,
          namaFoto,
          gps?.lat ?? null,
          gps?.lng ?? null,
          catatan,
          terhapus.id
        );
      } else {
        db.prepare(
          `INSERT INTO attendance (satpam_id, tanggal, jam_masuk, foto_masuk, lat_masuk, lng_masuk, catatan_masuk)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(satpam.id, info.tanggal, jam, namaFoto, gps?.lat ?? null, gps?.lng ?? null, catatan);
      }
    }

    return NextResponse.json({
      ok: true,
      jenis,
      jam,
      terlambat_menit: info.terlambatMenit,
    });
  }

  // absen pulang
  if (info.tanpaShift || !info.adaJadwal) {
    return NextResponse.json({ error: info.alasanMasuk }, { status: 403 });
  }
  if (!existing?.jam_masuk) {
    return NextResponse.json(
      { error: "Anda belum absen masuk hari ini." },
      { status: 409 }
    );
  }
  if (!info.bisaPulang) {
    return NextResponse.json({ error: info.alasanPulang }, { status: 403 });
  }

  const catatanParts: string[] = [];
  if (fitur.kamera && !foto) catatanParts.push("tanpa foto");
  if (fitur.gps && !gps) catatanParts.push("tanpa gps");
  const catatan = catatanParts.length ? catatanParts.join(", ") : null;

  const namaFoto = foto
    ? await saveFoto(foto, `pulang_${satpam.id}_${info.tanggal.replace(/-/g, "")}`)
    : null;
  // Boleh berulang dalam window pulang — data terakhir yang menang.
  db.prepare(
    `UPDATE attendance SET jam_pulang = ?, foto_pulang = ?, lat_pulang = ?, lng_pulang = ?, catatan_pulang = ? WHERE id = ?`
  ).run(jam, namaFoto, gps?.lat ?? null, gps?.lng ?? null, catatan, existing.id);

  return NextResponse.json({ ok: true, jenis, jam });
}
