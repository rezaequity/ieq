import {
  computePeriodChange,
  computeResponsiveAxisDomain,
  formatResponsiveAxisTick,
  type DriverChartType,
  type DriverSeriesPoint,
} from "@/lib/driver-analytics";
import { formatNullableNumber } from "@/lib/utils";

export type FigureExportMode = "annotated" | "plain";
export type FigureExportResolution = "standard" | "high";
export type FigureExportBackground = "white" | "transparent";

export interface DriverFigureMultiLinePayload {
  normalized: boolean;
  baseDate: string | null;
  compareCode: string;
  compareName: string;
  compareUnit: string;
  points: Array<{
    observationDate: string;
    valueA: number | null;
    valueB: number | null;
  }>;
}

export interface DriverFigureScatterPayload {
  compareCode: string;
  compareName: string;
  compareUnit: string;
  points: Array<{
    date: string;
    x: number;
    y: number;
  }>;
}

export interface DriverFigureExportInput {
  driverCode: string;
  driverName: string;
  unit: string;
  frequency: string;
  sourceLabel?: string | null;
  chartType: DriverChartType;
  compareMode: "none" | "multiline" | "scatter";
  observations: DriverSeriesPoint[];
  multiLine?: DriverFigureMultiLinePayload | null;
  scatter?: DriverFigureScatterPayload | null;
  mode: FigureExportMode;
  resolution: FigureExportResolution;
  background: FigureExportBackground;
  caption?: string;
}

export interface DriverFigureDimensions {
  viewWidth: number;
  viewHeight: number;
  outputWidth: number;
  outputHeight: number;
  scale: number;
}

const FONT_DISPLAY =
  "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_SANS =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines = 3): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  // Append remaining words trimmed if truncated
  const consumed = lines.join(" ").length;
  if (consumed < cleaned.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length > maxCharsPerLine - 1
        ? `${last.slice(0, maxCharsPerLine - 1)}…`
        : `${last}…`;
  }
  return lines;
}

function generateLinearTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) return [min];
  const step = (max - min) / (count - 1);
  const ticks: number[] = [];
  for (let i = 0; i < count; i++) {
    ticks.push(min + step * i);
  }
  return ticks;
}

export function resolveFigureDateSpan(input: Pick<
  DriverFigureExportInput,
  "compareMode" | "observations" | "multiLine" | "scatter"
>): { startDate: string | null; endDate: string | null; pointCount: number } {
  if (input.compareMode === "scatter" && input.scatter?.points.length) {
    const sorted = [...input.scatter.points].sort((a, b) => a.date.localeCompare(b.date));
    return {
      startDate: sorted[0].date.slice(0, 10),
      endDate: sorted[sorted.length - 1].date.slice(0, 10),
      pointCount: sorted.length,
    };
  }
  if (input.compareMode === "multiline" && input.multiLine?.points.length) {
    const valid = input.multiLine.points.filter(
      (p) =>
        (p.valueA !== null && Number.isFinite(p.valueA)) ||
        (p.valueB !== null && Number.isFinite(p.valueB))
    );
    if (valid.length === 0) return { startDate: null, endDate: null, pointCount: 0 };
    return {
      startDate: valid[0].observationDate.slice(0, 10),
      endDate: valid[valid.length - 1].observationDate.slice(0, 10),
      pointCount: valid.length,
    };
  }
  const valid = input.observations.filter(
    (o) => o.value !== null && Number.isFinite(o.value)
  );
  if (valid.length === 0) return { startDate: null, endDate: null, pointCount: 0 };
  return {
    startDate: valid[0].observationDate.slice(0, 10),
    endDate: valid[valid.length - 1].observationDate.slice(0, 10),
    pointCount: valid.length,
  };
}

