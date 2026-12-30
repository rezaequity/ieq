import {
  CLASSIFICATION_META,
  type HospitalBenchmarkRow,
  type HospitalIssuerComputedView,
} from "@/lib/hospital-market-share";
import {
  measurementBasisLabelId,
  type ComputedMarketShareView,
} from "@/lib/market-share";
import type { CompanyMarketSharePayload } from "@/services/market-share-service";

export type MarketShareExportFormat = "png" | "pdf";

export interface MarketShareSvgDocument {
  svg: string;
  width: number;
  height: number;
  filenameBase: string;
}

const FONT_DISPLAY =
  "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_SANS =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

function escapeXml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateText(raw: string, maxLen: number): string {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(maxLen - 1, 1))}…`;
}

function wrapLines(raw: string, maxChars: number, maxLines = 3): string[] {
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length <= maxChars) {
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
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < clean.length) {
      lines[maxLines - 1] = truncateText(lines[maxLines - 1], maxChars);
    }
  }
  return lines;
}

function fmtPctId(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "N/A";
  return `${val.toFixed(2).replace(".", ",")}%`;
}

function fmtBnId(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "N/A";
  return `Rp${val.toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} M`;
}

function sanitizeFilenameSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

/**
 * Build a crisp, publication-ready SVG sheet for Indonesian Hospital Market Share.
 */
export function buildHospitalMarketShareExportSvg(params: {
  view: HospitalIssuerComputedView;
  subViewLabel: string;
  peerScope: "core" | "extended";
  benchmarkTitle: string;
  benchmarkRows: HospitalBenchmarkRow[];
  benchmarkDenominator: string;
  classificationLabel: string;
}): MarketShareSvgDocument {
  const {
    view,
    subViewLabel,
    benchmarkTitle,
    benchmarkRows,
    benchmarkDenominator,
    classificationLabel,
  } = params;
  const { activeIssuer } = view;

  const W = 1200;
  const visibleBench = benchmarkRows.slice(0, 10);
  const benchHeight = Math.max(240, 56 + visibleBench.length * 26);
  const topSectionY = 198;
  const midSectionH = Math.max(290, benchHeight);
  const bottomSectionY = topSectionY + midSectionH + 20;
  const bottomSectionH = 196;
  const H = bottomSectionY + bottomSectionH + 58;

  const coreShareText = activeIssuer.excludedFromPeerSum
    ? "Excluded"
    : view.corePeerRevenueSharePct !== null
    ? fmtPctId(view.corePeerRevenueSharePct)
    : "—";
  const extShareText = activeIssuer.excludedFromPeerSum
    ? "Excluded"
    : view.extendedPeerRevenueSharePct !== null
    ? fmtPctId(view.extendedPeerRevenueSharePct)
    : "N/A";
  const unitShareText = activeIssuer.excludedFromPeerSum
    ? "Excluded"
    : view.nationalUnitSharePct !== null
    ? fmtPctId(view.nationalUnitSharePct)
    : "N/A";

  const peerGroupLabel =
    activeIssuer.peerGroup === "core"
      ? "Core Peer (6 RS Inti)"
      : activeIssuer.peerGroup === "subsidiary"
      ? "Subsidiary — Excluded (SAME)"
      : "Extended Peer";

  // Historical 2023-2025 Trend SVG
  const trendX = 36;
  const trendY = topSectionY;
  const trendW = 540;
  const trendH = midSectionH;
  const plotL = trendX + 46;
  const plotR = trendX + trendW - 24;
  const plotT = trendY + 58;
  const plotB = trendY + trendH - 54;
  const plotW = plotR - plotL;
  const plotH = plotB - plotT;
  const years: Array<2023 | 2024 | 2025> = [2023, 2024, 2025];
  const maxTrendY = Math.ceil(
    Math.max(
      ...view.historicalCorePeers.flatMap((s) =>
        s.points.map((p) => p.corePeerSharePct ?? 0)
      ),
      10
    ) / 10
  ) * 10;

  const tx = (idx: number) => plotL + (idx / 2) * plotW;
  const ty = (val: number) => plotB - (val / maxTrendY) * plotH;

  const peerColors: Record<string, string> = {
    SILO: "#1D4ED8",
    HEAL: "#059669",
    MIKA: "#7C3AED",
    SRAJ: "#D97706",
    PRAY: "#0891B2",
    SAME: "#DC2626",
  };

  const trendGridSvg = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const val = maxTrendY * t;
      const y = ty(val);
      return `<line x1="${plotL}" x2="${plotR}" y1="${y}" y2="${y}" stroke="#E2E8F0" stroke-dasharray="3 3" />
        <text x="${plotL - 8}" y="${y + 4}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="#64748B">${Math.round(val)}%</text>`;
    })
    .join("");

  const trendLinesSvg = view.historicalCorePeers
    .map((series) => {
      const isAct = series.ticker === activeIssuer.ticker;
      const color = peerColors[series.ticker] ?? "#475569";
      const pts = series.points
        .map((p, idx) =>
          p.corePeerSharePct !== null ? `${tx(idx)},${ty(p.corePeerSharePct)}` : null
        )
        .filter(Boolean)
        .join(" ");
      const dots = series.points
        .map((p, idx) =>
          p.corePeerSharePct !== null
            ? `<circle cx="${tx(idx)}" cy="${ty(p.corePeerSharePct)}" r="${isAct ? 4.5 : 3}" fill="${color}" fill-opacity="${isAct ? 1 : 0.6}" stroke="#FFFFFF" stroke-width="1.2" />`
            : ""
        )
        .join("");
      return `<polyline fill="none" stroke="${color}" stroke-width="${isAct ? 3 : 1.5}" stroke-opacity="${isAct ? 1 : 0.5}" points="${pts}" />${dots}`;
    })
    .join("");

  const trendLegendSvg = view.historicalCorePeers
    .map((s, i) => {
      const lx = trendX + 18 + (i % 3) * 172;
      const ly = trendY + trendH - 22 + Math.floor(i / 3) * 14;
      const color = peerColors[s.ticker] ?? "#475569";
      const p25 = s.points[2]?.corePeerSharePct ?? null;
      const d = s.twoYearDeltaPp;
      const dTxt = d !== null ? `${d > 0 ? "+" : ""}${d.toFixed(2).replace(".", ",")}pp` : "";
      return `<circle cx="${lx}" cy="${ly - 3.5}" r="3.5" fill="${color}" />
        <text x="${lx + 8}" y="${ly}" font-family="${FONT_MONO}" font-size="10" font-weight="${s.isActive ? "700" : "500"}" fill="${s.isActive ? "#0B1221" : "#475569"}">${escapeXml(s.ticker)} ${escapeXml(fmtPctId(p25))} (${escapeXml(dTxt)})</text>`;
    })
    .join("");

  // Benchmark Horizontal Bar Chart SVG
  const benchX = 596;
  const benchY = topSectionY;
  const benchW = W - benchX - 36;
  const maxBenchShare = Math.max(
    ...visibleBench.map((r) => (r.sharePct !== null ? r.sharePct : 0)),
    1
  );

  const benchRowsSvg = visibleBench
    .map((r, idx) => {
      const ry = benchY + 54 + idx * 24;
      const barAreaX = benchX + 168;
      const barMaxW = benchW - 315;
      const barW =
        r.sharePct !== null ? Math.max((r.sharePct / maxBenchShare) * barMaxW, 4) : 0;
      const shareTxt = r.excludedFromPeerSum
        ? "Excluded"
        : r.sharePct !== null
        ? fmtPctId(r.sharePct)
        : "N/A";
      const rowBg = r.isActive
        ? `<rect x="${benchX + 10}" y="${ry - 14}" width="${benchW - 20}" height="22" rx="4" fill="#EFF6FF" />`
        : "";
      return `${rowBg}
        <text x="${benchX + 18}" y="${ry}" font-family="${FONT_MONO}" font-size="11" font-weight="${r.isActive ? "700" : "600"}" fill="${r.isActive ? "#1D4ED8" : "#0B1221"}">${escapeXml(r.ticker)}</text>
        <text x="${benchX + 66}" y="${ry}" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(truncateText(r.brand, 16))}</text>
        <rect x="${barAreaX}" y="${ry - 9}" width="${barMaxW}" height="10" rx="5" fill="#F1F5F9" />
        ${barW > 0 ? `<rect x="${barAreaX}" y="${ry - 9}" width="${barW.toFixed(1)}" height="10" rx="5" fill="${r.isActive ? "#2563EB" : "#94A3B8"}" />` : ""}
        <text x="${benchX + benchW - 86}" y="${ry}" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="#475569">${escapeXml(truncateText(r.displayValue, 15))}</text>
        <text x="${benchX + benchW - 18}" y="${ry}" text-anchor="end" font-family="${FONT_MONO}" font-size="11" font-weight="700" fill="${r.excludedFromPeerSum ? "#BE123C" : r.isActive ? "#1D4ED8" : "#0B1221"}">${escapeXml(shareTxt)}</text>`;
    })
    .join("");

  // Bottom Oncology/Specialty & Business Assets cards
  const oncLines =
    activeIssuer.oncologyAssets.length > 0
      ? activeIssuer.oncologyAssets.slice(0, 3).map((a) => `• ${truncateText(a, 70)}`)
      : ["• Tidak ada aset Oncology CoE khusus tercatat pada dataset awal."];

  const specMetricsLines =
    view.activeSpecialtyMetrics.length > 0
      ? view.activeSpecialtyMetrics.slice(0, 3).map((m) =>
          `• ${m.serviceLabel}: ${m.displayValue} (${CLASSIFICATION_META[m.classification].shortLabel})`
        )
      : [`• Profil layanan: ${truncateText(activeIssuer.specialtySummary, 68)}`];

  const assetLines = [
    `• Fasilitas Aktif: ${activeIssuer.hospitals2025 !== null ? `${activeIssuer.hospitals2025} RS` : "N/A"} | Beds: ${activeIssuer.bedsReportedRaw}`,
    `• CoE: ${truncateText(activeIssuer.businessAssets.centersOfExcellence.join(", "), 72)}`,
    `• Lokasi: ${truncateText(activeIssuer.businessAssets.locationsSummary, 72)}`,
    `• Status: ${truncateText(activeIssuer.businessAssets.operationalStatusSummary, 72)}`,
    `• Ekspansi: ${truncateText(activeIssuer.businessAssets.expansionTargets.join(" "), 72)}`,
  ];

  const generatedDate = new Date().toISOString().slice(0, 10);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF" />
  <rect x="0" y="0" width="${W}" height="74" fill="#0B1221" />
  <text x="36" y="33" font-family="${FONT_DISPLAY}" font-size="19" font-weight="800" fill="#FFFFFF">IEQ Intelligence — Market Share Industri Rumah Sakit</text>
  <text x="36" y="55" font-family="${FONT_SANS}" font-size="12" fill="#CBD5E1">${escapeXml(activeIssuer.ticker)} · ${escapeXml(activeIssuer.brand)} (${escapeXml(activeIssuer.officialName)}) · ${escapeXml(peerGroupLabel)}</text>
  <rect x="${W - 236}" y="20" width="200" height="32" rx="6" fill="#1E293B" />
  <text x="${W - 136}" y="40" text-anchor="middle" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="#93C5FD">${escapeXml(view.asOfPeriod)} · ${escapeXml(subViewLabel)}</text>

  <!-- 3 KPI Cards -->
  <g transform="translate(36, 92)">
    <rect x="0" y="0" width="362" height="88" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="16" y="23" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">CORE PEER SHARE (LISTED PEER)</text>
    <text x="16" y="55" font-family="${FONT_MONO}" font-size="26" font-weight="800" fill="${activeIssuer.excludedFromPeerSum ? "#BE123C" : "#0B1221"}">${escapeXml(coreShareText)}</text>
    <text x="16" y="74" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(activeIssuer.excludedFromPeerSum ? "Excluded — terkonsolidasi penuh di SAME" : activeIssuer.peerGroup === "core" ? `${fmtBnId(activeIssuer.revenue2025Bn)} / ${fmtBnId(view.corePeersTotalRevenue2025Bn)}` : "Bukan anggota 6 Core Peers")}</text>

    <rect x="383" y="0" width="362" height="88" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="399" y="23" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">EXTENDED PEER SHARE (LISTED PEER)</text>
    <text x="399" y="55" font-family="${FONT_MONO}" font-size="26" font-weight="800" fill="${activeIssuer.excludedFromPeerSum ? "#BE123C" : "#0B1221"}">${escapeXml(extShareText)}</text>
    <text x="399" y="74" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(activeIssuer.excludedFromPeerSum ? "RSGK dikecualikan agar tidak double counting" : activeIssuer.revenue2025Bn !== null ? `${fmtBnId(activeIssuer.revenue2025Bn)} / ${fmtBnId(view.extendedPeersTotalRevenue2025Bn)}` : "Pendapatan FY 2025 belum tersedia (N/A)")}</text>

    <rect x="766" y="0" width="362" height="88" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="782" y="23" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">NATIONAL UNIT SHARE* (EST. UNIT)</text>
    <text x="782" y="55" font-family="${FONT_MONO}" font-size="26" font-weight="800" fill="${activeIssuer.excludedFromPeerSum ? "#BE123C" : "#0B1221"}">${escapeXml(unitShareText)}</text>
    <text x="782" y="74" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(activeIssuer.excludedFromPeerSum ? "2 RS RSGK sudah masuk dalam 8 RS SAME" : activeIssuer.hospitals2025 !== null ? `${activeIssuer.hospitals2025} RS / 3.288 RS nasional* (verifikasi Kemenkes)` : "Jumlah RS FY 2025 belum tersedia (N/A)")}</text>
  </g>

  <!-- Left: Historical Trend 2023-2025 -->
  <rect x="${trendX}" y="${trendY}" width="${trendW}" height="${trendH}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
  <text x="${trendX + 18}" y="${trendY + 25}" font-family="${FONT_DISPLAY}" font-size="13" font-weight="700" fill="#0B1221">Market Share Trend 2023–2025 (Core Peers)</text>
  <text x="${trendX + 18}" y="${trendY + 42}" font-family="${FONT_SANS}" font-size="10.5" fill="#64748B">Listed Peer Revenue Share (%) · Rp27,11 T → Rp29,95 T → Rp32,24 T</text>
  ${trendGridSvg}
  ${years.map((yr, idx) => `<text x="${tx(idx)}" y="${plotB + 18}" text-anchor="middle" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" fill="#334155">FY ${yr}</text>`).join("")}
  ${trendLinesSvg}
  ${trendLegendSvg}

  <!-- Right: Competitor Benchmark -->
  <rect x="${benchX}" y="${benchY}" width="${benchW}" height="${midSectionH}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
  <text x="${benchX + 18}" y="${benchY + 25}" font-family="${FONT_DISPLAY}" font-size="13" font-weight="700" fill="#0B1221">${escapeXml(truncateText(benchmarkTitle, 52))}</text>
  <text x="${benchX + 18}" y="${benchY + 41}" font-family="${FONT_SANS}" font-size="10" fill="#64748B">${escapeXml(truncateText(`${classificationLabel} · ${benchmarkDenominator}`, 78))}</text>
  ${benchRowsSvg}

  <!-- Bottom Left: Oncology & Specialty -->
  <rect x="36" y="${bottomSectionY}" width="540" height="${bottomSectionH}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
  <text x="54" y="${bottomSectionY + 25}" font-family="${FONT_DISPLAY}" font-size="13" font-weight="700" fill="#0B1221">Oncology &amp; Specialty Position — ${escapeXml(activeIssuer.ticker)}</text>
  <rect x="54" y="${bottomSectionY + 35}" width="504" height="26" rx="6" fill="#FFFBEB" stroke="#FDE68A" />
  <text x="64" y="${bottomSectionY + 52}" font-family="${FONT_SANS}" font-size="10.5" font-weight="600" fill="#92400E">Oncology Market Share Aktual: Data belum tersedia (klaim indikatif ~40% dipisahkan)</text>
  ${oncLines.map((line, i) => `<text x="54" y="${bottomSectionY + 80 + i * 16}" font-family="${FONT_SANS}" font-size="10.5" fill="#334155">${escapeXml(line)}</text>`).join("")}
  <text x="54" y="${bottomSectionY + 136}" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">DATA SPECIALTY TERVERIFIKASI:</text>
  ${specMetricsLines.map((line, i) => `<text x="54" y="${bottomSectionY + 153 + i * 15}" font-family="${FONT_SANS}" font-size="10.5" fill="#0B1221">${escapeXml(line)}</text>`).join("")}

  <!-- Bottom Right: Business Assets -->
  <rect x="596" y="${bottomSectionY}" width="${benchW}" height="${bottomSectionH}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
  <text x="614" y="${bottomSectionY + 25}" font-family="${FONT_DISPLAY}" font-size="13" font-weight="700" fill="#0B1221">Business Assets &amp; Capacity — ${escapeXml(activeIssuer.ticker)}</text>
  ${assetLines.map((line, i) => `<text x="614" y="${bottomSectionY + 50 + i * 26}" font-family="${FONT_SANS}" font-size="11" fill="#334155">${escapeXml(line)}</text>`).join("")}

  <!-- Footer Provenance -->
  <line x1="36" y1="${H - 42}" x2="${W - 36}" y2="${H - 42}" stroke="#E2E8F0" />
  <text x="36" y="${H - 22}" font-family="${FONT_SANS}" font-size="10" fill="#64748B">Sumber: ${escapeXml(truncateText(activeIssuer.sourceName, 75))} | Anti-Double Counting: RSGK dikecualikan dari agregasi (konsolidasi SAME)</text>
  <text x="${W - 36}" y="${H - 22}" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="#64748B">IEQ Intelligence · ${generatedDate}</text>
