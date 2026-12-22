/**
 * Pure analytical, chart-compatibility, freshness, range-filtering, and locale-number helpers
 * for Sector Macro Driver Intelligence.
 * Zero Cloudflare / Next.js server imports so Vitest runs cleanly outside the Workers runtime.
 */

export type DriverChartType = "line" | "area" | "bar" | "step" | "timeline";
export type DriverRangePreset = "1Y" | "3Y" | "5Y" | "ALL" | "CUSTOM";
export type DriverRelevanceCode = "primary" | "secondary" | "contextual";
export type DriverReviewStatus = "draft" | "reviewed";
export type DecimalFormatMode = "auto" | "dot" | "comma";

export interface DriverSeriesPoint {
  observationDate: string;
  value: number | null;
  unit: string;
  dataType?: string;
  sourceId?: string | null;
  sourceName?: string | null;
  publicationDate?: string | null;
  revisionNo?: number | null;
  revisionReason?: string | null;
}

export const RELEVANCE_META: Record<
  DriverRelevanceCode,
  { label: string; short: string; rank: number; badgeClass: string; heatClass: string }
> = {
  primary: {
    label: "Utama",
    short: "Utama",
    rank: 1,
    badgeClass: "border-[#172B4D] bg-[#172B4D] text-white",
    heatClass: "bg-[#172B4D] text-white border-[#172B4D]",
  },
  secondary: {
    label: "Pendukung",
    short: "Pendukung",
    rank: 2,
    badgeClass: "border-[#3973B9]/40 bg-[#EBF2FA] text-[#172B4D]",
    heatClass: "bg-[#93C5FD]/55 text-[#172B4D] border-[#3973B9]/40",
  },
  contextual: {
    label: "Kondisional",
    short: "Kondisional",
    rank: 3,
    badgeClass: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
    heatClass: "bg-[#E2E8F0]/70 text-[#475569] border-[#CBD5E1] border-dashed",
  },
};

export const DIRECTION_META: Record<
  string,
  { label: string; symbol: string; badgeClass: string }
> = {
  positive: {
    label: "Positif",
    symbol: "▲",
    badgeClass: "border-[#23856D]/35 bg-[#ECFDF5] text-[#166534]",
  },
  negative: {
    label: "Negatif",
    symbol: "▼",
    badgeClass: "border-[#C65353]/35 bg-[#FFF5F5] text-[#A83838]",
  },
  mixed: {
    label: "Campuran",
    symbol: "◆",
    badgeClass: "border-[#D69B32]/40 bg-[#FFFBF0] text-[#8F6412]",
  },
  non_linear: {
    label: "Non-Linier",
    symbol: "≈",
    badgeClass: "border-[#6366F1]/35 bg-[#EEF2FF] text-[#3730A3]",
  },
  unknown: {
    label: "Belum diketahui",
    symbol: "?",
    badgeClass: "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]",
  },
};

export function normalizeDefaultChartType(raw: string | null | undefined, frequency: string): DriverChartType {
  const v = (raw ?? "").toLowerCase().trim();
  if (v === "line" || v === "area" || v === "bar" || v === "step" || v === "timeline") {
    return v;
  }
  if (v === "event" || frequency === "event") return "timeline";
  return "line";
}