export function buildDriverFigureFilename(input: {
  driverCode: string;
  startDate: string | null;
  endDate: string | null;
  mode: FigureExportMode;
  compareCode?: string | null;
}): string {
  const safeCode = input.driverCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "_");
  const startYm = input.startDate ? input.startDate.slice(0, 7) : "nodate";
  const endYm = input.endDate ? input.endDate.slice(0, 7) : "nodate";
  const datePart = startYm === endYm ? startYm : `${startYm}_${endYm}`;
  const cmpPart = input.compareCode
    ? `_vs_${input.compareCode.trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, "_")}`
    : "";
  const modeSuffix = input.mode === "plain" ? "figure_plain" : "figure";
  return `${safeCode}${cmpPart}_${datePart}_${modeSuffix}.png`;
}

export function buildDefaultFigureCaption(input: {
  driverName: string;
  driverCode: string;
  unit: string;
  frequency: string;
  startDate: string | null;
  endDate: string | null;
  sourceLabel?: string | null;
  compareMode: "none" | "multiline" | "scatter";
  compareName?: string | null;
  normalized?: boolean;
}): string {
  const periodText =
    input.startDate && input.endDate
      ? input.startDate === input.endDate
        ? `periode ${input.startDate}`
        : `periode ${input.startDate} hingga ${input.endDate}`
      : "rentang terpilih";
  const srcText = input.sourceLabel ? ` Sumber: ${input.sourceLabel}.` : "";
  if (input.compareMode === "multiline" && input.compareName) {
    const normNote = input.normalized ? " (dinormalisasi ke Indeks Basis 100)" : "";
    return `Perbandingan seri aktual ${input.driverName} terhadap ${input.compareName}${normNote}, ${periodText}.${srcText}`;
  }
  if (input.compareMode === "scatter" && input.compareName) {
    return `Sebaran pasangan observasi tanggal identik antara ${input.driverName} (${input.unit}) dan ${input.compareName}, ${periodText}.${srcText}`;
  }
  return `Perkembangan historis aktual ${input.driverName} (${input.driverCode}, ${input.unit}, frekuensi ${input.frequency}) untuk ${periodText}.${srcText}`;
}

export function getFigureDimensions(
  mode: FigureExportMode,
  resolution: FigureExportResolution,
  hasCaption: boolean
): DriverFigureDimensions {
  const viewWidth = 1200;
  const viewHeight = mode === "annotated" ? (hasCaption ? 730 : 680) : 600;
  const scale = resolution === "high" ? 2 : 1;
  return {
    viewWidth,
    viewHeight,
    outputWidth: viewWidth * scale,
    outputHeight: viewHeight * scale,
    scale,
  };
}

/**
 * Generates a self-contained, crisp, zero-clipping SVG figure strictly from actual
 * visible observations. Returns null if no valid data points are present.
 */
