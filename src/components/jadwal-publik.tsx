import Link from "next/link";
import { getShiftAktif, getJadwalBulan } from "@/lib/shift";
import { labelSegmen } from "@/lib/shift-core";
import { todayStr } from "@/lib/db";

const NAMA_HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const NAMA_BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function geserBulan(bulan: string, delta: number): string {
  const [y, m] = bulan.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function JadwalPublik({ bulan }: { bulan: string }) {
  const shift = getShiftAktif();
  const jadwal = getJadwalBulan(bulan);
  const hariIni = todayStr();

  const [y, m] = bulan.split("-").map(Number);
  const jumlah = new Date(y, m, 0).getDate();
  const tanggalBulan = Array.from({ length: jumlah }, (_, i) => {
    const d = new Date(y, m - 1, i + 1);
    return {
      tanggal: `${bulan}-${String(i + 1).padStart(2, "0")}`,
      hari: NAMA_HARI[(d.getDay() + 6) % 7],
      tgl: i + 1,
    };
  });

  const peta = new Map<string, string[]>();
  for (const r of jadwal) {
    const k = `${r.segmen_id}|${r.tanggal}`;
    const arr = peta.get(k);
    if (arr) arr.push(r.nama);
    else peta.set(k, [r.nama]);
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-2xl font-bold text-white">
          S
        </div>
        <h1 className="text-2xl font-bold text-ink">Jadwal Shift Satpam</h1>
        <p className="mt-1 text-sm text-ink3">
          {shift
            ? `${shift.nama} — lihat jadwal berjaga Anda sebelum absen.`
            : "Jadwal berjaga satpam."}
        </p>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-ink">
              {shift ? shift.nama : "Jadwal Berjaga"}
            </h2>
            <p className="text-sm text-ink3">
              {shift && shift.segmen.length > 0
                ? shift.segmen.map(labelSegmen).join(" · ")
                : "Belum ada shift aktif."}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href={`/?bulan=${geserBulan(bulan, -1)}`}
              className="btn-secondary !px-3 !py-1.5"
              aria-label="Bulan sebelumnya"
            >
              «
            </Link>
            <span className="min-w-[130px] text-center text-sm font-medium text-ink">
              {NAMA_BULAN[m - 1]} {y}
            </span>
            <Link
              href={`/?bulan=${geserBulan(bulan, 1)}`}
              className="btn-secondary !px-3 !py-1.5"
              aria-label="Bulan berikutnya"
            >
              »
            </Link>
          </div>
        </div>

        {!shift || shift.segmen.length === 0 ? (
          <p className="text-sm text-ink4">
            Belum ada shift aktif — hubungi admin.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase text-ink3">
                <tr>
                  <th className="px-3 py-2.5">Tanggal</th>
                  {shift.segmen.map((s) => (
                    <th key={s.id} className="px-3 py-2.5 font-mono">
                      {labelSegmen(s)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tanggalBulan.map((t) => {
                  const iniHariIni = t.tanggal === hariIni;
                  return (
                    <tr
                      key={t.tanggal}
                      className={`border-b border-line/60 last:border-0 ${
                        iniHariIni ? "bg-ok/15" : ""
                      }`}
                    >
                      <td className="whitespace-nowrap px-3 py-2 text-ink2">
                        <span className="text-ink4">{t.hari},</span>{" "}
                        {t.tgl}
                        {iniHariIni && (
                          <span className="ml-2 badge bg-ok/15 text-ok">
                            hari ini
                          </span>
                        )}
                      </td>
                      {shift.segmen.map((s) => {
                        const names = peta.get(`${s.id}|${t.tanggal}`) ?? [];
                        return (
                          <td key={s.id} className="px-2 py-1.5 align-top">
                            <span
                              className={`block rounded-lg px-2 py-1.5 text-xs leading-snug ${
                                names.length
                                  ? "bg-ok/15 text-ok"
                                  : "border border-dashed border-line text-ink4"
                              }`}
                            >
                              {names.length ? names.join(", ") : "— kosong —"}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/absen" className="btn-primary">
          Buka halaman absen
        </Link>
      </div>
    </div>
  );
}
