"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Database, LogOut } from "lucide-react";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { href: "/", label: "Home" },
  { href: "/companies", label: "Companies" },
  { href: "/sectors", label: "Sectors" },
  { href: "/drivers", label: "Drivers" },
  { href: "/compare", label: "Compare" },
  { href: "/stock-picker", label: "Stock Picker" },
  { href: "/financial-database", label: "Database" },
];

export function TopNav() {
  const pathname = usePathname();
  const [sessionUser, setSessionUser] = useState<{
    name: string;
    email: string;
    roleCode: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        const json = raw as {
          data?: { authenticated: boolean; user?: { name: string; email: string; roleCode: string } };
        } | null;
        if (active && json?.data?.authenticated && json.data.user) {
          setSessionUser(json.data.user);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleSignOut() {
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => {});
    setSessionUser(null);
    window.location.href = "/";
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#294765] bg-[#172B4D] text-white">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <BrandLogo size={28} />
            <div className="leading-tight">
              <div className="text-[13px] font-semibold tracking-tight text-white whitespace-nowrap">
                <span className="sm:hidden">IEQ</span>
                <span className="hidden sm:inline">Indonesia Equity Intelligence</span>
              </div>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {PRIMARY_NAV.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/sectors"
                    ? pathname?.startsWith("/sectors") || pathname?.startsWith("/industries")
                    : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap",
                    active
                      ? "bg-[#294765] text-white"
                      : "text-slate-200 hover:bg-[#294765]/60 hover:text-white"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="w-8 md:w-56 xl:w-64">
            <GlobalSearch />
          </div>

          <Link
            href="/admin"
            title="Full IDX Universe v0.2 (22-Dec-2026): 945 emiten aktif BEI (255 Papan Utama, 343 Core GICS terpetakan, 602 peer-ready pending). Klik untuk Data Quality & QA Log."
            className={cn(
              "hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums",
              pathname?.startsWith("/admin")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 bg-[#294765]/70 text-slate-100 hover:border-white/30 hover:bg-[#294765]"
            )}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#23856D]" />
            <span>v0.2 · 945 IDX</span>
          </Link>

          <Link
            href="/gics-management"
            title="GICS Database Management — Kelola database perusahaan, import CSV/Excel, kompresi logo & jadwal pembaruan"
            className={cn(
              "hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap",
              pathname?.startsWith("/gics-management")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 text-slate-200 hover:bg-[#294765]/60 hover:text-white"
            )}
          >
            <Database className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">GICS DB</span>
          </Link>

          <Link
            href="/workspace"
            title="Workspace & Watchlist"
            className={cn(
              "hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap",
              pathname?.startsWith("/workspace") || pathname?.startsWith("/watchlist")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 text-slate-200 hover:bg-[#294765]/60 hover:text-white"
            )}
          >
            <Briefcase className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Workspace</span>
          </Link>

          {sessionUser ? (
            <div className="flex items-center gap-1.5">
              <Link
                href="/workspace"
                title={`${sessionUser.name} (${sessionUser.roleCode})`}
                className="rounded border border-white/20 bg-[#294765] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#3973B9] whitespace-nowrap"
              >
                {sessionUser.name.split(" ")[0]}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign Out"
                className="rounded border border-white/20 p-1.5 text-slate-200 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/auth/sign-in"
              className="rounded bg-white px-3 py-1.5 text-[11px] font-semibold text-[#172B4D] transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Compact Navigation Bar */}
      <div className="flex items-center justify-between gap-0.5 overflow-x-auto border-t border-white/10 px-3 py-1.5 lg:hidden">
        {PRIMARY_NAV.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap",
                active ? "bg-[#294765] text-white" : "text-slate-200"
              )}
            >
              {item.label}
            </Link>
          );
        })}
        <Link
          href="/gics-management"
          className={cn(
            "rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap",
            pathname?.startsWith("/gics-management") ? "bg-[#294765] text-white" : "text-slate-200"
          )}
        >
          GICS DB
        </Link>
      </div>
    </header>
  );
}
