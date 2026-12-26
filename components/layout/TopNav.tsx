"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Database, LogOut, ShieldCheck } from "lucide-react";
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

  const isNavActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : href === "/sectors"
        ? pathname?.startsWith("/sectors") || pathname?.startsWith("/industries")
        : pathname?.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-[#294765] bg-[#172B4D] text-white">
      {/* Row 1: Brand + Inline Nav (xl+) + Right Utilities */}
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-4 lg:px-6">
        {/* Left: Brand + Inline Primary Nav (xl+ with flex-1 min-w-0 safety) */}
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Link
            href="/"
            title="Indonesia Equity Intelligence"
            className="flex shrink-0 items-center gap-2"
          >
            <BrandLogo size={26} />
            <span className="text-[13px] font-semibold tracking-tight text-white whitespace-nowrap">
              <span className="sm:hidden">IEQ</span>
              <span className="hidden sm:inline xl:hidden">Indonesia Equity Intelligence</span>
              <span className="hidden xl:inline 2xl:hidden">IEQ Intelligence</span>
              <span className="hidden 2xl:inline">Indonesia Equity Intelligence</span>
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="no-scrollbar hidden xl:flex min-w-0 items-center gap-0.5 overflow-x-auto"
          >
            {PRIMARY_NAV.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "shrink-0 rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap",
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

        {/* Right: Search + Compact Utilities + Auth */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="w-8 sm:w-44 lg:w-52 2xl:w-60">
            <GlobalSearch />
          </div>

          <Link
            href="/admin"
            title="Multi-Exchange Universe: 1,579 emiten aktif lintas 7 bursa (945 IDX + 634 Global). Klik untuk Data Quality & QA Log."
            className={cn(
              "hidden 2xl:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums",
              pathname?.startsWith("/admin")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 bg-[#294765]/70 text-slate-100 hover:border-white/30 hover:bg-[#294765]"
            )}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#23856D]" />
            <span>1,579 · 7 Bursa</span>
          </Link>

          <Link
            href="/gics-management"
            title="GICS Database Management"
            aria-label="GICS Database Management"
            className={cn(
              "hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap",
              pathname?.startsWith("/gics-management")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 text-slate-200 hover:bg-[#294765]/60 hover:text-white"
            )}
          >
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden 2xl:inline">GICS DB</span>
          </Link>

          <Link
            href="/workspace"
            title="Workspace & Watchlist"
            aria-label="Workspace & Watchlist"
            className={cn(
              "hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap",
              pathname?.startsWith("/workspace") || pathname?.startsWith("/watchlist")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 text-slate-200 hover:bg-[#294765]/60 hover:text-white"
            )}
          >
            <Briefcase className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden 2xl:inline">Workspace</span>
          </Link>

          <Link
            href="/admin"
            title="QA & Governance (945 IDX)"
            aria-label="QA & Governance"
            className={cn(
              "hidden sm:inline-flex 2xl:hidden items-center rounded border p-1.5 text-slate-200 transition-colors",
              pathname?.startsWith("/admin")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 hover:bg-[#294765]/60 hover:text-white"
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
          </Link>

          {sessionUser ? (
            <div className="flex items-center gap-1">
              <Link
                href="/workspace"
                title={`${sessionUser.name} (${sessionUser.roleCode})`}
                className="rounded border border-white/20 bg-[#294765] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#3973B9] whitespace-nowrap"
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
              className="rounded bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#172B4D] transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Row 2: Adaptive Sub-Navigation Strip (< xl: clean scrollbar-free touch rail on Mobile/Tablet/Zoom) */}
      <div className="relative border-t border-white/10 bg-[#142542] xl:hidden">
        <nav
          aria-label="Secondary responsive navigation"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto px-3 py-1.5 pr-8 sm:px-4 lg:px-6"
        >
          {PRIMARY_NAV.map((item) => {
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-[#294765] text-white"
                    : "text-slate-200 hover:bg-[#294765]/60 hover:text-white"
                )}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/gics-management"
            aria-current={pathname?.startsWith("/gics-management") ? "page" : undefined}
            className={cn(
              "shrink-0 rounded px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap sm:hidden",
              pathname?.startsWith("/gics-management") ? "bg-[#294765] text-white" : "text-slate-200"
            )}
          >
            GICS DB
          </Link>
          <Link
            href="/workspace"
            aria-current={pathname?.startsWith("/workspace") ? "page" : undefined}
            className={cn(
              "shrink-0 rounded px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap sm:hidden",
              pathname?.startsWith("/workspace") ? "bg-[#294765] text-white" : "text-slate-200"
            )}
          >
            Workspace
          </Link>
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 bottom-0 w-7 bg-gradient-to-l from-[#142542] to-transparent"
        />
      </div>
    </header>
  );
}