</svg>`;

  const filenameBase = `${sanitizeFilenameSegment(activeIssuer.ticker)}_MarketShare_${sanitizeFilenameSegment(subViewLabel)}_FY2025`;
  return { svg, width: W, height: H, filenameBase };
}

/**
 * Build a crisp, publication-ready SVG sheet for Generic 11-Sector GICS Market Share.
 */
export function buildGenericMarketShareExportSvg(params: {
  payload: CompanyMarketSharePayload;
  activeSlice: ComputedMarketShareView | null;
}): MarketShareSvgDocument {
  const { payload, activeSlice } = params;
  const W = 1120;
  const generatedDate = new Date().toISOString().slice(0, 10);

  if (!activeSlice) {
    const examples = payload.sectorTemplates.examples.slice(0, 3);
    const H = 310 + examples.length * 74;
    const cardsSvg = examples
      .map((ex, i) => {
        const y = 212 + i * 70;
        return `<rect x="36" y="${y}" width="${W - 72}" height="60" rx="8" fill="#F8FAFD" stroke="#E2E8F0" />
          <text x="52" y="${y + 22}" font-family="${FONT_DISPLAY}" font-size="12" font-weight="700" fill="#0B1221">${escapeXml(ex.productName)} (${escapeXml(ex.region)} · ${escapeXml(ex.unit)})</text>
          <text x="52" y="${y + 42}" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(truncateText(ex.marketDefinitionGuide, 118))}</text>`;
      })
      .join("");

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF" />
  <rect x="0" y="0" width="${W}" height="74" fill="#0B1221" />
  <text x="36" y="33" font-family="${FONT_DISPLAY}" font-size="18" font-weight="800" fill="#FFFFFF">IEQ Intelligence — Market Share Produk &amp; Jasa</text>
  <text x="36" y="54" font-family="${FONT_SANS}" font-size="12" fill="#CBD5E1">${escapeXml(payload.ticker)} · ${escapeXml(payload.officialName)} · GICS: ${escapeXml(payload.sectorName ?? payload.sectorTemplates.sectorName)}</text>

  <rect x="36" y="96" width="${W - 72}" height="82" rx="10" fill="#FFFBEB" stroke="#FDE68A" />
  <text x="54" y="122" font-family="${FONT_DISPLAY}" font-size="14" font-weight="700" fill="#92400E">Status: Data Belum Cukup</text>
  <text x="54" y="144" font-family="${FONT_SANS}" font-size="11.5" fill="#78350F">Belum ada observasi pangsa pasar produk/jasa terverifikasi untuk ${escapeXml(payload.ticker)}. Pendapatan total konsolidasi tidak digunakan sebagai pangsa pasar produk.</text>
  <text x="54" y="163" font-family="${FONT_SANS}" font-size="11" fill="#92400E">Diperlukan: (1) Nilai produk/jasa emiten + (2) Total pasar/peers sebanding + (3) Sumber publikasi resmi.</text>

  <text x="36" y="202" font-family="${FONT_DISPLAY}" font-size="12.5" font-weight="700" fill="#0B1221">Templat Definisi Pasar Sektor ${escapeXml(payload.sectorTemplates.sectorName)}</text>
  ${cardsSvg}

  <line x1="36" y1="${H - 40}" x2="${W - 36}" y2="${H - 40}" stroke="#E2E8F0" />
  <text x="36" y="${H - 20}" font-family="${FONT_SANS}" font-size="10" fill="#64748B">IEQ Intelligence — Laporan Status Data Market Share (Tanpa Data Buatan)</text>
  <text x="${W - 36}" y="${H - 20}" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="#64748B">${generatedDate}</text>
</svg>`;

    return {
      svg,
      width: W,
      height: H,
      filenameBase: `${sanitizeFilenameSegment(payload.ticker)}_MarketShare_Status_${generatedDate}`,
    };
  }

  const comps = activeSlice.competitors.slice(0, 10);
  const H = Math.max(460, 290 + comps.length * 28);
  const maxShare = Math.max(...comps.map((c) => c.sharePct ?? 0), 1);

  const shareHeadline =
    activeSlice.sharePct !== null
      ? fmtPctId(activeSlice.sharePct)
      : "Data belum cukup";
  const rankHeadline =
    activeSlice.rank !== null && activeSlice.rankedCompetitorCount > 0
      ? `#${activeSlice.rank} dari ${activeSlice.rankedCompetitorCount}`
      : "N/A";
  const scopeHeadline =
    activeSlice.definition.marketScope === "full_market"
      ? "Pangsa Seluruh Pasar"
      : "Pangsa Kelompok Emiten";

  const compRowsSvg = comps
    .map((c, idx) => {
      const y = 248 + idx * 26;
      const barX = 320;
      const barMaxW = 470;
      const barW = c.sharePct !== null ? Math.max((c.sharePct / maxShare) * barMaxW, 4) : 0;
      const bg = c.isActiveCompany
        ? `<rect x="44" y="${y - 15}" width="${W - 88}" height="24" rx="4" fill="#EFF6FF" />`
        : "";
      return `${bg}
        <text x="54" y="${y}" font-family="${FONT_MONO}" font-size="11" font-weight="${c.isActiveCompany ? "700" : "600"}" fill="${c.isActiveCompany ? "#1D4ED8" : "#0B1221"}">${escapeXml(c.ticker ?? "—")}</text>
        <text x="128" y="${y}" font-family="${FONT_SANS}" font-size="11" fill="#334155">${escapeXml(truncateText(c.entityName, 26))}</text>
        <rect x="${barX}" y="${y - 10}" width="${barMaxW}" height="10" rx="5" fill="#F1F5F9" />
        ${barW > 0 ? `<rect x="${barX}" y="${y - 10}" width="${barW.toFixed(1)}" height="10" rx="5" fill="${c.isActiveCompany ? "#2563EB" : "#94A3B8"}" />` : ""}
        <text x="${W - 148}" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="#475569">${escapeXml(c.value !== null ? `${c.value.toLocaleString("id-ID")} ${activeSlice.definition.unit}` : "N/A")}</text>
        <text x="${W - 54}" y="${y}" text-anchor="end" font-family="${FONT_MONO}" font-size="11.5" font-weight="700" fill="${c.isActiveCompany ? "#1D4ED8" : "#0B1221"}">${escapeXml(fmtPctId(c.sharePct))}</text>`;
    })
    .join("");

  const defLines = wrapLines(activeSlice.definition.marketDefinitionText, 118, 2);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF" />
  <rect x="0" y="0" width="${W}" height="74" fill="#0B1221" />
  <text x="36" y="33" font-family="${FONT_DISPLAY}" font-size="18" font-weight="800" fill="#FFFFFF">${escapeXml(payload.ticker)} — ${escapeXml(truncateText(activeSlice.definition.productName, 58))}</text>
  <text x="36" y="54" font-family="${FONT_SANS}" font-size="11.5" fill="#CBD5E1">${escapeXml(payload.officialName)} · ${escapeXml(activeSlice.definition.region)} · ${escapeXml(measurementBasisLabelId(activeSlice.definition.measurementBasis))} (${escapeXml(activeSlice.definition.unit)})</text>
  <rect x="${W - 170}" y="20" width="134" height="32" rx="6" fill="#1E293B" />
  <text x="${W - 103}" y="40" text-anchor="middle" font-family="${FONT_MONO}" font-size="12" font-weight="700" fill="#93C5FD">${escapeXml(activeSlice.periodLabel)}</text>

  <!-- 3 KPI Cards -->
  <g transform="translate(36, 92)">
    <rect x="0" y="0" width="336" height="82" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="16" y="22" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">PANGSA PASAR</text>
    <text x="16" y="54" font-family="${FONT_MONO}" font-size="25" font-weight="800" fill="#0B1221">${escapeXml(shareHeadline)}</text>
    <text x="16" y="72" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">${escapeXml(activeSlice.periodLabel)}</text>

    <rect x="356" y="0" width="336" height="82" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="372" y="22" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">POSISI PASAR</text>
    <text x="372" y="54" font-family="${FONT_MONO}" font-size="25" font-weight="800" fill="#0B1221">${escapeXml(rankHeadline)}</text>
    <text x="372" y="72" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">Peringkat kompetitor sebanding</text>

    <rect x="712" y="0" width="336" height="82" rx="10" fill="#F8FAFD" stroke="#E2E8F0" />
    <text x="728" y="22" font-family="${FONT_SANS}" font-size="10.5" font-weight="700" fill="#64748B">CAKUPAN &amp; BASIS</text>
    <text x="728" y="50" font-family="${FONT_DISPLAY}" font-size="15" font-weight="700" fill="#0B1221">${escapeXml(scopeHeadline)}</text>
    <text x="728" y="72" font-family="${FONT_SANS}" font-size="10.5" fill="#475569">Total: ${escapeXml(activeSlice.totalMarketValue !== null ? `${activeSlice.totalMarketValue.toLocaleString("id-ID")} ${activeSlice.definition.unit}` : "N/A")}</text>
  </g>

  <!-- Competitor Table & Bars -->
  <rect x="36" y="192" width="${W - 72}" height="${Math.max(180, 68 + comps.length * 26)}" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
  <text x="54" y="218" font-family="${FONT_DISPLAY}" font-size="13" font-weight="700" fill="#0B1221">Perbandingan Kompetitor Sebanding</text>
  ${compRowsSvg}

  <!-- Footer -->
  <line x1="36" y1="${H - 54}" x2="${W - 36}" y2="${H - 54}" stroke="#E2E8F0" />
  ${defLines.map((l, i) => `<text x="36" y="${H - 36 + i * 14}" font-family="${FONT_SANS}" font-size="10" fill="#64748B">${escapeXml(l)}</text>`).join("")}
  <text x="${W - 36}" y="${H - 22}" text-anchor="end" font-family="${FONT_MONO}" font-size="10" fill="#64748B">IEQ Intelligence · ${generatedDate}</text>
