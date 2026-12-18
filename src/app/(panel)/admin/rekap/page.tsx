import { verifySession } from "@/lib/dal";
import db, { todayStr } from "@/lib/db";
import { bangunRekap } from "@/lib/rekap";
import RekapClient from "@/components/rekap-client";

export const instant = false;

export default async function RekapPage() {
  await verifySession();
  const satpam = db
    .prepare("SELECT id, nama FROM satpam ORDER BY nama COLLATE NOCASE")
    .all() as { id: number; nama: string }[];

  const tgl = todayStr();
  const hasil = bangunRekap({
    dari: tgl,
    sampai: tgl,
    satpamId: null,
    tampilHapus: false,
    status: null,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Rekap Kehadiran</h1>
        <p className="text-sm text-ink3">
          Presensi per satpam pada rentang tanggal yang dipilih.
        </p>
      </div>
      <RekapClient
        satpam={satpam}
        initial={{
          dari: tgl,
          sampai: tgl,
          data: hasil.data,
          ringkasan: hasil.ringkasan,
        }}
      />
    </div>
  );
}