export function getCompatibleChartTypes(
  defaultType: DriverChartType,
  frequency: string
): {
  defaultType: DriverChartType;
  allowed: DriverChartType[];
  reasonByDisabled: Partial<Record<DriverChartType, string>>;
} {
  if (frequency === "event" || defaultType === "timeline") {
    return {
      defaultType: defaultType === "step" ? "step" : "timeline",
      allowed: ["timeline", "step"],
      reasonByDisabled: {
        line: "Seri berbasis peristiwa kebijakan lebih tepat ditampilkan sebagai Timeline atau Step.",
        area: "Grafik area tidak sesuai untuk perubahan kebijakan diskret.",
        bar: "Grafik batang tidak sesuai untuk seri peristiwa non-periodik.",
      },
    };
  }

  if (defaultType === "step") {
    return {
      defaultType: "step",
      allowed: ["step", "line", "timeline"],
      reasonByDisabled: {
        area: "Tarif/kebijakan bertahap lebih akurat dibaca dengan Step atau Line.",
        bar: "Grafik batang tidak mencerminkan tingkat tarif yang berlaku terus-menerus.",
      },
    };
  }

  if (defaultType === "bar") {
    return {
      defaultType: "bar",
      allowed: ["bar", "line"],
      reasonByDisabled: {
        area: "Seri pertumbuhan/volume periodik lebih tepat ditampilkan sebagai Bar atau Line.",
        step: "Step khusus untuk suku bunga kebijakan atau tarif berlaku tetap.",
        timeline: "Timeline khusus untuk peristiwa kebijakan bertanggal efektif.",
      },
    };
  }

  return {
    defaultType: "line",
    allowed: ["line", "area", "bar"],
    reasonByDisabled: {
      step: "Step direkomendasikan untuk suku bunga kebijakan atau tarif diskret.",
      timeline: "Timeline khusus untuk peristiwa kebijakan bertanggal efektif.",
    },
  };
}

export interface FreshnessStatus {
  status: "no_data" | "fresh" | "stale";
  label: string;
  daysSince: number | null;
}

const STALE_THRESHOLD_DAYS: Record<string, number> = {
  daily: 7,
  weekly: 21,
  monthly: 60,
  quarterly: 135,
  annual: 400,
  event: 3650,
};

export function computeFreshnessStatus(
  latestDate: string | null | undefined,
  frequency: string,
  nowDate = new Date()
): FreshnessStatus {
  if (!latestDate || !/^\d{4}-\d{2}-\d{2}/.test(latestDate)) {
    return { status: "no_data", label: "Belum ada data", daysSince: null };
  }
  const parsed = new Date(`${latestDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return { status: "no_data", label: "Tanggal tidak valid", daysSince: null };
  }
  const diffDays = Math.max(
    0,
    Math.floor((nowDate.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24))
  );
  const threshold = STALE_THRESHOLD_DAYS[frequency] ?? 60;
  if (frequency === "event") {
    return { status: "fresh", label: "Tercatat (Event)", daysSince: diffDays };
  }
  if (diffDays > threshold) {
    return {
      status: "stale",
      label: `Perlu update (${diffDays}h lalu)`,
      daysSince: diffDays,
    };
  }
  return { status: "fresh", label: "Terkini", daysSince: diffDays };
}

export function filterObservationsByRange<T extends { observationDate: string }>(
  observations: T[],
  range: DriverRangePreset,
  customFrom?: string,
  customTo?: string
): T[] {
  const sorted = [...observations].sort((a, b) =>
    a.observationDate.localeCompare(b.observationDate)
  );
  if (sorted.length === 0) return [];

  if (range === "ALL") return sorted;

  if (range === "CUSTOM") {
    return sorted.filter((pt) => {
      if (customFrom && pt.observationDate < customFrom) return false;
      if (customTo && pt.observationDate > customTo) return false;
      return true;
    });
  }

  // Anchor strictly to the latest actual data point in the series (never fabricate future dates)
  const latestIso = sorted[sorted.length - 1].observationDate;
  const anchor = new Date(`${latestIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(anchor.getTime())) return sorted;

  const yearsBack = range === "1Y" ? 1 : range === "3Y" ? 3 : 5;
  const cutoff = new Date(anchor);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - yearsBack);
  const cutoffIso = cutoff.toISOString().slice(0, 10);

  return sorted.filter((pt) => pt.observationDate >= cutoffIso);
}

