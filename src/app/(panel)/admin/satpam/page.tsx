import { verifySession } from "@/lib/dal";
import db from "@/lib/db";
import SatpamManager from "@/components/satpam-manager";

export const instant = false;

export default async function SatpamPage() {
  await verifySession();
  const satpam = db
    .prepare(
      `SELECT id, nama, no_hp, kode_unik, aktif, created_at
       FROM satpam
       ORDER BY nama COLLATE NOCASE`
    )
    .all() as {
    id: number;
    nama: string;
    no_hp: string | null;
    kode_unik: string;
    aktif: number;
    created_at: string;
  }[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Data Satpam</h1>
        <p className="text-sm text-ink3">
          Kelola nama, nomor HP, dan kode unik presensi.
        </p>
      </div>
      <SatpamManager initial={satpam} />
    </div>
  );
}
