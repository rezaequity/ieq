"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Layers, Search, SlidersHorizontal, X } from "lucide-react";
import { ClassificationStatusBadge } from "@/components/ui/Badges";
import { CompanyLogo } from "@/components/ui/CompanyLogo";

interface SearchResultPayload {
  query: string;
  companies: Array<{
    ticker: string;
    name: string;
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryName: string | null;
    status: string;
  }>;
  sectors: Array<{ code: string; name: string }>;
  industries: Array<{ code: string; name: string; sectorCode: string }>;
  subIndustries: Array<{ code: string; name: string; sectorCode: string }>;
  drivers: Array<{ code: string; name: string; layer: number; category: string }>;
}

interface PaletteItem {
  id: string;
  group: string;
  href: string;
  title: string;
  subtitle?: string;
  badge?: string;
  ticker?: string;
  sectorCode?: string | null;
  status?: string;
  kind: "company" | "sector" | "industry" | "driver";
}

const DEFAULT_SHORTCUTS: PaletteItem[] = [
  { id: "q-aadi", group: "Emiten Populer IDX", href: "/companies/AADI", title: "AADI — Adaro Andalan Indonesia Tbk.", subtitle: "Energy · Coal & Consumable Fuels · ✓ TTM Q3 2026", ticker: "AADI", sectorCode: "10", kind: "company" },
  { id: "q-bbca", group: "Emiten Populer IDX", href: "/companies/BBCA", title: "BBCA — Bank Central Asia Tbk.", subtitle: "Financials · Diversified Banks", ticker: "BBCA", sectorCode: "40", kind: "company" },
  { id: "q-bbri", group: "Emiten Populer IDX", href: "/companies/BBRI", title: "BBRI — Bank Rakyat Indonesia (Persero) Tbk.", subtitle: "Financials · Diversified Banks", ticker: "BBRI", sectorCode: "40", kind: "company" },
  { id: "q-ptba", group: "Emiten Populer IDX", href: "/companies/PTBA", title: "PTBA — Bukit Asam Tbk.", subtitle: "Energy · Coal & Consumable Fuels", ticker: "PTBA", sectorCode: "10", kind: "company" },
  { id: "q-asii", group: "Emiten Populer IDX", href: "/companies/ASII", title: "ASII — Astra International Tbk.", subtitle: "Pending Conglomerate · SOTP", ticker: "ASII", sectorCode: null, kind: "company" },
  { id: "q-tlkm", group: "Emiten Populer IDX", href: "/companies/TLKM", title: "TLKM — Telkom Indonesia (Persero) Tbk.", subtitle: "Communication Services · Telecom", ticker: "TLKM", sectorCode: "50", kind: "company" },
  { id: "q-sec-40", group: "Sektor & Driver Utama", href: "/sectors/40", title: "Sektor Financials (GICS 40)", subtitle: "Big 4 Banks & Multifinance", badge: "Sektor", kind: "sector" },
  { id: "q-sec-10", group: "Sektor & Driver Utama", href: "/sectors/10", title: "Sektor Energy (GICS 10)", subtitle: "Coal, Oil & Gas", badge: "Sektor", kind: "sector" },
  { id: "q-drv-bi", group: "Sektor & Driver Utama", href: "/drivers/BI_POLICY_RATE", title: "Bank Indonesia Policy Rate (BI-Rate)", subtitle: "Layer 1 · Monetary Policy", badge: "L1 Driver", kind: "driver" },
  { id: "q-drv-coal", group: "Sektor & Driver Utama", href: "/drivers/NEWCASTLE_COAL_USD", title: "Newcastle Thermal Coal Benchmark", subtitle: "Layer 1 · Commodity Price", badge: "L1 Driver", kind: "driver" },
];

