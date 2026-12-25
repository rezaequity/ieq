/**
 * Strict Equity Driver Update Policy Engine (`AUTO` | `MANUAL` | `UNAVAILABLE`).
 *
 * Rules:
 * 1. `AUTO` is granted ONLY to drivers backed by an implemented, live-verified connector
 *    in VERIFIED_AUTO_CONNECTORS. Public website availability alone is NEVER sufficient for `AUTO`.
 * 2. `MANUAL` covers drivers with accessible official/company filings or verified manual records
 *    without a verified automated connector yet (always available for analysis & promotable to `AUTO`).
 * 3. `UNAVAILABLE` covers proprietary/licensed feeds, unverified proxies, or deprecated composite series
 *    without a verified source feed or manual observations yet (zero fabrication).
 * 4. Sync failures keep the last valid observation intact with explicit `error` / stale labeling
 *    and never overwrite verified manual observations (`entry_origin === 'manual_verified'`).
 */

export type DriverUpdatePolicy = "AUTO" | "MANUAL" | "UNAVAILABLE";

export type DriverConnectionStatus =
  | "connected"
  | "stale"
  | "error"
  | "manual_only"
  | "unavailable";

export type DriverSyncSchedule =
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "annual"
  | "manual";

export interface VerifiedAutoConnectorSpec {
  connectorId: "frankfurter_fx" | "worldbank_macro" | "worldbank_commodities";
  providerName: string;
  sourceUrl: string;
  publicationSchedule: DriverSyncSchedule;
  accessType: "official_open_api" | "official_open_dataset";
  verifiedDrivers: Record<string, { externalId: string; unit: string; note: string }>;
}

/**
 * Single source of truth for ACTUALLY VERIFIED automated connectors.
 * Adding a new connector here is the required verification gate before any driver can be promoted to AUTO.
 */
