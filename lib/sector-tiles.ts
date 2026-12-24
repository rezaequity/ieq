export type SectorTileViewMode = "premium" | "compact" | "heatmap";
export type HeatmapMetricMode = "issuers" | "coverage";

export interface SectorTileInput {
  code: string;
  name: string;
  totalIndustryGroups: number | null;
  totalIndustries: number | null;
  totalSubIndustries: number | null;
  issuerCount: number | null;
  representedIndustries: number | null;
  representedSubIndustries: number | null;
  mediumConfidenceCount: number | null;
  lowConfidenceCount: number | null;
}

export interface SectorTileMetricItem extends SectorTileInput {
  /** Proporsi emiten sektor terhadap total emiten terpetakan (null jika data/denominator tidak valid). */
  issuerSharePct: number | null;
  /** Cakupan industri: representedIndustries / totalIndustries * 100 (null jika tidak valid). */
  industryCoveragePct: number | null;
  /** Cakupan sub-industri: representedSubIndustries / totalSubIndustries * 100 (null jika tidak valid). */
  subIndustryCoveragePct: number | null;
}

export interface SectorTileSummary {
  items: SectorTileMetricItem[];
  totalMappedIssuers: number;
  maxIssuers: number;
  maxIndustryCoveragePct: number;
}

function isValidNumber(val: number | null | undefined): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

export function safeRatioPct(
  numerator: number | null | undefined,
  denominator: number | null | undefined
): number | null {
  if (!isValidNumber(numerator) || !isValidNumber(denominator) || denominator <= 0) {
    return null;
  }
  const raw = (numerator / denominator) * 100;
  return Number.isFinite(raw) ? raw : null;
}

export function computeSectorTileSummary(sectors: SectorTileInput[]): SectorTileSummary {
  const totalMappedIssuers = sectors.reduce((acc, s) => {
    return acc + (isValidNumber(s.issuerCount) && s.issuerCount > 0 ? s.issuerCount : 0);
  }, 0);

  let maxIssuers = 0;
  let maxIndustryCoveragePct = 0;

  const items: SectorTileMetricItem[] = sectors.map((sector) => {
    const issuerSharePct =
      totalMappedIssuers > 0 ? safeRatioPct(sector.issuerCount, totalMappedIssuers) : null;
    const industryCoveragePct = safeRatioPct(
      sector.representedIndustries,
      sector.totalIndustries
    );
    const subIndustryCoveragePct = safeRatioPct(
      sector.representedSubIndustries,
      sector.totalSubIndustries
    );

    if (isValidNumber(sector.issuerCount) && sector.issuerCount > maxIssuers) {
      maxIssuers = sector.issuerCount;
    }
    if (isValidNumber(industryCoveragePct) && industryCoveragePct > maxIndustryCoveragePct) {
      maxIndustryCoveragePct = industryCoveragePct;
    }

    return {
      ...sector,
      issuerSharePct,
      industryCoveragePct,
      subIndustryCoveragePct,
    };
  });

  return {
    items,
    totalMappedIssuers,
    maxIssuers,
    maxIndustryCoveragePct,
  };
}

export function formatTileInteger(value: number | null | undefined): string {
  if (!isValidNumber(value)) return "N/A";
  return Math.round(value).toLocaleString("id-ID");
}

export function formatTilePct(value: number | null | undefined, decimals = 1): string {
  if (!isValidNumber(value)) return "N/A";
  return `${value.toFixed(decimals)}%`;
}

export interface HeatmapVisualStyle {
  level: 0 | 1 | 2 | 3 | 4 | 5;
  bgClass: string;
  borderClass: string;
  textClass: string;
  mutedTextClass: string;
  badgeClass: string;
  label: string;
}

export const HEATMAP_LEGEND_STEPS: HeatmapVisualStyle[] = [
  {
    level: 1,
    bgClass: "bg-[#EEF4FB]",
    borderClass: "border-[#C7D9EE]",
    textClass: "text-[#172B4D]",
    mutedTextClass: "text-[#475569]",
    badgeClass: "bg-white/80 text-[#172B4D] border-[#C7D9EE]",
    label: "Sangat Rendah",
  },
  {
    level: 2,
    bgClass: "bg-[#CFE0F5]",
    borderClass: "border-[#9EC0E8]",
    textClass: "text-[#172B4D]",
    mutedTextClass: "text-[#334155]",
    badgeClass: "bg-white/80 text-[#172B4D] border-[#9EC0E8]",
    label: "Rendah",
  },
  {
    level: 3,
    bgClass: "bg-[#6C9AD3]",
    borderClass: "border-[#4D81C2]",
    textClass: "text-white",
    mutedTextClass: "text-white/90",
    badgeClass: "bg-[#172B4D]/25 text-white border-white/25",
    label: "Menengah",
  },
  {
    level: 4,
    bgClass: "bg-[#2C5A96]",
    borderClass: "border-[#21477A]",
    textClass: "text-white",
    mutedTextClass: "text-white/85",
    badgeClass: "bg-white/15 text-white border-white/25",
    label: "Tinggi",
  },
  {
    level: 5,
    bgClass: "bg-[#172B4D]",
    borderClass: "border-[#0F1E38]",
    textClass: "text-white",
    mutedTextClass: "text-white/80",
    badgeClass: "bg-white/15 text-white border-white/25",
    label: "Tertinggi",
  },
];

export const HEATMAP_NA_STYLE: HeatmapVisualStyle = {
  level: 0,
  bgClass: "bg-[#F1F5F9]",
  borderClass: "border-[#CBD5E1]",
  textClass: "text-[#475569]",
  mutedTextClass: "text-[#64748B]",
  badgeClass: "bg-white text-[#475569] border-[#CBD5E1]",
  label: "N/A",
};

export function getHeatmapVisualStyle(
  value: number | null | undefined,
  maxValue: number
): HeatmapVisualStyle {
  if (!isValidNumber(value) || maxValue <= 0) {
    return HEATMAP_NA_STYLE;
  }
  const ratio = Math.max(0, Math.min(1, value / maxValue));
  if (ratio <= 0.15) return HEATMAP_LEGEND_STEPS[0];
  if (ratio <= 0.35) return HEATMAP_LEGEND_STEPS[1];
  if (ratio <= 0.55) return HEATMAP_LEGEND_STEPS[2];
  if (ratio <= 0.8) return HEATMAP_LEGEND_STEPS[3];
  return HEATMAP_LEGEND_STEPS[4];
}
