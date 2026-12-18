import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import db from "@/lib/db";
import { createSession } from "@/lib/session";
import { hitRateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const ip =
    (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  const limit = hitRateLimit(`login:${ip}`, 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Coba lagi dalam satu menit." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");

  if (!username || !password) {
    return NextResponse.json(
      { error: "Username dan password wajib diisi." },
      { status: 400 }
    );
  }

  const user = db
    .prepare(
      "SELECT id, username, nama, password_hash, aktif FROM users WHERE username = ? AND role = 'admin'"
    )
    .get(username) as
    | { id: number; username: string; nama: string; password_hash: string; aktif: number }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return NextResponse.json(
      { error: "Username atau password salah." },
      { status: 401 }
    );
  }
  if (!user.aktif) {
    return NextResponse.json(
      { error: "Akun ini sudah nonaktif." },
      { status: 403 }
    );
  }

  await createSession({ id: user.id, username: user.username, nama: user.nama });
  return NextResponse.json({ ok: true, nama: user.nama });
}
