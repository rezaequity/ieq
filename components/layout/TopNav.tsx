"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase } from "lucide-react";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { cn } from "@/lib/utils";

const PRIMARY_NAV = [
  { href: "/", label: "Home" },
  { href: "/companies", label: "Companies" },
  { href: "/sectors", label: "Sectors" },
  { href: "/drivers", label: "Drivers" },
  { href: "/compare", label: "Compare" },
  { href: "/stock-picker", label: "Stock Picker" },
];

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#294765] bg-[#172B4D] text-white">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-[#3973B9] text-[12px] font-bold tracking-tight text-white">
              IEQ
            </div>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold tracking-tight text-white">
                Indonesia Equity Intelligence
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

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="hidden xl:block w-60">
            <GlobalSearch />
          </div>

          <Link
            href="/admin"
            title="Research Build v0.1 (13-Dec-2026): 85 emiten IDX terpetakan (74 provisional, 11 konglomerasi pending) dari 944/945 emiten BEI. Klik untuk Data Quality & QA Log."
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap tabular-nums",
              pathname?.startsWith("/admin")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/15 bg-[#294765]/70 text-slate-100 hover:border-white/30 hover:bg-[#294765]"
            )}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D69B32]" />
            <span>Build v0.1 · 85 IDX</span>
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

          <Link
            href="/auth/sign-in"
            className="rounded bg-white px-3 py-1.5 text-[11px] font-semibold text-[#172B4D] transition-colors hover:bg-slate-100 whitespace-nowrap"
          >
            Sign In
          </Link>
        </div>
      </div>

      {/* Mobile Compact Navigation Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-white/10 px-4 py-1.5 lg:hidden">
        {PRIMARY_NAV.map((item) => {
          const active =
            item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap",
                active ? "bg-[#294765] text-white" : "text-slate-200"
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
