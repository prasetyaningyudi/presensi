import db from "./db";

export type OfficeSetting = {
  lat: number | null;
  lng: number | null;
  radius: number;
};

export function getOffice(): OfficeSetting {
  const rows = db
    .prepare("SELECT key, value FROM settings WHERE key IN ('office_lat','office_lng','office_radius')")
    .all() as { key: string; value: string }[];
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const num = (v?: string) => {
    if (v === undefined || v === "" || Number.isNaN(Number(v))) return null;
    return Number(v);
  };
  return {
    lat: num(map.office_lat),
    lng: num(map.office_lng),
    radius: num(map.office_radius) ?? 0,
  };
}

export function setOffice({ lat, lng, radius }: OfficeSetting) {
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const tx = db.transaction(() => {
    upsert.run("office_lat", lat === null ? "" : String(lat));
    upsert.run("office_lng", lng === null ? "" : String(lng));
    upsert.run("office_radius", String(radius));
  });
  tx();
}

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

export function distanceMeter(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
