import type { ValuationAutofillInputs } from "@/lib/financial-workstation-types";
import type { ValuationMethodCode } from "@/lib/valuation-engine";

export type ValuationPresetId = "bank_pb_roe" | "non_bank_dcf" | "non_bank_ev_ebitda";

export interface ValuationPresetDefinition {
  id: ValuationPresetId;
  label: string;
  targetArchetype: "bank" | "non_bank";
  methodCode: ValuationMethodCode;
  summary: string;
  requiredInputs: Array<"bvps" | "revenue" | "ebitda" | "sharesOutstanding" | "netDebt">;
}

export const VALUATION_PRESETS: ValuationPresetDefinition[] = [
  {
    id: "bank_pb_roe",
    label: "Bank Preset · PB-ROE (Excess Return)",
    targetArchetype: "bank",
    methodCode: "EXCESS_RETURN",
    summary:
      "Model Justified P/B = (ROE − g) / (CoE − g) khusus perbankan & jasa keuangan, tidak menggunakan EV/EBITDA.",
    requiredInputs: ["bvps", "sharesOutstanding"],
  },
  {
    id: "non_bank_dcf",
    label: "Non-Bank Preset · DCF (FCFF + WACC × g)",
    targetArchetype: "non_bank",
    methodCode: "DCF",
    summary:
      "Proyeksi FCFF 5 tahun dengan Gordon Growth Terminal Value & Matriks Sensitivitas WACC × Terminal Growth.",
    requiredInputs: ["revenue", "netDebt", "sharesOutstanding"],
  },
  {
    id: "non_bank_ev_ebitda",
    label: "Non-Bank Preset · EV/EBITDA Comps",
    targetArchetype: "non_bank",
    methodCode: "EV_EBITDA",
    summary:
      "Valuasi relatif berbasis kelipatan EV/EBITDA (Bear / Base / Bull) dikurangi Net Debt & NCI.",
    requiredInputs: ["ebitda", "netDebt", "sharesOutstanding"],
  },
];

export interface ValuationRangeValidationInput {
  methodCode: ValuationMethodCode;
  sharesOutstanding: number;
  currentPrice?: number | null;
  // DCF
  baseRevenue?: number;
  baseWaccPct?: number;
  bearWaccPct?: number;
  bullWaccPct?: number;
  terminalGrowthPct?: number;
  taxRatePct?: number;
  capexPct?: number;
  daPct?: number;
  // PB-ROE / Excess Return
  bvps?: number;
  baseRoePct?: number;
  baseCoePct?: number;
  erTermGrowthPct?: number;
  // Comps
  compsMetricVal?: number;
  compsBaseMult?: number;
  // DDM
  dps0?: number;
  ddmCoePct?: number;
  ddmTermGrowthPct?: number;
}

