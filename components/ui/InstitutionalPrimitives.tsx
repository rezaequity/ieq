"use client";

import Link from "next/link";
import { Info, RotateCcw, X } from "lucide-react";

export interface ActiveFilterChip {
  key: string;
  label: string;
  value: string;
  onRemove: () => void;
}

/**
 * Reusable institutional Active Filter Chip Bar (AI UX Playground rescoping pattern).
 * Displays active filter constraints with individual dismiss and 1-click Reset All.
 */
export function ActiveFilterChipBar({
  chips,
  onResetAll,
  className = "",
}: {
  chips: ActiveFilterChip[];
  onResetAll: () => void;
  className?: string;
}) {
  if (chips.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Filter aktif"
      className={`flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] bg-[#F8FAFC]/80 px-4 py-2 text-[11px] ${className}`}
    >
      <span className="font-semibold uppercase tracking-wide text-[#64748B]">
        Filter Aktif ({chips.length}):
      </span>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-[#3973B9]/35 bg-[#EFF6FF] px-2.5 py-0.5 text-[#172B4D]"
        >
          <span className="text-[#475569]">{chip.label}:</span>
          <strong className="font-semibold">{chip.value}</strong>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Hapus filter ${chip.label}: ${chip.value}`}
            className="ml-0.5 rounded-full p-0.5 text-[#475569] hover:bg-[#DBEAFE] hover:text-[#172B4D]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onResetAll}
        className="ml-auto inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 font-medium text-[#475569] hover:border-[#172B4D] hover:text-[#172B4D]"
      >
        <RotateCcw className="h-3 w-3" aria-hidden="true" />
        <span>Reset Semua</span>
      </button>
    </div>
  );
}

/**
 * Explicit unavailable/suppressed data display — visually separates missing data ("—")
 * and structurally inapplicable metrics ("N/A") from true numeric zero ("0").
 */
export function UnavailableValue({
  kind = "missing",
  reason,
}: {
  kind?: "missing" | "suppressed";
  reason?: string;
}) {
  const label = kind === "suppressed" ? "N/A" : "—";
  const defaultTitle =
    kind === "suppressed"
      ? "Tidak berlaku secara struktural untuk archetype emiten ini"
      : "Data belum tersedia di database (bukan angka nol)";

  return (
    <span
      title={reason ?? defaultTitle}
      className={
        kind === "suppressed"
          ? "inline-block cursor-help rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#64748B]"
          : "cursor-help font-mono text-[#94A3B8] decoration-dotted underline-offset-2 hover:underline"
      }
    >
      {label}
    </span>
  );
}

/**
 * Compact institutional provenance strip showing data freshness, currency, scale, or source.
 */
export function DataProvenanceStrip({
  items,
  className = "",
}: {
  items: Array<{ label: string; value: string; tone?: "neutral" | "fresh" | "warn" }>;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div
      className={`flex flex-wrap items-center gap-2 text-[11px] text-[#475569] ${className}`}
    >
      {items.map((it) => {
        const cls =
          it.tone === "fresh"
            ? "border-[#23856D]/30 bg-[#ECFDF5] text-[#065F46]"
            : it.tone === "warn"
              ? "border-[#D69B32]/40 bg-[#FFFBF0] text-[#7A540E]"
              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]";
        return (
          <span
            key={it.label}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 ${cls}`}
          >
            <span className="text-[10px] font-medium opacity-80">{it.label}:</span>
            <strong className="font-mono text-[10.5px] font-semibold tabular-nums">
              {it.value}
            </strong>
          </span>
        );
      })}
    </div>
  );
}

/**
 * Consistent institutional empty state explaining why no results appear and offering recovery actions.
 */
export function ResearchEmptyState({
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-8 text-center">
      <Info className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
      <h3 className="mt-2 text-[13px] font-semibold text-[#172B4D]">{title}</h3>
      <p className="mt-1 max-w-md text-[12px] leading-relaxed text-[#64748B]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 rounded bg-[#172B4D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
        >
          {actionLabel}
        </button>
      )}
      {actionLabel && actionHref && !onAction && (
        <Link
          href={actionHref}
          className="mt-3 rounded bg-[#172B4D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#294765]"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
