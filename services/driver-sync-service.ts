import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { platformSettings } from "@/database/schema";
import { parseXlsxMatrix } from "@/lib/gics-import-parser";
import { writeAuditLog } from "@/services/admin-service";
import {
  previewOrCommitDriverObservations,
  type ObservationBatchInputRow,
} from "@/services/driver-management-service";
import { ensureDriverUpdatePolicySchema } from "@/services/driver-policy-service";
import { VERIFIED_AUTO_CONNECTORS } from "@/lib/driver-update-policy";

const DRIVER_SYNC_SETTING_KEY = "driver_auto_sync_config";

export type DriverSyncProviderId =
  | "all"
  | "frankfurter_fx"
  | "worldbank_macro"
  | "worldbank_commodities";

export interface DriverAutoSyncConfig {
  schedule: "manual" | "daily" | "weekly" | "monthly";
  enabled: boolean;
  lastRunAt: string | null;
  lastRunStatus: "never" | "succeeded" | "partial" | "failed";
  lastSummaryText: string | null;
}

export interface ProviderSyncResult {
  provider: string;
  label: string;
  status: "succeeded" | "failed";
  seriesSynced: number;
  insertedRows: number;
  revisedRows: number;
  skippedRows: number;
  failedRows: number;
  message: string;
}

const DEFAULT_DRIVER_SYNC_CONFIG: DriverAutoSyncConfig = {
  schedule: "weekly",
  enabled: true,
  lastRunAt: null,
  lastRunStatus: "never",
  lastSummaryText: null,
};

export const OFFICIAL_AUTO_SYNC_CATALOG = [
  {
    provider: "frankfurter_fx",
    sourceLabel: "ECB / Frankfurter Official FX API",
    series: [{ driverCode: "USD_IDR_RATE", unit: "IDR/USD", externalId: "USD->IDR" }],
  },
  {
    provider: "worldbank_macro",
    sourceLabel: "World Bank Open Data API (Indonesia)",
    series: [
      { driverCode: "ID_GDP_GROWTH", unit: "%", externalId: "NY.GDP.MKTP.KD.ZG" },
      { driverCode: "ID_CPI_INFLATION", unit: "%", externalId: "FP.CPI.TOTL.ZG" },
      { driverCode: "ID_MONEY_SUPPLY_M2", unit: "%", externalId: "FM.LBL.BMNY.ZG" },
      { driverCode: "ID_INTERNET_PENETRATION", unit: "%", externalId: "IT.NET.USER.ZS" },
      { driverCode: "ID_DEMOGRAPHIC_AGE_60PLUS", unit: "%", externalId: "SP.POP.65UP.TO.ZS" },
    ],
  },
  {
    provider: "worldbank_commodities",
    sourceLabel: "World Bank Commodity Markets Pink Sheet (Monthly)",
    series: [
      { driverCode: "BRENT_CRUDE_USD", unit: "USD/bbl", externalId: "Crude oil, Brent" },
      { driverCode: "WTI_CRUDE_USD", unit: "USD/bbl", externalId: "Crude oil, WTI" },
      { driverCode: "NEWCASTLE_COAL_USD", unit: "USD/tonne", externalId: "Coal, Australian" },
      { driverCode: "REGIONAL_GAS_JKM_USD", unit: "USD/MMBtu", externalId: "Liquefied natural gas, Japan" },
      { driverCode: "CPO_BENCHMARK_MYR", unit: "USD/tonne", externalId: "Palm oil" },
      { driverCode: "SOYBEAN_MEAL_USD", unit: "USD/tonne", externalId: "Soybean meal" },
      { driverCode: "GLOBAL_CORN_USD", unit: "USD/tonne", externalId: "Maize" },
      { driverCode: "GLOBAL_WHEAT_USD", unit: "USD/tonne", externalId: "Wheat, US HRW" },
      { driverCode: "COCOA_PRICE_USD", unit: "USD/tonne", externalId: "Cocoa ($/kg -> $/t)" },
      { driverCode: "COFFEE_PRICE_USD", unit: "USD/tonne", externalId: "Coffee, Robusta ($/kg -> $/t)" },
      { driverCode: "GLOBAL_SUGAR_USD", unit: "USc/lb", externalId: "Sugar, world ($/kg -> USc/lb)" },
      { driverCode: "LME_COPPER_USD", unit: "USD/tonne", externalId: "Copper" },
      { driverCode: "LME_TIN_USD", unit: "USD/tonne", externalId: "Tin" },
      { driverCode: "LME_NICKEL_USD", unit: "USD/tonne", externalId: "Nickel" },
      { driverCode: "LBMA_GOLD_USD", unit: "USD/oz", externalId: "Gold" },
    ],
  },
] as const;

