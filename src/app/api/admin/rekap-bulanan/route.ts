import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-api";
import { bangunMatriks, keCsvMatriks } from "@/lib/rekap";
import { getShiftAktif } from "@/lib/shift";

export async function GET(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const bulan = url.searchParams.get("bulan");
  const shiftRaw = url.searchParams.get("shift_id");

  if (!bulan || !/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan)) {
    return NextResponse.json(
      { error: "Bulan tidak valid." },
      { status: 400 }
    );
  }

  let shiftId: number;
  if (shiftRaw) {
    shiftId = Number(shiftRaw);
    if (!Number.isInteger(shiftId)) {
      return NextResponse.json(
        { error: "Shift tidak valid." },
        { status: 400 }
      );
    }
  } else {
    const aktif = getShiftAktif();
    if (!aktif) {
      return NextResponse.json(
        { error: "Belum ada shift aktif." },
        { status: 404 }
      );
    }
    shiftId = aktif.id;
  }

  const matriks = bangunMatriks(bulan, shiftId);
  if (!matriks) {
    return NextResponse.json(
      { error: "Shift tidak ditemukan." },
      { status: 404 }
    );
  }

  if (url.searchParams.get("format") === "csv") {
    return new NextResponse(keCsvMatriks(matriks), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap-bulanan_${bulan}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(matriks);
}
