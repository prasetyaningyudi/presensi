import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";
import { getJadwalBulan } from "@/lib/shift";

const RE_BULAN = /^\d{4}-(0[1-9]|1[0-2])$/;
const RE_TGL = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const bulan = url.searchParams.get("bulan") || "";
  if (!RE_BULAN.test(bulan)) {
    return NextResponse.json(
      { error: "Parameter bulan tidak valid (YYYY-MM)." },
      { status: 400 }
    );
  }

  return NextResponse.json({ data: getJadwalBulan(bulan) });
}

/** Simpan isi satu sel: { segmen_id, tanggal, satpam_ids: number[] } (replace). */
export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const segmenId = Number(body?.segmen_id);
  const tanggal = String(body?.tanggal || "");
  const satpamIds: number[] = [];
  if (Array.isArray(body?.satpam_ids)) {
    for (const x of body.satpam_ids as unknown[]) {
      const n = Number(x);
      if (Number.isInteger(n)) satpamIds.push(n);
    }
  }

  if (!Number.isInteger(segmenId)) {
    return NextResponse.json({ error: "Segmen tidak valid." }, { status: 400 });
  }
  if (!RE_TGL.test(tanggal)) {
    return NextResponse.json({ error: "Tanggal tidak valid." }, { status: 400 });
  }
  const segmen = db
    .prepare("SELECT id FROM shift_segmen WHERE id = ?")
    .get(segmenId);
  if (!segmen) {
    return NextResponse.json({ error: "Segmen tidak ditemukan." }, { status: 404 });
  }
  for (const id of satpamIds) {
    const s = db.prepare("SELECT id FROM satpam WHERE id = ?").get(id);
    if (!s) {
      return NextResponse.json(
        { error: "Ada satpam yang tidak ditemukan." },
        { status: 400 }
      );
    }
  }

  const tx = db.transaction(() => {
    db.prepare(
      "DELETE FROM shift_jadwal WHERE segmen_id = ? AND tanggal = ?"
    ).run(segmenId, tanggal);
    const ins = db.prepare(
      "INSERT INTO shift_jadwal (segmen_id, tanggal, satpam_id) VALUES (?, ?, ?)"
    );
    for (const id of satpamIds) ins.run(segmenId, tanggal, id);
  });
  tx();

  return NextResponse.json({ ok: true });
}
