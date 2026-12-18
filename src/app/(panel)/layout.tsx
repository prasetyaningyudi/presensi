import Link from "next/link";
import { getSession } from "@/lib/session";
import Nav from "@/components/nav";
import ThemeToggle from "@/components/theme-toggle";

export const instant = false;

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  return (
    <>
      {session ? (
        <Nav nama={session.nama} />
      ) : (
        <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-bold text-ink"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm text-white">
                S
              </span>
              Absensi Satpam
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle />
              <Link href="/absen" className="btn-primary !py-1.5 text-xs">
                Presensi
              </Link>
            </div>
          </div>
        </header>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </>
  );
}