export function computePeriodChange(
  observations: Array<{ observationDate: string; value: number | null }>
): {
  latestValue: number | null;
  latestDate: string | null;
  previousValue: number | null;
  previousDate: string | null;
  absoluteChange: number | null;
  percentChange: number | null;
} {
  const valid = [...observations]
    .filter((o) => o.value !== null && Number.isFinite(o.value))
    .sort((a, b) => a.observationDate.localeCompare(b.observationDate));

  if (valid.length === 0) {
    return {
      latestValue: null,
      latestDate: null,
      previousValue: null,
      previousDate: null,
      absoluteChange: null,
      percentChange: null,
    };
  }

  const latest = valid[valid.length - 1];
  const prev = valid.length >= 2 ? valid[valid.length - 2] : null;
  const abs =
    prev && prev.value !== null && latest.value !== null
      ? Number((latest.value - prev.value).toFixed(4))
      : null;
  const pct =
    prev && prev.value !== null && prev.value !== 0 && latest.value !== null
      ? Number((((latest.value - prev.value) / Math.abs(prev.value)) * 100).toFixed(2))
      : null;

  return {
    latestValue: latest.value,
    latestDate: latest.observationDate,
    previousValue: prev?.value ?? null,
    previousDate: prev?.observationDate ?? null,
    absoluteChange: abs,
    percentChange: pct,
  };
}

export interface PairedScatterPoint {
  date: string;
  x: number;
  y: number;
}

export function buildPairedScatterPoints(
  seriesX: Array<{ observationDate: string; value: number | null }>,
  seriesY: Array<{ observationDate: string; value: number | null }>
): {
  points: PairedScatterPoint[];
  eligible: boolean;
  reason?: string;
} {
  const yByDate = new Map<string, number>();
  for (const pt of seriesY) {
    if (pt.value !== null && Number.isFinite(pt.value)) {
      yByDate.set(pt.observationDate.slice(0, 10), pt.value);
    }
  }

  const points: PairedScatterPoint[] = [];
  for (const pt of seriesX) {
    if (pt.value === null || !Number.isFinite(pt.value)) continue;
    const d = pt.observationDate.slice(0, 10);
    const yVal = yByDate.get(d);
    if (yVal !== undefined) {
      points.push({ date: d, x: pt.value, y: yVal });
    }
  }

  points.sort((a, b) => a.date.localeCompare(b.date));
  if (points.length < 3) {
    return {
      points,
      eligible: false,
      reason: `Scatter membutuhkan minimal 3 pasangan tanggal observasi yang cocok (saat ini hanya ${points.length} pasangan).`,
    };
  }

  return { points, eligible: true };
}

export function buildBase100ComparisonSeries(
  seriesA: Array<{ observationDate: string; value: number | null }>,
  seriesB: Array<{ observationDate: string; value: number | null }>
): {
  baseDate: string | null;
  points: Array<{ observationDate: string; valueA: number | null; valueB: number | null }>;
  eligible: boolean;
  reason?: string;
} {
  const mapA = new Map<string, number>();
  const mapB = new Map<string, number>();
  for (const p of seriesA) {
    if (p.value !== null && Number.isFinite(p.value)) mapA.set(p.observationDate.slice(0, 10), p.value);
  }
  for (const p of seriesB) {
    if (p.value !== null && Number.isFinite(p.value)) mapB.set(p.observationDate.slice(0, 10), p.value);
  }

  const commonDates = [...mapA.keys()]
    .filter((d) => mapB.has(d) && mapA.get(d)! !== 0 && mapB.get(d)! !== 0)
    .sort();

  if (commonDates.length < 2) {
    return {
      baseDate: null,
      points: [],
      eligible: false,
      reason: "Normalisasi indeks basis 100 membutuhkan minimal 2 tanggal bersama bernilai non-nol.",
    };
  }

  const baseDate = commonDates[0];
  const baseA = mapA.get(baseDate)!;
  const baseB = mapB.get(baseDate)!;

  const allDates = Array.from(new Set([...mapA.keys(), ...mapB.keys()]))
    .filter((d) => d >= baseDate)
    .sort();

  const points = allDates.map((d) => {
    const a = mapA.get(d);
    const b = mapB.get(d);
    return {
      observationDate: d,
      valueA: a !== undefined ? Number(((a / baseA) * 100).toFixed(2)) : null,
      valueB: b !== undefined ? Number(((b / baseB) * 100).toFixed(2)) : null,
    };
  });

  return { baseDate, points, eligible: true };
}

/**
 * Explicitly parses decimal numbers supporting Indonesian comma format ("5,75", "15.850,25")
 * and US/ISO dot format ("5.75", "15,850.25") while rejecting non-finite garbage.
 */