export const VERIFIED_AUTO_CONNECTORS: Record<string, VerifiedAutoConnectorSpec> = {
  frankfurter_fx: {
    connectorId: "frankfurter_fx",
    providerName: "ECB / Frankfurter Official FX API",
    sourceUrl: "https://api.frankfurter.dev/",
    publicationSchedule: "daily",
    accessType: "official_open_api",
    verifiedDrivers: {
      USD_IDR_RATE: {
        externalId: "USD->IDR",
        unit: "IDR/USD",
        note: "API kurs resmi harian ECB/Frankfurter terverifikasi aktif.",
      },
    },
  },
  worldbank_macro: {
    connectorId: "worldbank_macro",
    providerName: "World Bank Open Data API (Indonesia)",
    sourceUrl: "https://api.worldbank.org/v2/country/IDN",
    publicationSchedule: "annual",
    accessType: "official_open_api",
    verifiedDrivers: {
      ID_GDP_GROWTH: {
        externalId: "NY.GDP.MKTP.KD.ZG",
        unit: "%",
        note: "API resmi World Bank WDI (rilis tahunan) terverifikasi aktif; data kuartalan BPS dapat diinput manual.",
      },
      ID_CPI_INFLATION: {
        externalId: "FP.CPI.TOTL.ZG",
        unit: "%",
        note: "API resmi World Bank WDI (rilis tahunan) terverifikasi aktif; data bulanan BPS dapat diinput manual.",
      },
      ID_MONEY_SUPPLY_M2: {
        externalId: "FM.LBL.BMNY.ZG",
        unit: "%",
        note: "API resmi World Bank WDI (rilis tahunan) terverifikasi aktif.",
      },
      ID_INTERNET_PENETRATION: {
        externalId: "IT.NET.USER.ZS",
        unit: "%",
        note: "API resmi World Bank WDI (rilis tahunan) terverifikasi aktif.",
      },
      ID_DEMOGRAPHIC_AGE_60PLUS: {
        externalId: "SP.POP.65UP.TO.ZS",
        unit: "%",
        note: "API resmi World Bank WDI (rilis tahunan) terverifikasi aktif (proksi 65+ populasi).",
      },
    },
  },
  worldbank_commodities: {
    connectorId: "worldbank_commodities",
    providerName: "World Bank Commodity Markets Pink Sheet",
    sourceUrl: "https://www.worldbank.org/en/research/commodity-markets",
    publicationSchedule: "monthly",
    accessType: "official_open_dataset",
    verifiedDrivers: {
      BRENT_CRUDE_USD: { externalId: "Crude oil, Brent", unit: "USD/bbl", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      WTI_CRUDE_USD: { externalId: "Crude oil, WTI", unit: "USD/bbl", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      NEWCASTLE_COAL_USD: { externalId: "Coal, Australian", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      REGIONAL_GAS_JKM_USD: { externalId: "Liquefied natural gas, Japan", unit: "USD/MMBtu", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      CPO_BENCHMARK_MYR: { externalId: "Palm oil", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      SOYBEAN_MEAL_USD: { externalId: "Soybean meal", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      GLOBAL_CORN_USD: { externalId: "Maize", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      GLOBAL_WHEAT_USD: { externalId: "Wheat, US HRW", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      COCOA_PRICE_USD: { externalId: "Cocoa", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      COFFEE_PRICE_USD: { externalId: "Coffee, Robusta", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      GLOBAL_SUGAR_USD: { externalId: "Sugar, world", unit: "USc/lb", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      LME_COPPER_USD: { externalId: "Copper", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      LME_TIN_USD: { externalId: "Tin", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      LME_NICKEL_USD: { externalId: "Nickel", unit: "USD/tonne", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
      LBMA_GOLD_USD: { externalId: "Gold", unit: "USD/oz", note: "World Bank Pink Sheet bulanan terverifikasi aktif." },
    },
  },
};

/**
 * Drivers requiring licensed/proprietary third-party feeds or specialized external indices
 * where no verified free API or routine domestic public filing is currently accessible.
 */
export const LICENSED_OR_UNAVAILABLE_DRIVER_CODES = new Set<string>([
  "GLOBAL_STEEL_HRC_USD",
  "GLOBAL_FREIGHT_RATE",
  "JET_FUEL_AVTUR_USD",
  "MILK_POWDER_GDT_USD",
  "PULP_BENCHMARK_USD",
  "RESIN_POLYMER_USD",
  "GLOBAL_CLOUD_SPENDING",
  "GLOBAL_SEMICONDUCTOR_SALES",
  "CHINA_MFG_PMI",
  "CHINA_PROPERTY_ACTIVITY",
  "ID_MFG_PMI",
  "GLOBAL_OIL_DEMAND",
  "GLOBAL_OIL_GAS_SUPPLY",
  "UPSTREAM_OIL_GAS_CAPEX",
  "PHARMA_API_PRICE_IDX",
  "TECH_COMPONENT_PRICE_IDX",
  "ID_DATA_CENTER_UTILIZATION",
  "ID_SOLAR_IRRADIANCE_IDX",
  "ID_WIND_SPEED_IDX",
  "ID_RAINFALL_HYDRO_INDEX",
  "ID_CARBON_PRICE_IDR",
  "ID_PROPERTY_CAP_RATE",
  "JKT_OFFICE_VACANCY_RATE",
  "ID_POWER_FUEL_COST",
]);

export function findVerifiedConnectorForDriver(driverCode: string): {
  connector: VerifiedAutoConnectorSpec;
  entry: { externalId: string; unit: string; note: string };
} | null {
  const code = driverCode.trim().toUpperCase();
  for (const connector of Object.values(VERIFIED_AUTO_CONNECTORS)) {
    const entry = connector.verifiedDrivers[code];
    if (entry) return { connector, entry };
  }
  return null;
}

/**
 * Maximum acceptable observation age (in days) before a series is flagged as stale (kedaluwarsa).
 */
export function getStaleThresholdDays(scheduleOrFreq: string): number {
  switch (scheduleOrFreq.toLowerCase()) {
    case "daily":
      return 10;
    case "weekly":
      return 21;
    case "monthly":
      return 65;
    case "quarterly":
      return 140;
    case "annual":
      return 450;
    default:
      return 180;
  }
}

export function isObservationDateStale(
  latestDate: string | null | undefined,
  scheduleOrFreq: string,
  nowDate = new Date()
): boolean {
  if (!latestDate) return true;
  const parsed = new Date(`${latestDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return true;
  const ageDays = (nowDate.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  return ageDays > getStaleThresholdDays(scheduleOrFreq);
}

export interface PolicyClassificationInput {
  driverCode: string;
  layer: number;
  frequency: string;
  ingestionMode?: string | null;
  observationCount: number;
  latestDate: string | null;
  lastSyncStatus?: string | null;
  lastSyncError?: string | null;
  isDeprecatedSplit?: boolean;
  existingManualPolicyOverride?: DriverUpdatePolicy | null;
}

export interface PolicyClassificationResult {
  updatePolicy: DriverUpdatePolicy;
  verifiedConnectorId: string | null;
  syncSchedule: DriverSyncSchedule;
  connectionStatus: DriverConnectionStatus;
  policyReason: string;
  isStale: boolean;
}

/**
 * Deterministically classifies a driver into `AUTO`, `MANUAL`, or `UNAVAILABLE` based strictly on
 * verified live connector capability, observation availability, and source accessibility.
 */
export function classifyDriverUpdatePolicy(
  input: PolicyClassificationInput,
  nowDate = new Date()
): PolicyClassificationResult {
  const code = input.driverCode.trim().toUpperCase();

  // 1. Deprecated legacy composite split series -> UNAVAILABLE (kept for historical lineage only)
  if (input.isDeprecatedSplit) {
    return {
      updatePolicy: "UNAVAILABLE",
      verifiedConnectorId: null,
      syncSchedule: "manual",
      connectionStatus: "unavailable",
      policyReason:
        "Seri gabungan lama yang telah dipecah ke seri atomik baru (dipertahankan hanya untuk riwayat, tidak diperbarui otomatis).",
      isStale: isObservationDateStale(input.latestDate, input.frequency, nowDate),
    };
  }

  // 2. AUTO ONLY if backed by a verified connector in VERIFIED_AUTO_CONNECTORS
  const verified = findVerifiedConnectorForDriver(code);
  if (verified && input.existingManualPolicyOverride !== "MANUAL") {
    const schedule = verified.connector.publicationSchedule;
    const stale = isObservationDateStale(input.latestDate, schedule, nowDate);
    let connectionStatus: DriverConnectionStatus = "connected";
    if (input.lastSyncStatus === "failed") {
      connectionStatus = "error";
    } else if (input.observationCount === 0) {
      connectionStatus = "error";
    } else if (stale) {
      connectionStatus = "stale";
    }

    return {
      updatePolicy: "AUTO",
      verifiedConnectorId: verified.connector.connectorId,
      syncSchedule: schedule,
      connectionStatus,
      policyReason: `${verified.entry.note} (${verified.connector.providerName}, jadwal ${schedule}).`,
      isStale: stale,
    };
  }

  // 3. If explicitly demoted to MANUAL despite having a connector, respect MANUAL cleanly
  if (verified && input.existingManualPolicyOverride === "MANUAL") {
    const stale = isObservationDateStale(input.latestDate, input.frequency, nowDate);
    return {
      updatePolicy: "MANUAL",
      verifiedConnectorId: verified.connector.connectorId,
      syncSchedule: "manual",
      connectionStatus: "manual_only",
      policyReason:
        "Dialihkan ke mode MANUAL oleh admin (konektor otomatis tetap tersedia jika ingin diaktifkan kembali).",
      isStale: stale,
    };
  }

  // 4. Proprietary / licensed / unverified external indices without observations -> UNAVAILABLE
  if (LICENSED_OR_UNAVAILABLE_DRIVER_CODES.has(code) && input.observationCount === 0) {
    return {
      updatePolicy: "UNAVAILABLE",
      verifiedConnectorId: null,
      syncSchedule: "manual",
      connectionStatus: "unavailable",
      policyReason:
        "Memerlukan feed berlisensi pihak ketiga / indeks khusus yang belum terhubung; belum ada data aktual (dapat diisi manual berlabel sumber jika tersedia).",
      isStale: true,
    };
  }

  // 5. All other verified domestic official / regulatory / company KPI drivers -> MANUAL
  const stale = isObservationDateStale(input.latestDate, input.frequency, nowDate);
  let reason: string;
  if (input.layer === 4 || code.startsWith("OP_")) {
    reason =
      "KPI aktual milik emiten (L4) dari laporan keuangan / paparan publik — diperbarui via input manual atau impor CSV/Excel berreferensi sumber.";
  } else if (input.ingestionMode === "auto_official") {
    reason =
      "Publikasi resmi BI/BPS tersedia, namun konektor API terverifikasi belum aktif (sumber publik saja tidak cukup untuk AUTO) — gunakan input manual / impor CSV-Excel hingga konektor terverifikasi.";
  } else if (input.ingestionMode === "manual_proxy") {
    reason =
      "Indikator proksi / industri khusus — diperbarui secara manual dengan label sumber & cakupan yang jelas.";
  } else {
    reason =
      "Bersumber dari publikasi regulator/asosiasi (OJK, ESDM, PLN, GAIKINDO, BPJS) atau laporan industri — diperbarui via input manual / impor CSV-Excel berkala.";
  }

  return {
    updatePolicy: "MANUAL",
    verifiedConnectorId: null,
    syncSchedule: "manual",
    connectionStatus: "manual_only",
    policyReason: reason,
    isStale: stale,
  };
}

/**
 * Strict guard for promoting a driver between MANUAL / UNAVAILABLE / AUTO.
 * Prevents setting AUTO without an actually verified connector covering that driver.
 */
export function validatePolicyTransition(params: {
  driverCode: string;
  fromPolicy: DriverUpdatePolicy;
  toPolicy: DriverUpdatePolicy;
  verifiedConnectorId?: string | null;
}): { ok: true; connectorId: string | null; schedule: DriverSyncSchedule } | { ok: false; error: string } {
  const code = params.driverCode.trim().toUpperCase();
  if (params.toPolicy === "AUTO") {
    const match = findVerifiedConnectorForDriver(code);
    if (!match) {
      return {
        ok: false,
        error: `Driver '${code}' belum memiliki konektor API terverifikasi di VERIFIED_AUTO_CONNECTORS. Ketersediaan situs publik saja tidak cukup untuk menetapkan AUTO — verifikasi & daftarkan konektor terlebih dahulu.`,
      };
    }
    if (
      params.verifiedConnectorId &&
      params.verifiedConnectorId !== match.connector.connectorId
    ) {
      return {
        ok: false,
        error: `Konektor '${params.verifiedConnectorId}' tidak cocok untuk '${code}' (konektor terverifikasi: '${match.connector.connectorId}').`,
      };
    }
    return {
      ok: true,
      connectorId: match.connector.connectorId,
      schedule: match.connector.publicationSchedule,
    };
  }

  return {
    ok: true,
    connectorId: null,
    schedule: "manual",
  };
}

/**
 * Determines whether an incoming observation should be blocked from overwriting an existing row.
 * Rule: Automated sync (`auto_sync`) NEVER overwrites a reviewed/verified manual entry (`manual_verified`).
 */
export function shouldProtectExistingManualObservation(params: {
  incomingOrigin: "auto_sync" | "manual";
  existingEntryOrigin: string | null | undefined;
  existingSourceName: string | null | undefined;
}): boolean {
  if (params.incomingOrigin !== "auto_sync") return false;
  if (params.existingEntryOrigin === "manual_verified") {
    // Legacy rows before 0013 defaulted to 'manual_verified' in ALTER TABLE; check if they were actually created by Auto-Sync!
    const src = (params.existingSourceName ?? "").toLowerCase();
    const isPriorAutoSource =
      src.startsWith("auto-sync") ||
      src.includes("world bank") ||
      src.includes("frankfurter");
    return !isPriorAutoSource;
  }
  return false;
}
