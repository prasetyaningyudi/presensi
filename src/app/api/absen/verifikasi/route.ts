import { NextResponse } from "next/server";
import db from "@/lib/db";
import { hitRateLimit, clearRateLimit } from "@/lib/ratelimit";
import { createAbsenToken } from "@/lib/absen-token";
import { getFitur } from "@/lib/settings";
import { infoAbsen } from "@/lib/absen-jadwal";

function clientIp(req: Request): string {
  return (
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local"
  );
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  const limit = hitRateLimit(`absen:${ip}`, 6, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Coba lagi satu menit lagi." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const kode = String(body?.kode || "").trim();

  if (!/^\d{6}$/.test(kode)) {
    return NextResponse.json(
      { error: "Kode unik harus 6 angka." },
      { status: 400 }
    );
  }

  const satpam = db
    .prepare("SELECT id, nama, no_hp, aktif FROM satpam WHERE kode_unik = ?")
    .get(kode) as
    | { id: number; nama: string; no_hp: string | null; aktif: number }
    | undefined;

  if (!satpam || !satpam.aktif) {
    return NextResponse.json(
      { error: "Kode unik tidak dikenal atau sudah tidak aktif." },
      { status: 404 }
    );
  }

  clearRateLimit(`absen:${ip}`);

  // Kelayakan absen satpam: jadwal hari ini + window masuk/pulang.
  const info = infoAbsen(satpam.id, new Date());

  const att = db
    .prepare(
      "SELECT jam_masuk, jam_pulang FROM attendance WHERE satpam_id = ? AND tanggal = ? AND deleted_at IS NULL"
    )
    .get(satpam.id, info.tanggal) as
    | { jam_masuk: string | null; jam_pulang: string | null }
    | undefined;

  const status = !att?.jam_masuk
    ? "belum"
    : !att.jam_pulang
      ? "sudah_masuk"
      : "selesai";

  const token = await createAbsenToken(satpam.id);

  return NextResponse.json({
    token,
    satpam: { id: satpam.id, nama: satpam.nama, no_hp: satpam.no_hp },
    status,
    jam_masuk: att?.jam_masuk ?? null,
    jam_pulang: att?.jam_pulang ?? null,
    jadwal: info.jadwal,
    bisa_masuk: info.bisaMasuk,
    alasan_masuk: info.alasanMasuk,
    mode_masuk: info.modeMasuk,
    bisa_pulang: info.bisaPulang,
    alasan_pulang: info.alasanPulang,
    mode_pulang: info.modePulang,
    fitur: getFitur(),
  });
}
