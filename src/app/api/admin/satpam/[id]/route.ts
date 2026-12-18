import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await ctx.params;
  const satpam = db.prepare("SELECT id FROM satpam WHERE id = ?").get(id);
  if (!satpam) {
    return NextResponse.json({ error: "Satpam tidak ditemukan." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const nama = String(body?.nama ?? "").trim();
  const noHp = String(body?.no_hp ?? "").trim();
  const aktif = body?.aktif === undefined ? undefined : body.aktif ? 1 : 0;

  if (!nama) {
    return NextResponse.json({ error: "Nama wajib diisi." }, { status: 400 });
  }

  db.prepare(
    "UPDATE satpam SET nama = ?, no_hp = ?, aktif = COALESCE(?, aktif) WHERE id = ?"
  ).run(nama, noHp || null, aktif ?? null, id);

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await ctx.params;
  const satpam = db.prepare("SELECT id FROM satpam WHERE id = ?").get(id);
  if (!satpam) {
    return NextResponse.json({ error: "Satpam tidak ditemukan." }, { status: 404 });
  }

  db.prepare("DELETE FROM satpam WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
