import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth-api";
import {
  bangunRekap,
  keCsv,
  type StatusFilter,
} from "@/lib/rekap";

function validDate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

const STATUS_VALID: StatusFilter[] = [
  "hadir",
  "terlambat",
  "belum_pulang",
  "belum_absen",
];

const MAKS_HARI = 366;

export async function GET(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const url = new URL(req.url);
  const dari = url.searchParams.get("dari");
  const sampai = url.searchParams.get("sampai");
  const satpamRaw = url.searchParams.get("satpam_id");
  const tampilHapus = url.searchParams.get("hapus") === "1";
  const statusRaw = url.searchParams.get("status");
  const format = url.searchParams.get("format");

  if (!validDate(dari) || !validDate(sampai)) {
    return NextResponse.json(
      { error: "Rentang tanggal tidak valid." },
      { status: 400 }
    );
  }
  if (dari > sampai) {
    return NextResponse.json(
      { error: "Tanggal mulai harus sebelum tanggal akhir." },
      { status: 400 }
    );
  }
  const hari =
    (Date.parse(sampai) - Date.parse(dari)) / 86400000 + 1;
  if (hari > MAKS_HARI) {
    return NextResponse.json(
      { error: `Rentang maksimal ${MAKS_HARI} hari.` },
      { status: 400 }
    );
  }

  let satpamId: number | null = null;
  if (satpamRaw) {
    satpamId = Number(satpamRaw);
    if (!Number.isInteger(satpamId)) {
      return NextResponse.json(
        { error: "Filter satpam tidak valid." },
        { status: 400 }
      );
    }
  }

  let status: StatusFilter | null = null;
  if (statusRaw) {
    if (!STATUS_VALID.includes(statusRaw as StatusFilter)) {
      return NextResponse.json(
        { error: "Filter status tidak valid." },
        { status: 400 }
      );
    }
    status = statusRaw as StatusFilter;
  }

  const { data, ringkasan } = bangunRekap({
    dari,
    sampai,
    satpamId,
    tampilHapus,
    status,
  });

  if (format === "csv") {
    return new NextResponse(keCsv(data), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap_${dari}_${sampai}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({ data, ringkasan });
}