</svg>`;

  const filenameBase = `${sanitizeFilenameSegment(payload.ticker)}_MarketShare_${sanitizeFilenameSegment(activeSlice.definition.productName)}_${sanitizeFilenameSegment(activeSlice.periodLabel)}`;
  return { svg, width: W, height: H, filenameBase };
}

/**
 * Minimal, zero-dependency ISO PDF 1.4 generator embedding a high-resolution JPEG image
 * onto a single landscape/auto-proportioned PDF page with exact xref byte offsets.
 */
export function buildSinglePagePdfFromJpeg(
  jpegBytes: Uint8Array,
  pixelWidth: number,
  pixelHeight: number
): Uint8Array {
  // Fit neatly onto A4 Landscape (842 x 595 pt) or custom proportional page width 842pt
  const pageWidthPt = 842;
  const pageHeightPt = Math.max(
    420,
    Math.round((pixelHeight / Math.max(pixelWidth, 1)) * pageWidthPt)
  );

  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // obj 0 is free
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(enc.encode(s));

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1: Catalog
  offsets.push(bytePos);
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets.push(bytePos);
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  offsets.push(bytePos);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode JPEG)
  offsets.push(bytePos);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Content stream drawing image full-bleed on page
  const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);
  offsets.push(bytePos);
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr("endstream\nendobj\n");

  // xref table
  const xrefOffset = bytePos;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}

function renderSvgToCanvas(
  doc: MarketShareSvgDocument,
  scale = 2
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([doc.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(doc.width * scale);
        canvas.height = Math.round(doc.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error("Canvas 2D context tidak tersedia."));
          return;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, doc.width, doc.height);
        URL.revokeObjectURL(url);
        resolve(canvas);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal merender SVG Market Share."));
    };
    img.src = url;
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadMarketShareDocument(
  doc: MarketShareSvgDocument,
  format: MarketShareExportFormat
): Promise<string> {
  const canvas = await renderSvgToCanvas(doc, 2);

  if (format === "png") {
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal menghasilkan PNG."))),
        "image/png"
      );
    });
    const filename = `${doc.filenameBase}.png`;
    triggerBlobDownload(pngBlob, filename);
    return filename;
  }

  // High-quality JPEG embedded into true binary PDF 1.4
  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal menghasilkan JPEG untuk PDF."))),
      "image/jpeg",
      0.95
    );
  });
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pdfBytes = buildSinglePagePdfFromJpeg(jpegBytes, canvas.width, canvas.height);
  const pdfBlob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const filename = `${doc.filenameBase}.pdf`;
  triggerBlobDownload(pdfBlob, filename);
  return filename;
}
