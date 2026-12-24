"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, FolderTree, Search, X } from "lucide-react";

export interface GicsTreeSubIndustry {
  code: string;
  name: string;
  industryCode: string;
  issuerCount: number;
}

export interface GicsTreeIndustry {
  code: string;
  name: string;
  industryGroupCode: string;
  sectorCode: string;
  issuerCount: number;
  subIndustries: GicsTreeSubIndustry[];
}

export interface GicsTreeIndustryGroup {
  code: string;
  name: string;
  sectorCode: string;
  issuerCount: number;
  industries: GicsTreeIndustry[];
}

export interface GicsTreeSector {
  code: string;
  name: string;
  issuerCount: number;
  industryGroups: GicsTreeIndustryGroup[];
}

export interface GicsTreeData {
  totalIssuers: number;
  pendingIssuers: number;
  representedSubIndustries: number;
  totalSubIndustries: number;
  sectors: GicsTreeSector[];
}

export interface GicsSelection {
  level: "all" | "pending" | "sector" | "industry_group" | "industry" | "sub_industry";
  sectorCode?: string;
  industryGroupCode?: string;
  industryCode?: string;
  subIndustryCode?: string;
  label?: string;
}

interface GicsTreePickerProps {
  value: GicsSelection;
  onChange: (next: GicsSelection) => void;
  /** Maximum selectable depth. Non-selectable deeper nodes still browse cleanly if shown. */
  maxDepth?: "sector" | "industry_group" | "industry" | "sub_industry";
  includePendingOption?: boolean;
  placeholder?: string;
  compact?: boolean;
  className?: string;
}

let cachedTree: GicsTreeData | null = null;
let inflightTreePromise: Promise<GicsTreeData | null> | null = null;

async function fetchSharedGicsTree(): Promise<GicsTreeData | null> {
  if (cachedTree) return cachedTree;
  if (!inflightTreePromise) {
    inflightTreePromise = fetch("/api/v1/gics/tree")
      .then((r) => (r.ok ? r.json() : null))
      .then((raw) => {
        const json = raw as { data?: GicsTreeData } | null;
        if (json?.data) cachedTree = json.data;
        return cachedTree;
      })
      .catch(() => null)
      .finally(() => {
        inflightTreePromise = null;
      });
  }
  return inflightTreePromise;
}

