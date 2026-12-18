import { verifySession } from "@/lib/dal";
import SatpamManager from "@/components/satpam-manager";

export const instant = false;

export default async function SatpamPage() {
  await verifySession();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Data Satpam</h1>
        <p className="text-sm text-ink3">
          Kelola nama, nomor HP, dan kode unik presensi.
        </p>
      </div>
      <SatpamManager />
    </div>
  );
}
