"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  Database,
  Filter,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  PieChart,
  ShieldCheck,
  X,
} from "lucide-react";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  badge?: string;
  badgeTone?: "default" | "success" | "accent";
  icon: React.ComponentType<{ className?: string }>;
  match?: (pathname: string) => boolean;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Workspace",
    items: [
      {
        href: "/",
        label: "Command Center",
        badge: "LIVE",
        badgeTone: "success",
        icon: LayoutGrid,
        match: (p) => p === "/",
      },
      {
        href: "/companies",
        label: "Companies",
        badge: "1,579",
        icon: Building2,
        match: (p) => p.startsWith("/companies"),
      },
      {
        href: "/sectors",
        label: "GICS Sectors",
        badge: "11",
        icon: PieChart,
        match: (p) => p.startsWith("/sectors"),
      },
      {
        href: "/industries",
        label: "Industries",
        badge: "74",
        icon: Layers,
        match: (p) => p.startsWith("/industries"),
      },
      {
        href: "/drivers",
        label: "Macro Drivers",
        badge: "121",
        icon: Activity,
        match: (p) => p.startsWith("/drivers"),
      },
    ],
  },
  {
    title: "Analytics",
    items: [
      {
        href: "/compare",
        label: "Compare Peers",
        icon: BarChart3,
        match: (p) => p.startsWith("/compare"),
      },
      {
        href: "/stock-picker",
        label: "Stock Picker",
        badge: "9P",
        icon: Filter,
        match: (p) => p.startsWith("/stock-picker"),
      },
      {
        href: "/workspace",
        label: "Watchlist & Theses",
        icon: Briefcase,
        match: (p) => p.startsWith("/workspace") || p.startsWith("/watchlist"),
      },
    ],
  },
  {
    title: "Data Studio",
    items: [
      {
        href: "/financial-database",
        label: "Financial DB",
        badge: "LK",
        badgeTone: "success",
        icon: Database,
        match: (p) => p.startsWith("/financial-database"),
      },
      {
        href: "/gics-management",
        label: "GICS Admin",
        icon: ShieldCheck,
        match: (p) => p.startsWith("/gics-management"),
      },
      {
        href: "/admin",
        label: "QA & Operations",
        icon: ShieldCheck,
        match: (p) => p.startsWith("/admin"),
      },
    ],
  },
];

export function AppSidebarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [mobileOpen, setMobileOpen] = useState(false);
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

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  async function handleSignOut() {
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => {});
    setSessionUser(null);
    window.location.href = "/";
  }

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex h-full flex-col justify-between px-3.5 py-4">
      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        {/* Brand Header */}
        <div className="mb-3.5 flex items-center justify-between gap-2 px-1">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] font-display text-[11px] font-extrabold tracking-tight text-white shadow-xs"
              style={{ background: "linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)" }}
            >
              IEQ
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate font-display text-[14.5px] font-extrabold tracking-[-0.025em] text-[#0B1221]">
                IEQ Intelligence
              </span>
              <span className="block truncate text-[10px] font-medium text-[#64748B]">
                Equity Research OS
              </span>
            </span>
          </Link>
          {isDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu navigasi"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Integrated Search Trigger (⌘K) */}
        <div className="mb-3 px-0.5">
          <GlobalSearch variant="light" />
        </div>

        {/* Grouped Navigation */}
        <nav aria-label={isDrawer ? "Mobile navigation" : "Primary sidebar navigation"} className="space-y-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.07em] text-[#94A3B8]">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = item.match ? item.match(pathname) : pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 text-[13px] transition-colors duration-100",
                        active
                          ? "bg-[#EFF6FF] font-semibold text-[#1D4ED8]"
                          : "font-medium text-[#475569] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-[#2563EB]" : "text-[#64748B]"
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && (
                        <span
                          className={cn(
                            "shrink-0 font-mono text-[10px] tabular-nums",
                            item.badgeTone === "success"
                              ? "font-bold text-[#059669]"
                              : active
                                ? "font-semibold text-[#1D4ED8]"
                                : "font-medium text-[#94A3B8]"
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom User & Universe Provenance Card */}
      <div className="mt-3 border-t border-[#E6ECF5] pt-3">
        {sessionUser ? (
          <div className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2.5">
            <Link href="/workspace" className="min-w-0">
              <div className="truncate text-[12px] font-bold text-[#0B1221]">
                {sessionUser.name.split(" ")[0]} ·{" "}
                <span className="uppercase text-[#2563EB]">{sessionUser.roleCode}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#059669] tabular-nums">
                <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
                <span>7 Bursa · 945 IDX</span>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Keluar dari akun"
              title="Sign Out"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] bg-white text-[#64748B] transition-colors hover:border-[#E11D48]/40 hover:text-[#E11D48]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-2 rounded-[10px] border border-[#E6ECF5] bg-[#F8FAFD] p-2.5">
            <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B] tabular-nums">
              <span className="flex items-center gap-1.5 text-[#059669]">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#059669]" />
                <span>Live D1</span>
              </span>
              <span>7 Bursa · 945 IDX</span>
            </div>
            <Link
              href="/auth/sign-in"
              className="ieq-press flex w-full items-center justify-center rounded-lg bg-[#2563EB] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Sign In · Admin / Analyst
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#F6F8FC]">
      {/* Desktop Fixed Left Sidebar (lg+) */}
      <aside className="sticky top-0 hidden h-screen w-[236px] shrink-0 border-r border-[#E6ECF5] bg-white lg:block">
        {renderSidebarContent(false)}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile & Tablet Sticky Header (< lg) */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2.5 border-b border-[#E6ECF5] bg-white/95 px-3 backdrop-blur-sm sm:px-4 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] bg-white text-[#0B1221] hover:bg-[#F6F8FC]"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <Link href="/" className="flex min-w-0 items-center gap-2">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-[10px] font-extrabold text-white"
                style={{ background: "linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)" }}
              >
                IEQ
              </span>
              <span className="truncate font-display text-[13.5px] font-extrabold tracking-tight text-[#0B1221]">
                <span className="sm:hidden">IEQ</span>
                <span className="hidden sm:inline">IEQ Intelligence</span>
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="w-9 sm:w-52">
              <GlobalSearch variant="light" compact />
            </div>
            {sessionUser ? (
              <Link
                href="/workspace"
                className="rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0B1221] whitespace-nowrap"
              >
                {sessionUser.name.split(" ")[0]}
              </Link>
            ) : (
              <Link
                href="/auth/sign-in"
                className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11.5px] font-semibold text-white whitespace-nowrap hover:bg-[#1D4ED8]"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Interruptible Mobile Slide-Over Drawer */}
        {mobileOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi IEQ Intelligence"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-50 flex bg-[#0B1221]/40 backdrop-blur-[1px] lg:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[268px] max-w-[85vw] border-r border-[#E6ECF5] bg-white shadow-2xl"
            >
              {renderSidebarContent(true)}
            </div>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