export function GicsTreePicker({
  value,
  onChange,
  maxDepth = "sub_industry",
  includePendingOption = false,
  placeholder = "Semua Sektor & Industri GICS",
  compact = false,
  className = "",
}: GicsTreePickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [tree, setTree] = useState<GicsTreeData | null>(cachedTree);
  const [query, setQuery] = useState("");
  const [representedOnly, setRepresentedOnly] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let mounted = true;
    if (!tree) {
      fetchSharedGicsTree().then((d) => {
        if (mounted && d) setTree(d);
      });
    }
    return () => {
      mounted = false;
    };
  }, [tree]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [open]);

  // Compute human-readable trigger label from value + tree
  const activeLabel = useMemo(() => {
    if (value.level === "all") {
      return tree ? `${placeholder} (${tree.totalIssuers})` : placeholder;
    }
    if (value.level === "pending") {
      return tree ? `Pending / Belum Dipetakan (${tree.pendingIssuers})` : "Pending / Belum Dipetakan";
    }
    if (value.label) return value.label;
    if (!tree) return value.subIndustryCode || value.industryCode || value.sectorCode || placeholder;

    for (const s of tree.sectors) {
      if (value.level === "sector" && s.code === value.sectorCode) {
        return `${s.code} · ${s.name} (${s.issuerCount})`;
      }
      for (const g of s.industryGroups) {
        if (value.level === "industry_group" && g.code === value.industryGroupCode) {
          return `${g.code} · ${g.name} (${g.issuerCount})`;
        }
        for (const ind of g.industries) {
          if (value.level === "industry" && ind.code === value.industryCode) {
            return `${s.code} › ${ind.name} (${ind.issuerCount})`;
          }
          for (const sub of ind.subIndustries) {
            if (value.level === "sub_industry" && sub.code === value.subIndustryCode) {
              return `${s.code} › ${sub.name} (${sub.issuerCount})`;
            }
          }
        }
      }
    }
    return placeholder;
  }, [value, tree, placeholder]);

  // Filter tree by query and representedOnly
  const filteredSectors = useMemo(() => {
    if (!tree) return [];
    const q = query.trim().toLowerCase();

    return tree.sectors
      .map((sec) => {
        const secMatch = !q || sec.code.toLowerCase().includes(q) || sec.name.toLowerCase().includes(q);
        const groups = sec.industryGroups
          .map((grp) => {
            const grpMatch = secMatch || grp.code.toLowerCase().includes(q) || grp.name.toLowerCase().includes(q);
            const inds = grp.industries
              .map((ind) => {
                const indMatch = grpMatch || ind.code.toLowerCase().includes(q) || ind.name.toLowerCase().includes(q);
                const subs = ind.subIndustries.filter((sub) => {
                  if (representedOnly && sub.issuerCount === 0) return false;
                  return indMatch || sub.code.toLowerCase().includes(q) || sub.name.toLowerCase().includes(q);
                });
                const keepInd =
                  (!representedOnly || ind.issuerCount > 0 || subs.length > 0) &&
                  (indMatch || subs.length > 0);
                return keepInd ? { ...ind, subIndustries: subs } : null;
              })
              .filter((x): x is GicsTreeIndustry => x !== null);

            const keepGrp =
              (!representedOnly || grp.issuerCount > 0 || inds.length > 0) &&
              (grpMatch || inds.length > 0);
            return keepGrp ? { ...grp, industries: inds } : null;
          })
          .filter((x): x is GicsTreeIndustryGroup => x !== null);

        const keepSec =
          (!representedOnly || sec.issuerCount > 0 || groups.length > 0) &&
          (secMatch || groups.length > 0);
        return keepSec ? { ...sec, industryGroups: groups } : null;
      })
      .filter((x): x is GicsTreeSector => x !== null);
  }, [tree, query, representedOnly]);

  const depthRank = { sector: 1, industry_group: 2, industry: 3, sub_industry: 4 }[maxDepth];
  const isSearching = query.trim().length > 0;

  const toggleExpand = (code: string) => {
    setExpanded((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const expandAll = () => {
    if (!tree) return;
    const next: Record<string, boolean> = {};
    for (const s of tree.sectors) {
      next[s.code] = true;
      for (const g of s.industryGroups) {
        next[g.code] = true;
        for (const ind of g.industries) next[ind.code] = true;
      }
    }
    setExpanded(next);
  };

  const selectAndClose = (sel: GicsSelection) => {
    onChange(sel);
    setOpen(false);
  };

  const isFiltered = value.level !== "all";

  const treeContent = (
    <div className="flex flex-col max-h-[75vh] sm:max-h-[min(420px,62vh)]">
      {/* Header & Search */}
      <div className="border-b border-[#E2E8F0] bg-[#FAFCFF] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[12.5px] font-semibold text-[#172B4D]">GICS 4-Level Tree Explorer</div>
            <div className="text-[10.5px] text-[#64748B]">
              Klik level mana saja ({maxDepth === "sector" ? "Sektor" : "Sektor / Industri / Sub-Industri"})
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Tutup GICS Explorer"
            className="rounded p-1 text-[#64748B] hover:bg-[#E2E8F0] hover:text-[#172B4D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari kode atau nama sektor / industri / sub-industri..."
            className="w-full rounded border border-[#CBD5E1] bg-white py-1.5 pl-8 pr-3 text-[12px] text-[#17202D] focus:border-[#3973B9] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[#172B4D]">
            <input
              type="checkbox"
              checked={representedOnly}
              onChange={(e) => setRepresentedOnly(e.target.checked)}
              className="accent-[#172B4D]"
            />
            <span>
              Hanya yang ada emitennya
              {tree ? ` (${tree.representedSubIndustries}/${tree.totalSubIndustries})` : ""}
            </span>
          </label>
          <div className="flex items-center gap-2 font-semibold text-[#3973B9]">
            {depthRank > 1 && (
              <>
                <button type="button" onClick={expandAll} className="hover:underline">
                  Expand All
                </button>
                <span className="text-[#CBD5E1]">·</span>
                <button type="button" onClick={() => setExpanded({})} className="hover:underline">
                  Collapse
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Tree Nodes */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5 text-[12px]">
        {/* All Sectors option */}
        <button
          type="button"
          onClick={() => selectAndClose({ level: "all" })}
          className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left transition-colors ${
            value.level === "all"
              ? "bg-[#EFF6FF] font-semibold text-[#172B4D] border border-[#BFDBFE]"
              : "text-[#17202D] hover:bg-[#F8FAFC]"
          }`}
        >
          <span>Semua Sektor &amp; Industri GICS</span>
          {tree && (
            <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10.5px] text-[#475569]">
              {tree.totalIssuers}
            </span>
          )}
        </button>

        {includePendingOption && (
          <button
            type="button"
            onClick={() => selectAndClose({ level: "pending", label: "Pending / Belum Dipetakan" })}
            className={`flex w-full items-center justify-between rounded px-2.5 py-2 text-left transition-colors ${
              value.level === "pending"
                ? "bg-[#FFFBF0] font-semibold text-[#92400E] border border-[#FDE68A]"
                : "text-[#92400E] hover:bg-[#FFFBF0]"
            }`}
          >
            <span>Pending / Belum Dipetakan</span>
            {tree && (
              <span className="rounded-full bg-[#FFFBF0] border border-[#FDE68A] px-2 py-0.5 font-mono text-[10.5px]">
                {tree.pendingIssuers}
              </span>
            )}
          </button>
        )}

        {!tree ? (
          <div className="p-4 text-center text-[11.5px] text-[#64748B]">Memuat pohon GICS...</div>
        ) : filteredSectors.length === 0 ? (
          <div className="p-4 text-center text-[11.5px] text-[#64748B]">
            Tidak ada sektor atau industri yang cocok dengan &ldquo;{query}&rdquo;.
          </div>
        ) : (
          filteredSectors.map((sec) => {
            const secOpen = isSearching || Boolean(expanded[sec.code]);
            const secSelected = value.level === "sector" && value.sectorCode === sec.code;
            return (
              <div key={sec.code}>
                <div
                  className={`flex items-center justify-between rounded px-1.5 py-1.5 ${
                    secSelected
                      ? "bg-[#EFF6FF] font-semibold text-[#172B4D] border border-[#BFDBFE]"
                      : "hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    {depthRank > 1 ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(sec.code)}
                        aria-label={`Toggle ${sec.name}`}
                        className="rounded p-1 text-[#64748B] hover:bg-[#E2E8F0]"
                      >
                        {secOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      </button>
                    ) : (
                      <span className="w-2" />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        selectAndClose({
                          level: "sector",
                          sectorCode: sec.code,
                          label: `${sec.code} · ${sec.name} (${sec.issuerCount})`,
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
                    >
                      <span className="font-mono text-[11px] font-bold text-[#3973B9]">{sec.code}</span>
                      <span className="truncate font-semibold text-[#172B4D]">{sec.name}</span>
                    </button>
                  </div>
                  <span className="ml-2 shrink-0 rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10.5px] text-[#475569]">
                    {sec.issuerCount}
                  </span>
                </div>

                {/* Level 2: Industry Groups -> Level 3: Industries */}
                {depthRank > 1 && secOpen && (
                  <div className="ml-4 border-l border-[#E2E8F0] pl-2 space-y-0.5">
                    {sec.industryGroups.map((grp) => {
                      const grpOpen = isSearching || Boolean(expanded[grp.code]) || sec.industryGroups.length === 1;
                      const grpSelected = value.level === "industry_group" && value.industryGroupCode === grp.code;
                      return (
                        <div key={grp.code}>
                          <div
                            className={`flex items-center justify-between rounded px-1.5 py-1 ${
                              grpSelected ? "bg-[#EFF6FF] font-semibold text-[#172B4D]" : "hover:bg-[#F8FAFC]"
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-1">
                              {depthRank > 2 ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(grp.code)}
                                  className="rounded p-0.5 text-[#64748B] hover:bg-[#E2E8F0]"
                                >
                                  {grpOpen ? (
                                    <ChevronDown className="h-3 w-3" />
                                  ) : (
                                    <ChevronRight className="h-3 w-3" />
                                  )}
                                </button>
                              ) : (
                                <span className="w-2" />
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  selectAndClose({
                                    level: depthRank >= 2 ? "industry_group" : "sector",
                                    sectorCode: sec.code,
                                    industryGroupCode: grp.code,
                                    label: `${grp.code} · ${grp.name} (${grp.issuerCount})`,
                                  })
                                }
                                className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-[11.5px]"
                              >
                                <span className="font-mono text-[10.5px] text-[#64748B]">{grp.code}</span>
                                <span className="truncate text-[#334155]">{grp.name}</span>
                              </button>
                            </div>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-[#64748B]">
                              {grp.issuerCount}
                            </span>
                          </div>

                          {/* Level 3: Industries */}
                          {depthRank > 2 && grpOpen && (
                            <div className="ml-3.5 border-l border-[#E2E8F0] pl-2 space-y-0.5">
                              {grp.industries.map((ind) => {
                                const indOpen = isSearching || Boolean(expanded[ind.code]);
                                const indSelected = value.level === "industry" && value.industryCode === ind.code;
                                return (
                                  <div key={ind.code}>
                                    <div
                                      className={`flex items-center justify-between rounded px-1.5 py-1 ${
                                        indSelected
                                          ? "bg-[#EFF6FF] font-semibold text-[#172B4D] border border-[#BFDBFE]"
                                          : "hover:bg-[#F8FAFC]"
                                      }`}
                                    >
                                      <div className="flex min-w-0 flex-1 items-center gap-1">
                                        {depthRank > 3 && ind.subIndustries.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => toggleExpand(ind.code)}
                                            className="rounded p-0.5 text-[#64748B] hover:bg-[#E2E8F0]"
                                          >
                                            {indOpen ? (
                                              <ChevronDown className="h-3 w-3" />
                                            ) : (
                                              <ChevronRight className="h-3 w-3" />
                                            )}
                                          </button>
                                        ) : (
                                          <span className="w-3 text-center text-[#94A3B8]">•</span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            selectAndClose({
                                              level: "industry",
                                              sectorCode: sec.code,
                                              industryGroupCode: grp.code,
                                              industryCode: ind.code,
                                              label: `${sec.code} › ${ind.name} (${ind.issuerCount})`,
                                            })
                                          }
                                          className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left text-[11.5px]"
                                        >
                                          <span className="font-mono text-[10.5px] font-semibold text-[#294765]">
                                            {ind.code}
                                          </span>
                                          <span className="truncate text-[#17202D]">{ind.name}</span>
                                        </button>
                                      </div>
                                      <span className="ml-2 shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#475569]">
                                        {ind.issuerCount}
                                      </span>
                                    </div>

                                    {/* Level 4: Sub-Industries */}
                                    {depthRank > 3 && indOpen && ind.subIndustries.length > 0 && (
                                      <div className="ml-3.5 border-l border-[#E2E8F0] pl-2 space-y-0.5">
                                        {ind.subIndustries.map((sub) => {
                                          const subSelected =
                                            value.level === "sub_industry" && value.subIndustryCode === sub.code;
                                          return (
                                            <button
                                              key={sub.code}
                                              type="button"
                                              onClick={() =>
                                                selectAndClose({
                                                  level: "sub_industry",
                                                  sectorCode: sec.code,
                                                  industryGroupCode: grp.code,
                                                  industryCode: ind.code,
                                                  subIndustryCode: sub.code,
                                                  label: `${sec.code} › ${sub.name} (${sub.issuerCount})`,
                                                })
                                              }
                                              className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-[11px] ${
                                                subSelected
                                                  ? "bg-[#EFF6FF] font-semibold text-[#172B4D] border border-[#BFDBFE]"
                                                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#172B4D]"
                                              }`}
                                            >
                                              <span className="flex min-w-0 items-center gap-1.5">
                                                <span className="font-mono text-[10px] text-[#64748B]">{sub.code}</span>
                                                <span className="truncate">{sub.name}</span>
                                              </span>
                                              <span className="ml-2 shrink-0 font-mono text-[10px] text-[#64748B]">
                                                {sub.issuerCount}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]">
        <button
          type="button"
          onClick={() => selectAndClose({ level: "all" })}
          className="font-semibold text-[#64748B] hover:text-[#172B4D]"
        >
          Reset Filter
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded bg-[#172B4D] px-3 py-1 font-semibold text-white hover:bg-[#294765]"
        >
          Tutup
        </button>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Trigger Button */}
      <div className="flex items-center">
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`flex w-full items-center justify-between gap-2 rounded border text-left transition-colors ${
            compact ? "px-2.5 py-1 text-[11px]" : "px-2.5 py-1.5 text-[12px]"
          } ${
            isFiltered
              ? "border-[#3973B9] bg-[#EFF6FF] font-semibold text-[#172B4D]"
              : "border-[#CBD5E1] bg-white text-[#17202D] hover:border-[#94A3B8]"
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <FolderTree className={`h-3.5 w-3.5 shrink-0 ${isFiltered ? "text-[#3973B9]" : "text-[#64748B]"}`} />
            <span className="truncate">{activeLabel}</span>
          </span>
          <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[#64748B] transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {isFiltered && (
          <button
            type="button"
            onClick={() => onChange({ level: "all" })}
            aria-label="Hapus filter GICS"
            className="ml-1 rounded border border-[#CBD5E1] bg-white p-1.5 text-[#64748B] hover:border-[#C65353] hover:text-[#C65353]"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Desktop Popover (>= sm) + Mobile Bottom Sheet (< sm) */}
      {open && (
        <>
          {/* Mobile Backdrop */}
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-[#0F172A]/45 sm:hidden"
          />
          <div
            role="dialog"
            aria-label="GICS 4-Level Tree Explorer"
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-[#CBD5E1] bg-white shadow-2xl sm:absolute sm:inset-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-[460px] sm:max-w-[90vw] sm:rounded-lg sm:border sm:border-[#94A3B8]"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#CBD5E1] sm:hidden" />
            {treeContent}
          </div>
        </>
      )}
    </div>
  );
}