export function buildDriverFigureSvg(input: DriverFigureExportInput): {
  svg: string;
  dimensions: DriverFigureDimensions;
  filename: string;
  startDate: string | null;
  endDate: string | null;
  pointCount: number;
} | null {
  const span = resolveFigureDateSpan(input);
  if (span.pointCount === 0) return null;

  const isAnnotated = input.mode === "annotated";
  const captionLines = isAnnotated
    ? wrapTextLines(input.caption ?? "", 118, 3)
    : [];
  const dims = getFigureDimensions(input.mode, input.resolution, captionLines.length > 0);
  const { viewWidth: W, viewHeight: H } = dims;

  const compareCode =
    input.compareMode === "multiline"
      ? input.multiLine?.compareCode
      : input.compareMode === "scatter"
        ? input.scatter?.compareCode
        : null;

  const filename = buildDriverFigureFilename({
    driverCode: input.driverCode,
    startDate: span.startDate,
    endDate: span.endDate,
    mode: input.mode,
    compareCode,
  });

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none">`
  );

  // Background
  if (input.background === "white") {
    parts.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#FFFFFF" />`);
  }

  // Layout bounds for plot area
  let plotTop = isAnnotated ? 142 : 42;
  const plotBottom = isAnnotated
    ? captionLines.length > 0
      ? H - 148
      : H - 102
    : H - 78;
  const plotRight = W - 46;

  // Header block for Annotated Mode
  if (isAnnotated) {
    // Subtle top Cobalt accent bar
    parts.push(`<rect x="44" y="28" width="44" height="4" rx="2" fill="#2563EB" />`);

    // Title
    const titleText =
      input.compareMode === "multiline" && input.multiLine
        ? `${input.driverName} vs ${input.multiLine.compareName}`
        : input.compareMode === "scatter" && input.scatter
          ? `Scatter: ${input.driverName} vs ${input.scatter.compareName}`
          : input.driverName;

    parts.push(
      `<text x="44" y="64" font-family="${FONT_DISPLAY}" font-size="23" font-weight="800" fill="#0B1221">${escapeXml(
        titleText.length > 68 ? `${titleText.slice(0, 67)}…` : titleText
      )}</text>`
    );

    // Metadata subtitle line (ID, unit, frequency, date span)
    const dateRangeLabel =
      span.startDate && span.endDate
        ? span.startDate === span.endDate
          ? span.startDate
          : `${span.startDate} – ${span.endDate}`
        : "—";
    const metaLine = `${input.driverCode}  ·  Satuan: ${input.unit}  ·  Frekuensi: ${input.frequency}  ·  Periode: ${dateRangeLabel}`;
    parts.push(
      `<text x="44" y="88" font-family="${FONT_MONO}" font-size="12" font-weight="500" fill="#475569">${escapeXml(
        metaLine
      )}</text>`
    );

    // Right-side latest KPI summary (single-series only)
    if (input.compareMode === "none") {
      const stats = computePeriodChange(input.observations);
      if (stats.latestValue !== null) {
        const latestStr = `${formatNullableNumber(stats.latestValue, { decimals: 2 })} ${input.unit}`;
        parts.push(
          `<text x="${plotRight}" y="62" text-anchor="end" font-family="${FONT_MONO}" font-size="22" font-weight="700" fill="#0B1221">${escapeXml(
            latestStr
          )}</text>`
        );
        if (stats.absoluteChange !== null) {
          const isUp = stats.absoluteChange >= 0;
          const sign = isUp ? "+" : "";
          const pct =
            stats.percentChange !== null
              ? ` (${stats.percentChange >= 0 ? "+" : ""}${stats.percentChange}%)`
              : "";
          const deltaStr = `${sign}${formatNullableNumber(stats.absoluteChange, {
            decimals: 2,
          })} ${input.unit}${pct} · per ${stats.latestDate ?? ""}`;
          parts.push(
            `<text x="${plotRight}" y="84" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" font-weight="600" fill="${
              isUp ? "#059669" : "#E11D48"
            }">${escapeXml(deltaStr)}</text>`
          );
        }
      }
    }

    // Subtle header divider
    parts.push(`<line x1="44" y1="106" x2="${plotRight}" y2="106" stroke="#E5E7EB" stroke-width="1" />`);
  }

  // Render chart content according to active mode
  if (input.compareMode === "scatter" && input.scatter && input.scatter.points.length > 0) {
    const pts = input.scatter.points;
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const [xMin, xMax] = computeResponsiveAxisDomain(xs, {
      paddingRatio: 0.12,
      clampZeroFloor: xs.every((v) => v >= 0),
    });
    const [yMin, yMax] = computeResponsiveAxisDomain(ys, {
      paddingRatio: 0.12,
      clampZeroFloor: ys.every((v) => v >= 0),
    });

    const yTicks = generateLinearTicks(yMin, yMax, 5);
    const xTicks = generateLinearTicks(xMin, xMax, 5);
    const maxYLabelLen = Math.max(...yTicks.map((t) => formatResponsiveAxisTick(t).length), 4);
    const plotLeft = Math.max(88, 56 + maxYLabelLen * 8);
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const mapX = (v: number) =>
      plotLeft + (xMax === xMin ? 0.5 : (v - xMin) / (xMax - xMin)) * plotW;
    const mapY = (v: number) =>
      plotBottom - (yMax === yMin ? 0.5 : (v - yMin) / (yMax - yMin)) * plotH;

    // Grid & Y ticks
    for (const yt of yTicks) {
      const y = mapY(yt);
      parts.push(
        `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="#E6ECF5" stroke-dasharray="4 4" stroke-width="1" />`
      );
      parts.push(
        `<text x="${plotLeft - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          formatResponsiveAxisTick(yt)
        )}</text>`
      );
    }

    // X ticks
    for (const xt of xTicks) {
      const x = mapX(xt);
      parts.push(
        `<line x1="${x.toFixed(1)}" y1="${plotTop}" x2="${x.toFixed(1)}" y2="${plotBottom}" stroke="#F1F5F9" stroke-dasharray="4 4" stroke-width="1" />`
      );
      parts.push(
        `<text x="${x.toFixed(1)}" y="${plotBottom + 22}" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          formatResponsiveAxisTick(xt)
        )}</text>`
      );
    }

    // Axes lines
    parts.push(
      `<line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="#CBD5E1" stroke-width="1.2" />`
    );
    parts.push(
      `<line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#CBD5E1" stroke-width="1.2" />`
    );

    // Axis titles
    parts.push(
      `<text x="${(plotLeft + plotRight) / 2}" y="${plotBottom + 44}" text-anchor="middle" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="#334155">${escapeXml(
        `${input.driverName} (${input.unit})`
      )}</text>`
    );
    parts.push(
      `<text x="24" y="${(plotTop + plotBottom) / 2}" text-anchor="middle" transform="rotate(-90 24 ${(plotTop + plotBottom) / 2})" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="#334155">${escapeXml(
        `${input.scatter.compareName} (${input.scatter.compareUnit})`
      )}</text>`
    );

    // Scatter points
    for (const pt of pts) {
      parts.push(
        `<circle cx="${mapX(pt.x).toFixed(1)}" cy="${mapY(pt.y).toFixed(1)}" r="5" fill="#2563EB" fill-opacity="0.82" stroke="#FFFFFF" stroke-width="1.4" />`
      );
    }
  } else if (
    input.compareMode === "multiline" &&
    input.multiLine &&
    input.multiLine.points.length > 0
  ) {
    const ml = input.multiLine;
    // Legend at top of plot
    const legendY = isAnnotated ? 128 : 26;
    plotTop = isAnnotated ? 152 : 52;
    const labelA = ml.normalized
      ? `${input.driverName} (Indeks 100)`
      : `${input.driverName} (${input.unit})`;
    const labelB = ml.normalized
      ? `${ml.compareName} (Indeks 100)`
      : `${ml.compareName} (${ml.compareUnit})`;

    const vals: Array<number | null> = [];
    for (const p of ml.points) vals.push(p.valueA, p.valueB);
    const hasNeg = vals.some((v) => v !== null && v < 0);
    const [yMin, yMax] = computeResponsiveAxisDomain(vals, {
      paddingRatio: 0.12,
      clampZeroFloor: !hasNeg,
    });
    const yTicks = generateLinearTicks(yMin, yMax, 5);
    const maxYLabelLen = Math.max(...yTicks.map((t) => formatResponsiveAxisTick(t).length), 4);
    const plotLeft = Math.max(82, 48 + maxYLabelLen * 8);
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    // Draw legend
    parts.push(
      `<rect x="${plotLeft}" y="${legendY - 6}" width="14" height="3.5" rx="1.75" fill="#0B1221" />`
    );
    parts.push(
      `<text x="${plotLeft + 20}" y="${legendY}" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="#0B1221">${escapeXml(
        labelA.slice(0, 48)
      )}</text>`
    );
    const legendBX = Math.min(plotLeft + 340, W / 2 + 20);
    parts.push(
      `<rect x="${legendBX}" y="${legendY - 6}" width="14" height="3.5" rx="1.75" fill="#059669" />`
    );
    parts.push(
      `<text x="${legendBX + 20}" y="${legendY}" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="#059669">${escapeXml(
        labelB.slice(0, 48)
      )}</text>`
    );

    const n = ml.points.length;
    const mapX = (idx: number) =>
      plotLeft + (n <= 1 ? plotW / 2 : (idx / (n - 1)) * plotW);
    const mapY = (v: number) =>
      plotBottom - (yMax === yMin ? 0.5 : (v - yMin) / (yMax - yMin)) * plotH;

    // Grid & Y ticks
    for (const yt of yTicks) {
      const y = mapY(yt);
      parts.push(
        `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="#E6ECF5" stroke-dasharray="4 4" stroke-width="1" />`
      );
      parts.push(
        `<text x="${plotLeft - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          formatResponsiveAxisTick(yt)
        )}</text>`
      );
    }

    // X axis & ticks
    parts.push(
      `<line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="#CBD5E1" stroke-width="1.2" />`
    );
    const tickCount = Math.min(6, n);
    for (let i = 0; i < tickCount; i++) {
      const idx = tickCount === 1 ? 0 : Math.round((i / (tickCount - 1)) * (n - 1));
      const x = mapX(idx);
      const anchor = i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle";
      parts.push(
        `<text x="${x.toFixed(1)}" y="${plotBottom + 24}" text-anchor="${anchor}" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          ml.points[idx].observationDate.slice(0, 10)
        )}</text>`
      );
    }

    // Helper to build polyline segments respecting nulls (no interpolation across gaps)
    const drawSeries = (key: "valueA" | "valueB", color: string) => {
      let d = "";
      let penDown = false;
      const dots: Array<[number, number]> = [];
      ml.points.forEach((p, idx) => {
        const val = p[key];
        if (val === null || !Number.isFinite(val)) {
          penDown = false;
          return;
        }
        const x = mapX(idx);
        const y = mapY(val);
        dots.push([x, y]);
        d += `${penDown ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)} `;
        penDown = true;
      });
      if (d) {
        parts.push(
          `<path d="${d.trim()}" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" />`
        );
      }
      if (dots.length <= 60) {
        for (const [cx, cy] of dots) {
          parts.push(
            `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="${color}" stroke="#FFFFFF" stroke-width="1" />`
          );
        }
      }
    };

    drawSeries("valueA", "#0B1221");
    drawSeries("valueB", "#059669");
  } else {
    // Single-series: line, area, bar, step, or timeline (rendered as crisp event stem chart)
    const obs = input.observations;
    const valid = obs.filter((o) => o.value !== null && Number.isFinite(o.value));
    const hasNeg = valid.some((o) => (o.value ?? 0) < 0);
    const [yMin, yMax] = computeResponsiveAxisDomain(
      valid.map((o) => o.value),
      { paddingRatio: 0.12, clampZeroFloor: !hasNeg }
    );
    const yTicks = generateLinearTicks(yMin, yMax, 5);
    const maxYLabelLen = Math.max(...yTicks.map((t) => formatResponsiveAxisTick(t).length), 4);
    const plotLeft = Math.max(82, 48 + maxYLabelLen * 8);

    // Legend / unit indicator at top of plot
    const legendY = isAnnotated ? 128 : 26;
    plotTop = isAnnotated ? 152 : 52;
    const plotW = plotRight - plotLeft;
    const plotH = plotBottom - plotTop;

    const legendColor = input.chartType === "bar" ? "#2563EB" : "#0B1221";
    parts.push(
      `<rect x="${plotLeft}" y="${legendY - 6}" width="14" height="3.5" rx="1.75" fill="${legendColor}" />`
    );
    parts.push(
      `<text x="${plotLeft + 20}" y="${legendY}" font-family="${FONT_SANS}" font-size="12" font-weight="600" fill="#334155">${escapeXml(
        `${input.driverName} (${input.unit})`
      )}</text>`
    );

    const n = obs.length;
    const isBar = input.chartType === "bar";
    const mapX = (idx: number) => {
      if (isBar) {
        const slot = plotW / Math.max(1, n);
        return plotLeft + slot * (idx + 0.5);
      }
      return plotLeft + (n <= 1 ? plotW / 2 : (idx / (n - 1)) * plotW);
    };
    const mapY = (v: number) =>
      plotBottom - (yMax === yMin ? 0.5 : (v - yMin) / (yMax - yMin)) * plotH;

    // Grid & Y ticks
    for (const yt of yTicks) {
      const y = mapY(yt);
      parts.push(
        `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="#E6ECF5" stroke-dasharray="4 4" stroke-width="1" />`
      );
      parts.push(
        `<text x="${plotLeft - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          formatResponsiveAxisTick(yt)
        )}</text>`
      );
    }

    // Zero reference line when negative values exist
    if (hasNeg && yMin < 0 && yMax > 0) {
      const zy = mapY(0);
      parts.push(
        `<line x1="${plotLeft}" y1="${zy.toFixed(1)}" x2="${plotRight}" y2="${zy.toFixed(1)}" stroke="#94A3B8" stroke-width="1.2" />`
      );
    }

    // X-axis baseline & evenly spaced date ticks (never overlapping)
    parts.push(
      `<line x1="${plotLeft}" y1="${plotBottom}" x2="${plotRight}" y2="${plotBottom}" stroke="#CBD5E1" stroke-width="1.2" />`
    );
    parts.push(
      `<line x1="${plotLeft}" y1="${plotTop}" x2="${plotLeft}" y2="${plotBottom}" stroke="#CBD5E1" stroke-width="1.2" />`
    );

    const tickCount = Math.min(6, n);
    for (let i = 0; i < tickCount; i++) {
      const idx = tickCount === 1 ? 0 : Math.round((i / (tickCount - 1)) * (n - 1));
      const x = mapX(idx);
      const anchor = i === 0 ? "start" : i === tickCount - 1 ? "end" : "middle";
      parts.push(
        `<text x="${x.toFixed(1)}" y="${plotBottom + 24}" text-anchor="${anchor}" font-family="${FONT_MONO}" font-size="11.5" fill="#64748B">${escapeXml(
          obs[idx].observationDate.slice(0, 10)
        )}</text>`
      );
    }

    if (isBar) {
      const slot = plotW / Math.max(1, n);
      const barW = Math.max(3, Math.min(34, slot * 0.66));
      const zeroY = hasNeg ? mapY(0) : plotBottom;
      obs.forEach((p, idx) => {
        if (p.value === null || !Number.isFinite(p.value)) return;
        const cx = mapX(idx);
        const py = mapY(p.value);
        const top = Math.min(py, zeroY);
        const bh = Math.max(1.5, Math.abs(zeroY - py));
        parts.push(
          `<rect x="${(cx - barW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(
            1
          )}" height="${bh.toFixed(1)}" rx="3" fill="#2563EB" />`
        );
      });
    } else if (input.chartType === "timeline") {
      // Crisp event stem + marker representation for timeline exports
      obs.forEach((p, idx) => {
        if (p.value === null || !Number.isFinite(p.value)) return;
        const cx = mapX(idx);
        const py = mapY(p.value);
        parts.push(
          `<line x1="${cx.toFixed(1)}" y1="${plotBottom}" x2="${cx.toFixed(1)}" y2="${py.toFixed(
            1
          )}" stroke="#93C5FD" stroke-width="2" />`
        );
        parts.push(
          `<circle cx="${cx.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="#2563EB" stroke="#FFFFFF" stroke-width="1.5" />`
        );
      });
    } else {
      // Line, Area, or Step (respecting null gaps without fabricating interpolation)
      const isStep = input.chartType === "step";
      const isArea = input.chartType === "area";
      const segments: Array<Array<[number, number]>> = [];
      let currentSeg: Array<[number, number]> = [];

      obs.forEach((p, idx) => {
        if (p.value === null || !Number.isFinite(p.value)) {
          if (currentSeg.length > 0) {
            segments.push(currentSeg);
            currentSeg = [];
          }
          return;
        }
        currentSeg.push([mapX(idx), mapY(p.value)]);
      });
      if (currentSeg.length > 0) segments.push(currentSeg);

      for (const seg of segments) {
        if (seg.length === 0) continue;
        let d = `M${seg[0][0].toFixed(1)},${seg[0][1].toFixed(1)}`;
        for (let i = 1; i < seg.length; i++) {
          const [px, py] = seg[i - 1];
          const [cx, cy] = seg[i];
          if (isStep) {
            d += ` L${cx.toFixed(1)},${py.toFixed(1)} L${cx.toFixed(1)},${cy.toFixed(1)}`;
          } else {
            d += ` L${cx.toFixed(1)},${cy.toFixed(1)}`;
          }
        }

        if (isArea && seg.length > 1) {
          const firstX = seg[0][0].toFixed(1);
          const lastX = seg[seg.length - 1][0].toFixed(1);
          const areaD = `${d} L${lastX},${plotBottom.toFixed(1)} L${firstX},${plotBottom.toFixed(1)} Z`;
          parts.push(`<path d="${areaD}" fill="#2563EB" fill-opacity="0.13" />`);
        }

        parts.push(
          `<path d="${d}" stroke="#0B1221" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" />`
        );

        if (valid.length <= 64) {
          for (const [cx, cy] of seg) {
            parts.push(
              `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="#2563EB" stroke="#FFFFFF" stroke-width="1.1" />`
            );
          }
        }
      }
    }
  }

  // Annotated mode: Editable Caption + Source Footer
  if (isAnnotated) {
    let footerY = H - 30;
    if (captionLines.length > 0) {
      const capTop = plotBottom + 56;
      parts.push(
        `<rect x="44" y="${capTop}" width="${plotRight - 44}" height="${
          captionLines.length * 18 + 18
        }" rx="8" fill="#F8FAFD" stroke="#E6ECF5" stroke-width="1" />`
      );
      captionLines.forEach((line, idx) => {
        parts.push(
          `<text x="58" y="${capTop + 21 + idx * 18}" font-family="${FONT_SANS}" font-size="12" fill="#334155">${escapeXml(
            line
          )}</text>`
        );
      });
      footerY = H - 22;
    }

    const srcText = `Sumber: ${input.sourceLabel || "Master Variabel IEQ Intelligence"}`;
    const metaRight = `IEQ Intelligence · ${span.pointCount} titik aktual (tanpa interpolasi celah)`;
    parts.push(
      `<text x="44" y="${footerY}" font-family="${FONT_SANS}" font-size="11" fill="#64748B">${escapeXml(
        srcText
      )}</text>`
    );
    parts.push(
      `<text x="${plotRight}" y="${footerY}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="#64748B">${escapeXml(
        metaRight
      )}</text>`
    );
  }

  parts.push("</svg>");

  return {
    svg: parts.join("\n"),
    dimensions: dims,
    filename,
    startDate: span.startDate,
    endDate: span.endDate,
    pointCount: span.pointCount,
  };
}

/**
 * Rasterizes a self-contained SVG string into a crisp PNG Blob at the requested resolution.
 * Browser-only utility.
 */
export async function renderSvgToPngBlob(
  svgMarkup: string,
  outputWidth: number,
  outputHeight: number
): Promise<Blob> {
  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal merender SVG grafik untuk ekspor PNG."));
      el.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context tidak tersedia pada browser ini.");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, outputWidth, outputHeight);
    ctx.drawImage(img, 0, 0, outputWidth, outputHeight);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error("Gagal mengonversi figure ke file PNG."));
          else resolve(blob);
        },
        "image/png",
        1
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
