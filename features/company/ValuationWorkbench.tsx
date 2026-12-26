"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Calculator, CheckCircle2, Clock, Link2, Lock, Save, Sparkles } from "lucide-react";
import type { ArchetypeMetricPolicy } from "@/lib/archetypes";
import type { ValuationMethodCode, ValuationResult } from "@/lib/valuation-engine";
import type { ValuationAutofillInputs } from "@/lib/financial-workstation-types";
import {
  VALUATION_PRESETS,
  assessValuationInputReadiness,
  validateValuationInputRanges,
  type ValuationPresetId,
} from "@/lib/valuation-presets";

interface SavedValuationSummaryItem {
  id: string;
  methodCode: string;
  modelName: string;
  currencyCode: string;
  sharesOutstanding: number;
  currentPriceIdr: number | null;
  updatedAt: string;
  output: {
    baseFairValuePerShare: number | null;
    bearFairValuePerShare: number | null;
    bullFairValuePerShare: number | null;
    probabilityWeightedFv: number | null;
    formulaVersion: string;
    computedAt: string;
  } | null;
}

interface ValuationWorkbenchProps {
  ticker: string;
  companyName: string;
  archetype: string;
  reportingCurrency: string;
  policy: ArchetypeMetricPolicy;
  typicalFinancialMetrics?: string | null;
  valuationInputs?: ValuationAutofillInputs;
}

const ALL_METHODS: { code: ValuationMethodCode; label: string; group: string }[] = [
  { code: "DCF", label: "DCF (FCFF)", group: "Intrinsic" },
  { code: "EXCESS_RETURN", label: "Excess Return (Justified P/B)", group: "Banking" },
  { code: "EV_EBITDA", label: "Comps · EV/EBITDA", group: "Multiples" },
  { code: "PE", label: "Comps · P/E", group: "Multiples" },
  { code: "PB", label: "Comps · P/B", group: "Multiples" },
  { code: "SOTP", label: "Sum-of-the-Parts (SOTP)", group: "Conglomerate" },
  { code: "NAV", label: "NAV / RNAV", group: "Asset-Based" },
  { code: "DDM", label: "Dividend Discount (DDM)", group: "Income" },
];

