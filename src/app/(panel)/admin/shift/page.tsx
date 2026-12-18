import { verifySession } from "@/lib/dal";
import ShiftManager from "@/components/shift-manager";

export const instant = false;

export default async function ShiftPage() {
  await verifySession();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Shift &amp; Jadwal</h1>
        <p className="text-sm text-ink3">
          Kelola shift, segmen jam 24 jam, dan petugas yang berjaga tiap hari.
        </p>
      </div>
      <ShiftManager />
    </div>
  );
}