export function GlobalSearch({
  variant = "light",
  compact = false,
  iconOnly = false,
}: {
  variant?: "light" | "dark";
  compact?: boolean;
  iconOnly?: boolean;
} = {}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultPayload | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
      setResults(null);
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      setActiveIndex(0);
      return;
    }
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(trimmed)}&limit=6`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as { data: SearchResultPayload };
          setResults(json.data);
          setActiveIndex(0);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setLoading(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const flatItems: PaletteItem[] = useMemo(() => {
    if (!query.trim()) return DEFAULT_SHORTCUTS;
    if (!results) return [];
    const items: PaletteItem[] = [];
    for (const c of results.companies) {
      items.push({
        id: `c-${c.ticker}`,
        group: "Emiten IDX",
        href: `/companies/${c.ticker}`,
        title: `${c.ticker} — ${c.name}`,
        subtitle: c.subIndustryName ?? c.sectorName ?? "Pending Classification",
        ticker: c.ticker,
        sectorCode: c.sectorCode,
        status: c.status,
        kind: "company",
      });
    }
    for (const s of results.sectors) {
      items.push({
        id: `s-${s.code}`,
        group: "Sektor GICS",
        href: `/sectors/${s.code}`,
        title: `${s.code} · ${s.name}`,
        subtitle: "GICS Sector",
        badge: "Sektor",
        kind: "sector",
      });
    }
    for (const ind of results.industries) {
      items.push({
        id: `i-${ind.code}`,
        group: "Industri & Sub-Industri",
        href: `/industries/${ind.code}`,
        title: `${ind.code} · ${ind.name}`,
        subtitle: "GICS Industry",
        badge: "Industry",
        kind: "industry",
      });
    }
    for (const sub of results.subIndustries) {
      items.push({
        id: `sub-${sub.code}`,
        group: "Industri & Sub-Industri",
        href: `/industries/${sub.code}`,
        title: `${sub.code} · ${sub.name}`,
        subtitle: "GICS Sub-Industry",
        badge: "Sub-Ind",
        kind: "industry",
      });
    }
    for (const drv of results.drivers ?? []) {
      items.push({
        id: `d-${drv.code}`,
        group: "5-Layer Drivers",
        href: `/drivers/${drv.code}`,
        title: drv.name,
        subtitle: `${drv.code} · ${drv.category}`,
        badge: `L${drv.layer}`,
        kind: "driver",
      });
    }
    return items;
  }, [query, results]);

  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ item: PaletteItem; index: number }>>();
    flatItems.forEach((item, index) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, index });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [flatItems]);

  function navigateTo(href: string) {
    setOpen(false);
    router.push(href);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (flatItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (target) navigateTo(target.href);
    }
  }

  return (
    <>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka pencarian global (Ctrl+K)"
        title="Cari ticker, sektor, atau driver (Ctrl+K)"
        className={
          iconOnly
            ? "ieq-press flex h-9 w-9 items-center justify-center rounded-[9px] border border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B] transition-colors hover:border-[#2563EB]/45 hover:bg-white hover:text-[#2563EB]"
            : variant === "light"
              ? `flex h-9 w-full items-center ${
                  compact ? "justify-center sm:justify-between px-2 sm:px-3" : "justify-between px-3"
                } gap-2 rounded-[9px] border border-[#E6ECF5] bg-[#F8FAFD] text-[12px] text-[#64748B] transition-colors hover:border-[#2563EB]/45 hover:bg-white hover:text-[#0B1221]`
              : "flex h-8 w-full items-center justify-center md:justify-between gap-2 rounded border border-white/20 bg-[#1E293B]/70 px-2 md:px-2.5 text-[12px] text-slate-200 transition-colors hover:border-white/35 hover:bg-[#1E293B]"
        }
      >
        <span className="flex min-w-0 items-center gap-2">
          <Search
            className={`h-3.5 w-3.5 shrink-0 ${variant === "light" ? "text-[#94A3B8]" : "text-slate-300"}`}
          />
          {!iconOnly && (
            <span
              className={`${
                compact ? "hidden sm:inline" : "inline"
              } truncate ${variant === "light" ? "text-[#64748B]" : "text-slate-300"}`}
            >
              Cari ticker, sektor...
            </span>
          )}
        </span>
        {!iconOnly && (
          <kbd
            className={`${
              compact ? "hidden sm:inline-block" : "inline-block"
            } shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] ${
              variant === "light"
                ? "border-[#E6ECF5] bg-white text-[#64748B]"
                : "border-white/20 bg-white/10 text-slate-200"
            }`}
          >
            Ctrl K
          </kbd>
        )}
      </button>

      {/* Command Palette Modal (Zero open/close animation per high-frequency Emil Kowalski rule) */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pencarian Global Indonesia Equity Intelligence"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B1221]/45 px-4 pt-[10vh] backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E6ECF5] bg-white text-[#0B1221] shadow-2xl"
          >
            {/* Input Row */}
            <div className="flex items-center gap-2.5 border-b border-[#E6ECF5] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[#2563EB]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Cari ticker (AADI, BBCA, PTBA), sektor (Financials), atau driver (BI Rate, Coal)..."
                className="w-full bg-transparent text-[16px] sm:text-[13px] text-[#0B1221] placeholder:text-[#94A3B8] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Hapus pencarian"
                  className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1221]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded border border-[#E6ECF5] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] hover:bg-[#F8FAFD]"
              >
                ESC
              </button>
            </div>

            {/* Results List */}
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {loading && (
                <div className="px-3 py-4 text-center text-[12px] text-[#64748B]">
                  Mencari di database IDX &amp; GICS...
                </div>
              )}

              {!loading && query.trim() && flatItems.length === 0 && (
                <div className="px-3 py-8 text-center text-[12px] text-[#64748B]">
                  Tidak ada hasil untuk &ldquo;<strong className="text-[#0B1221]">{query}</strong>&rdquo;.
                </div>
              )}

              {!loading &&
                grouped.map(([groupName, entries]) => (
                  <div key={groupName} className="mb-2 last:mb-0">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      {groupName}
                    </div>
                    <div className="space-y-0.5">
                      {entries.map(({ item, index }) => {
                        const isActive = index === activeIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={() => navigateTo(item.href)}
                            className={`flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left transition-colors ${
                              isActive ? "bg-[#F0F6FC] text-[#0B1221]" : "hover:bg-[#F8FAFD]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {item.kind === "company" && item.ticker ? (
                                <CompanyLogo
                                  ticker={item.ticker}
                                  sectorCode={item.sectorCode}
                                  size="xs"
                                />
                              ) : item.kind === "driver" ? (
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#2563EB]/25 bg-[#EBF2FA] text-[#2563EB]">
                                  <SlidersHorizontal className="h-3 w-3" />
                                </span>
                              ) : (
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#E6ECF5] bg-[#F8FAFD] text-[#1E293B]">
                                  <Layers className="h-3 w-3" />
                                </span>
                              )}

                              <div className="min-w-0">
                                <div className="truncate text-[12px] font-semibold text-[#0B1221]">
                                  {item.title}
                                </div>
                                {item.subtitle && (
                                  <div className="truncate text-[11px] text-[#64748B]">
                                    {item.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              {item.status && <ClassificationStatusBadge status={item.status} />}
                              {item.badge && (
                                <span className="rounded border border-[#E6ECF5] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#1E293B]">
                                  {item.badge}
                                </span>
                              )}
                              {isActive && <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>

            {/* Keyboard Footer Hint */}
            <div className="flex items-center justify-between border-t border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2 text-[11px] text-[#64748B]">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-1 font-mono text-[10px]">↑</kbd>{" "}
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-1 font-mono text-[10px]">↓</kbd>{" "}
                  navigasi
                </span>
                <span>
                  <kbd className="rounded border border-[#CBD5E1] bg-white px-1 font-mono text-[10px]">Enter</kbd>{" "}
                  buka
                </span>
              </div>
              <span>1.579 Emiten · 7 Bursa · 11 Sektor · 121 Drivers</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
