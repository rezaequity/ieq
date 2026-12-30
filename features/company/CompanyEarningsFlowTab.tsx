"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Sliders,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  buildProfitBridgeWaterfall,
  buildSensitivityMatrix,
  buildTenYearEarningsProjection,
  formatCompactCurrency,
  getPresetAssumptions,
  resolveEarningsBlueprint,
  type EarningsSimulationAssumptions,
  type EarningsYearRecord,
  type RawAnnualFinancialInput,
  type SavedEarningsScenario,
} from "@/lib/earnings-flow";
import { EarningsFlowDiagram } from "@/features/company/EarningsFlowDiagram";
import type { CompanyFinancialWorkstationPayload } from "@/lib/financial-workstation-types";
import type { CompanyResearchWorkspacePayload } from "@/features/company/SectorBusinessAssetsPanel";

interface CompanyEarningsFlowTabProps {
  company: {
    id: string;
    primaryTicker: string;
    officialName: string;
    reportingCurrency: string;
  };
  snapshot: {
    sectorCode: string | null;
    sectorName: string | null;
    subIndustryCode: string | null;
    subIndustryName: string | null;
    accountingArchetype: string;
  } | null;
  financialWorkstation: CompanyFinancialWorkstationPayload;
  researchData: CompanyResearchWorkspacePayload;
}

const STORAGE_KEY_PREFIX = "ieq_earnings_scenarios_v1_";

function extractAnnualInputsFromWorkstation(
  ws: CompanyFinancialWorkstationPayload,
  defaultCurrency: string,
  isFinancialModel: boolean
): { annuals: RawAnnualFinancialInput[]; interimLabels: string[] } {
  const annualPeriods = ws.periods.filter((p) => p.reportingFrequency === "annual");
  const interimLabels = ws.periods
    .filter((p) => p.reportingFrequency !== "annual")
    .map((p) => p.label);

  const rowMap = new Map<string, Record<string, number | null>>();
  for (const st of [ws.statements.IS, ws.statements.BS, ws.statements.CF]) {
    for (const row of st) {
      if (row.code) {
        rowMap.set(row.code.toUpperCase(), row.valuesByPeriod);
      }
    }
  }

  const getVal = (periodId: string, codes: string[]): number | null => {
    for (const c of codes) {
      const rec = rowMap.get(c);
      if (rec && typeof rec[periodId] === "number" && Number.isFinite(rec[periodId])) {
        return rec[periodId] as number;
      }
    }
    return null;
  };

  const annuals: RawAnnualFinancialInput[] = annualPeriods
    .map((p) => {
      const rawRev = getVal(p.id, [
        "REV_TOTAL",
        "REVENUE",
        "TOTAL_REVENUE",
        "TOTAL_OPERATING_INCOME",
        "NET_INTEREST_INCOME",
      ]);
      const rawOpex = getVal(p.id, ["OPEX_TOTAL", "OPERATING_EXPENSE"]);
      const rawEbit = getVal(p.id, ["EBIT", "OPERATING_INCOME", "OPERATING_PROFIT"]);
      const rawEbt = getVal(p.id, ["EBT", "PROFIT_BEFORE_TAX"]);
      const rawNi = getVal(p.id, ["NET_INCOME", "PROFIT_FOR_THE_YEAR"]);

      // For banking/financial filings where TotalRevenue is omitted, derive Net Operating Income = EBT + OPEX
      const derivedBankRev =
        rawRev === null && isFinancialModel && rawEbt !== null
          ? rawEbt + Math.abs(rawOpex ?? 0)
          : null;
      const revenue = rawRev ?? derivedBankRev;
      const ebit = rawEbit ?? (isFinancialModel ? rawEbt : null);

      return {
        fiscalYear: p.fiscalYear,
        periodLabel: p.label,
        isAudited: Boolean(p.isAudited),
        isRestated: Boolean(p.isRestated),
        currencyCode: p.currencyCode || defaultCurrency || "IDR",
        sourceLabel: derivedBankRev !== null
          ? `Laporan Keuangan ${p.label} (Pendapatan Operasional = EBT + Beban Ops.)`
          : p.isAudited
          ? `Laporan Keuangan Audit ${p.label}`
          : `Laporan Keuangan ${p.label}`,
        revenue,
        cogs: getVal(p.id, ["COGS", "COST_OF_REVENUE"]),
        grossProfit: getVal(p.id, ["GROSS_PROFIT", "NET_OPERATING_INCOME"]) ?? (derivedBankRev !== null ? derivedBankRev : null),
        opex: rawOpex,
        ebit,
        ebitda: getVal(p.id, ["EBITDA"]),
        financeCost: getVal(p.id, ["FINANCE_COST", "INTEREST_EXPENSE"]),
        ebt: rawEbt,
        taxExpense: getVal(p.id, ["TAX_EXPENSE", "INCOME_TAX"]),
        netIncome: rawNi,
        netIncomeParent: getVal(p.id, ["NET_INCOME_PARENT", "NET_INCOME_ATTRIBUTABLE"]),
        capex: getVal(p.id, ["CAPEX", "CAPITAL_EXPENDITURE"]),
      };
    })
    .filter((a) => a.revenue !== null || a.netIncome !== null);

  return { annuals, interimLabels };
}

function fmtPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "N/A";
  return `${v.toFixed(1).replace(".", ",")}%`;
}

export function CompanyEarningsFlowTab({
  company,
  snapshot,
  financialWorkstation,
  researchData,
}: CompanyEarningsFlowTabProps) {
  const blueprint = useMemo(
    () =>
      resolveEarningsBlueprint({
        ticker: company.primaryTicker,
        sectorCode: snapshot?.sectorCode,
        subIndustryCode: snapshot?.subIndustryCode,
        subIndustryName: snapshot?.subIndustryName,
        accountingArchetype: snapshot?.accountingArchetype,
      }),
    [company.primaryTicker, snapshot]
  );

  const [activeWorkstation, setActiveWorkstation] =
    useState<CompanyFinancialWorkstationPayload>(financialWorkstation);
  const [loadingAnnual, setLoadingAnnual] = useState(false);

  // Auto-load Annual financial statements if initial SSR payload only carried Quarterly periods
  useEffect(() => {
    setActiveWorkstation(financialWorkstation);
    const hasAnnual = financialWorkstation.periods.some((p) => p.reportingFrequency === "annual");
    if (hasAnnual) return;

    let cancelled = false;
    setLoadingAnnual(true);
    fetch(
      `/api/v1/companies/${encodeURIComponent(company.primaryTicker)}/financials/workstation?frequency=annual&basis=standalone`
    )
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ data?: CompanyFinancialWorkstationPayload }>)
          : null
      )
      .then((json) => {
        if (!cancelled && json?.data && json.data.periods.length > 0) {
          setActiveWorkstation(json.data);
        }
      })
      .catch(() => {
        // Keep current workstation state gracefully
      })
      .finally(() => {
        if (!cancelled) setLoadingAnnual(false);
      });

    return () => {
      cancelled = true;
    };
  }, [company.primaryTicker, financialWorkstation]);

  const { annuals, interimLabels } = useMemo(
    () =>
      extractAnnualInputsFromWorkstation(
        activeWorkstation,
        company.reportingCurrency,
        blueprint.isFinancialModel
      ),
    [activeWorkstation, company.reportingCurrency, blueprint.isFinancialModel]
  );

  const sharesOutstanding = activeWorkstation.valuationInputs?.sharesOutstanding ?? null;

  // Initial base actual record to seed sensible default tax/capex/parent ratios
  const initialBaseProj = useMemo(
    () =>
      buildTenYearEarningsProjection({
        annualActuals: annuals,
        assumptions: getPresetAssumptions("base", null),
        sharesOutstanding,
        isFinancialModel: blueprint.isFinancialModel,
      }),
    [annuals, sharesOutstanding, blueprint.isFinancialModel]
  );

  const latestActualRecord = useMemo(
    () =>
      initialBaseProj.timeline.find(
        (r) => !r.isForecast && r.fiscalYear === initialBaseProj.baseActualYear
      ) ?? null,
    [initialBaseProj]
  );

  const [scenarioId, setScenarioId] = useState<string>("base");
  const [assumptions, setAssumptions] = useState<EarningsSimulationAssumptions>(() =>
    getPresetAssumptions("base", latestActualRecord)
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    initialBaseProj.baseActualYear ? initialBaseProj.baseActualYear + 1 : 2026
  );
  const [savedScenarios, setSavedScenarios] = useState<SavedEarningsScenario[]>([]);
  const [newScenarioName, setNewScenarioName] = useState("");
  const [showSaveInput, setShowSaveInput] = useState(false);
  const [showSources, setShowSources] = useState(false);

  // Reset state cleanly when company changes & load saved scenarios from localStorage
  useEffect(() => {
    const defBase = getPresetAssumptions("base", latestActualRecord);
    setScenarioId("base");
    setAssumptions(defBase);
    setSelectedYear(
      initialBaseProj.baseActualYear ? initialBaseProj.baseActualYear + 1 : 2026
    );
    setShowSaveInput(false);
    setShowSources(false);

    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${company.id}`);
        if (raw) {
          const parsed = JSON.parse(raw) as SavedEarningsScenario[];
          setSavedScenarios(Array.isArray(parsed) ? parsed : []);
        } else {
          setSavedScenarios([]);
        }
      } catch {
        setSavedScenarios([]);
      }
    }
  }, [company.id, initialBaseProj.baseActualYear, latestActualRecord]);

  const projection = useMemo(
    () =>
      buildTenYearEarningsProjection({
        annualActuals: annuals,
        assumptions,
        sharesOutstanding,
        isFinancialModel: blueprint.isFinancialModel,
      }),
    [annuals, assumptions, sharesOutstanding, blueprint.isFinancialModel]
  );

  // Precompute Base / Bull / Bear for side-by-side comparison
  const scenarioBenchmarks = useMemo(() => {
    const run = (preset: "base" | "bull" | "bear") =>
      buildTenYearEarningsProjection({
        annualActuals: annuals,
        assumptions: getPresetAssumptions(preset, latestActualRecord),
        sharesOutstanding,
        isFinancialModel: blueprint.isFinancialModel,
      });
    return {
      base: run("base"),
      bull: run("bull"),
      bear: run("bear"),
    };
  }, [annuals, latestActualRecord, sharesOutstanding, blueprint.isFinancialModel]);

  const activeRecord: EarningsYearRecord | null = useMemo(() => {
    if (projection.timeline.length === 0) return null;
    return (
      projection.timeline.find((r) => r.fiscalYear === selectedYear) ??
      projection.timeline.find((r) => r.isForecast) ??
      projection.timeline[projection.timeline.length - 1] ??
      null
    );
  }, [projection.timeline, selectedYear]);

  const previousRecord: EarningsYearRecord | null = useMemo(() => {
    if (!activeRecord) return null;
    return (
      projection.timeline.find((r) => r.fiscalYear === activeRecord.fiscalYear - 1) ?? null
    );
  }, [projection.timeline, activeRecord]);

  const baseActualRec = useMemo(
    () =>
      projection.timeline.find(
        (r) => !r.isForecast && r.fiscalYear === projection.baseActualYear
      ) ?? null,
    [projection.timeline, projection.baseActualYear]
  );

  const waterfallSteps = useMemo(() => {
    const targetRec =
      activeRecord?.isForecast
        ? activeRecord
        : projection.timeline.find((r) => r.isForecast) ?? null;
    return buildProfitBridgeWaterfall(baseActualRec, targetRec);
  }, [baseActualRec, activeRecord, projection.timeline]);

  const sensitivity = useMemo(
    () =>
      buildSensitivityMatrix({
        annualActuals: annuals,
        baseAssumptions: assumptions,
        sharesOutstanding,
        isFinancialModel: blueprint.isFinancialModel,
      }),
    [annuals, assumptions, sharesOutstanding, blueprint.isFinancialModel]
  );

  const handleSelectScenario = (id: string) => {
    setScenarioId(id);
    if (id === "historical") {
      if (projection.baseActualYear) setSelectedYear(projection.baseActualYear);
      return;
    }
    if (id === "base" || id === "bull" || id === "bear") {
      setAssumptions(getPresetAssumptions(id, latestActualRecord));
      if (projection.baseActualYear && selectedYear <= projection.baseActualYear) {
        setSelectedYear(projection.baseActualYear + 1);
      }
      return;
    }
    const found = savedScenarios.find((s) => s.id === id);
    if (found) {
      setAssumptions(found.assumptions);
      if (projection.baseActualYear && selectedYear <= projection.baseActualYear) {
        setSelectedYear(projection.baseActualYear + 1);
      }
    }
  };

  const handleSaveScenario = () => {
    const cleanName = newScenarioName.trim();
    if (!cleanName) return;
    const item: SavedEarningsScenario = {
      id: `custom_${Date.now()}`,
      name: cleanName,
      companyId: company.id,
      baseActualYear: projection.baseActualYear,
      createdAt: new Date().toISOString().slice(0, 10),
      assumptions: { ...assumptions },
    };
    const next = [item, ...savedScenarios].slice(0, 10);
    setSavedScenarios(next);
    setScenarioId(item.id);
    setNewScenarioName("");
    setShowSaveInput(false);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${company.id}`, JSON.stringify(next));
    }
  };

  const handleDeleteSaved = (id: string) => {
    const next = savedScenarios.filter((s) => s.id !== id);
    setSavedScenarios(next);
    if (scenarioId === id) {
      setScenarioId("base");
      setAssumptions(getPresetAssumptions("base", latestActualRecord));
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`${STORAGE_KEY_PREFIX}${company.id}`, JSON.stringify(next));
    }
  };

  const handleExportScenarioJson = () => {
    const payload = {
      ticker: company.primaryTicker,
      officialName: company.officialName,
      industryModel: blueprint.industryLabel,
      scenarioId,
      baseActualYear: projection.baseActualYear,
      exportedAt: new Date().toISOString(),
      assumptions,
      timeline: projection.timeline,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${company.primaryTicker}_EarningsFlow_${scenarioId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const updateAssumption = <K extends keyof EarningsSimulationAssumptions>(
    key: K,
    val: EarningsSimulationAssumptions[K]
  ) => {
    setAssumptions((prev) => ({ ...prev, [key]: val }));
    if (scenarioId === "historical") setScenarioId("custom_live");
  };

  const assetsSummary = useMemo(
    () => researchData.assets.filter((a) => a.status === "operating").map((a) => a.assetName),
    [researchData.assets]
  );
  const operationalSummary = useMemo(
    () =>
      researchData.observations
        .slice(0, 3)
        .map((k) => `${k.metricLabel}: ${k.value !== null ? k.value.toLocaleString("id-ID") : "N/A"} ${k.unit}`),
    [researchData.observations]
  );
  const segmentMix = useMemo(
    () =>
      researchData.products
        .filter((p) => typeof p.revenueSharePct === "number" && p.revenueSharePct > 0)
        .map((p) => ({ name: p.productName, sharePct: p.revenueSharePct as number })),
    [researchData.products]
  );

  // Loading state while auto-fetching annual statements on direct ?tab=earnings-flow navigation
  if (loadingAnnual && projection.timeline.length === 0) {
    return (
      <div className="rounded-xl border border-[#E6ECF5] bg-white p-6 text-center text-[12px] text-[#64748B]" data-testid="earnings-flow-tab-panel">
        Memuat laporan keuangan tahunan {company.primaryTicker} untuk Earnings Flow Simulator...
      </div>
    );
  }

  // Honest Empty State when company has no annual financial statements yet
  if (projection.timeline.length === 0 || !activeRecord) {
    return (
      <div className="space-y-3.5" data-testid="earnings-flow-tab-panel">
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-bold text-[#0B1221]">
                Earnings Flow Simulator — {company.primaryTicker} ({blueprint.industryLabel})
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                {blueprint.driverFormulaText}
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Data Laporan Tahunan Belum Tersedia
            </span>
          </div>

          <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-4 text-[12px] text-[#475569] space-y-2">
            <p className="font-semibold text-[#0B1221]">
              Simulator 10 tahun (5Y Aktual + 5Y Forecast) membutuhkan minimal 1 tahun laporan keuangan tahunan aktual untuk {company.primaryTicker}.
            </p>
            <p className="text-[11.5px]">
              Sesuai prinsip integritas data, sistem tidak membuat angka sejarah rekaan. Unggah/sinkronkan Laporan Keuangan Tahunan pada tab <strong>Financials &amp; Ratios</strong> agar diagram Sankey, proyeksi 5 tahun, waterfall laba, dan heatmap sensitivitas aktif otomatis.
            </p>
            <div className="pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Penggerak Earnings Utama ({blueprint.industryLabel}):
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11.5px]">
                {blueprint.keyEmitenDrivers.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const currency = activeRecord.currencyCode;
  const maxBarRev = Math.max(
    ...projection.timeline.flatMap((r) => [Math.abs(r.revenue ?? 0), Math.abs(r.netIncome ?? 0)]),
    1
  );

  return (
    <div className="space-y-3.5" data-testid="earnings-flow-tab-panel">
      {/* Top Control Bar (Section 8) */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[14.5px] font-bold text-[#0B1221]">
                Earnings Flow Simulator — {company.primaryTicker}
              </h2>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700">
                {blueprint.industryLabel}
              </span>
              <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFD] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#475569]">
                Aktual {projection.actualYearsCount}Y + Forecast {projection.forecastYearsCount}Y
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              {blueprint.driverFormulaText}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Period Dropdown */}
            <select
              aria-label="Pilih Periode Earnings Flow"
              data-testid="earnings-flow-period-select"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="rounded-lg border border-[#D8E1EE] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0B1221]"
            >
              {projection.timeline.map((r) => (
                <option key={r.fiscalYear} value={r.fiscalYear}>
                  {r.periodLabel} {r.status === "unavailable" ? "(N/A)" : r.isForecast ? "(Forecast)" : "(Actual)"}
                </option>
              ))}
            </select>

            {/* Scenario Dropdown */}
            <select
              aria-label="Pilih Skenario"
              data-testid="earnings-flow-scenario-select"
              value={scenarioId}
              onChange={(e) => handleSelectScenario(e.target.value)}
              className="rounded-lg border border-[#D8E1EE] bg-white px-2.5 py-1 text-[11.5px] font-semibold text-[#0B1221]"
            >
              <option value="historical">Historical (Aktual)</option>
              <option value="base">Base Case</option>
              <option value="bull">Bull Case</option>
              <option value="bear">Bear Case</option>
              {savedScenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  ★ {s.name} ({s.createdAt})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowSaveInput((v) => !v)}
              className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#D8E1EE] bg-white px-2 py-1 text-[11px] font-semibold text-[#0B1221] hover:bg-[#F8FAFD]"
            >
              <BookmarkPlus className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>Simpan</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setScenarioId("base");
                setAssumptions(getPresetAssumptions("base", latestActualRecord));
              }}
              className="ieq-press inline-flex items-center gap-1 rounded-lg border border-[#D8E1EE] bg-white px-2 py-1 text-[11px] font-semibold text-[#475569] hover:bg-[#F8FAFD]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleExportScenarioJson}
              className="ieq-press inline-flex items-center gap-1 rounded-lg bg-[#0B1221] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E293B]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {showSaveInput && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 p-2">
            <input
              type="text"
              value={newScenarioName}
              onChange={(e) => setNewScenarioName(e.target.value)}
              placeholder="Nama skenario (mis. Cu $11k + Ramp-Up 80%)"
              className="min-w-[220px] flex-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px]"
            />
            <button
              type="button"
              onClick={handleSaveScenario}
              className="rounded-md bg-[#2563EB] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Simpan Skenario
            </button>
          </div>
        )}
      </div>

      {/* 4 Headline KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Revenue ({activeRecord.periodLabel})
          </div>
          <div className="mt-1 font-mono text-[19px] font-extrabold text-[#0B1221] tabular-nums">
            {formatCompactCurrency(activeRecord.revenue, currency)}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B]">
            YoY:{" "}
            <strong
              className={
                activeRecord.revenueGrowthPct !== null && activeRecord.revenueGrowthPct >= 0
                  ? "text-emerald-700"
                  : "text-rose-700"
              }
            >
              {activeRecord.revenueGrowthPct !== null
                ? `${activeRecord.revenueGrowthPct > 0 ? "+" : ""}${activeRecord.revenueGrowthPct}%`
                : "N/A"}
            </strong>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            {blueprint.operatingProfitLabel}
          </div>
          <div className="mt-1 font-mono text-[19px] font-extrabold text-[#0B1221] tabular-nums">
            {formatCompactCurrency(activeRecord.operatingProfit, currency)}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B]">
            Op. Margin: <strong>{fmtPct(activeRecord.operatingMarginPct)}</strong>
            {activeRecord.ebitda !== null && ` · EBITDA ${formatCompactCurrency(activeRecord.ebitda, currency)}`}
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Net Income (Konsolidasi)
          </div>
          <div
            className={`mt-1 font-mono text-[19px] font-extrabold tabular-nums ${
              activeRecord.netIncome !== null && activeRecord.netIncome < 0
                ? "text-rose-700"
                : "text-emerald-700"
            }`}
          >
            {formatCompactCurrency(activeRecord.netIncome, currency)}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B]">
            Pemilik Induk: <strong>{formatCompactCurrency(activeRecord.attributableNetIncome, currency)}</strong>
          </div>
        </div>

        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Net Margin &amp; EPS
          </div>
          <div className="mt-1 font-mono text-[19px] font-extrabold text-[#0B1221] tabular-nums">
            {fmtPct(activeRecord.netMarginPct)}
          </div>
          <div className="mt-0.5 text-[10.5px] text-[#64748B]">
            {activeRecord.eps !== null
              ? `EPS: ${currency} ${activeRecord.eps.toLocaleString("id-ID")}`
              : "EPS: N/A (jumlah saham belum tersedia)"}
          </div>
        </div>
      </div>

      {/* Interactive Sankey Earnings Flow Diagram */}
      <EarningsFlowDiagram
        record={activeRecord}
        previousRecord={previousRecord}
        blueprint={blueprint}
        assetsSummary={assetsSummary}
        operationalSummary={operationalSummary}
        segmentMix={segmentMix}
      />

      {/* 10-Year Actual (5Y) vs Forecast (5Y) Timeline Chart & Table (Section 10) */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-bold text-[#0B1221]">
              Lintasan 10 Tahun: Aktual (≤5 Tahun) vs Forecast (5 Tahun Bergulir)
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Klik tahun mana pun untuk memperbarui diagram Sankey di atas. Tahun historis tanpa laporan ditandai <strong>N/A</strong> (tanpa angka rekaan).
            </p>
          </div>
          {interimLabels.length > 0 && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] text-slate-600">
              Interim terpisah: {interimLabels.slice(0, 3).join(", ")}
            </span>
          )}
        </div>

        {/* Visual 10-Year Bar Strip */}
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {projection.timeline.map((r) => {
            const isSel = r.fiscalYear === activeRecord.fiscalYear;
            const hPct =
              r.revenue !== null && r.revenue > 0
                ? Math.min(100, Math.max(12, Math.round((r.revenue / maxBarRev) * 100)))
                : 0;
            const niPct =
              r.netIncome !== null && r.netIncome > 0
                ? Math.min(100, Math.max(8, Math.round((r.netIncome / maxBarRev) * 100)))
                : 0;
            return (
              <button
                key={r.fiscalYear}
                type="button"
                onClick={() => setSelectedYear(r.fiscalYear)}
                className={`flex flex-col items-center rounded-lg border p-1.5 text-center transition-colors ${
                  isSel
                    ? "border-[#2563EB] bg-[#EFF6FF]/80"
                    : r.isForecast
                    ? "border-dashed border-[#CBD5E1] bg-[#FAFCFF] hover:border-[#94A3B8]"
                    : "border-[#E6ECF5] bg-white hover:bg-[#F8FAFD]"
                }`}
              >
                <div className="flex h-20 w-full items-end justify-center gap-0.5">
                  {r.status === "unavailable" ? (
                    <span className="self-center text-[10px] font-semibold text-[#94A3B8]">N/A</span>
                  ) : (
                    <>
                      <div
                        title={`Revenue: ${formatCompactCurrency(r.revenue, currency)}`}
                        className={`w-2.5 rounded-t ${r.isForecast ? "bg-[#60A5FA]" : "bg-[#2563EB]"}`}
                        style={{ height: `${hPct}%` }}
                      />
                      <div
                        title={`Net Income: ${formatCompactCurrency(r.netIncome, currency)}`}
                        className={`w-2.5 rounded-t ${
                          r.netIncome !== null && r.netIncome < 0
                            ? "bg-[#E11D48]"
                            : r.isForecast
                            ? "bg-[#34D399]"
                            : "bg-[#059669]"
                        }`}
                        style={{ height: `${niPct}%` }}
                      />
                    </>
                  )}
                </div>
                <div className="mt-1 font-mono text-[10.5px] font-bold text-[#0B1221]">
                  {r.fiscalYear}
                  {r.isForecast ? "E" : ""}
                </div>
                <div className="text-[9px] font-semibold uppercase text-[#64748B]">
                  {r.status === "unavailable" ? "N/A" : r.isForecast ? "Fcst" : "Act"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact 10-Year Table */}
        <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
          <table className="w-full min-w-[680px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-bold uppercase text-[#64748B]">
                <th className="px-2.5 py-1.5">Metrik ({currency})</th>
                {projection.timeline.map((r) => (
                  <th
                    key={r.fiscalYear}
                    className={`px-2 py-1.5 text-right font-mono ${
                      r.isForecast ? "bg-[#F5F3FF]/60 text-violet-700" : "text-[#0B1221]"
                    }`}
                  >
                    {r.fiscalYear}
                    {r.isForecast ? "E" : ""}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
              <tr>
                <td className="px-2.5 py-1.5 font-sans font-semibold text-[#0B1221]">Revenue</td>
                {projection.timeline.map((r) => (
                  <td key={r.fiscalYear} className={`px-2 py-1.5 text-right ${r.isForecast ? "bg-[#F5F3FF]/30" : ""}`}>
                    {formatCompactCurrency(r.revenue, currency)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 font-sans text-[#475569]">Operating Profit</td>
                {projection.timeline.map((r) => (
                  <td key={r.fiscalYear} className={`px-2 py-1.5 text-right ${r.isForecast ? "bg-[#F5F3FF]/30" : ""}`}>
                    {formatCompactCurrency(r.operatingProfit, currency)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 font-sans font-semibold text-[#0B1221]">Net Income</td>
                {projection.timeline.map((r) => (
                  <td
                    key={r.fiscalYear}
                    className={`px-2 py-1.5 text-right font-bold ${
                      r.isForecast ? "bg-[#F5F3FF]/30" : ""
                    } ${r.netIncome !== null && r.netIncome < 0 ? "text-rose-700" : "text-emerald-700"}`}
                  >
                    {formatCompactCurrency(r.netIncome, currency)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 font-sans text-[#475569]">Net Margin</td>
                {projection.timeline.map((r) => (
                  <td key={r.fiscalYear} className={`px-2 py-1.5 text-right ${r.isForecast ? "bg-[#F5F3FF]/30" : ""}`}>
                    {fmtPct(r.netMarginPct)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="px-2.5 py-1.5 font-sans text-[#475569]">CAPEX (Non-P&amp;L)</td>
                {projection.timeline.map((r) => (
                  <td key={r.fiscalYear} className={`px-2 py-1.5 text-right text-[#64748B] ${r.isForecast ? "bg-[#F5F3FF]/30" : ""}`}>
                    {formatCompactCurrency(r.capex, currency)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2-Column Split: Simulation Inputs | Projected Earnings & Waterfall (Section 8) */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* LEFT: Editable Simulation Inputs */}
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-3" data-testid="earnings-simulator-inputs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-[13px] font-bold text-[#0B1221]">
                Simulation Inputs ({blueprint.industryLabel})
              </h3>
            </div>
            <span className="rounded bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
              Live Recalculation
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-[11.5px]">
            {[
              { key: "volumeGrowthPct" as const, label: blueprint.volumeDriverLabel, min: -30, max: 40, step: 1, suffix: "%" },
              { key: "priceChangePct" as const, label: blueprint.priceDriverLabel, min: -30, max: 40, step: 1, suffix: "%" },
              { key: "utilizationPct" as const, label: "Utilisasi Fasilitas (% Basis)", min: 60, max: 125, step: 1, suffix: "%" },
              { key: "directCostRatioDeltaPp" as const, label: "Δ Rasio Biaya Langsung (pp)", min: -10, max: 15, step: 0.5, suffix: "pp" },
              { key: "opexGrowthPct" as const, label: "Pertumbuhan OPEX Tetap (%)", min: -15, max: 25, step: 1, suffix: "%" },
              { key: "royaltyDeltaPct" as const, label: "Δ Tarif Royalti / Regulasi (%)", min: -5, max: 10, step: 0.5, suffix: "%" },
              { key: "capexPctOfRevenue" as const, label: "CAPEX (% Revenue, Non-P&L)", min: 0, max: 60, step: 1, suffix: "%" },
              { key: "depreciationLifeYears" as const, label: "Umur Manfaat CAPEX (Tahun)", min: 3, max: 25, step: 1, suffix: "thn" },
              { key: "financeCostChangePct" as const, label: "Perubahan Beban Bunga (%)", min: -30, max: 40, step: 2, suffix: "%" },
              { key: "fxImpactPct" as const, label: "Dampak Kurs / FX (%)", min: -15, max: 15, step: 0.5, suffix: "%" },
              { key: "effectiveTaxRatePct" as const, label: "Tarif Pajak Efektif (%)", min: 0, max: 40, step: 0.5, suffix: "%" },
              { key: "parentAttributionPct" as const, label: "Atribusi Pemilik Induk (%)", min: 50, max: 100, step: 1, suffix: "%" },
            ].map((field) => {
              const val = assumptions[field.key];
              return (
                <label key={field.key} className="block rounded-lg border border-[#F1F5F9] bg-[#F8FAFD] px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium text-[#334155]">{field.label}</span>
                    <span className="font-mono font-bold text-[#1D4ED8] tabular-nums">
                      {val} {field.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    value={val}
                    data-testid={`sim-input-${field.key}`}
                    onChange={(e) => updateAssumption(field.key, Number(e.target.value))}
                    className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#2563EB]"
                  />
                </label>
              );
            })}
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#FAFCFF] px-2.5 py-2 text-[11px] text-[#475569]">
            <strong>Batas Kapasitas &amp; Catatan:</strong> {blueprint.capacityConstraintNote}
          </div>

          {savedScenarios.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B]">
                Skenario Tersimpan ({savedScenarios.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedScenarios.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-white px-2.5 py-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectScenario(s.id)}
                      className="font-semibold text-[#0B1221] hover:text-[#2563EB]"
                    >
                      {s.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${s.name}`}
                      onClick={() => handleDeleteSaved(s.id)}
                      className="text-[#94A3B8] hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Profit Bridge Waterfall & Historical vs Scenario Comparison */}
        <div className="space-y-3.5">
          {/* Waterfall */}
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
            <h3 className="text-[13px] font-bold text-[#0B1221]">
              Profit Bridge Waterfall (Aktual → Proyeksi)
            </h3>
            <div className="space-y-1.5 text-[11.5px]">
              {waterfallSteps.map((st) => {
                const maxAbs = Math.max(...waterfallSteps.map((s) => Math.abs(s.delta)), 1);
                const wPct = Math.max(4, Math.round((Math.abs(st.delta) / maxAbs) * 100));
                const barCls =
                  st.kind === "start" || st.kind === "end"
                    ? "bg-[#2563EB]"
                    : st.kind === "positive"
                    ? "bg-[#059669]"
                    : "bg-[#E11D48]";
                return (
                  <div key={st.id} className="grid grid-cols-[120px_1fr_92px] items-center gap-2">
                    <span className="truncate font-medium text-[#334155]">{st.label}</span>
                    <div className="h-3 w-full overflow-hidden rounded bg-[#F1F5F9]">
                      <div className={`h-full rounded ${barCls}`} style={{ width: `${wPct}%` }} />
                    </div>
                    <span
                      className={`text-right font-mono font-bold tabular-nums ${
                        st.kind === "positive"
                          ? "text-emerald-700"
                          : st.kind === "negative"
                          ? "text-rose-700"
                          : "text-[#0B1221]"
                      }`}
                    >
                      {st.kind !== "start" && st.kind !== "end" && st.delta > 0 ? "+" : ""}
                      {formatCompactCurrency(st.delta, currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Historical vs Base / Bull / Bear Comparison */}
          <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5">
            <h3 className="text-[13px] font-bold text-[#0B1221]">
              Historical vs Scenario Comparison (Tahun Proyeksi 1)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[#E6ECF5]">
              <table className="w-full border-collapse text-left text-[11.5px]">
                <thead>
                  <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[10px] font-bold uppercase text-[#64748B]">
                    <th className="px-2.5 py-1.5">Skenario</th>
                    <th className="px-2.5 py-1.5 text-right">Revenue</th>
                    <th className="px-2.5 py-1.5 text-right">EBIT</th>
                    <th className="px-2.5 py-1.5 text-right">Net Income</th>
                    <th className="px-2.5 py-1.5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] font-mono tabular-nums">
                  {[
                    { label: `Aktual ${baseActualRec?.fiscalYear ?? ""}`, rec: baseActualRec, active: false },
                    { label: "Bear Case (Y+1)", rec: scenarioBenchmarks.bear.timeline.find((r) => r.isForecast) ?? null, active: scenarioId === "bear" },
                    { label: "Base Case (Y+1)", rec: scenarioBenchmarks.base.timeline.find((r) => r.isForecast) ?? null, active: scenarioId === "base" },
                    { label: "Bull Case (Y+1)", rec: scenarioBenchmarks.bull.timeline.find((r) => r.isForecast) ?? null, active: scenarioId === "bull" },
                    { label: "Aktif Saat Ini (Y+1)", rec: projection.timeline.find((r) => r.isForecast) ?? null, active: true },
                  ].map((row) => (
                    <tr key={row.label} className={row.active ? "bg-[#EFF6FF]/75 font-bold" : ""}>
                      <td className="px-2.5 py-1.5 font-sans text-[#0B1221]">{row.label}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatCompactCurrency(row.rec?.revenue, currency)}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatCompactCurrency(row.rec?.operatingProfit, currency)}</td>
                      <td className="px-2.5 py-1.5 text-right text-emerald-700">{formatCompactCurrency(row.rec?.netIncome, currency)}</td>
                      <td className="px-2.5 py-1.5 text-right">{fmtPct(row.rec?.netMarginPct ?? null)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* 5x5 Sensitivity Heatmap (Price vs Volume) */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5 space-y-2.5" data-testid="earnings-sensitivity-heatmap">
        <div>
          <h3 className="text-[13px] font-bold text-[#0B1221]">
            Sensitivity Analysis — Heatmap Harga/Tarif vs Volume (Net Income Proyeksi Tahun 1)
          </h3>
          <p className="text-[11px] text-[#64748B]">
            Menunjukkan dampak perubahan ±5% dan ±10% pada <strong>{blueprint.priceDriverLabel}</strong> (kolom) dan <strong>{blueprint.volumeDriverLabel}</strong> (baris) terhadap Net Income.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-center text-[11px] font-mono tabular-nums">
            <thead>
              <tr>
                <th className="border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-1.5 font-sans text-[10px] font-bold text-[#64748B]">
                  Vol \ Harga
                </th>
                {sensitivity.shifts.map((ps) => (
                  <th key={ps} className="border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-1.5 font-bold text-[#0B1221]">
                    {ps > 0 ? `+${ps}%` : `${ps}%`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sensitivity.rows.map((row, rIdx) => {
                const vShift = sensitivity.shifts[rIdx];
                return (
                  <tr key={vShift}>
                    <td className="border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-1.5 font-bold text-[#0B1221]">
                      {vShift > 0 ? `+${vShift}%` : `${vShift}%`}
                    </td>
                    {row.map((cell) => {
                      const d = cell.deltaVsBasePct ?? 0;
                      const isCenter = cell.volumeShiftPct === 0 && cell.priceShiftPct === 0;
                      const bg = isCenter
                        ? "bg-[#EFF6FF] text-[#1D4ED8] font-extrabold ring-1 ring-inset ring-[#2563EB]"
                        : d >= 15
                        ? "bg-emerald-100/90 text-emerald-900"
                        : d > 0
                        ? "bg-emerald-50 text-emerald-800"
                        : d <= -15
                        ? "bg-rose-100/90 text-rose-900"
                        : "bg-rose-50 text-rose-800";
                      return (
                        <td key={`${cell.volumeShiftPct}_${cell.priceShiftPct}`} className={`border border-[#E6ECF5] px-2 py-1.5 ${bg}`}>
                          <div>{formatCompactCurrency(cell.projectedNetIncome, currency)}</div>
                          <div className="text-[9.5px] opacity-80">
                            {cell.deltaVsBasePct !== null ? `${cell.deltaVsBasePct > 0 ? "+" : ""}${cell.deltaVsBasePct}%` : "N/A"}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Sources, Assumptions & Governance */}
      <div className="rounded-xl border border-[#E6ECF5] bg-white">
        <button
          type="button"
          onClick={() => setShowSources((v) => !v)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left"
        >
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#64748B]" />
            <span className="text-[12.5px] font-bold text-[#0B1221]">
              Sources, Assumptions &amp; Model Governance
            </span>
          </div>
          {showSources ? <ChevronUp className="h-4 w-4 text-[#64748B]" /> : <ChevronDown className="h-4 w-4 text-[#64748B]" />}
        </button>

        {showSources && (
          <div className="space-y-2.5 border-t border-[#E6ECF5] p-3.5 text-[11.5px] text-[#475569]">
            <div>
              <strong className="text-[#0B1221]">Penggerak Khusus Emiten ({company.primaryTicker}):</strong>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {blueprint.keyEmitenDrivers.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
            <div>
              <strong className="text-[#0B1221]">Prinsip Rekonsiliasi &amp; Validasi:</strong> Angka historis ditarik langsung dari laporan keuangan tahunan aktual pada database IEQ Intelligence. CAPEX dipisahkan secara ketat dari beban Laba Rugi; hanya tambahan penyusutan (<code>CAPEX / umur manfaat</code>) yang memengaruhi EBIT tanpa menghitung ganda depresiasi eksisting. Laba bersih konsolidasi dipisahkan dari laba pemilik entitas induk &amp; kepentingan nonpengendali (NCI).
            </div>
            <div>
              <strong className="text-[#0B1221]">Catatan Skenario Aktif:</strong> {assumptions.rationaleNote}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
