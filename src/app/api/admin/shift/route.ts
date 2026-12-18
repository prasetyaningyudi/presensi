import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";
import { getSemuaShift, getToleransi, validasiSegmen } from "@/lib/shift";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({
    data: getSemuaShift(),
    toleransi: getToleransi(),
  });
}

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const nama = String(body?.nama || "").trim();
  const segmen: { nama: string | null; jam_mulai: string; jam_selesai: string }[] =
    Array.isArray(body?.segmen)
      ? body.segmen.map(
          (s: { nama?: unknown; jam_mulai?: unknown; jam_selesai?: unknown }) => ({
            nama: String(s?.nama ?? "").trim() || null,
            jam_mulai: String(s?.jam_mulai ?? "").trim(),
            jam_selesai: String(s?.jam_selesai ?? "").trim(),
          })
        )
      : [];
  const aktif = body?.aktif ? 1 : 0;

  if (!nama) {
    return NextResponse.json({ error: "Nama shift wajib diisi." }, { status: 400 });
  }
  const salah = validasiSegmen(segmen);
  if (salah) {
    return NextResponse.json({ error: salah }, { status: 400 });
  }

  const tx = db.transaction(() => {
    if (aktif) db.prepare("UPDATE shift SET aktif = 0").run();
    const info = db
      .prepare("INSERT INTO shift (nama, aktif) VALUES (?, ?)")
      .run(nama, aktif);
    const shiftId = Number(info.lastInsertRowid);
    const ins = db.prepare(
      "INSERT INTO shift_segmen (shift_id, nama, jam_mulai, jam_selesai) VALUES (?, ?, ?, ?)"
    );
    for (const s of segmen)
      ins.run(shiftId, s.nama, s.jam_mulai, s.jam_selesai);
    return shiftId;
  });
  const shiftId = tx();

  return NextResponse.json({ ok: true, data: { id: shiftId, nama, aktif } });
}
