import { verifySession } from "@/lib/dal";
import db, { todayStr } from "@/lib/db";
import { getShiftAktif } from "@/lib/shift";
import { bangunMatriks } from "@/lib/rekap";
import RekapBulananClient from "@/components/rekap-bulanan-client";

export const instant = false;

export default async function RekapBulananPage() {
  await verifySession();
  const shifts = db
    .prepare("SELECT id, nama, aktif FROM shift ORDER BY aktif DESC, id")
    .all() as { id: number; nama: string; aktif: number }[];
  const aktif = getShiftAktif();

  const bulan = todayStr().slice(0, 7);
  const shiftId = aktif?.id ?? shifts[0]?.id ?? null;
  const matriks = shiftId != null ? bangunMatriks(bulan, shiftId) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Rekap Bulanan</h1>
        <p className="text-sm text-ink3">
          Perbandingan jadwal shift dan absensi per tanggal.
        </p>
      </div>
      <RekapBulananClient
        shifts={shifts}
        initial={{ bulan, shiftId, data: matriks }}
      />
    </div>
  );
}