const WORLD_BANK_PINK_SHEET_URL =
  "https://thedocs.worldbank.org/en/doc/5d903e848db1d1b83e0ec8f744e55570-0350012021/related/CMO-Historical-Data-Monthly.xlsx";

const PINK_SHEET_COLUMN_MAP: Array<{
  colIndex: number;
  driverCode: string;
  unit: string;
  multiplier: number;
}> = [
  { colIndex: 2, driverCode: "BRENT_CRUDE_USD", unit: "USD/bbl", multiplier: 1 },
  { colIndex: 4, driverCode: "WTI_CRUDE_USD", unit: "USD/bbl", multiplier: 1 },
  { colIndex: 5, driverCode: "NEWCASTLE_COAL_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 9, driverCode: "REGIONAL_GAS_JKM_USD", unit: "USD/MMBtu", multiplier: 1 },
  { colIndex: 11, driverCode: "COCOA_PRICE_USD", unit: "USD/tonne", multiplier: 1000 },
  { colIndex: 13, driverCode: "COFFEE_PRICE_USD", unit: "USD/tonne", multiplier: 1000 },
  { colIndex: 22, driverCode: "CPO_BENCHMARK_MYR", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 26, driverCode: "SOYBEAN_MEAL_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 30, driverCode: "GLOBAL_CORN_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 37, driverCode: "GLOBAL_WHEAT_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 47, driverCode: "GLOBAL_SUGAR_USD", unit: "USc/lb", multiplier: 45.359237 },
  { colIndex: 64, driverCode: "LME_COPPER_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 66, driverCode: "LME_TIN_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 67, driverCode: "LME_NICKEL_USD", unit: "USD/tonne", multiplier: 1 },
  { colIndex: 69, driverCode: "LBMA_GOLD_USD", unit: "USD/oz", multiplier: 1 },
];

export async function getDriverAutoSyncConfig(): Promise<DriverAutoSyncConfig> {
  try {
    const db = getDb();
    const [row] = await db
      .select({ valueJson: platformSettings.valueJson })
      .from(platformSettings)
      .where(eq(platformSettings.key, DRIVER_SYNC_SETTING_KEY))
      .limit(1);
    if (!row?.valueJson) return { ...DEFAULT_DRIVER_SYNC_CONFIG };
    const parsed = JSON.parse(row.valueJson) as Partial<DriverAutoSyncConfig>;
    return {
      schedule: parsed.schedule ?? "weekly",
      enabled: parsed.enabled ?? true,
      lastRunAt: parsed.lastRunAt ?? null,
      lastRunStatus: parsed.lastRunStatus ?? "never",
      lastSummaryText: parsed.lastSummaryText ?? null,
    };
  } catch {
    return { ...DEFAULT_DRIVER_SYNC_CONFIG };
  }
}

export async function saveDriverAutoSyncConfig(
  input: { schedule: "manual" | "daily" | "weekly" | "monthly"; enabled: boolean },
  actorUserId: string,
  ipAddress?: string | null
): Promise<DriverAutoSyncConfig> {
  const prev = await getDriverAutoSyncConfig();
  const next: DriverAutoSyncConfig = {
    ...prev,
    schedule: input.schedule,
    enabled: input.schedule === "manual" ? false : input.enabled,
  };
  await persistConfig(next, actorUserId);
  await writeAuditLog({
    actorUserId,
    action: "DRIVER_AUTO_SYNC_CONFIG_UPDATED",
    entityType: "platform_settings",
    entityId: DRIVER_SYNC_SETTING_KEY,
    before: prev,
    after: next,
    ipAddress,
  });
  return next;
}

async function persistConfig(cfg: DriverAutoSyncConfig, actorUserId: string) {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO platform_settings (key, value_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`
  )
    .bind(DRIVER_SYNC_SETTING_KEY, JSON.stringify(cfg), actorUserId, now)
    .run();
}

async function fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "IndonesiaEquityIntelligence/1.0" },
      signal: ctrl.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function syncFrankfurterUsdIdr(
  actorUserId: string,
  allowedAutoCodes: Set<string>,
  ipAddress?: string | null
): Promise<ProviderSyncResult> {
  if (!allowedAutoCodes.has("USD_IDR_RATE")) {
    return {
      provider: "frankfurter_fx",
      label: "ECB / Frankfurter FX (USD/IDR)",
      status: "succeeded",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: "Dilewati: USD_IDR_RATE saat ini disetel ke mode MANUAL oleh admin.",
    };
  }
  try {
    const res = await fetchWithTimeout(
      "https://api.frankfurter.dev/v1/2021-01-01..?base=USD&symbols=IDR",
      15000
    );
    const json = (await res.json()) as { rates?: Record<string, { IDR?: number }> };
    const rates = json.rates ?? {};
    const allDates = Object.keys(rates).sort();
    if (allDates.length === 0) {
      throw new Error("Frankfurter FX API mengembalikan 0 data.");
    }

    // Keep last trading day of each month + latest 10 trading days so chart stays crisp & up-to-the-day
    const monthEndDates = new Map<string, string>();
    for (const d of allDates) {
      monthEndDates.set(d.slice(0, 7), d);
    }
    const selectedDates = new Set<string>([
      ...monthEndDates.values(),
      ...allDates.slice(-10),
    ]);
    const sortedSelected = Array.from(selectedDates).sort();

    const rows: ObservationBatchInputRow[] = [];
    let rowNum = 1;
    for (const d of sortedSelected) {
      const val = rates[d]?.IDR;
      if (typeof val !== "number" || !Number.isFinite(val)) continue;
      rows.push({
        rowNumber: rowNum++,
        driverCode: "USD_IDR_RATE",
        observationDate: d,
        publicationDate: d,
        value: Number(val.toFixed(2)),
        unit: "IDR/USD",
        sourceName: "ECB / Frankfurter Official FX",
        revisionReason: "Auto-Sync ECB/Frankfurter FX",
        dataType: "reported",
      });
    }

    const resCommit = await previewOrCommitDriverObservations({
      mode: "commit",
      conflictPolicy: "revise",
      origin: "auto_sync",
      sourceName: "Auto-Sync: ECB / Frankfurter FX",
      filename: "frankfurter_usdidr.json",
      rows,
      actorUserId,
      ipAddress,
    });

    return {
      provider: "frankfurter_fx",
      label: "ECB / Frankfurter FX (USD/IDR)",
      status: "succeeded",
      seriesSynced: 1,
      insertedRows: resCommit.summary.insertedRows,
      revisedRows: resCommit.summary.revisedRows,
      skippedRows: resCommit.summary.skippedRows,
      failedRows: resCommit.summary.failedRows,
      message: `USD/IDR tersinkron (${rows.length} titik hingga ${sortedSelected[sortedSelected.length - 1]}).`,
    };
  } catch (err) {
    return {
      provider: "frankfurter_fx",
      label: "ECB / Frankfurter FX (USD/IDR)",
      status: "failed",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: err instanceof Error ? err.message : "Gagal menarik Frankfurter FX.",
    };
  }
}

async function syncWorldBankIndonesiaMacro(
  actorUserId: string,
  allowedAutoCodes: Set<string>,
  ipAddress?: string | null
): Promise<ProviderSyncResult> {
  const indicators = [
    { code: "ID_GDP_GROWTH", wbId: "NY.GDP.MKTP.KD.ZG", unit: "%" },
    { code: "ID_CPI_INFLATION", wbId: "FP.CPI.TOTL.ZG", unit: "%" },
    { code: "ID_MONEY_SUPPLY_M2", wbId: "FM.LBL.BMNY.ZG", unit: "%" },
    { code: "ID_INTERNET_PENETRATION", wbId: "IT.NET.USER.ZS", unit: "%" },
    { code: "ID_DEMOGRAPHIC_AGE_60PLUS", wbId: "SP.POP.65UP.TO.ZS", unit: "%" },
  ].filter((ind) => allowedAutoCodes.has(ind.code));

  if (indicators.length === 0) {
    return {
      provider: "worldbank_macro",
      label: "World Bank Open Data (5 Seri Makro IDN)",
      status: "succeeded",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: "Dilewati: seluruh seri World Bank Makro IDN saat ini disetel ke mode MANUAL.",
    };
  }

  try {
    const rows: ObservationBatchInputRow[] = [];
    let rowNum = 1;
    let syncedSeries = 0;

    for (const ind of indicators) {
      const res = await fetchWithTimeout(
        `https://api.worldbank.org/v2/country/IDN/indicator/${ind.wbId}?format=json&date=2015:2026&per_page=30`,
        12000
      );
      const payload = (await res.json()) as [unknown, Array<{ date: string; value: number | null }> | null];
      const list = Array.isArray(payload?.[1]) ? payload[1] : [];
      let addedForSeries = 0;
      for (const item of list) {
        if (item.value === null || !Number.isFinite(item.value) || !/^\d{4}$/.test(item.date)) {
          continue;
        }
        rows.push({
          rowNumber: rowNum++,
          driverCode: ind.code,
          observationDate: `${item.date}-12-31`,
          publicationDate: `${item.date}-12-31`,
          value: Number(item.value.toFixed(2)),
          unit: ind.unit,
          sourceName: `World Bank Open Data (${ind.wbId})`,
          revisionReason: "Auto-Sync World Bank Official API",
          dataType: "reported",
        });
        addedForSeries++;
      }
      if (addedForSeries > 0) syncedSeries++;
    }

    if (rows.length === 0) {
      throw new Error("World Bank API mengembalikan 0 observasi valid.");
    }

    const resCommit = await previewOrCommitDriverObservations({
      mode: "commit",
      conflictPolicy: "revise",
      origin: "auto_sync",
      sourceName: "Auto-Sync: World Bank Open Data (IDN)",
      filename: "worldbank_idn_macro.json",
      rows,
      actorUserId,
      ipAddress,
    });

    return {
      provider: "worldbank_macro",
      label: "World Bank Open Data (5 Seri Makro IDN)",
      status: "succeeded",
      seriesSynced: syncedSeries,
      insertedRows: resCommit.summary.insertedRows,
      revisedRows: resCommit.summary.revisedRows,
      skippedRows: resCommit.summary.skippedRows,
      failedRows: resCommit.summary.failedRows,
      message: `${syncedSeries} seri makro Indonesia tersinkron (+${resCommit.summary.insertedRows} baru, ~${resCommit.summary.revisedRows} revisi).`,
    };
  } catch (err) {
    return {
      provider: "worldbank_macro",
      label: "World Bank Open Data (5 Seri Makro IDN)",
      status: "failed",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: err instanceof Error ? err.message : "Gagal menarik World Bank Open Data.",
    };
  }
}

