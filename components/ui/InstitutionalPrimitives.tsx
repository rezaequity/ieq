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
      className={`flex flex-wrap items-center gap-1.5 border-b border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2 text-[11px] ${className}`}
    >
      <span className="font-semibold uppercase tracking-wide text-[#64748B]">
        Filter Aktif ({chips.length}):
      </span>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[#1D4ED8]"
        >
          <span className="text-[#475569]">{chip.label}:</span>
          <strong className="font-semibold">{chip.value}</strong>
          <button
            type="button"
            onClick={chip.onRemove}
            aria-label={`Hapus filter ${chip.label}: ${chip.value}`}
            className="ml-0.5 rounded-full p-0.5 text-[#1D4ED8] hover:bg-[#DBEAFE]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button
        type="button"
        onClick={onResetAll}
        className="ieq-press ml-auto inline-flex items-center gap-1 rounded-lg border border-[#E6ECF5] bg-white px-2.5 py-1 font-semibold text-[#475569] hover:border-[#2563EB] hover:text-[#2563EB]"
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
            ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]"
            : it.tone === "warn"
              ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
              : "border-[#E6ECF5] bg-[#F8FAFD] text-[#334155]";
        return (
          <span
            key={it.label}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${cls}`}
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFD] px-6 py-8 text-center">
      <Info className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
      <h3 className="mt-2 font-display text-[14px] font-bold text-[#0B1221]">{title}</h3>
      <p className="mt-1 max-w-md text-[12px] leading-relaxed text-[#64748B]">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="ieq-press mt-3 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
        >
          {actionLabel}
        </button>
      )}
      {actionLabel && actionHref && !onAction && (
        <Link
          href={actionHref}
          className="ieq-press mt-3 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1D4ED8]"
        >
          {actionLabel}
        </Link>
      )}
    </div>
  );
}
