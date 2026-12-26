/**
 * Dynamic Header-Matched Parser for World Bank Commodity Markets Pink Sheet (Monthly XLSX).
 *
 * Replaces fragile hardcoded column indices with normalized header matching so reordered
 * or added columns in official World Bank spreadsheets never corrupt commodity series.
 */

export interface PinkSheetCommoditySpec {
  driverCode: string;
  targetUnit: string;
  /** Canonical header name fragments / aliases (normalized lowercase alphanum) */
  headerAliases: string[];
  /** Fallback multiplier when no explicit unit row is detected */
  defaultMultiplier: number;
}

export const WORLD_BANK_COMMODITY_SPECS: PinkSheetCommoditySpec[] = [
  {
    driverCode: "BRENT_CRUDE_USD",
    targetUnit: "USD/bbl",
    headerAliases: ["crude oil brent", "crude_brent", "brent crude"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "WTI_CRUDE_USD",
    targetUnit: "USD/bbl",
    headerAliases: ["crude oil wti", "crude_wti", "wti crude"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "NEWCASTLE_COAL_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["coal australian", "coal_aus", "australian coal", "newcastle coal"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "REGIONAL_GAS_JKM_USD",
    targetUnit: "USD/MMBtu",
    headerAliases: ["liquefied natural gas japan", "lng_jp", "lng japan", "natural gas japan"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "CPO_BENCHMARK_MYR",
    targetUnit: "USD/tonne",
    headerAliases: ["palm oil", "palm_oil"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "SOYBEAN_MEAL_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["soybean meal", "soybean_meal"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "GLOBAL_CORN_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["maize", "corn"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "GLOBAL_WHEAT_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["wheat us hrw", "wheat_us_hrw", "wheat hard red winter"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "COCOA_PRICE_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["cocoa"],
    defaultMultiplier: 1000, // WB Pink Sheet reports Cocoa in $/kg -> $/tonne
  },
  {
    driverCode: "COFFEE_PRICE_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["coffee robusta", "coffee_robusta"],
    defaultMultiplier: 1000, // WB Pink Sheet reports Coffee in $/kg -> $/tonne
  },
  {
    driverCode: "GLOBAL_SUGAR_USD",
    targetUnit: "USc/lb",
    headerAliases: ["sugar world", "sugar_wld", "world sugar"],
    defaultMultiplier: 45.359237, // $/kg * 45.359237 = US cents / lb
  },
  {
    driverCode: "LME_COPPER_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["copper"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "LME_TIN_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["tin"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "LME_NICKEL_USD",
    targetUnit: "USD/tonne",
    headerAliases: ["nickel"],
    defaultMultiplier: 1,
  },
  {
    driverCode: "LBMA_GOLD_USD",
    targetUnit: "USD/oz",
    headerAliases: ["gold"],
    defaultMultiplier: 1,
  },
];

export interface ParsedPinkSheetObservation {
  driverCode: string;
  observationDate: string; // YYYY-MM-01
  value: number;
  unit: string;
  matchedHeader: string;
  detectedSourceUnit: string | null;
}

export interface PinkSheetParseResult {
  observations: ParsedPinkSheetObservation[];
  matchedColumns: Array<{
    driverCode: string;
    colIndex: number;
    headerText: string;
    sourceUnit: string | null;
    multiplier: number;
    targetUnit: string;
  }>;
  missingDrivers: string[];
  headerRowIndex: number | null;
  latestObservationDate: string | null;
  invalidDateRows: number;
  emptyObservationCells: number;
  seriesCounts: Record<string, number>;
}

export function normalizePinkSheetHeader(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[(),/\\\-_*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveUnitMultiplier(
  sourceUnitRaw: string | null | undefined,
  targetUnit: string,
  defaultMultiplier: number
): number {
  const src = (sourceUnitRaw ?? "").toLowerCase().replace(/\s+/g, "");
  if (!src) return defaultMultiplier;

  if (targetUnit === "USD/tonne") {
    if (src.includes("/kg") || src.includes("perkg")) return 1000;
    if (src.includes("/mt") || src.includes("/tonne") || src.includes("/ton")) return 1;
    if (src.includes("c/lb") || src.includes("cents/lb")) return 22.046226;
  }
  if (targetUnit === "USc/lb") {
    if (src.includes("/kg")) return 45.359237;
    if (src.includes("/mt") || src.includes("/tonne")) return 0.045359237;
    if (src.includes("c/lb") || src.includes("cents/lb") || src.includes("usc/lb")) return 1;
    if (src.includes("$/lb")) return 100;
  }
  return defaultMultiplier;
}

/**
 * Parses a World Bank monthly period cell such as `2025M03`, `2025-03`, or `2025-03-01`
 * into canonical `YYYY-MM-01`. Returns null for invalid dates or non-period labels.
 */
export function parsePinkSheetPeriodDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  let year = 0;
  let month = 0;

  const wbMatch = s.match(/^(\d{4})M(\d{2})$/i);
  if (wbMatch) {
    year = Number(wbMatch[1]);
    month = Number(wbMatch[2]);
  } else {
    const isoMatch = s.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
    if (isoMatch) {
      year = Number(isoMatch[1]);
      month = Number(isoMatch[2]);
    } else {
      return null;
    }
  }

  if (!Number.isInteger(year) || year < 1960 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
}

function matchesHeaderAlias(normalizedCell: string, aliases: string[]): boolean {
  if (!normalizedCell) return false;
  for (const alias of aliases) {
    const normAlias = normalizePinkSheetHeader(alias);
    if (normalizedCell === normAlias) return true;
    // Allow prefix match for headers with footnote stars/units, e.g. "cocoa *" or "palm oil **"
    if (normalizedCell.startsWith(`${normAlias} `)) return true;
  }
  return false;
}

function looksLikeUnitRow(row: string[]): boolean {
  let unitHints = 0;
  for (const cell of row.slice(1, 30)) {
    const s = cell.trim().toLowerCase();
    if (
      s.includes("$/") ||
      s.includes("usd/") ||
      s.includes("/mt") ||
      s.includes("/bbl") ||
      s.includes("/kg") ||
      s.includes("/mmbtu") ||
      s.includes("troy oz")
    ) {
      unitHints++;
    }
  }
  return unitHints >= 3;
}

/**
 * Dynamically matches all 15 commodity columns by header text (independent of column order),
 * extracts observations from `minYear` onward, and returns full diagnostics.
 */
export function parseWorldBankPinkSheetMatrix(
  matrix: string[][],
  options: { minYear?: number } = {}
): PinkSheetParseResult {
  const minYear = options.minYear ?? 2021;

  // 1. Locate the header row within the top 15 rows maximizing matched commodity headers
  let bestHeaderRowIdx: number | null = null;
  let bestMatches: Array<{ spec: PinkSheetCommoditySpec; colIndex: number; headerText: string }> = [];

  const scanLimit = Math.min(matrix.length, 15);
  for (let rIdx = 0; rIdx < scanLimit; rIdx++) {
    const row = matrix[rIdx] ?? [];
    const found: Array<{ spec: PinkSheetCommoditySpec; colIndex: number; headerText: string }> = [];
    const claimedCols = new Set<number>();

    for (const spec of WORLD_BANK_COMMODITY_SPECS) {
      for (let cIdx = 1; cIdx < row.length; cIdx++) {
        if (claimedCols.has(cIdx)) continue;
        const rawText = (row[cIdx] ?? "").trim();
        const norm = normalizePinkSheetHeader(rawText);
        if (matchesHeaderAlias(norm, spec.headerAliases)) {
          found.push({ spec, colIndex: cIdx, headerText: rawText });
          claimedCols.add(cIdx);
          break;
        }
      }
    }

    if (found.length > bestMatches.length) {
      bestMatches = found;
      bestHeaderRowIdx = rIdx;
    }
  }

  // 2. Detect optional unit row immediately following header row
  const unitRowIdx =
    bestHeaderRowIdx !== null && bestHeaderRowIdx + 1 < matrix.length && looksLikeUnitRow(matrix[bestHeaderRowIdx + 1] ?? [])
      ? bestHeaderRowIdx + 1
      : null;

  const matchedColumns = bestMatches.map((m) => {
    const srcUnit = unitRowIdx !== null ? (matrix[unitRowIdx]?.[m.colIndex] ?? "").trim() || null : null;
    const multiplier = resolveUnitMultiplier(srcUnit, m.spec.targetUnit, m.spec.defaultMultiplier);
    return {
      driverCode: m.spec.driverCode,
      colIndex: m.colIndex,
      headerText: m.headerText,
      sourceUnit: srcUnit,
      multiplier,
      targetUnit: m.spec.targetUnit,
    };
  });

  const matchedSet = new Set(matchedColumns.map((c) => c.driverCode));
  const missingDrivers = WORLD_BANK_COMMODITY_SPECS.map((s) => s.driverCode).filter(
    (code) => !matchedSet.has(code)
  );

  // 3. Extract observations starting after header/unit rows
  const observations: ParsedPinkSheetObservation[] = [];
  const seenKeys = new Set<string>();
  const seriesCounts: Record<string, number> = {};
  let latestObservationDate: string | null = null;
  let invalidDateRows = 0;
  let emptyObservationCells = 0;

  const dataStartRow =
    bestHeaderRowIdx !== null ? Math.max(bestHeaderRowIdx + 1, unitRowIdx !== null ? unitRowIdx + 1 : 0) : 0;

  for (let rIdx = dataStartRow; rIdx < matrix.length; rIdx++) {
    const row = matrix[rIdx] ?? [];
    const periodRaw = (row[0] ?? "").trim();
    if (!periodRaw) continue;

    // Ignore non-data footnote rows that don't look like a date at all, but count malformed YYYY* dates
    const obsDate = parsePinkSheetPeriodDate(periodRaw);
    if (!obsDate) {
      if (/^\d{4}/.test(periodRaw)) {
        invalidDateRows++;
      }
      continue;
    }

    const year = Number(obsDate.slice(0, 4));
    if (year < minYear) continue;

    for (const col of matchedColumns) {
      const rawVal = (row[col.colIndex] ?? "").trim();
      if (
        !rawVal ||
        rawVal === "…" ||
        rawVal === "..." ||
        rawVal === ".." ||
        rawVal === "-" ||
        rawVal.toLowerCase() === "n/a" ||
        rawVal.toLowerCase() === "na"
      ) {
        emptyObservationCells++;
        continue;
      }

      const num = Number(rawVal.replace(/,/g, ""));
      if (!Number.isFinite(num)) {
        emptyObservationCells++;
        continue;
      }

      const dedupKey = `${col.driverCode}::${obsDate}`;
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      const converted = Number((num * col.multiplier).toFixed(2));
      observations.push({
        driverCode: col.driverCode,
        observationDate: obsDate,
        value: converted,
        unit: col.targetUnit,
        matchedHeader: col.headerText,
        detectedSourceUnit: col.sourceUnit,
      });

      seriesCounts[col.driverCode] = (seriesCounts[col.driverCode] ?? 0) + 1;
      if (!latestObservationDate || obsDate > latestObservationDate) {
        latestObservationDate = obsDate;
      }
    }
  }

  return {
    observations,
    matchedColumns,
    missingDrivers,
    headerRowIndex: bestHeaderRowIdx,
    latestObservationDate,
    invalidDateRows,
    emptyObservationCells,
    seriesCounts,
  };
}