async function syncWorldBankPinkSheetCommodities(
  actorUserId: string,
  allowedAutoCodes: Set<string>,
  ipAddress?: string | null
): Promise<ProviderSyncResult> {
  const activeCols = PINK_SHEET_COLUMN_MAP.filter((c) => allowedAutoCodes.has(c.driverCode));
  if (activeCols.length === 0) {
    return {
      provider: "worldbank_commodities",
      label: "World Bank Pink Sheet (15 Komoditas Global)",
      status: "succeeded",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: "Dilewati: seluruh seri World Bank Pink Sheet saat ini disetel ke mode MANUAL.",
    };
  }
  try {
    const res = await fetchWithTimeout(WORLD_BANK_PINK_SHEET_URL, 25000);
    const buf = await res.arrayBuffer();
    // Sheet 2 is 'Monthly Prices'
    const matrix = await parseXlsxMatrix(buf, 2);

    // Filter rows matching YYYY'M'MM >= 2021M01 (5+ years of monthly commodities -> ~720-900 rows, well within D1 limits!)
    const rows: ObservationBatchInputRow[] = [];
    const syncedCodes = new Set<string>();
    let rowNum = 1;

    for (const r of matrix) {
      const periodRaw = (r[0] ?? "").trim();
      const m = periodRaw.match(/^(\d{4})M(\d{2})$/);
      if (!m) continue;
      const year = Number(m[1]);
      const month = Number(m[2]);
      if (year < 2021 || month < 1 || month > 12) continue;

      const obsDate = `${m[1]}-${m[2]}-01`;
      for (const col of activeCols) {
        const rawVal = (r[col.colIndex] ?? "").trim();
        if (!rawVal || rawVal === "…" || rawVal === "..." || rawVal === "..") continue;
        const num = Number(rawVal);
        if (!Number.isFinite(num)) continue;
        const converted = Number((num * col.multiplier).toFixed(2));
        rows.push({
          rowNumber: rowNum++,
          driverCode: col.driverCode,
          observationDate: obsDate,
          publicationDate: obsDate,
          value: converted,
          unit: col.unit,
          sourceName: "World Bank Commodity Pink Sheet",
          revisionReason: "Auto-Sync World Bank Pink Sheet Monthly",
          dataType: "reported",
        });
        syncedCodes.add(col.driverCode);
      }
    }

    if (rows.length === 0) {
      throw new Error("World Bank Pink Sheet menghasilkan 0 baris komoditas valid.");
    }

    // Commit in clean batches of 500 rows to respect Zod/D1 batch bounds
    let insertedRows = 0;
    let revisedRows = 0;
    let skippedRows = 0;
    let failedRows = 0;

    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((row, idx) => ({ ...row, rowNumber: idx + 1 }));
      const commitRes = await previewOrCommitDriverObservations({
        mode: "commit",
        conflictPolicy: "revise",
        origin: "auto_sync",
        sourceName: "Auto-Sync: World Bank Pink Sheet",
        filename: "CMO-Historical-Data-Monthly.xlsx",
        rows: chunk,
        actorUserId,
        ipAddress,
      });
      insertedRows += commitRes.summary.insertedRows;
      revisedRows += commitRes.summary.revisedRows;
      skippedRows += commitRes.summary.skippedRows;
      failedRows += commitRes.summary.failedRows;
    }

    return {
      provider: "worldbank_commodities",
      label: "World Bank Pink Sheet (15 Komoditas Global)",
      status: "succeeded",
      seriesSynced: syncedCodes.size,
      insertedRows,
      revisedRows,
      skippedRows,
      failedRows,
      message: `${syncedCodes.size} seri komoditas tersinkron (+${insertedRows} baru, ~${revisedRows} revisi, ${skippedRows} identik).`,
    };
  } catch (err) {
    return {
      provider: "worldbank_commodities",
      label: "World Bank Pink Sheet (15 Komoditas Global)",
      status: "failed",
      seriesSynced: 0,
      insertedRows: 0,
      revisedRows: 0,
      skippedRows: 0,
      failedRows: 0,
      message: err instanceof Error ? err.message : "Gagal menarik World Bank Pink Sheet.",
    };
  }
}

