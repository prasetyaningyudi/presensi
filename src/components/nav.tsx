"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import ThemeToggle from "@/components/theme-toggle";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/admin/rekap", label: "Rekap" },
  { href: "/admin/rekap-bulanan", label: "Rekap Bulanan" },
  { href: "/admin/satpam", label: "Satpam" },
  { href: "/admin/shift", label: "Shift" },
  { href: "/admin/pengaturan", label: "Pengaturan" },
];

export default function Nav({ nama }: { nama: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-ink">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm text-white">
            S
          </span>
          Absensi Satpam
        </Link>
        <nav className="flex flex-wrap gap-1">
          {links.map((l) => {
            const active =
              l.href === "/"
                ? pathname === "/"
                : pathname === l.href || pathname.startsWith(l.href + "/");
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  active
                    ? "bg-ok/20 text-ok"
                    : "text-ink2 hover:bg-line hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-sm text-ink3 sm:inline">{nama}</span>
          <ThemeToggle />
          <button onClick={logout} className="btn-secondary !py-1.5 text-xs">
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
