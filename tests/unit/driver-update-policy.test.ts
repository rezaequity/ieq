import { describe, expect, it } from "vitest";
import {
  classifyDriverUpdatePolicy,
  findVerifiedConnectorForDriver,
  isObservationDateStale,
  shouldProtectExistingManualObservation,
  validatePolicyTransition,
  VERIFIED_AUTO_CONNECTORS,
} from "@/lib/driver-update-policy";

describe("Equity Driver Update Policy Engine", () => {
  const fixedNow = new Date("2026-12-25T00:00:00Z");

  it("exposes strictly 3 verified live connectors covering 21 series", () => {
    const connectorIds = Object.keys(VERIFIED_AUTO_CONNECTORS);
    expect(connectorIds).toEqual([
      "frankfurter_fx",
      "worldbank_macro",
      "worldbank_commodities",
    ]);
    const totalVerifiedSeries = Object.values(VERIFIED_AUTO_CONNECTORS).reduce(
      (sum, c) => sum + Object.keys(c.verifiedDrivers).length,
      0
    );
    expect(totalVerifiedSeries).toBe(21);
  });

  it("classifies verified connector drivers as AUTO with schedule matching source publication frequency", () => {
    const fx = classifyDriverUpdatePolicy(
      {
        driverCode: "USD_IDR_RATE",
        layer: 1,
        frequency: "daily",
        observationCount: 85,
        latestDate: "2026-12-24",
      },
      fixedNow
    );
    expect(fx.updatePolicy).toBe("AUTO");
    expect(fx.verifiedConnectorId).toBe("frankfurter_fx");
    expect(fx.syncSchedule).toBe("daily");
    expect(fx.connectionStatus).toBe("connected");
    expect(fx.isStale).toBe(false);

    const coal = classifyDriverUpdatePolicy(
      {
        driverCode: "NEWCASTLE_COAL_USD",
        layer: 1,
        frequency: "monthly",
        observationCount: 48,
        latestDate: "2024-12-01",
      },
      fixedNow
    );
    expect(coal.updatePolicy).toBe("AUTO");
    expect(coal.verifiedConnectorId).toBe("worldbank_commodities");
    expect(coal.syncSchedule).toBe("monthly");
    // Data from 2024-12-01 is >65 days old at 2026-12-25 -> MUST be labeled stale, never treated as current
    expect(coal.connectionStatus).toBe("stale");
    expect(coal.isStale).toBe(true);

    const gdp = classifyDriverUpdatePolicy(
      {
        driverCode: "ID_GDP_GROWTH",
        layer: 1,
        frequency: "quarterly",
        observationCount: 11,
        latestDate: "2025-12-31",
      },
      fixedNow
    );
    expect(gdp.updatePolicy).toBe("AUTO");
    expect(gdp.verifiedConnectorId).toBe("worldbank_macro");
    expect(gdp.syncSchedule).toBe("annual");
    expect(gdp.connectionStatus).toBe("connected");
  });

  it("NEVER assigns AUTO to public-website drivers without a verified live connector", () => {
    const biRate = classifyDriverUpdatePolicy(
      {
        driverCode: "BI_POLICY_RATE",
        layer: 1,
        frequency: "monthly",
        ingestionMode: "auto_official",
        observationCount: 131,
        latestDate: "2026-12-16",
      },
      fixedNow
    );
    expect(biRate.updatePolicy).toBe("MANUAL");
    expect(biRate.verifiedConnectorId).toBeNull();
    expect(biRate.syncSchedule).toBe("manual");
    expect(biRate.connectionStatus).toBe("manual_only");
    expect(biRate.policyReason).toContain("sumber publik saja tidak cukup untuk AUTO");

    const cci = classifyDriverUpdatePolicy(
      {
        driverCode: "ID_CONSUMER_CONFIDENCE",
        layer: 1,
        frequency: "monthly",
        ingestionMode: "auto_official",
        observationCount: 0,
        latestDate: null,
      },
      fixedNow
    );
    expect(cci.updatePolicy).toBe("MANUAL");
  });

  it("classifies licensed/proprietary drivers with 0 observations and deprecated composite splits as UNAVAILABLE", () => {
    const steel = classifyDriverUpdatePolicy(
      {
        driverCode: "GLOBAL_STEEL_HRC_USD",
        layer: 2,
        frequency: "monthly",
        observationCount: 0,
        latestDate: null,
      },
      fixedNow
    );
    expect(steel.updatePolicy).toBe("UNAVAILABLE");
    expect(steel.connectionStatus).toBe("unavailable");

    // Once manual observations exist, a previously licensed/unavailable series becomes MANUAL
    const steelWithManualData = classifyDriverUpdatePolicy(
      {
        driverCode: "GLOBAL_STEEL_HRC_USD",
        layer: 2,
        frequency: "monthly",
        observationCount: 5,
        latestDate: "2026-11-30",
      },
      fixedNow
    );
    expect(steelWithManualData.updatePolicy).toBe("MANUAL");

    const deprecatedSplit = classifyDriverUpdatePolicy(
      {
        driverCode: "BANK_INDUSTRY_COF_LDR",
        layer: 2,
        frequency: "monthly",
        observationCount: 2,
        latestDate: "2025-12-01",
        isDeprecatedSplit: true,
      },
      fixedNow
    );
    expect(deprecatedSplit.updatePolicy).toBe("UNAVAILABLE");
    expect(deprecatedSplit.connectionStatus).toBe("unavailable");
  });

  it("flags failed AUTO sync as connectionStatus='error' while retaining last observation", () => {
    const failed = classifyDriverUpdatePolicy(
      {
        driverCode: "USD_IDR_RATE",
        layer: 1,
        frequency: "daily",
        observationCount: 85,
        latestDate: "2026-12-24",
        lastSyncStatus: "failed",
        lastSyncError: "HTTP 503",
      },
      fixedNow
    );
    expect(failed.updatePolicy).toBe("AUTO");
    expect(failed.connectionStatus).toBe("error");
  });

  it("respects explicit admin MANUAL override on an otherwise AUTO-capable driver", () => {
    const demoted = classifyDriverUpdatePolicy(
      {
        driverCode: "USD_IDR_RATE",
        layer: 1,
        frequency: "daily",
        observationCount: 85,
        latestDate: "2026-12-24",
        existingManualPolicyOverride: "MANUAL",
      },
      fixedNow
    );
    expect(demoted.updatePolicy).toBe("MANUAL");
    expect(demoted.syncSchedule).toBe("manual");
    expect(demoted.connectionStatus).toBe("manual_only");
    expect(findVerifiedConnectorForDriver("USD_IDR_RATE")).not.toBeNull();
  });

  it("strictly blocks promoting non-connected drivers to AUTO and allows valid MANUAL <-> AUTO transitions", () => {
    const blocked = validatePolicyTransition({
      driverCode: "BI_POLICY_RATE",
      fromPolicy: "MANUAL",
      toPolicy: "AUTO",
    });
    expect(blocked.ok).toBe(false);

    const wrongConnector = validatePolicyTransition({
      driverCode: "USD_IDR_RATE",
      fromPolicy: "MANUAL",
      toPolicy: "AUTO",
      verifiedConnectorId: "worldbank_macro",
    });
    expect(wrongConnector.ok).toBe(false);

    const demote = validatePolicyTransition({
      driverCode: "USD_IDR_RATE",
      fromPolicy: "AUTO",
      toPolicy: "MANUAL",
    });
    expect(demote).toEqual({ ok: true, connectorId: null, schedule: "manual" });

    const promote = validatePolicyTransition({
      driverCode: "USD_IDR_RATE",
      fromPolicy: "MANUAL",
      toPolicy: "AUTO",
    });
    expect(promote).toEqual({
      ok: true,
      connectorId: "frankfurter_fx",
      schedule: "daily",
    });
  });

  it("protects verified manual observations from Auto-Sync overwrite without blocking auto_sync or manual edits", () => {
    // Verified manual row MUST be protected from auto_sync
    expect(
      shouldProtectExistingManualObservation({
        incomingOrigin: "auto_sync",
        existingEntryOrigin: "manual_verified",
        existingSourceName: "Bank Indonesia Official Excel",
      })
    ).toBe(true);

    // Historical auto-synced row (even if defaulted to manual_verified during ALTER TABLE) is updatable by auto_sync
    expect(
      shouldProtectExistingManualObservation({
        incomingOrigin: "auto_sync",
        existingEntryOrigin: "manual_verified",
        existingSourceName: "World Bank Commodity Pink Sheet",
      })
    ).toBe(false);

    // Explicit auto_sync row is updatable by auto_sync
    expect(
      shouldProtectExistingManualObservation({
        incomingOrigin: "auto_sync",
        existingEntryOrigin: "auto_sync",
        existingSourceName: "ECB / Frankfurter Official FX",
      })
    ).toBe(false);

    // Explicit manual edit is always allowed to revise existing rows
    expect(
      shouldProtectExistingManualObservation({
        incomingOrigin: "manual",
        existingEntryOrigin: "manual_verified",
        existingSourceName: "Bank Indonesia Official Excel",
      })
    ).toBe(false);
  });

  it("correctly evaluates observation staleness thresholds", () => {
    expect(isObservationDateStale("2026-12-20", "daily", fixedNow)).toBe(false);
    expect(isObservationDateStale("2026-12-01", "daily", fixedNow)).toBe(true);
    expect(isObservationDateStale("2026-11-01", "monthly", fixedNow)).toBe(false);
    expect(isObservationDateStale("2026-08-01", "monthly", fixedNow)).toBe(true);
    expect(isObservationDateStale(null, "monthly", fixedNow)).toBe(true);
  });
});