export async function runDriverAutoSync(params: {
  provider: DriverSyncProviderId;
  actorUserId: string;
  ipAddress?: string | null;
}) {
  await ensureDriverUpdatePolicySchema();
  const autoRowsRes = await env.DB.prepare(
    `SELECT driver_code AS driverCode FROM driver_definitions WHERE update_policy = 'AUTO' AND COALESCE(is_archived, 0) = 0`
  ).all<{ driverCode: string }>();
  const allowedAutoCodes = new Set(
    (autoRowsRes.results ?? []).map((r) => r.driverCode.toUpperCase())
  );

  const results: ProviderSyncResult[] = [];
  const syncTimestamp = new Date().toISOString();

  if (params.provider === "all" || params.provider === "frankfurter_fx") {
    results.push(await syncFrankfurterUsdIdr(params.actorUserId, allowedAutoCodes, params.ipAddress));
  }
  if (params.provider === "all" || params.provider === "worldbank_macro") {
    results.push(await syncWorldBankIndonesiaMacro(params.actorUserId, allowedAutoCodes, params.ipAddress));
  }
  if (params.provider === "all" || params.provider === "worldbank_commodities") {
    results.push(await syncWorldBankPinkSheetCommodities(params.actorUserId, allowedAutoCodes, params.ipAddress));
  }

  // Record per-driver connection status, last sync timestamp & any error (keeping last valid observation intact!)
  for (const res of results) {
    const connector = VERIFIED_AUTO_CONNECTORS[res.provider];
    if (!connector) continue;
    const codes = Object.keys(connector.verifiedDrivers).filter((c) => allowedAutoCodes.has(c));
    for (const code of codes) {
      await env.DB.prepare(
        `UPDATE driver_definitions
         SET last_sync_at = ?,
             last_sync_status = ?,
             last_sync_error = ?,
             connection_status = CASE
               WHEN update_policy != 'AUTO' THEN connection_status
               WHEN ? = 'failed' THEN 'error'
               ELSE 'connected'
             END,
             data_status = CASE
               WHEN ? = 'succeeded' THEN 'actual'
               ELSE data_status
             END,
             updated_at = ?
         WHERE driver_code = ?`
      )
        .bind(
          syncTimestamp,
          res.status,
          res.status === "failed" ? res.message : null,
          res.status,
          res.status,
          syncTimestamp,
          code
        )
        .run();
    }
  }

  const totalInserted = results.reduce((s, r) => s + r.insertedRows, 0);
  const totalRevised = results.reduce((s, r) => s + r.revisedRows, 0);
  const totalSkipped = results.reduce((s, r) => s + r.skippedRows, 0);
  const totalSeries = results.reduce((s, r) => s + r.seriesSynced, 0);
  const failedProviders = results.filter((r) => r.status === "failed").length;

  const overallStatus: DriverAutoSyncConfig["lastRunStatus"] =
    failedProviders === 0
      ? "succeeded"
      : failedProviders < results.length
        ? "partial"
        : "failed";

  const summaryText = `Auto-Sync (${totalSeries} seri): +${totalInserted} baru, ~${totalRevised} revisi, ${totalSkipped} identik.`;
  const prevCfg = await getDriverAutoSyncConfig();
  const nextCfg: DriverAutoSyncConfig = {
    ...prevCfg,
    lastRunAt: new Date().toISOString(),
    lastRunStatus: overallStatus,
    lastSummaryText: summaryText,
  };
  await persistConfig(nextCfg, params.actorUserId);

  return {
    status: overallStatus,
    summaryText,
    totals: {
      seriesSynced: totalSeries,
      insertedRows: totalInserted,
      revisedRows: totalRevised,
      skippedRows: totalSkipped,
      failedProviders,
    },
    results,
    config: nextCfg,
  };
}