export function validateValuationInputRanges(input: ValuationRangeValidationInput): string[] {
  const errors: string[] = [];

  if (!Number.isFinite(input.sharesOutstanding) || input.sharesOutstanding <= 0) {
    errors.push("Shares Outstanding harus lebih besar dari 0.");
  }
  if (
    input.currentPrice !== null &&
    input.currentPrice !== undefined &&
    (!Number.isFinite(input.currentPrice) || input.currentPrice <= 0)
  ) {
    errors.push("Harga referensi (Current Price) harus lebih besar dari 0 jika diisi.");
  }

  if (input.methodCode === "DCF") {
    if (!Number.isFinite(input.baseRevenue ?? NaN) || (input.baseRevenue ?? 0) <= 0) {
      errors.push("Base Revenue harus > 0 untuk model DCF.");
    }
    const wacc = input.baseWaccPct ?? NaN;
    const g = input.terminalGrowthPct ?? NaN;
    if (!Number.isFinite(wacc) || wacc <= 0 || wacc >= 50) {
      errors.push("Base WACC harus berada dalam rentang 0,1% – 49,9%.");
    }
    if (!Number.isFinite(g) || g < -5 || g > 15) {
      errors.push("Terminal Growth (g) harus berada dalam rentang -5% hingga 15%.");
    }
    if (Number.isFinite(wacc) && Number.isFinite(g) && wacc <= g + 0.5) {
      errors.push("Base WACC wajib lebih besar minimal 0,5% (50 bps) dari Terminal Growth (g).");
    }
    if (
      input.bullWaccPct !== undefined &&
      Number.isFinite(input.bullWaccPct) &&
      Number.isFinite(g) &&
      input.bullWaccPct <= g + 1.0
    ) {
      errors.push(
        "Bull WACC terlalu dekat dengan Bull Terminal Growth (g + 0,5%); naikkan Bull WACC atau turunkan Terminal Growth."
      );
    }
    const tax = input.taxRatePct ?? 0;
    if (!Number.isFinite(tax) || tax < 0 || tax > 60) {
      errors.push("Tax Rate harus berada dalam rentang 0% – 60%.");
    }
    const capex = input.capexPct ?? 0;
    if (!Number.isFinite(capex) || capex < 0 || capex > 100) {
      errors.push("Capex % Revenue harus berada dalam rentang 0% – 100%.");
    }
    const da = input.daPct ?? 0;
    if (!Number.isFinite(da) || da < 0 || da > 60) {
      errors.push("D&A % Revenue harus berada dalam rentang 0% – 60%.");
    }
  } else if (input.methodCode === "EXCESS_RETURN") {
    if (!Number.isFinite(input.bvps ?? NaN) || (input.bvps ?? 0) <= 0) {
      errors.push("Book Value per Share (BVPS) harus > 0 untuk model PB-ROE / Excess Return.");
    }
    const coe = input.baseCoePct ?? NaN;
    const g = input.erTermGrowthPct ?? NaN;
    if (!Number.isFinite(coe) || coe <= 0 || coe >= 50) {
      errors.push("Cost of Equity harus berada dalam rentang 0,1% – 49,9%.");
    }
    if (!Number.isFinite(g) || g < -5 || g > 15) {
      errors.push("Terminal Growth (g) harus berada dalam rentang -5% hingga 15%.");
    }
    if (Number.isFinite(coe) && Number.isFinite(g) && coe <= g + 0.5) {
      errors.push("Cost of Equity wajib lebih besar minimal 0,5% dari Terminal Growth (g).");
    }
  } else if (
    input.methodCode === "EV_EBITDA" ||
    input.methodCode === "EV_EBIT" ||
    input.methodCode === "PE" ||
    input.methodCode === "PB" ||
    input.methodCode === "PS"
  ) {
    if (!Number.isFinite(input.compsMetricVal ?? NaN) || (input.compsMetricVal ?? 0) <= 0) {
      errors.push("Nilai metrik dasar (EBITDA / Net Income / Book Equity) harus > 0.");
    }
    if (
      !Number.isFinite(input.compsBaseMult ?? NaN) ||
      (input.compsBaseMult ?? 0) <= 0 ||
      (input.compsBaseMult ?? 0) > 200
    ) {
      errors.push("Base Multiple harus berada dalam rentang 0,1x – 200x.");
    }
  } else if (input.methodCode === "DDM") {
    if (!Number.isFinite(input.dps0 ?? NaN) || (input.dps0 ?? 0) <= 0) {
      errors.push("Current Dividend per Share (DPS0) harus > 0.");
    }
    const coe = input.ddmCoePct ?? NaN;
    const g = input.ddmTermGrowthPct ?? NaN;
    if (Number.isFinite(coe) && Number.isFinite(g) && coe <= g + 0.5) {
      errors.push("Cost of Equity DDM wajib lebih besar minimal 0,5% dari Terminal Div Growth.");
    }
  }

  return errors;
}

export function assessValuationInputReadiness(
  presetId: ValuationPresetId,
  inputs?: ValuationAutofillInputs
): {
  ready: boolean;
  missingFields: string[];
  availableFields: string[];
  periodLabel: string | null;
} {
  const preset = VALUATION_PRESETS.find((p) => p.id === presetId);
  if (!preset || !inputs || !inputs.asOfPeriodLabel) {
    return {
      ready: false,
      missingFields: ["Laporan Keuangan Resmi (IS / BS / CF)", "Shares Outstanding / EOD Market Data"],
      availableFields: [],
      periodLabel: null,
    };
  }

  const fieldLabels: Record<string, { label: string; present: boolean }> = {
    bvps: {
      label: "Book Value per Share (BVPS)",
      present: inputs.bvps !== null && Number.isFinite(inputs.bvps) && inputs.bvps > 0,
    },
    revenue: {
      label: "Revenue (TTM/Annual)",
      present: inputs.revenue !== null && Number.isFinite(inputs.revenue) && inputs.revenue > 0,
    },
    ebitda: {
      label: "EBITDA (TTM/Annual)",
      present: inputs.ebitda !== null && Number.isFinite(inputs.ebitda) && inputs.ebitda > 0,
    },
    netDebt: {
      label: "Net Debt (Neraca)",
      present: inputs.netDebt !== null && Number.isFinite(inputs.netDebt),
    },
    sharesOutstanding: {
      label: "Shares Outstanding",
      present:
        inputs.sharesOutstanding !== null &&
        Number.isFinite(inputs.sharesOutstanding) &&
        inputs.sharesOutstanding > 0,
    },
  };

  const missingFields: string[] = [];
  const availableFields: string[] = [];
  for (const key of preset.requiredInputs) {
    const info = fieldLabels[key];
    if (info?.present) availableFields.push(info.label);
    else if (info) missingFields.push(info.label);
  }

  return {
    ready: missingFields.length === 0,
    missingFields,
    availableFields,
    periodLabel: inputs.asOfPeriodLabel,
  };
}
