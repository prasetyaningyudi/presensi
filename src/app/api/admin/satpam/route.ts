import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";

function genKode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function uniqueKode(): string {
  const exists = db.prepare("SELECT 1 FROM satpam WHERE kode_unik = ?");
  for (let i = 0; i < 50; i++) {
    const kode = genKode();
    if (!exists.get(kode)) return kode;
  }
  throw new Error("Gagal membuat kode unik");
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const rows = db
    .prepare(
      `SELECT s.id, s.nama, s.no_hp, s.kode_unik, s.aktif, s.created_at
       FROM satpam s
       ORDER BY s.nama COLLATE NOCASE`
    )
    .all();
  return NextResponse.json({ data: rows });
}

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const nama = String(body?.nama || "").trim();
  const noHp = String(body?.no_hp || "").trim();

  if (!nama) {
    return NextResponse.json({ error: "Nama wajib diisi." }, { status: 400 });
  }

  const kode = uniqueKode();
  const info = db
    .prepare("INSERT INTO satpam (nama, no_hp, kode_unik) VALUES (?, ?, ?)")
    .run(nama, noHp || null, kode);

  return NextResponse.json({
    ok: true,
    data: {
      id: Number(info.lastInsertRowid),
      nama,
      no_hp: noHp || null,
      kode_unik: kode,
      aktif: 1,
    },
  });
}
