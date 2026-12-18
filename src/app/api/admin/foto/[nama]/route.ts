import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { requireAdmin } from "@/lib/auth-api";

type Ctx = { params: Promise<{ nama: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { nama } = await ctx.params;
  if (!/^[A-Za-z0-9_.-]+\.jpg$/.test(nama)) {
    return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
  }

  const filePath = path.join(process.cwd(), "uploads", nama);
  try {
    const buf = await fs.readFile(filePath);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
  }
}
