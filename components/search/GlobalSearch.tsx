"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { ClassificationStatusBadge } from "@/components/ui/Badges";

interface SearchResultPayload {
  query: string;
  companies: Array<{
    ticker: string;
    name: string;
    sectorName: string | null;
    subIndustryName: string | null;
    status: string;
  }>;
  sectors: Array<{ code: string; name: string }>;
  industries: Array<{ code: string; name: string; sectorCode: string }>;
  subIndustries: Array<{ code: string; name: string; sectorCode: string }>;
}

export function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResultPayload | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(trimmed)}&limit=6`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as { data: SearchResultPayload };
          setResults(json.data);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setLoading(false);
      }
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const hasResults =
    results &&
    (results.companies.length > 0 ||
      results.sectors.length > 0 ||
      results.industries.length > 0 ||
      results.subIndustries.length > 0);

  return (
    <div ref={containerRef} className="relative w-full max-w-sm">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-300" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Search ticker, issuer, or GICS (Ctrl+K)..."
          aria-label="Global research search"
          className="h-8 w-full rounded border border-white/20 bg-[#294765]/70 pl-8 pr-7 text-[12px] text-white placeholder:text-slate-300 focus:border-[#3973B9] focus:bg-[#294765] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults(null);
            }}
            aria-label="Clear search"
            className="absolute right-2 text-slate-300 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && query.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-10 z-50 max-h-[420px] overflow-y-auto rounded-md border border-[#E2E8F0] bg-white shadow-lg text-[#17202D]">
          {loading && (
            <div className="px-3 py-2.5 text-[12px] text-[#64748B]">Searching universe & GICS...</div>
          )}
          {!loading && !hasResults && (
            <div className="px-3 py-3 text-[12px] text-[#64748B]">
              No matching issuers or GICS classifications for &ldquo;{query.trim()}&rdquo;.
            </div>
          )}
          {!loading && results && hasResults && (
            <div className="divide-y divide-[#E2E8F0]">
              {results.companies.length > 0 && (
                <div className="p-2">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Issuers
                  </div>
                  {results.companies.map((c) => (
                    <Link
                      key={c.ticker}
                      href={`/companies/${c.ticker}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-[12px] hover:bg-[#F5F7FA]"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#172B4D]">{c.ticker}</span>
                        <span className="ml-2 truncate text-[#17202D]">{c.name}</span>
                        <div className="truncate text-[11px] text-[#64748B]">
                          {c.subIndustryName ?? "Pending classification"}
                        </div>
                      </div>
                      <ClassificationStatusBadge status={c.status} />
                    </Link>
                  ))}
                </div>
              )}

              {results.sectors.length > 0 && (
                <div className="p-2">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    GICS Sectors
                  </div>
                  {results.sectors.map((s) => (
                    <Link
                      key={s.code}
                      href={`/sectors/${s.code}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2 rounded px-2 py-1.5 text-[12px] hover:bg-[#F5F7FA]"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#3973B9]">{s.code}</span>
                      <span>{s.name}</span>
                    </Link>
                  ))}
                </div>
              )}

              {results.subIndustries.length > 0 && (
                <div className="p-2">
                  <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                    GICS Sub-Industries
                  </div>
                  {results.subIndustries.map((sub) => (
                    <Link
                      key={sub.code}
                      href={`/industries/${sub.code}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-2 rounded px-2 py-1.5 text-[12px] hover:bg-[#F5F7FA]"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[#294765]">{sub.code}</span>
                      <span className="truncate">{sub.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