export function parseLocaleNumber(
  raw: string | number | null | undefined,
  mode: DecimalFormatMode = "auto"
): { value: number | null; valid: boolean; error?: string } {
  if (raw === null || raw === undefined) {
    return { value: null, valid: true };
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw)
      ? { value: raw, valid: true }
      : { value: null, valid: false, error: "Nilai numerik tidak finite." };
  }

  const s = raw.trim();
  if (!s || ["na", "n/a", "null", "none", "-", "—"].includes(s.toLowerCase())) {
    return { value: null, valid: true };
  }

  // Strip spaces and common currency/percent decorations if accidentally pasted
  let cleaned = s.replace(/\s+/g, "").replace(/%$/, "");

  if (mode === "comma") {
    // Indonesian: dot = thousands, comma = decimal
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (mode === "dot") {
    // US/ISO: comma = thousands, dot = decimal
    cleaned = cleaned.replace(/,/g, "");
  } else {
    // Auto mode: detect cleanly
    const hasComma = cleaned.includes(",");
    const hasDot = cleaned.includes(".");
    if (hasComma && hasDot) {
      // Whichever appears last is the decimal separator
      if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
        cleaned = cleaned.replace(/\./g, "").replace(",", ".");
      } else {
        cleaned = cleaned.replace(/,/g, "");
      }
    } else if (hasComma) {
      // Single comma with != 3 trailing digits OR single comma like "5,75" -> decimal comma
      const parts = cleaned.split(",");
      if (parts.length === 2 && parts[1].length !== 3) {
        cleaned = `${parts[0]}.${parts[1]}`;
      } else if (parts.length === 2 && parts[0].replace("-", "").length <= 3) {
        // e.g. "5,750" or "6,250" ambiguous; treat single comma as decimal when mode is auto
        cleaned = `${parts[0]}.${parts[1]}`;
      } else {
        cleaned = cleaned.replace(/,/g, "");
      }
    }
  }

  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    return { value: null, valid: false, error: `Angka tidak valid: '${s}'` };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { value: null, valid: false, error: `Angka tidak finite: '${s}'` };
  }
  return { value: num, valid: true };
}

/**
 * Computes responsive, human-friendly [min, max] axis bounds strictly from visible data values
 * so trends (e.g. USD/IDR 15,000–18,500 or BI-Rate 3.5%–6.25%) fill the chart height cleanly
 * instead of being squashed against a forced 0 baseline.
 */
export function computeResponsiveAxisDomain(
  values: Array<number | null | undefined>,
  options: {
    paddingRatio?: number;
    clampZeroFloor?: boolean;
    includeZero?: boolean;
  } = {}
): [number, number] {
  const finite = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (finite.length === 0) return [0, 1];

  const paddingRatio = options.paddingRatio ?? 0.12;
  const rawMin = Math.min(...finite);
  const rawMax = Math.max(...finite);
  const span = rawMax - rawMin;

  let low: number;
  let high: number;

  if (span === 0) {
    const pad = Math.max(Math.abs(rawMin) * 0.08, rawMin === 0 ? 1 : 0.25);
    low = rawMin - pad;
    high = rawMax + pad;
  } else {
    const pad = span * paddingRatio;
    low = rawMin - pad;
    high = rawMax + pad;
  }

  if (options.includeZero) {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
  }

  if (options.clampZeroFloor && rawMin >= 0 && low < 0) {
    low = 0;
  }

  // Round to a clean human-readable step so Recharts ticks stay crisp
  const range = Math.max(high - low, 1e-6);
  const roughStep = range / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;

  const niceLow = Math.floor(low / step) * step;
  const niceHigh = Math.ceil(high / step) * step;

  const finalLow = options.clampZeroFloor && rawMin >= 0 ? Math.max(0, niceLow) : niceLow;
  const finalHigh = niceHigh <= finalLow ? finalLow + step : niceHigh;

  return [Number(finalLow.toFixed(4)), Number(finalHigh.toFixed(4))];
}

export function formatResponsiveAxisTick(value: number): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (abs >= 100) return Math.round(value).toLocaleString("en-US");
  if (Number.isInteger(value)) return String(value);
  return Number(value.toFixed(2)).toString();
}
