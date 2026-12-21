"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/sectors", label: "Sectors" },
  { href: "/industries", label: "Industries" },
  { href: "/drivers", label: "Drivers" },
  { href: "/companies", label: "Companies" },
  { href: "/compare", label: "Compare" },
  { href: "/stock-picker", label: "Stock Picker" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/workspace", label: "Workspace" },
];

export function TopNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[#294765] bg-[#172B4D] text-white">
      <div className="mx-auto flex h-13 max-w-[1440px] items-center justify-between gap-4 px-4 lg:px-6">
        <div className="flex items-center gap-5 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-[#3973B9] text-[12px] font-bold tracking-tight text-white">
              IEQ
            </div>
            <div className="leading-tight">
              <div className="text-[13px] font-semibold tracking-tight text-white">
                Indonesia Equity Intelligence
              </div>
              <div className="hidden xl:block text-[10px] tracking-wide text-slate-300">
                Discover. Analyze. Compare. Select.
              </div>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap",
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

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:block w-64 xl:w-72">
            <GlobalSearch />
          </div>
          <Link
            href="/admin"
            className={cn(
              "inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap",
              pathname?.startsWith("/admin")
                ? "border-[#3973B9] bg-[#3973B9] text-white"
                : "border-white/20 bg-[#294765]/50 text-slate-100 hover:bg-[#294765]"
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Data Quality</span>
          </Link>
          <Link
            href="/auth/sign-in"
            className="rounded border border-white/25 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10 whitespace-nowrap"
          >
            Sign In
          </Link>
        </div>
      </div>

      {/* Honest Coverage Status Bar */}
      <div className="border-t border-white/10 bg-[#294765]/80">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1 text-[11px] text-slate-200 lg:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D69B32]" />
            <span>
              <strong className="font-semibold text-white">Research Build v0.1 (Cut-off 13-Dec-2026):</strong>{" "}
              85 IDX issuers imported (74 analyst-derived provisional · 11 pending conglomerates · 0 official MSCI/S&amp;P assignments).
            </span>
          </div>
          <Link href="/admin" className="text-[#93C5FD] hover:underline whitespace-nowrap">
            IDX reconciliation (944 / 945) &amp; QA Log →
          </Link>
        </div>
      </div>
    </header>
  );
}
