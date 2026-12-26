export type RefreshCadence = "daily" | "monthly" | "annual";

export interface ScheduledRefreshJobSpec {
  id: string;
  cadence: RefreshCadence;
  cronExpression: string;
  provider: "frankfurter_fx" | "worldbank_commodities" | "worldbank_macro";
  label: string;
  description: string;
  staleAfterDays: number;
  dedupeKey: string;
}

/**
 * Operational scheduled data refresh policies for IEQ Intelligence:
 * - Daily: Frankfurter / ECB multi-currency FX rates (`fx_rates` + `USD_IDR_RATE`)
 * - Monthly: World Bank Pink Sheet CMO Historical Data (15 commodity series)
 * - Annual: World Bank Open Data macro indicators (Indonesia GDP, CPI, Lending Rate, Population)
 */
export const SCHEDULED_REFRESH_SPECS: ScheduledRefreshJobSpec[] = [
  {
    id: "daily_fx_refresh",
    cadence: "daily",
    cronExpression: "0 17 * * 1-5",
    provider: "frankfurter_fx",
    label: "Daily FX & USD/IDR Sync (ECB / Frankfurter)",
    description:
      "Menyinkronkan kurs harian USD -> IDR, INR, THB, MYR, SGD, EUR ke tabel fx_rates dan driver USD_IDR_RATE.",
    staleAfterDays: 4,
    dedupeKey: "(base_currency, quote_currency, rate_date, rate_type)",
  },
  {
    id: "monthly_commodities_refresh",
    cadence: "monthly",
    cronExpression: "0 6 5 * *",
    provider: "worldbank_commodities",
    label: "Monthly World Bank Commodity Pink Sheet (15 Series)",
    description:
      "Menarik file resmi World Bank CMO Historical Data bulanan menggunakan dynamic header matching untuk 15 komoditas utama.",
    staleAfterDays: 45,
    dedupeKey: "(driver_code, observation_date) + revision check",
  },
  {
    id: "annual_macro_refresh",
    cadence: "annual",
    cronExpression: "0 7 15 1,7 *",
    provider: "worldbank_macro",
    label: "Annual / Semi-Annual World Bank Macro Indicators",
    description:
      "Menyinkronkan indikator makro tahunan Indonesia (GDP Growth, CPI, Lending Rate, Population) dari World Bank API v2.",
    staleAfterDays: 400,
    dedupeKey: "(driver_code, observation_date) + revision check",
  },
];

export function resolveProvidersForCadence(
  cadence: RefreshCadence
): Array<ScheduledRefreshJobSpec["provider"]> {
  return SCHEDULED_REFRESH_SPECS.filter((s) => s.cadence === cadence).map((s) => s.provider);
}

export function evaluateRefreshFreshness(
  lastObservationDate: string | null | undefined,
  staleAfterDays: number,
  referenceDateIso = new Date().toISOString().slice(0, 10)
): {
  status: "fresh" | "stale" | "missing";
  ageDays: number | null;
} {
  if (!lastObservationDate || !/^\d{4}-\d{2}-\d{2}/.test(lastObservationDate)) {
    return { status: "missing", ageDays: null };
  }
  const obsMs = Date.parse(`${lastObservationDate.slice(0, 10)}T00:00:00Z`);
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(obsMs) || Number.isNaN(refMs)) {
    return { status: "missing", ageDays: null };
  }
  const ageDays = Math.max(0, Math.round((refMs - obsMs) / 86_400_000));
  return {
    status: ageDays <= staleAfterDays ? "fresh" : "stale",
    ageDays,
  };
}
