import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-api";
import { getToleransi, setToleransi } from "@/lib/shift";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({ toleransi: getToleransi() });
}

export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const menit = Number(body?.toleransi_menit);
  if (!Number.isInteger(menit) || menit < 0 || menit > 600) {
    return NextResponse.json(
      { error: "Toleransi harus bilangan menit 0-600." },
      { status: 400 }
    );
  }
  setToleransi(menit);
  return NextResponse.json({ ok: true, toleransi: menit });
}
