"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  ChevronRight,
  Database,
  Filter,
  Layers,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { GlobalSearch } from "@/components/search/GlobalSearch";
import { UiModeSwitcher, useUiMode } from "@/components/layout/UiModeProvider";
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

const SIDEBAR_COLLAPSE_KEY = "ieq_sidebar_collapsed_v1";

function buildRouteBreadcrumbs(pathname: string): Array<{ label: string; href?: string }> {
  if (pathname === "/") return [{ label: "Workspace", href: "/" }, { label: "Overview" }];
  const parts = pathname.split("/").filter(Boolean);
  const labelMap: Record<string, string> = {
    companies: "Companies",
    sectors: "GICS Sectors",
    industries: "Industries",
    drivers: "Macro Drivers",
    compare: "Compare Peers",
    "stock-picker": "Stock Picker",
    workspace: "Watchlist & Theses",
    watchlist: "Watchlist",
    "financial-database": "Financial DB",
    "gics-management": "GICS Admin",
    admin: "QA & Operations",
    auth: "Account",
    "sign-in": "Sign In",
  };
  const crumbs: Array<{ label: string; href?: string }> = [{ label: "IEQ", href: "/" }];
  let acc = "";
  parts.forEach((seg, idx) => {
    acc += `/${seg}`;
    const isLast = idx === parts.length - 1;
    const decoded = decodeURIComponent(seg);
    const label = labelMap[decoded] ?? decoded.toUpperCase();
    crumbs.push(isLast ? { label } : { label, href: acc });
  });
  return crumbs;
}

