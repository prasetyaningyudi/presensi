import { NextResponse } from "next/server";
import { getOffice, setOffice } from "@/lib/geofence";
import { getFitur, setFitur, type Fitur } from "@/lib/settings";
import { requireAdmin } from "@/lib/auth-api";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return NextResponse.json({ data: { ...getOffice(), fitur: getFitur() } });
}

export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const lat = body?.lat === null || body?.lat === undefined || body?.lat === "" ? null : Number(body.lat);
  const lng = body?.lng === null || body?.lng === undefined || body?.lng === "" ? null : Number(body.lng);
  const radius = Number(body?.radius ?? 0);

  if ((lat === null) !== (lng === null)) {
    return NextResponse.json(
      { error: "Latitude dan longitude harus diisi bersamaan." },
      { status: 400 }
    );
  }
  if (lat !== null && (Number.isNaN(lat) || Number.isNaN(lng as number))) {
    return NextResponse.json({ error: "Koordinat tidak valid." }, { status: 400 });
  }
  if (Number.isNaN(radius) || radius < 0) {
    return NextResponse.json({ error: "Radius tidak valid." }, { status: 400 });
  }

  setOffice({ lat, lng, radius });

  let fitur = getFitur();
  if (body?.fitur !== undefined) {
    const f = body.fitur;
    if (typeof f?.kamera !== "boolean" || typeof f?.gps !== "boolean") {
      return NextResponse.json(
        { error: "Status fitur tidak valid." },
        { status: 400 }
      );
    }
    fitur = { kamera: f.kamera, gps: f.gps } as Fitur;
    setFitur(fitur);
  }

  return NextResponse.json({ ok: true, data: { ...getOffice(), fitur } });
}
