import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";

type Ctx = { params: Promise<{ id: string }> };

function genKode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function POST(_req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await ctx.params;
  const satpam = db
    .prepare("SELECT id, nama FROM satpam WHERE id = ?")
    .get(id) as { id: number; nama: string } | undefined;
  if (!satpam) {
    return NextResponse.json({ error: "Satpam tidak ditemukan." }, { status: 404 });
  }

  const exists = db.prepare("SELECT 1 FROM satpam WHERE kode_unik = ? AND id != ?");
  let kode = genKode();
  for (let i = 0; i < 50 && exists.get(kode, id); i++) {
    kode = genKode();
  }

  db.prepare("UPDATE satpam SET kode_unik = ? WHERE id = ?").run(kode, id);
  return NextResponse.json({ ok: true, kode_unik: kode });
}