export function AppSidebarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const { mode, isTerminal, setMode } = useUiMode();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [sessionUser, setSessionUser] = useState<{
    name: string;
    email: string;
    roleCode: string;
  } | null>(null);

  const breadcrumbs = buildRouteBreadcrumbs(pathname);

  // Restore saved desktop sidebar collapse preference safely post-mount (zero hydration mismatch)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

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

  const renderSidebarContent = (isDrawer = false) => {
    const isMini = !isDrawer && collapsed;
    return (
      <div className={cn("flex h-full flex-col justify-between py-4", isMini ? "px-2" : "px-3.5")}>
        <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
          {/* Brand Header */}
          <div
            className={cn(
              "mb-3.5 flex items-center gap-2",
              isMini ? "flex-col justify-center px-0" : "justify-between px-1"
            )}
          >
            <Link
              href="/"
              title="IEQ Intelligence — Command Center"
              className={cn("flex min-w-0 items-center gap-2.5", isMini && "justify-center")}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] font-display text-[11px] font-extrabold tracking-tight text-white shadow-xs"
                style={{ background: "linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)" }}
              >
                IEQ
              </span>
              {!isMini && (
                <span className="min-w-0 leading-tight">
                  <span className="block truncate font-display text-[14.5px] font-extrabold tracking-[-0.025em] text-[#0B1221]">
                    IEQ Intelligence
                  </span>
                  <span className="block truncate text-[10px] font-medium text-[#64748B]">
                    Equity Research OS
                  </span>
                </span>
              )}
            </Link>
            {isDrawer ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu navigasi"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#0B1221]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label={isMini ? "Perluas sidebar navigasi" : "Ciutkan sidebar ke icon rail"}
                aria-pressed={isMini}
                title={isMini ? "Perluas sidebar (+menu label)" : "Ciutkan sidebar (+168px ruang tabel)"}
                className="ieq-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E6ECF5] bg-white text-[#64748B] transition-colors hover:border-[#2563EB]/45 hover:bg-[#F6F8FC] hover:text-[#2563EB]"
              >
                {isMini ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>

          {/* Integrated Search Trigger (⌘K) — hidden inside v2 desktop sidebar since v2 top bar hosts search */}
          {(!isTerminal || isDrawer || isMini) && (
            <div className={cn("mb-3", isMini ? "flex justify-center px-0" : "px-0.5")}>
              <GlobalSearch variant="light" iconOnly={isMini} />
            </div>
          )}

          {/* Grouped Navigation */}
          <nav aria-label={isDrawer ? "Mobile navigation" : "Primary sidebar navigation"} className="space-y-3">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                {!isMini ? (
                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.07em] text-[#94A3B8]">
                    {group.title}
                  </div>
                ) : (
                  <div className="mx-auto my-1.5 h-px w-6 bg-[#E5E7EB]" aria-hidden="true" />
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = item.match ? item.match(pathname) : pathname === item.href;
                    const Icon = item.icon;
                    const activeCls = isTerminal
                      ? "bg-[#F3F4F6] font-semibold text-[#111827]"
                      : "bg-[#EFF6FF] font-semibold text-[#1D4ED8]";
                    const idleCls = isTerminal
                      ? "font-medium text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
                      : "font-medium text-[#475569] hover:bg-[#F6F8FC] hover:text-[#0B1221]";
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={isMini ? `${item.label}${item.badge ? ` (${item.badge})` : ""}` : undefined}
                        className={cn(
                          "flex items-center rounded-[8px] text-[13px] transition-colors duration-100",
                          isMini
                            ? "mx-auto h-9 w-9 justify-center p-0"
                            : "justify-between gap-2 px-2.5 py-2",
                          active ? activeCls : idleCls
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active
                                ? isTerminal
                                  ? "text-[#111827]"
                                  : "text-[#2563EB]"
                                : "text-[#6B7280]"
                            )}
                          />
                          {!isMini && <span className="truncate">{item.label}</span>}
                        </span>
                        {!isMini && item.badge && !(isTerminal && item.badge === "LIVE") && (
                          <span
                            className={cn(
                              "shrink-0 font-mono text-[10px] tabular-nums",
                              item.badgeTone === "success"
                                ? "font-bold text-[#059669]"
                                : active
                                  ? isTerminal
                                    ? "font-semibold text-[#111827]"
                                    : "font-semibold text-[#1D4ED8]"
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

        {/* Bottom Mode Switcher + User & Universe Provenance Card */}
        <div className="mt-3 space-y-2.5 border-t border-[#E5E7EB] pt-3">
          {isMini ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setMode(mode === "v1" ? "v2" : "v1")}
                aria-label={mode === "v1" ? "Beralih ke UI v2 Terminal" : "Beralih ke UI v1 Dashboard"}
                title={mode === "v1" ? "Aktif: v1 Dashboard · Klik untuk v2 Terminal" : "Aktif: v2 Terminal · Klik untuk v1 Dashboard"}
                className={cn(
                  "ieq-press flex h-8 w-8 items-center justify-center rounded-lg border font-mono text-[10px] font-bold transition-colors",
                  isTerminal
                    ? "border-[#2563EB]/40 bg-[#EFF6FF] text-[#2563EB]"
                    : "border-[#E5E7EB] bg-[#F8FAFD] text-[#475569] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
                )}
              >
                {mode}
              </button>
              {sessionUser ? (
                <>
                  <Link
                    href="/workspace"
                    title={`${sessionUser.name} (${sessionUser.roleCode.toUpperCase()})`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] font-display text-[11px] font-extrabold text-[#1D4ED8]"
                  >
                    {sessionUser.name.slice(0, 2).toUpperCase()}
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    aria-label="Keluar dari akun"
                    title="Sign Out"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6ECF5] bg-white text-[#64748B] transition-colors hover:border-[#E11D48]/40 hover:text-[#E11D48]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <Link
                  href="/auth/sign-in"
                  title="Sign In · Admin / Analyst"
                  className="ieq-press flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-[10px] font-bold text-white hover:bg-[#1D4ED8]"
                >
                  IN
                </Link>
              )}
            </div>
          ) : (
            <>
              {/* Persistent UI Version Switcher (v1 Research Dashboard <-> v2 Terminal Mode) */}
              {(!isTerminal || isDrawer) && (
                <div>
                  <div className="mb-1 flex items-center justify-between px-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                    <span>Mode Tampilan</span>
                    <span className="font-mono text-[9.5px] text-[#64748B]">{mode.toUpperCase()}</span>
                  </div>
                  <UiModeSwitcher fullWidth compact />
                </div>
              )}

              {sessionUser ? (
                <div className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5">
                  <Link href="/workspace" className="min-w-0">
                    <div className="truncate text-[12px] font-bold text-[#111827]">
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
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:border-[#E11D48]/40 hover:text-[#E11D48]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-2 rounded-[10px] border border-[#E5E7EB] bg-[#F9FAFB] p-2.5">
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#64748B] tabular-nums">
                    <span className="flex items-center gap-1.5 text-[#059669]">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#059669]" />
                      <span>{isTerminal ? "D1 Database" : "Live D1"}</span>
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
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-ui-mode={mode}
      className={cn(
        "flex min-h-screen w-full",
        isTerminal ? "bg-[#F7F8FA]" : "bg-[#F6F8FC]"
      )}
    >
      {/* Desktop Left Sidebar — shows from lg (1024px+); mobile & tablet (< 1024px) use sleek drawer for full content width */}
      <aside
        data-collapsed={collapsed ? "true" : "false"}
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 border-r bg-white transition-[width] duration-150 ease-out lg:block",
          isTerminal ? "border-[#E5E7EB]" : "border-[#E6ECF5]",
          collapsed ? "w-[68px]" : isTerminal ? "w-[228px]" : "w-[236px]"
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* v2 Terminal Sticky Top Bar (Breadcrumb + Search + Mode Switcher on lg+) */}
        {isTerminal && (
          <header className="sticky top-0 z-30 hidden h-13 items-center justify-between gap-4 border-b border-[#E5E7EB] bg-white px-5 lg:flex lg:px-7">
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[12.5px]">
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="truncate font-medium text-[#6B7280] transition-colors hover:text-[#111827]"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="truncate font-semibold text-[#111827]">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>

            <div className="flex shrink-0 items-center gap-2.5">
              <div className="w-48 xl:w-64">
                <GlobalSearch variant="light" />
              </div>
              <UiModeSwitcher />
            </div>
          </header>
        )}

        {/* Mobile & Tablet Sticky Header (< lg) */}
        <header
          className={cn(
            "sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b bg-white/95 px-3 backdrop-blur-sm sm:px-4 lg:hidden",
            isTerminal ? "border-[#E5E7EB]" : "border-[#E6ECF5]"
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F7F8FA]"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-[10px] font-extrabold text-white"
                style={{ background: "linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)" }}
              >
                IEQ
              </span>
              <span className={cn("font-display text-[13.5px] font-extrabold tracking-tight text-[#0B1221]", isTerminal && "md:hidden")}>
                <span className="sm:hidden">IEQ</span>
                <span className="hidden sm:inline">IEQ Intelligence</span>
              </span>
            </Link>
            {/* Readable Tablet Breadcrumb (md to lg) in v2 Terminal Mode */}
            {isTerminal && (
              <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 pl-1 text-[12.5px] md:flex">
                {breadcrumbs.map((crumb, idx) => (
                  <span key={`md-${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-1.5">
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />}
                    {crumb.href ? (
                      <Link
                        href={crumb.href}
                        className="truncate font-medium text-[#6B7280] hover:text-[#111827]"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="truncate font-semibold text-[#111827]">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </nav>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <UiModeSwitcher compact />
            <div className="w-9 sm:w-44 md:w-48">
              <GlobalSearch variant="light" compact />
            </div>
            {sessionUser ? (
              <Link
                href="/workspace"
                className="hidden rounded-lg border border-[#E5E7EB] bg-[#F8FAFD] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0B1221] whitespace-nowrap sm:inline-flex"
              >
                {sessionUser.name.split(" ")[0]}
              </Link>
            ) : (
              <Link
                href="/auth/sign-in"
                className="hidden rounded-lg bg-[#2563EB] px-3 py-1.5 text-[11.5px] font-semibold text-white whitespace-nowrap hover:bg-[#1D4ED8] sm:inline-flex"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Interruptible Mobile & Tablet Slide-Over Drawer */}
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
              className="h-full w-[268px] max-w-[85vw] border-r border-[#E5E7EB] bg-white shadow-2xl"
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
