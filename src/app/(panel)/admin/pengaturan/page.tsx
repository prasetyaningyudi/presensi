import { verifySession } from "@/lib/dal";
import { getOffice } from "@/lib/geofence";
import { getFitur } from "@/lib/settings";
import PengaturanForm from "@/components/pengaturan-form";

export const instant = false;

export default async function PengaturanPage() {
  await verifySession();
  const initial = { ...getOffice(), fitur: getFitur() };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Pengaturan</h1>
        <p className="text-sm text-ink3">
          Aktifkan atau matikan fitur presensi, dan atur lokasi kantor untuk
          validasi GPS. Klik peta untuk menandai lokasi.
        </p>
      </div>
      <PengaturanForm initial={initial} />
    </div>
  );
}
