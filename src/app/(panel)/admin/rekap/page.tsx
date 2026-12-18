import { verifySession } from "@/lib/dal";
import db from "@/lib/db";
import RekapClient from "@/components/rekap-client";

export const instant = false;

export default async function RekapPage() {
  await verifySession();
  const satpam = db
    .prepare("SELECT id, nama FROM satpam ORDER BY nama COLLATE NOCASE")
    .all() as { id: number; nama: string }[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Rekap Kehadiran</h1>
        <p className="text-sm text-ink3">
          Presensi per satpam pada rentang tanggal yang dipilih.
        </p>
      </div>
      <RekapClient satpam={satpam} />
    </div>
  );
}