function formatNumber(val: number | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatPct(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  return `${sign}${(val * 100).toFixed(decimals)}%`;
}

function formatAxisLabel(val: number, axisLabel: string): string {
  const lower = axisLabel.toLowerCase();
  if (lower.includes("wacc") || lower.includes("growth") || lower.includes("roe") || lower.includes("equity") || lower.includes("discount")) {
    return `${(val * 100).toFixed(1)}%`;
  }
  if (lower.includes("scaling")) {
    return `${Math.round(val * 100)}%`;
  }
  if (lower.includes("(x)")) {
    return `${val.toFixed(1)}x`;
  }
  return formatNumber(val, 0);
}

export function ValuationWorkbench({
  ticker,
  companyName,
  archetype,
  reportingCurrency,
  policy,
  typicalFinancialMetrics,
  valuationInputs,
}: ValuationWorkbenchProps) {
  const defaultMethod: ValuationMethodCode =
    archetype === "bank"
      ? "EXCESS_RETURN"
      : archetype === "property_reit"
        ? "NAV"
        : (policy.recommendedValuationMethods[0] as ValuationMethodCode) || "DCF";

  const [method, setMethod] = useState<ValuationMethodCode>(defaultMethod);
  const [modelName, setModelName] = useState(`${ticker} ${defaultMethod.replace("_", "/")} Valuation`);
  const [sharesOut, setSharesOut] = useState("10000"); // analyst input (millions of shares)
  const [currentPrice, setCurrentPrice] = useState("");
  const [netDebt, setNetDebt] = useState("0");
  const [nci, setNci] = useState("0");

  // DCF Analyst Inputs (IDR Mn / Shares Mn => Per Share IDR)
  const [baseRevenue, setBaseRevenue] = useState("50000000");
  const [dcfBearGrowth, setDcfBearGrowth] = useState("4.0");
  const [dcfBaseGrowth, setDcfBaseGrowth] = useState("8.0");
  const [dcfBullGrowth, setDcfBullGrowth] = useState("12.0");
  const [dcfBearMargin, setDcfBearMargin] = useState("22.0");
  const [dcfBaseMargin, setDcfBaseMargin] = useState("26.0");
  const [dcfBullMargin, setDcfBullMargin] = useState("30.0");
  const [dcfBearWacc, setDcfBearWacc] = useState("11.5");
  const [dcfBaseWacc, setDcfBaseWacc] = useState("10.5");
  const [dcfBullWacc, setDcfBullWacc] = useState("9.5");
  const [dcfTermG, setDcfTermG] = useState("3.5");
  const [dcfCapexPct, setDcfCapexPct] = useState("6.0");
  const [dcfDaPct, setDcfDaPct] = useState("4.0");
  const [dcfTaxRate, setDcfTaxRate] = useState("22.0");

  // Comps Analyst Inputs
  const [compsMetricVal, setCompsMetricVal] = useState("10000000");
  const [compsBearMult, setCompsBearMult] = useState("6.0");
  const [compsBaseMult, setCompsBaseMult] = useState("8.0");
  const [compsBullMult, setCompsBullMult] = useState("10.0");

  // Excess Return Analyst Inputs (Banks)
  const [bvps, setBvps] = useState("2000");
  const [erBearRoe, setErBearRoe] = useState("15.0");
  const [erBaseRoe, setErBaseRoe] = useState("18.0");
  const [erBullRoe, setErBullRoe] = useState("21.0");
  const [erBearCoe, setErBearCoe] = useState("12.0");
  const [erBaseCoe, setErBaseCoe] = useState("11.0");
  const [erBullCoe, setErBullCoe] = useState("10.0");
  const [erTermG, setErTermG] = useState("5.0");

  // SOTP / NAV Analyst Inputs
  const [seg1Name, setSeg1Name] = useState("Core Operating Business");
  const [seg1Val, setSeg1Val] = useState("40000000");
  const [seg1Mult, setSeg1Mult] = useState("1.0");
  const [seg1Own, setSeg1Own] = useState("100");
  const [seg2Name, setSeg2Name] = useState("Secondary / Subsidiary Assets");
  const [seg2Val, setSeg2Val] = useState("15000000");
  const [seg2Mult, setSeg2Mult] = useState("1.0");
  const [seg2Own, setSeg2Own] = useState("60");
  const [sotpBearDisc, setSotpBearDisc] = useState("30");
  const [sotpBaseDisc, setSotpBaseDisc] = useState("20");
  const [sotpBullDisc, setSotpBullDisc] = useState("10");

  // DDM Analyst Inputs
  const [dps0, setDps0] = useState("250");
  const [ddmStage1Years, setDdmStage1Years] = useState("3");
  const [ddmBearCoe, setDdmBearCoe] = useState("12.0");
  const [ddmBaseCoe, setDdmBaseCoe] = useState("11.0");
  const [ddmBullCoe, setDdmBullCoe] = useState("10.0");
  const [ddmBaseG, setDdmBaseG] = useState("5.0");
  const [ddmStage1G, setDdmStage1G] = useState("8.0");

  const [result, setResult] = useState<ValuationResult | null>(null);
  const [computedAtIso, setComputedAtIso] = useState<string | null>(null);
  const [isIllustrativeRun, setIsIllustrativeRun] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ type: "ok" | "auth" | "err"; msg: string } | null>(null);
  const [syncToThesis, setSyncToThesis] = useState(true);
  const [syncToWatchlists, setSyncToWatchlists] = useState(true);
  const [savedModels, setSavedModels] = useState<SavedValuationSummaryItem[]>([]);
  const [activePreset, setActivePreset] = useState<ValuationPresetId>(
    archetype === "bank" ? "bank_pb_roe" : "non_bank_dcf"
  );

  // Load saved valuation models on mount
  useEffect(() => {
    let active = true;
    fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/valuations`)
      .then(async (res) =>
        res.ok ? ((await res.json()) as { data?: { models?: SavedValuationSummaryItem[] } }) : null
      )
      .then((json) => {
        if (active && json?.data?.models) {
          setSavedModels(json.data.models);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ticker]);

  const inputReadiness = useMemo(
    () => assessValuationInputReadiness(activePreset, valuationInputs),
    [activePreset, valuationInputs]
  );

  const clientValidationErrors = useMemo(
    () =>
      validateValuationInputRanges({
        methodCode: method,
        sharesOutstanding: Number(sharesOut),
        currentPrice: currentPrice.trim() ? Number(currentPrice) : null,
        baseRevenue: Number(baseRevenue),
        baseWaccPct: Number(dcfBaseWacc),
        bearWaccPct: Number(dcfBearWacc),
        bullWaccPct: Number(dcfBullWacc),
        terminalGrowthPct: Number(dcfTermG),
        taxRatePct: Number(dcfTaxRate),
        capexPct: Number(dcfCapexPct),
        daPct: Number(dcfDaPct),
        bvps: Number(bvps),
        baseRoePct: Number(erBaseRoe),
        baseCoePct: Number(erBaseCoe),
        erTermGrowthPct: Number(erTermG),
        compsMetricVal: Number(compsMetricVal),
        compsBaseMult: Number(compsBaseMult),
        dps0: Number(dps0),
        ddmCoePct: Number(ddmBaseCoe),
        ddmTermGrowthPct: Number(ddmBaseG),
      }),
    [
      method,
      sharesOut,
      currentPrice,
      baseRevenue,
      dcfBaseWacc,
      dcfBearWacc,
      dcfBullWacc,
      dcfTermG,
      dcfTaxRate,
      dcfCapexPct,
      dcfDaPct,
      bvps,
      erBaseRoe,
      erBaseCoe,
      erTermG,
      compsMetricVal,
      compsBaseMult,
      dps0,
      ddmBaseCoe,
      ddmBaseG,
    ]
  );

  function applyPreset(presetId: ValuationPresetId) {
    setActivePreset(presetId);
    setResult(null);
    setErrorMsg(null);
    if (presetId === "bank_pb_roe") {
      setMethod("EXCESS_RETURN");
      setModelName(`${ticker} Bank PB-ROE Valuation`);
      setErBearRoe("14.0");
      setErBaseRoe("17.5");
      setErBullRoe("20.5");
      setErBearCoe("12.5");
      setErBaseCoe("11.5");
      setErBullCoe("10.5");
      setErTermG("5.0");
      if (valuationInputs?.bvps && valuationInputs.bvps > 0) {
        setBvps(String(Math.round(valuationInputs.bvps)));
      }
    } else if (presetId === "non_bank_dcf") {
      setMethod("DCF");
      setModelName(`${ticker} DCF (FCFF) Valuation`);
      setDcfBearWacc("12.0");
      setDcfBaseWacc("10.5");
      setDcfBullWacc("9.5");
      setDcfTermG("3.5");
      if (valuationInputs?.revenue && valuationInputs.revenue > 0) {
        setBaseRevenue(String(Math.round(valuationInputs.revenue / 1_000_000)));
      }
      if (valuationInputs?.netDebt !== null && valuationInputs?.netDebt !== undefined) {
        setNetDebt(String(Math.round(valuationInputs.netDebt / 1_000_000)));
      }
    } else if (presetId === "non_bank_ev_ebitda") {
      setMethod("EV_EBITDA");
      setModelName(`${ticker} EV/EBITDA Comps Valuation`);
      setCompsBearMult("6.0");
      setCompsBaseMult("8.0");
      setCompsBullMult("10.0");
      if (valuationInputs?.ebitda && valuationInputs.ebitda > 0) {
        setCompsMetricVal(String(Math.round(valuationInputs.ebitda / 1_000_000)));
      }
      if (valuationInputs?.netDebt !== null && valuationInputs?.netDebt !== undefined) {
        setNetDebt(String(Math.round(valuationInputs.netDebt / 1_000_000)));
      }
    }
    if (valuationInputs?.sharesOutstanding && valuationInputs.sharesOutstanding > 0) {
      setSharesOut(String(Number((valuationInputs.sharesOutstanding / 1_000_000).toFixed(2))));
    }
  }

  function buildPayload() {
    const shares = Number(sharesOut);
    const price = currentPrice.trim() ? Number(currentPrice) : null;
    const baseCommon = {
      modelName: modelName.trim() || `${ticker} ${method} Model`,
      currencyCode: reportingCurrency === "USD" ? "USD" : "IDR",
      sharesOutstanding: shares,
      currentPrice: price,
    };

    if (method === "DCF") {
      const termG = Number(dcfTermG) / 100;
      const capex = Number(dcfCapexPct) / 100;
      const da = Number(dcfDaPct) / 100;
      const tax = Number(dcfTaxRate) / 100;
      return {
        ...baseCommon,
        methodCode: "DCF" as const,
        netDebt: Number(netDebt) || 0,
        minorityInterest: Number(nci) || 0,
        projectionYears: 5,
        mode: "operating_drivers" as const,
        terminalMethod: "gordon_growth" as const,
        baseRevenue: Number(baseRevenue),
        daPctRevenue: da,
        taxRate: tax,
        capexPctRevenue: capex,
        nwcPctDeltaRev: 0.02,
        scenarios: {
          bear: {
            wacc: Number(dcfBearWacc) / 100,
            terminalGrowth: Math.max(0.01, termG - 0.005),
            revenueGrowthRates: [Number(dcfBearGrowth) / 100],
            ebitdaMargin: Number(dcfBearMargin) / 100,
            probabilityWeight: 0.25,
          },
          base: {
            wacc: Number(dcfBaseWacc) / 100,
            terminalGrowth: termG,
            revenueGrowthRates: [Number(dcfBaseGrowth) / 100],
            ebitdaMargin: Number(dcfBaseMargin) / 100,
            probabilityWeight: 0.5,
          },
          bull: {
            wacc: Number(dcfBullWacc) / 100,
            terminalGrowth: termG + 0.005,
            revenueGrowthRates: [Number(dcfBullGrowth) / 100],
            ebitdaMargin: Number(dcfBullMargin) / 100,
            probabilityWeight: 0.25,
          },
        },
      };
    }

    if (method === "EXCESS_RETURN") {
      const g = Number(erTermG) / 100;
      return {
        ...baseCommon,
        methodCode: "EXCESS_RETURN" as const,
        bookValuePerShare: Number(bvps),
        scenarios: {
          bear: {
            sustainableRoe: Number(erBearRoe) / 100,
            costOfEquity: Number(erBearCoe) / 100,
            terminalGrowth: Math.max(0.01, g - 0.005),
            probabilityWeight: 0.25,
          },
          base: {
            sustainableRoe: Number(erBaseRoe) / 100,
            costOfEquity: Number(erBaseCoe) / 100,
            terminalGrowth: g,
            probabilityWeight: 0.5,
          },
          bull: {
            sustainableRoe: Number(erBullRoe) / 100,
            costOfEquity: Number(erBullCoe) / 100,
            terminalGrowth: g + 0.005,
            probabilityWeight: 0.25,
          },
        },
      };
    }

    if (method === "SOTP" || method === "NAV") {
      return {
        ...baseCommon,
        methodCode: method,
        holdingNetDebt: Number(netDebt) || 0,
        minorityInterest: Number(nci) || 0,
        segments: [
          {
            name: seg1Name || "Segment 1",
            metricOrAssetValue: Number(seg1Val),
            multipleOrFactor: Number(seg1Mult) || 1,
            ownershipPct: Math.min(1, Math.max(0.01, Number(seg1Own) / 100)),
          },
          {
            name: seg2Name || "Segment 2",
            metricOrAssetValue: Number(seg2Val),
            multipleOrFactor: Number(seg2Mult) || 1,
            ownershipPct: Math.min(1, Math.max(0.01, Number(seg2Own) / 100)),
          },
        ],
        scenarios: {
          bear: {
            conglomerateDiscountPct: Number(sotpBearDisc) / 100,
            segmentValueMultiplier: 0.9,
            probabilityWeight: 0.25,
          },
          base: {
            conglomerateDiscountPct: Number(sotpBaseDisc) / 100,
            segmentValueMultiplier: 1.0,
            probabilityWeight: 0.5,
          },
          bull: {
            conglomerateDiscountPct: Number(sotpBullDisc) / 100,
            segmentValueMultiplier: 1.1,
            probabilityWeight: 0.25,
          },
        },
      };
    }

    if (method === "DDM") {
      const g = Number(ddmBaseG) / 100;
      const g1 = Number(ddmStage1G) / 100;
      return {
        ...baseCommon,
        methodCode: "DDM" as const,
        dps0: Number(dps0),
        stage1Years: Number(ddmStage1Years) || 0,
        scenarios: {
          bear: {
            costOfEquity: Number(ddmBearCoe) / 100,
            terminalGrowth: Math.max(0.01, g - 0.01),
            stage1Growth: Math.max(0, g1 - 0.02),
            probabilityWeight: 0.25,
          },
          base: {
            costOfEquity: Number(ddmBaseCoe) / 100,
            terminalGrowth: g,
            stage1Growth: g1,
            probabilityWeight: 0.5,
          },
          bull: {
            costOfEquity: Number(ddmBullCoe) / 100,
            terminalGrowth: g + 0.005,
            stage1Growth: g1 + 0.02,
            probabilityWeight: 0.25,
          },
        },
      };
    }

    return {
      ...baseCommon,
      methodCode: method,
      metricValue: Number(compsMetricVal),
      netDebt: Number(netDebt) || 0,
      minorityInterest: Number(nci) || 0,
      scenarios: {
        bear: { targetMultiple: Number(compsBearMult), probabilityWeight: 0.25 },
        base: { targetMultiple: Number(compsBaseMult), probabilityWeight: 0.5 },
        bull: { targetMultiple: Number(compsBullMult), probabilityWeight: 0.25 },
      },
    };
  }

  async function handleCalculate(illustrative = false) {
    if (clientValidationErrors.length > 0 && !illustrative) {
      setErrorMsg(clientValidationErrors[0]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setSaveFeedback(null);
    setIsIllustrativeRun(illustrative);
    try {
      const payload = buildPayload();
      if (illustrative && !payload.currentPrice) {
        payload.currentPrice = method === "EXCESS_RETURN" ? 4500 : method === "DDM" ? 3800 : 5000;
        setCurrentPrice(String(payload.currentPrice));
      }
      const res = await fetch(`/api/v1/companies/${ticker}/valuations/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: { result: ValuationResult };
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        setErrorMsg(json.error?.message ?? "Valuation calculation failed.");
        return;
      }
      setResult(json.data.result);
      setComputedAtIso(new Date().toISOString());
    } catch {
      setErrorMsg("Network error executing valuation engine.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveModel() {
    if (clientValidationErrors.length > 0) {
      setSaveFeedback({ type: "err", msg: clientValidationErrors[0] });
      return;
    }
    setSaving(true);
    setSaveFeedback(null);
    try {
      const res = await fetch(`/api/v1/companies/${ticker}/valuations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...buildPayload(),
          syncToThesis,
          syncToWatchlists,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          modelId: string;
          computedAt: string;
          result: ValuationResult;
          syncedThesisId: string | null;
          syncedWatchlistItems: number;
        };
        error?: { code?: string; message: string };
      };
      if (res.status === 401) {
        setSaveFeedback({
          type: "auth",
          msg: "Sign in required to persist private versioned valuation models to your workspace.",
        });
        return;
      }
      if (!res.ok || !json.data) {
        setSaveFeedback({ type: "err", msg: json.error?.message ?? "Could not save model." });
        return;
      }
      setResult(json.data.result);
      setComputedAtIso(json.data.computedAt ?? new Date().toISOString());
      const syncParts: string[] = [];
      if (json.data.syncedThesisId) syncParts.push("Tesis Investasi diperbarui");
      if (json.data.syncedWatchlistItems > 0) {
        syncParts.push(`${json.data.syncedWatchlistItems} Watchlist disinkronkan`);
      }
      setSaveFeedback({
        type: "ok",
        msg: `Model ${json.data.modelId} tersimpan (${json.data.result.formulaVersion})${syncParts.length ? ` · ${syncParts.join(" · ")}` : ""}.`,
      });
      // Refresh saved valuation list
      fetch(`/api/v1/companies/${encodeURIComponent(ticker)}/valuations`)
        .then(async (r) =>
          r.ok ? ((await r.json()) as { data?: { models?: SavedValuationSummaryItem[] } }) : null
        )
        .then((listJson) => {
          if (listJson?.data?.models) setSavedModels(listJson.data.models);
        })
        .catch(() => {});
    } catch {
      setSaveFeedback({ type: "err", msg: "Network error while saving valuation model." });
    } finally {
      setSaving(false);
    }
  }

  const parsedCurrentPrice = currentPrice.trim() ? Number(currentPrice) : null;

  const applyLatestFinancialsToInputs = () => {
    if (!valuationInputs?.asOfPeriodLabel) return;
    if (valuationInputs.revenue !== null) {
      setBaseRevenue(String(Math.round(valuationInputs.revenue / 1_000_000)));
    }
    if (valuationInputs.netDebt !== null) {
      setNetDebt(String(Math.round(valuationInputs.netDebt / 1_000_000)));
    }
    if (valuationInputs.sharesOutstanding !== null && valuationInputs.sharesOutstanding > 0) {
      setSharesOut(String(Number((valuationInputs.sharesOutstanding / 1_000_000).toFixed(2))));
    }
    if (valuationInputs.bvps !== null && valuationInputs.bvps > 0) {
      setBvps(String(Math.round(valuationInputs.bvps)));
    }
    if (method === "PE" && valuationInputs.netIncome !== null) {
      setCompsMetricVal(String(Math.round(valuationInputs.netIncome / 1_000_000)));
    } else if (method === "PB" && valuationInputs.totalEquity !== null) {
      setCompsMetricVal(String(Math.round(valuationInputs.totalEquity / 1_000_000)));
    } else if (valuationInputs.ebitda !== null) {
      setCompsMetricVal(String(Math.round(valuationInputs.ebitda / 1_000_000)));
    }
  };

  return (
    <div className="space-y-4">
      {valuationInputs?.asOfPeriodLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-2.5 text-[12px] text-[#065F46]">
          <div>
            <strong>Sinkronisasi Central Financial Database:</strong> Data aktual periode{" "}
            <span className="font-mono font-semibold">{valuationInputs.asOfPeriodLabel}</span> ({valuationInputs.currencyCode})
            tersedia{inputReadiness.missingFields.length > 0 ? ` — input belum lengkap: ${inputReadiness.missingFields.join(", ")}.` : " dan siap untuk autofill."}
          </div>
          <button
            type="button"
            onClick={applyLatestFinancialsToInputs}
            className="rounded bg-[#059669] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1B6B57]"
          >
            Isi Input dari {valuationInputs.asOfPeriodLabel}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#D97706]/40 bg-[#FFFBF0] px-4 py-2.5 text-[12px] text-[#7A540E]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            <div>
              <strong>Data Laporan Keuangan {ticker} Belum Tersedia untuk Autofill:</strong>{" "}
              Input yang dibutuhkan ({inputReadiness.missingFields.join(", ")}) belum terisi di D1. Anda tetap dapat memasukkan asumsi manual secara transparan di bawah, atau unggah LK resmi &amp; harga EOD terlebih dahulu.
            </div>
          </div>
          <Link
            href="/financial-database"
            className="shrink-0 rounded border border-[#D97706]/50 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
          >
            Unggah LK / EOD →
          </Link>
        </div>
      )}

      {/* Bank vs Non-Bank Quick Presets */}
      <section className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#1E293B]">
            Preset Valuasi Institusional (Bank vs Non-Bank)
          </div>
          <span className="text-[11px] text-[#64748B]">
            Archetype emiten: <strong className="text-[#0B1221]">{policy.label}</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {VALUATION_PRESETS.map((preset) => {
            const isSelected = activePreset === preset.id && method === preset.methodCode;
            const isRecommended =
              (archetype === "bank" && preset.targetArchetype === "bank") ||
              (archetype !== "bank" && preset.targetArchetype === "non_bank");
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-md border p-3 text-left transition-colors ${
                  isSelected
                    ? "border-[#0B1221] bg-white ring-1 ring-[#0B1221]/20"
                    : "border-[#CBD5E1] bg-white hover:border-[#2563EB]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#0B1221]">{preset.label}</span>
                  {isRecommended && (
                    <span className="rounded bg-[#059669]/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#059669]">
                      Cocok
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#64748B]">{preset.summary}</p>
              </button>
            );
          })}
        </div>
      </section>
      {/* Method Selector & Archetype Guidance */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[#0B1221]">
              Valuation Workbench — {ticker} ({policy.label})
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Perhitungan ulang penuh skenario Bear / Base / Bull beserta Matriks Sensitivitas 2D (v1.0.0).
              Seluruh kolom di bawah adalah <strong>asumsi analis</strong> (bukan angka historis terfabrikasi).
            </p>
          </div>
          <div className="text-right text-[11px] text-[#64748B]">
            Rekomendasi untuk {policy.label}:{" "}
            <strong className="font-mono text-[#0B1221]">
              {policy.recommendedValuationMethods.join(" · ")}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ALL_METHODS.map((m) => {
            const isRec = policy.recommendedValuationMethods.includes(m.code);
            return (
              <button
                key={m.code}
                type="button"
                onClick={() => {
                  setMethod(m.code);
                  setModelName(`${ticker} ${m.code.replace("_", "/")} Valuation`);
                  setResult(null);
                  setErrorMsg(null);
                }}
                className={`rounded border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                  method === m.code
                    ? "border-[#0B1221] bg-[#0B1221] text-white"
                    : "border-[#CBD5E1] bg-white text-[#0B1221] hover:bg-[#F6F8FC]"
                }`}
              >
                {m.label}
                {isRec && (
                  <span
                    className={`ml-1.5 rounded px-1 py-0.2 text-[9px] uppercase ${
                      method === m.code ? "bg-white/20 text-white" : "bg-[#059669]/10 text-[#059669]"
                    }`}
                  >
                    Rec
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {typicalFinancialMetrics && (
          <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-3 py-2 text-[11px] text-[#1E293B]">
            <strong>Sub-Industry Typical Valuation Multiples:</strong> {typicalFinancialMetrics}
          </div>
        )}
      </section>

      {/* Analyst Input Grid */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-[11px] font-medium text-[#64748B]">
            Model Label
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#64748B]">
            Shares Outstanding (Mn) *
            <input
              type="number"
              step="any"
              value={sharesOut}
              onChange={(e) => setSharesOut(e.target.value)}
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
            />
          </label>
          <label className="block text-[11px] font-medium text-[#64748B]">
            Reference Price ({reportingCurrency}/sh, optional)
            <input
              type="number"
              step="any"
              placeholder="e.g. 9500"
              value={currentPrice}
              onChange={(e) => setCurrentPrice(e.target.value)}
              className="mt-1 w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
            />
          </label>
          {(method === "DCF" || method === "EV_EBITDA" || method === "SOTP" || method === "NAV") && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-medium text-[#64748B]">
                Net Debt (Mn)
                <input
                  type="number"
                  step="any"
                  value={netDebt}
                  onChange={(e) => setNetDebt(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
                />
              </label>
              <label className="block text-[11px] font-medium text-[#64748B]">
                NCI / Minority (Mn)
                <input
                  type="number"
                  step="any"
                  value={nci}
                  onChange={(e) => setNci(e.target.value)}
                  className="mt-1 w-full rounded border border-[#CBD5E1] px-2 py-1.5 text-[12px] tabular-nums text-[#0B1221]"
                />
              </label>
            </div>
          )}
        </div>

        {/* Method-Specific Inputs */}
        {method === "DCF" && (
          <div className="space-y-3 border-t border-[#E6ECF5] pt-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <InputField label="Base Revenue (Mn)" value={baseRevenue} onChange={setBaseRevenue} />
              <InputField label="D&A % Revenue" value={dcfDaPct} onChange={setDcfDaPct} />
              <InputField label="Capex % Revenue" value={dcfCapexPct} onChange={setDcfCapexPct} />
              <InputField label="Tax Rate (%)" value={dcfTaxRate} onChange={setDcfTaxRate} />
              <InputField label="Base Terminal g (%)" value={dcfTermG} onChange={setDcfTermG} />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <ScenarioCard title="Bear Scenario (25%)" tone="bear">
                <InputField label="Rev Growth (%)" value={dcfBearGrowth} onChange={setDcfBearGrowth} />
                <InputField label="EBITDA Margin (%)" value={dcfBearMargin} onChange={setDcfBearMargin} />
                <InputField label="WACC (%)" value={dcfBearWacc} onChange={setDcfBearWacc} />
              </ScenarioCard>
              <ScenarioCard title="Base Scenario (50%)" tone="base">
                <InputField label="Rev Growth (%)" value={dcfBaseGrowth} onChange={setDcfBaseGrowth} />
                <InputField label="EBITDA Margin (%)" value={dcfBaseMargin} onChange={setDcfBaseMargin} />
                <InputField label="WACC (%)" value={dcfBaseWacc} onChange={setDcfBaseWacc} />
              </ScenarioCard>
              <ScenarioCard title="Bull Scenario (25%)" tone="bull">
                <InputField label="Rev Growth (%)" value={dcfBullGrowth} onChange={setDcfBullGrowth} />
                <InputField label="EBITDA Margin (%)" value={dcfBullMargin} onChange={setDcfBullMargin} />
                <InputField label="WACC (%)" value={dcfBullWacc} onChange={setDcfBullWacc} />
              </ScenarioCard>
            </div>
          </div>
        )}

        {method === "EXCESS_RETURN" && (
          <div className="space-y-3 border-t border-[#E6ECF5] pt-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <InputField label={`Book Value / Share (${reportingCurrency})`} value={bvps} onChange={setBvps} />
              <InputField label="Base Terminal g (%)" value={erTermG} onChange={setErTermG} />
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <ScenarioCard title="Bear Scenario (25%)" tone="bear">
                <InputField label="Sustainable ROE (%)" value={erBearRoe} onChange={setErBearRoe} />
                <InputField label="Cost of Equity (%)" value={erBearCoe} onChange={setErBearCoe} />
              </ScenarioCard>
              <ScenarioCard title="Base Scenario (50%)" tone="base">
                <InputField label="Sustainable ROE (%)" value={erBaseRoe} onChange={setErBaseRoe} />
                <InputField label="Cost of Equity (%)" value={erBaseCoe} onChange={setErBaseCoe} />
              </ScenarioCard>
              <ScenarioCard title="Bull Scenario (25%)" tone="bull">
                <InputField label="Sustainable ROE (%)" value={erBullRoe} onChange={setErBullRoe} />
                <InputField label="Cost of Equity (%)" value={erBullCoe} onChange={setErBullCoe} />
              </ScenarioCard>
            </div>
          </div>
        )}

        {(method === "EV_EBITDA" || method === "PE" || method === "PB" || method === "EV_EBIT" || method === "PS") && (
          <div className="space-y-3 border-t border-[#E6ECF5] pt-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <InputField
                label={`Subject ${method === "EV_EBITDA" ? "EBITDA" : method === "PE" ? "Net Income" : "Book Equity"} (Mn)`}
                value={compsMetricVal}
                onChange={setCompsMetricVal}
              />
              <InputField label="Bear Multiple (25th pct, x)" value={compsBearMult} onChange={setCompsBearMult} />
              <InputField label="Base Multiple (Median, x)" value={compsBaseMult} onChange={setCompsBaseMult} />
              <InputField label="Bull Multiple (75th pct, x)" value={compsBullMult} onChange={setCompsBullMult} />
            </div>
          </div>
        )}

        {(method === "SOTP" || method === "NAV") && (
          <div className="space-y-3 border-t border-[#E6ECF5] pt-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase text-[#1E293B]">Segment / Asset Leg 1</div>
                <InputField label="Name" value={seg1Name} onChange={setSeg1Name} type="text" />
                <div className="grid grid-cols-3 gap-2">
                  <InputField label="Base Value (Mn)" value={seg1Val} onChange={setSeg1Val} />
                  <InputField label="Multiple (x)" value={seg1Mult} onChange={setSeg1Mult} />
                  <InputField label="Ownership (%)" value={seg1Own} onChange={setSeg1Own} />
                </div>
              </div>
              <div className="rounded border border-[#E6ECF5] bg-[#F8FAFD] p-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase text-[#1E293B]">Segment / Asset Leg 2</div>
                <InputField label="Name" value={seg2Name} onChange={setSeg2Name} type="text" />
                <div className="grid grid-cols-3 gap-2">
                  <InputField label="Base Value (Mn)" value={seg2Val} onChange={setSeg2Val} />
                  <InputField label="Multiple (x)" value={seg2Mult} onChange={setSeg2Mult} />
                  <InputField label="Ownership (%)" value={seg2Own} onChange={setSeg2Own} />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputField label="Bear HoldCo/RNAV Discount (%)" value={sotpBearDisc} onChange={setSotpBearDisc} />
              <InputField label="Base HoldCo/RNAV Discount (%)" value={sotpBaseDisc} onChange={setSotpBaseDisc} />
              <InputField label="Bull HoldCo/RNAV Discount (%)" value={sotpBullDisc} onChange={setSotpBullDisc} />
            </div>
          </div>
        )}

        {method === "DDM" && (
          <div className="space-y-3 border-t border-[#E6ECF5] pt-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <InputField label={`Current DPS0 (${reportingCurrency})`} value={dps0} onChange={setDps0} />
              <InputField label="Stage 1 Years (0=Gordon)" value={ddmStage1Years} onChange={setDdmStage1Years} />
              <InputField label="Stage 1 Growth (%)" value={ddmStage1G} onChange={setDdmStage1G} />
              <InputField label="Terminal Div Growth (%)" value={ddmBaseG} onChange={setDdmBaseG} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <InputField label="Bear Cost of Equity (%)" value={ddmBearCoe} onChange={setDdmBearCoe} />
              <InputField label="Base Cost of Equity (%)" value={ddmBaseCoe} onChange={setDdmBaseCoe} />
              <InputField label="Bull Cost of Equity (%)" value={ddmBullCoe} onChange={setDdmBullCoe} />
            </div>
          </div>
        )}

        {/* Inline Input Range Validation Warnings */}
        {clientValidationErrors.length > 0 && (
          <div className="rounded border border-[#E11D48]/40 bg-[#FFF5F5] px-3 py-2 text-[11px] text-[#A83838] space-y-0.5">
            <div className="font-semibold">Validasi Rentang Parameter Valuasi:</div>
            {clientValidationErrors.map((err, idx) => (
              <div key={idx}>• {err}</div>
            ))}
          </div>
        )}

        {/* Sync Options to Thesis & Watchlists */}
        <div className="flex flex-wrap items-center gap-4 border-t border-[#E6ECF5] pt-3 text-[11px] text-[#1E293B]">
          <span className="inline-flex items-center gap-1 font-semibold text-[#0B1221]">
            <Link2 className="h-3.5 w-3.5 text-[#2563EB]" />
            Sinkronisasi saat Simpan:
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={syncToThesis}
              onChange={(e) => setSyncToThesis(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#CBD5E1]"
            />
            <span>Perbarui Target Price &amp; Ringkasan di Investment Thesis</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={syncToWatchlists}
              onChange={(e) => setSyncToWatchlists(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#CBD5E1]"
            />
            <span>Sinkronkan Target Price di Watchlist ({ticker})</span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={loading || clientValidationErrors.length > 0}
            onClick={() => handleCalculate(false)}
            className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
          >
            <Calculator className="h-3.5 w-3.5" />
            {loading ? "Menghitung..." : "Hitung Bear / Base / Bull & Sensitivitas"}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleCalculate(true)}
            className="inline-flex items-center gap-1.5 rounded border border-[#2563EB]/40 bg-[#EBF2FA] px-3.5 py-2 text-[12px] font-medium text-[#0B1221] hover:bg-[#DCEAF8] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Muat &amp; Hitung Contoh Ilustratif</span>
          </button>
          <button
            type="button"
            disabled={saving || clientValidationErrors.length > 0}
            onClick={handleSaveModel}
            className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-3.5 py-2 text-[12px] font-medium text-[#0B1221] hover:bg-[#F6F8FC] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Menyimpan..." : "Simpan ke Workspace"}
          </button>
          <span className="text-[11px] text-[#64748B]">
            Engine: <code className="font-mono">v1.0.0</code> · {companyName}
          </span>
        </div>

        {isIllustrativeRun && result && (
          <div className="rounded border border-[#2563EB]/30 bg-[#F0F6FC] px-3 py-2 text-[11px] text-[#1E293B]">
            <strong>Mode Contoh Ilustratif:</strong> Output di bawah dihitung dari asumsi analis contoh untuk mendemonstrasikan model {method.replace("_", "/")} &amp; Matriks Sensitivitas 2D — bukan angka laporan keuangan aktual {ticker}. Silakan ubah kolom input di atas sesuai proyeksi Anda.
          </div>
        )}

        {errorMsg && (
          <div className="rounded border border-[#C53030]/40 bg-[#C53030]/5 px-3 py-2 text-[12px] text-[#C53030]">
            {errorMsg}
          </div>
        )}

        {saveFeedback && (
          <div
            className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-[12px] ${
              saveFeedback.type === "ok"
                ? "border-[#059669]/40 bg-[#059669]/10 text-[#1B6B56]"
                : saveFeedback.type === "auth"
                  ? "border-[#2563EB]/40 bg-[#2563EB]/10 text-[#0B1221]"
                  : "border-[#C53030]/40 bg-[#C53030]/5 text-[#C53030]"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {saveFeedback.type === "ok" ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
              {saveFeedback.msg}
            </span>
            {saveFeedback.type === "auth" && (
              <Link
                href="/auth/sign-in"
                className="rounded bg-[#0B1221] px-2.5 py-1 text-[11px] font-medium text-white"
              >
                Sign In
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Valuation Output & 2D Sensitivity Matrix */}
      {result && (
        <div className="space-y-4">
          {result.warnings.length > 0 && (
            <div className="space-y-1.5">
              {result.warnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-md border border-[#B7791F]/40 bg-[#B7791F]/10 px-4 py-2.5 text-[12px] text-[#744210]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B7791F]" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Scenario Fair Value Summary Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                { label: "Bear Case Fair Value", sc: result.scenarios.bear, accent: "border-[#C53030]/30" },
                { label: "Base Case Fair Value", sc: result.scenarios.base, accent: "border-[#0B1221] ring-1 ring-[#0B1221]/10" },
                { label: "Bull Case Fair Value", sc: result.scenarios.bull, accent: "border-[#059669]/40" },
              ] as const
            ).map((card) => (
              <div key={card.label} className={`rounded-md border bg-white p-4 ${card.accent}`}>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  {card.label}
                </div>
                <div className="mt-1 text-[22px] font-semibold tabular-nums text-[#0B1221]">
                  {reportingCurrency} {formatNumber(card.sc?.fairValuePerShare, 0)}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-[#64748B]">
                    {card.sc?.justifiedPb !== undefined
                      ? `Justified P/B: ${card.sc.justifiedPb.toFixed(2)}x`
                      : `EqV: ${formatNumber(card.sc?.equityValue, 0)} Mn`}
                  </span>
                  {card.sc?.upsideDownsidePct !== null && card.sc?.upsideDownsidePct !== undefined && (
                    <span
                      className={`font-semibold ${
                        card.sc.upsideDownsidePct >= 0 ? "text-[#059669]" : "text-[#C53030]"
                      }`}
                    >
                      {formatPct(card.sc.upsideDownsidePct)}
                    </span>
                  )}
                </div>
              </div>
            ))}

            <div className="rounded-md border border-[#2563EB]/40 bg-[#F6F8FC] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#1E293B]">
                Probability-Weighted FV
              </div>
              <div className="mt-1 text-[22px] font-semibold tabular-nums text-[#0B1221]">
                {reportingCurrency} {formatNumber(result.probabilityWeightedFairValue, 0)}
              </div>
              <div className="mt-1 text-[11px] text-[#64748B]">
                25% Bear · 50% Base · 25% Bull
              </div>
            </div>
          </div>

          {/* Explicit DCF Projection Table */}
          {result.scenarios.base?.projections && result.scenarios.base.projections.length > 0 && (
            <section className="overflow-x-auto rounded-xl border border-[#E6ECF5] bg-white">
              <div className="flex items-center justify-between border-b border-[#E6ECF5] px-4 py-2.5 text-[12px]">
                <span className="font-semibold text-[#0B1221]">Base Case Explicit FCFF Projections (Mn)</span>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  PV(Explicit): {formatNumber(result.scenarios.base.pvExplicitFcff, 0)} · PV(Terminal):{" "}
                  {formatNumber(result.scenarios.base.pvTerminalValue, 0)} (
                  {result.scenarios.base.terminalShareOfEv !== null &&
                  result.scenarios.base.terminalShareOfEv !== undefined
                    ? `${(result.scenarios.base.terminalShareOfEv * 100).toFixed(1)}% of EV`
                    : "—"}
                  )
                </span>
              </div>
              <table className="w-full border-collapse text-right text-[12px] tabular-nums">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase text-[#64748B]">
                    <th className="px-3 py-2 text-left">Year</th>
                    <th className="px-3 py-2">Revenue</th>
                    <th className="px-3 py-2">EBITDA</th>
                    <th className="px-3 py-2">NOPAT</th>
                    <th className="px-3 py-2">FCFF</th>
                    <th className="px-3 py-2">Disc. Factor</th>
                    <th className="px-3 py-2">PV of FCFF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF5]">
                  {result.scenarios.base.projections.map((p) => (
                    <tr key={p.year} className="hover:bg-[#F6F8FC]">
                      <td className="px-3 py-2 text-left font-medium text-[#0B1221]">Year {p.year}</td>
                      <td className="px-3 py-2">{formatNumber(p.revenue, 0)}</td>
                      <td className="px-3 py-2">{formatNumber(p.ebitda, 0)}</td>
                      <td className="px-3 py-2">{formatNumber(p.nopat, 0)}</td>
                      <td className="px-3 py-2 font-medium text-[#0B1221]">{formatNumber(p.fcff, 0)}</td>
                      <td className="px-3 py-2 text-[#64748B]">{p.discountFactor.toFixed(4)}</td>
                      <td className="px-3 py-2 font-semibold text-[#1E293B]">{formatNumber(p.pvFcff, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* Assumptions & Calculation Timestamp Audit Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] px-4 py-2.5 text-[11px] text-[#475569]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1 font-semibold text-[#0B1221]">
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                Tanggal Kalkulasi:{" "}
                <strong className="font-mono">
                  {computedAtIso ? computedAtIso.replace("T", " ").slice(0, 19) + " UTC" : "Live Preview"}
                </strong>
              </span>
              <span>
                Metode: <strong className="font-mono text-[#0B1221]">{result.methodCode}</strong>
              </span>
              <span>
                Formula: <strong className="font-mono text-[#0B1221]">{result.formulaVersion}</strong>
              </span>
              {method === "DCF" && (
                <span>
                  Base WACC <strong className="font-mono">{dcfBaseWacc}%</strong> · Terminal g{" "}
                  <strong className="font-mono">{dcfTermG}%</strong> · Tax{" "}
                  <strong className="font-mono">{dcfTaxRate}%</strong>
                </span>
              )}
              {method === "EXCESS_RETURN" && (
                <span>
                  BVPS <strong className="font-mono">{bvps}</strong> · Base ROE{" "}
                  <strong className="font-mono">{erBaseRoe}%</strong> · CoE{" "}
                  <strong className="font-mono">{erBaseCoe}%</strong> · g{" "}
                  <strong className="font-mono">{erTermG}%</strong>
                </span>
              )}
            </div>
            <span className="font-mono text-[10px] text-[#64748B]">
              Shares: {sharesOut} Mn · Currency: {reportingCurrency}
            </span>
          </div>

          {/* 2D Sensitivity Matrix */}
          <section className="overflow-x-auto rounded-xl border border-[#E6ECF5] bg-white">
            <div className="border-b border-[#E6ECF5] px-4 py-2.5 text-[12px] font-semibold text-[#0B1221]">
              2D Sensitivity Matrix — Fair Value / Share ({reportingCurrency}):{" "}
              <span className="text-[#2563EB]">
                {result.sensitivityMatrix.rowLabel} × {result.sensitivityMatrix.colLabel}
              </span>
            </div>
            <table className="w-full border-collapse text-right text-[12px] tabular-nums">
              <thead>
                <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold text-[#64748B]">
                  <th className="px-3 py-2 text-left">
                    {result.sensitivityMatrix.rowLabel} \ {result.sensitivityMatrix.colLabel}
                  </th>
                  {result.sensitivityMatrix.colValues.map((cv, ci) => (
                    <th key={ci} className="px-3 py-2">
                      {formatAxisLabel(cv, result.sensitivityMatrix.colLabel)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF5]">
                {result.sensitivityMatrix.rowValues.map((rv, ri) => (
                  <tr key={ri}>
                    <td className="bg-[#F8FAFD] px-3 py-2 text-left font-semibold text-[#0B1221]">
                      {formatAxisLabel(rv, result.sensitivityMatrix.rowLabel)}
                    </td>
                    {result.sensitivityMatrix.cells[ri].map((val, ci) => {
                      const isCenter = ri === 2 && ci === 2;
                      const upside =
                        val !== null && parsedCurrentPrice && parsedCurrentPrice > 0
                          ? val / parsedCurrentPrice - 1
                          : null;
                      const cellBg = isCenter
                        ? "bg-[#0B1221] text-white font-semibold"
                        : upside !== null
                          ? upside >= 0.1
                            ? "bg-[#059669]/10 text-[#1B6B56]"
                            : upside <= -0.1
                              ? "bg-[#C53030]/10 text-[#9B2C2C]"
                              : "bg-white text-[#0B1221]"
                          : "bg-white text-[#0B1221]";
                      return (
                        <td key={ci} className={`px-3 py-2 ${cellBg}`}>
                          {val !== null ? formatNumber(val, 0) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* Saved Valuation Models History */}
      {savedModels.length > 0 && (
        <section className="overflow-x-auto rounded-xl border border-[#E6ECF5] bg-white">
          <div className="flex items-center justify-between border-b border-[#E6ECF5] px-4 py-2.5 text-[12px]">
            <span className="font-semibold text-[#0B1221]">
              Model Valuasi Tersimpan ({savedModels.length})
            </span>
            <Link href="/workspace/watchlists" className="text-[11px] font-medium text-[#2563EB] hover:underline">
              Lihat Watchlists &amp; Tesis →
            </Link>
          </div>
          <table className="w-full border-collapse text-left text-[12px] tabular-nums">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-semibold uppercase text-[#64748B]">
                <th className="px-3 py-2">Model</th>
                <th className="px-3 py-2">Metode</th>
                <th className="px-3 py-2 text-right">Bear FV</th>
                <th className="px-3 py-2 text-right">Base FV</th>
                <th className="px-3 py-2 text-right">Bull FV</th>
                <th className="px-3 py-2 text-right">Tanggal Hitung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {savedModels.map((m) => (
                <tr key={m.id} className="hover:bg-[#F8FAFD]">
                  <td className="px-3 py-2 font-medium text-[#0B1221]">{m.modelName}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-[#2563EB]">
                    {m.methodCode.replace("_", "/")}
                  </td>
                  <td className="px-3 py-2 text-right text-[#64748B]">
                    {m.output?.bearFairValuePerShare ? `${m.currencyCode} ${formatNumber(m.output.bearFairValuePerShare, 0)}` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-[#059669]">
                    {m.output?.baseFairValuePerShare ? `${m.currencyCode} ${formatNumber(m.output.baseFairValuePerShare, 0)}` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right text-[#64748B]">
                    {m.output?.bullFairValuePerShare ? `${m.currencyCode} ${formatNumber(m.output.bullFairValuePerShare, 0)}` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-[11px] text-[#64748B]">
                    {m.output?.computedAt ? m.output.computedAt.slice(0, 10) : m.updatedAt.slice(0, 10)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "number",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: "number" | "text";
}) {
  return (
    <label className="block text-[11px] font-medium text-[#64748B]">
      {label}
      <input
        type={type}
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[12px] tabular-nums text-[#0B1221]"
      />
    </label>
  );
}

function ScenarioCard({
  title,
  tone,
  children,
}: {
  title: string;
  tone: "bear" | "base" | "bull";
  children: React.ReactNode;
}) {
  const border =
    tone === "bear"
      ? "border-[#C53030]/25 bg-[#FFF5F5]/40"
      : tone === "bull"
        ? "border-[#059669]/25 bg-[#F0FDF9]/40"
        : "border-[#1E293B]/30 bg-[#F8FAFD]";
  return (
    <div className={`rounded border p-3 space-y-2 ${border}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-[#0B1221]">{title}</div>
      {children}
    </div>
  );
}
