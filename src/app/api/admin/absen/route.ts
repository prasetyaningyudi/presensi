import { NextResponse } from "next/server";
import db from "@/lib/db";
import { requireAdmin } from "@/lib/auth-api";

const RE_TGL = /^\d{4}-\d{2}-\d{2}$/;

function parseBody(body: unknown): { satpamId: number; tanggal: string } | null {
  const b = body as { satpam_id?: unknown; tanggal?: unknown } | null;
  const satpamId = Number(b?.satpam_id);
  const tanggal = String(b?.tanggal ?? "");
  if (!Number.isInteger(satpamId) || !RE_TGL.test(tanggal)) return null;
  return { satpamId, tanggal };
}

/** Soft delete absensi: tandai deleted_at (data tidak hilang dari DB). */
export async function DELETE(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const p = parseBody(body);
  if (!p) {
    return NextResponse.json(
      { error: "satpam_id/tanggal tidak valid." },
      { status: 400 }
    );
  }

  const info = db
    .prepare(
      `UPDATE attendance SET deleted_at = datetime('now','localtime')
       WHERE satpam_id = ? AND tanggal = ? AND deleted_at IS NULL`
    )
    .run(p.satpamId, p.tanggal);
  if (info.changes === 0) {
    return NextResponse.json(
      { error: "Data absensi tidak ditemukan." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}

/** Pulihkan absensi yang pernah dihapus. */
export async function PATCH(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const p = parseBody(body);
  if (!p) {
    return NextResponse.json(
      { error: "satpam_id/tanggal tidak valid." },
      { status: 400 }
    );
  }

  const info = db
    .prepare(
      "UPDATE attendance SET deleted_at = NULL WHERE satpam_id = ? AND tanggal = ? AND deleted_at IS NOT NULL"
    )
    .run(p.satpamId, p.tanggal);
  if (info.changes === 0) {
    return NextResponse.json(
      { error: "Data absensi tidak ditemukan atau belum terhapus." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
