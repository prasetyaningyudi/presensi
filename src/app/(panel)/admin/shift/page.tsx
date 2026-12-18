import { verifySession } from "@/lib/dal";
import db, { todayStr } from "@/lib/db";
import { getSemuaShift, getToleransi, getJadwalBulan } from "@/lib/shift";
import ShiftManager from "@/components/shift-manager";

export const instant = false;

export default async function ShiftPage() {
  await verifySession();
  const shifts = getSemuaShift();
  const toleransi = getToleransi();
  const satpam = db
    .prepare("SELECT id, nama, aktif FROM satpam ORDER BY nama COLLATE NOCASE")
    .all() as { id: number; nama: string; aktif: number }[];
  const bulan = todayStr().slice(0, 7);
  const jadwal = getJadwalBulan(bulan);
  const jadwalShiftId =
    shifts.find((s) => s.aktif)?.id ?? shifts[0]?.id ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Shift &amp; Jadwal</h1>
        <p className="text-sm text-ink3">
          Kelola shift, segmen jam 24 jam, dan petugas yang berjaga tiap hari.
        </p>
      </div>
      <ShiftManager
        initial={{ shifts, toleransi, satpam, bulan, jadwal, jadwalShiftId }}
      />
    </div>
  );
}
