import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";
import { validasiSegmen } from "@/lib/shift";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await ctx.params;
  const shiftId = Number(id);
  const existing = db
    .prepare("SELECT id FROM shift WHERE id = ?")
    .get(shiftId);
  if (!existing) {
    return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);

  const tx = db.transaction(() => {
    if (body?.nama !== undefined) {
      const nama = String(body.nama).trim();
      if (!nama) throw new Error("Nama shift wajib diisi.");
      db.prepare("UPDATE shift SET nama = ? WHERE id = ?").run(nama, shiftId);
    }

    if (body?.aktif === true) {
      db.prepare("UPDATE shift SET aktif = 0").run();
      db.prepare("UPDATE shift SET aktif = 1 WHERE id = ?").run(shiftId);
    } else if (body?.aktif === false) {
      db.prepare("UPDATE shift SET aktif = 0 WHERE id = ?").run(shiftId);
    }

    if (Array.isArray(body?.segmen)) {
      const segmen: {
        id: number | null;
        nama: string | null;
        jam_mulai: string;
        jam_selesai: string;
      }[] = body.segmen.map(
        (s: {
          id?: unknown;
          nama?: unknown;
          jam_mulai?: unknown;
          jam_selesai?: unknown;
        }) => ({
          id: Number.isFinite(Number(s?.id)) && s?.id ? Number(s.id) : null,
          nama: String(s?.nama ?? "").trim() || null,
          jam_mulai: String(s?.jam_mulai ?? "").trim(),
          jam_selesai: String(s?.jam_selesai ?? "").trim(),
        })
      );
      const salah = validasiSegmen(segmen);
      if (salah) throw new Error(salah);

      const existingRows = db
        .prepare("SELECT id FROM shift_segmen WHERE shift_id = ?")
        .all(shiftId) as { id: number }[];
      const keepIds = new Set<number>();
      const upd = db.prepare(
        "UPDATE shift_segmen SET nama = ?, jam_mulai = ?, jam_selesai = ? WHERE id = ? AND shift_id = ?"
      );
      const ins = db.prepare(
        "INSERT INTO shift_segmen (shift_id, nama, jam_mulai, jam_selesai) VALUES (?, ?, ?, ?)"
      );
      for (const s of segmen) {
        if (s.id !== null && existingRows.some((r) => r.id === s.id)) {
          upd.run(s.nama, s.jam_mulai, s.jam_selesai, s.id, shiftId);
          keepIds.add(s.id);
        } else {
          const info = ins.run(shiftId, s.nama, s.jam_mulai, s.jam_selesai);
          keepIds.add(Number(info.lastInsertRowid));
        }
      }
      const del = db.prepare(
        "DELETE FROM shift_segmen WHERE shift_id = ? AND id NOT IN (SELECT value FROM json_each(?))"
      );
      del.run(
        shiftId,
        JSON.stringify([...keepIds])
      );
    }
  });

  try {
    tx();
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Gagal menyimpan." },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await ctx.params;
  const existing = db.prepare("SELECT id FROM shift WHERE id = ?").get(Number(id));
  if (!existing) {
    return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
  }

  db.prepare("DELETE FROM shift WHERE id = ?").run(Number(id));
  return NextResponse.json({ ok: true });
}
