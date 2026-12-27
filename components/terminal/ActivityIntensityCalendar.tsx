"use client";

import { useMemo } from "react";
import { CalendarDays } from "lucide-react";

export interface ActivityCalendarStat {
  label: string;
  value: string;
  sub: string;
}

interface ActivityIntensityCalendarProps {
  title: string;
  subtitle: string;
  /** Array of ISO date/timestamp strings (YYYY-MM-DD...) from real D1 records */
  dates: string[];
  stats: ActivityCalendarStat[];
  emptyNote?: string;
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortMonthDay(d: Date): string {
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function intensityClass(count: number, maxCount: number): string {
  if (count <= 0) return "bg-[#F3F4F6] border-[#E5E7EB]/80";
  if (maxCount <= 1) return "bg-[#2563EB] border-[#1D4ED8]/30";
  const ratio = count / maxCount;
  if (ratio >= 0.75) return "bg-[#1D4ED8] border-[#1E40AF]/30";
  if (ratio >= 0.45) return "bg-[#3B82F6] border-[#2563EB]/30";
  if (ratio >= 0.2) return "bg-[#93C5FD] border-[#60A5FA]/40";
  return "bg-[#DBEAFE] border-[#BFDBFE]";
}

export function ActivityIntensityCalendar({
  title,
  subtitle,
  dates,
  stats,
  emptyNote,
}: ActivityIntensityCalendarProps) {
  const grid = useMemo(() => {
    const counts = new Map<string, number>();
    let latestIso: string | null = null;
    for (const raw of dates) {
      if (!raw) continue;
      const iso = raw.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      counts.set(iso, (counts.get(iso) ?? 0) + 1);
      if (!latestIso || iso > latestIso) latestIso = iso;
    }

    // Anchor end of 12-week calendar cleanly to latest real record date (or today UTC)
    const endDate = latestIso ? new Date(`${latestIso}T00:00:00Z`) : new Date();
    // Move to the Sunday of endDate's week (ISO Mon=0..Sun=6)
    const endDow = (endDate.getUTCDay() + 6) % 7;
    const endSunday = new Date(endDate.getTime() + (6 - endDow) * 86400000);
    // 12 weeks = 84 days
    const startMonday = new Date(endSunday.getTime() - 83 * 86400000);

    const weeks: Array<{
      weekStartLabel: string;
      showHeader: boolean;
      days: Array<{ iso: string; count: number; dow: number }>;
    }> = [];

    let maxCount = 0;
    let totalInWindow = 0;

    for (let w = 0; w < 12; w++) {
      const wStart = new Date(startMonday.getTime() + w * 7 * 86400000);
      const days: Array<{ iso: string; count: number; dow: number }> = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(wStart.getTime() + d * 86400000);
        const iso = toIsoDate(dt);
        const count = counts.get(iso) ?? 0;
        if (count > maxCount) maxCount = count;
        totalInWindow += count;
        days.push({ iso, count, dow: d });
      }
      weeks.push({
        weekStartLabel: formatShortMonthDay(wStart),
        showHeader: w % 3 === 0,
        days,
      });
    }

    return {
      weeks,
      maxCount,
      totalInWindow,
      rangeLabel: `${formatShortMonthDay(startMonday)} – ${formatShortMonthDay(endSunday)}`,
    };
  }, [dates]);

  return (
    <section className="ieq-terminal-card p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display text-[14px] font-bold text-[#111827]">{title}</h2>
          <p className="text-[11px] text-[#6B7280]">
            {subtitle} · <span className="font-mono">{grid.rangeLabel}</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-[#6B7280]" aria-label="Legenda intensitas kalender">
          <span>0</span>
          <span className="h-2.5 w-3.5 rounded-[3px] border border-[#E5E7EB] bg-[#F3F4F6]" />
          <span className="h-2.5 w-3.5 rounded-[3px] border border-[#BFDBFE] bg-[#DBEAFE]" />
          <span className="h-2.5 w-3.5 rounded-[3px] border border-[#60A5FA]/40 bg-[#93C5FD]" />
          <span className="h-2.5 w-3.5 rounded-[3px] border border-[#2563EB]/30 bg-[#3B82F6]" />
          <span className="h-2.5 w-3.5 rounded-[3px] border border-[#1E40AF]/30 bg-[#1D4ED8]" />
          <span>Tinggi</span>
        </div>
      </div>

      <div className="mt-2.5 flex flex-col gap-4 xl:flex-row xl:items-center">
        {/* 12-Week Intensity Matrix */}
        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1">
            {/* Week Header Row */}
            <div className="flex items-center gap-1 pl-8 text-[10px] text-[#6B7280]">
              {grid.weeks.map((wk, wi) => (
                <div key={wi} className="w-6 shrink-0 font-mono text-[9.5px] whitespace-nowrap">
                  {wk.showHeader ? wk.weekStartLabel : ""}
                </div>
              ))}
            </div>

            {/* 7 Day Rows (Mon - Sun) */}
            {DAY_LABELS.map((dayLbl, dow) => (
              <div key={dayLbl} className="flex items-center gap-1">
                <span className="w-7 shrink-0 text-[10px] font-medium text-[#6B7280]">{dayLbl}</span>
                {grid.weeks.map((wk, wi) => {
                  const cell = wk.days[dow];
                  return (
                    <div
                      key={`${wi}-${dow}`}
                      title={`${cell.iso}: ${cell.count} aktivitas tercatat`}
                      className={`h-3.5 w-6 shrink-0 rounded-[4px] border ${intensityClass(
                        cell.count,
                        grid.maxCount
                      )}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          {grid.totalInWindow === 0 && emptyNote && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#6B7280]">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>{emptyNote}</span>
            </div>
          )}
        </div>

        {/* Right 4 Summary Stats (Reference Image 3 / 5 Horizontal Split) */}
        <div className="grid flex-1 grid-cols-2 gap-3 border-t border-[#F3F4F6] pt-4 sm:grid-cols-4 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
          {stats.map((st, idx) => (
            <div
              key={st.label}
              className={idx > 0 ? "sm:border-l sm:border-[#F3F4F6] sm:pl-4" : ""}
            >
              <div className="text-[11px] font-medium text-[#6B7280]">{st.label}</div>
              <div className="mt-1 font-display text-[20px] font-extrabold tracking-tight text-[#111827] tabular-nums">
                {st.value}
              </div>
              <div className="mt-0.5 text-[11px] text-[#6B7280]">{st.sub}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
