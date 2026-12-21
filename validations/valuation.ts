import { z } from "zod";

const probabilityWeightSchema = z.number().min(0).max(1).optional();

const dcfScenarioSchema = z.object({
  wacc: z.number().gt(0).lt(0.5),
  terminalGrowth: z.number().min(-0.05).max(0.15).optional(),
  exitEvEbitda: z.number().gt(0).max(100).optional(),
  revenueGrowthRates: z.array(z.number().min(-0.9).max(3)).min(1).max(15).optional(),
  ebitdaMargin: z.number().min(-1).max(1).optional(),
  daPctRevenue: z.number().min(0).max(0.6).optional(),
  taxRate: z.number().min(0).max(0.6).optional(),
  capexPctRevenue: z.number().min(0).max(1).optional(),
  nwcPctDeltaRev: z.number().min(-1).max(1).optional(),
  fcfGrowthRates: z.array(z.number().min(-0.9).max(3)).min(1).max(15).optional(),
  probabilityWeight: probabilityWeightSchema,
});

const compsScenarioSchema = z.object({
  targetMultiple: z.number().gt(0).max(200),
  metricValue: z.number().gt(0).optional(),
  probabilityWeight: probabilityWeightSchema,
});

const excessReturnScenarioSchema = z.object({
  sustainableRoe: z.number().min(-0.5).max(1),
  costOfEquity: z.number().gt(0).lt(0.5),
  terminalGrowth: z.number().min(-0.05).max(0.15),
  bookValuePerShare: z.number().gt(0).optional(),
  probabilityWeight: probabilityWeightSchema,
});

const sotpSegmentSchema = z.object({
  name: z.string().min(1).max(120),
  valuationBasis: z.string().max(60).optional(),
  metricOrAssetValue: z.number().finite(),
  multipleOrFactor: z.number().finite().gt(0).optional(),
  ownershipPct: z.number().gt(0).max(1).optional(),
});

const sotpScenarioSchema = z.object({
  conglomerateDiscountPct: z.number().min(0).max(0.8),
  segmentValueMultiplier: z.number().gt(0).max(5).optional(),
  probabilityWeight: probabilityWeightSchema,
});

const ddmScenarioSchema = z.object({
  costOfEquity: z.number().gt(0).lt(0.5),
  terminalGrowth: z.number().min(-0.05).max(0.15),
  stage1Growth: z.number().min(-0.5).max(1).optional(),
  dps0: z.number().gt(0).optional(),
  probabilityWeight: probabilityWeightSchema,
});

export const dcfInputSchema = z.object({
  methodCode: z.literal("DCF"),
  modelName: z.string().min(2).max(120).optional(),
  currencyCode: z.enum(["IDR", "USD"]).default("IDR"),
  sharesOutstanding: z.number().gt(0),
  currentPrice: z.number().gt(0).nullable().optional(),
  netDebt: z.number().finite().default(0),
  minorityInterest: z.number().finite().default(0),
  preferredStock: z.number().finite().default(0),
  associatesValue: z.number().finite().default(0),
  projectionYears: z.number().int().min(3).max(15).default(5),
  mode: z.enum(["operating_drivers", "direct_fcf"]).default("operating_drivers"),
  terminalMethod: z.enum(["gordon_growth", "exit_multiple"]).default("gordon_growth"),
  baseRevenue: z.number().gt(0).optional(),
  daPctRevenue: z.number().min(0).max(0.6).optional(),
  taxRate: z.number().min(0).max(0.6).optional(),
  capexPctRevenue: z.number().min(0).max(1).optional(),
  nwcPctDeltaRev: z.number().min(-1).max(1).optional(),
  baseFcf: z.number().finite().optional(),
  scenarios: z.object({
    bear: dcfScenarioSchema.optional(),
    base: dcfScenarioSchema,
    bull: dcfScenarioSchema.optional(),
  }),
});

export const compsInputSchema = z.object({
  methodCode: z.enum(["EV_EBITDA", "EV_EBIT", "PE", "PB", "PS"]),
  modelName: z.string().min(2).max(120).optional(),
  currencyCode: z.enum(["IDR", "USD"]).default("IDR"),
  sharesOutstanding: z.number().gt(0),
  metricValue: z.number().gt(0),
  currentPrice: z.number().gt(0).nullable().optional(),
  netDebt: z.number().finite().default(0),
  minorityInterest: z.number().finite().default(0),
  preferredStock: z.number().finite().default(0),
  associatesValue: z.number().finite().default(0),
  scenarios: z.object({
    bear: compsScenarioSchema.optional(),
    base: compsScenarioSchema,
    bull: compsScenarioSchema.optional(),
  }),
});

export const excessReturnInputSchema = z.object({
  methodCode: z.literal("EXCESS_RETURN"),
  modelName: z.string().min(2).max(120).optional(),
  currencyCode: z.enum(["IDR", "USD"]).default("IDR"),
  sharesOutstanding: z.number().gt(0),
  bookValuePerShare: z.number().gt(0),
  currentPrice: z.number().gt(0).nullable().optional(),
  scenarios: z.object({
    bear: excessReturnScenarioSchema.optional(),
    base: excessReturnScenarioSchema,
    bull: excessReturnScenarioSchema.optional(),
  }),
});

export const sotpNavInputSchema = z.object({
  methodCode: z.enum(["SOTP", "NAV"]),
  modelName: z.string().min(2).max(120).optional(),
  currencyCode: z.enum(["IDR", "USD"]).default("IDR"),
  sharesOutstanding: z.number().gt(0),
  segments: z.array(sotpSegmentSchema).min(1).max(20),
  holdingNetDebt: z.number().finite().default(0),
  minorityInterest: z.number().finite().default(0),
  currentPrice: z.number().gt(0).nullable().optional(),
  scenarios: z.object({
    bear: sotpScenarioSchema.optional(),
    base: sotpScenarioSchema,
    bull: sotpScenarioSchema.optional(),
  }),
});

export const ddmInputSchema = z.object({
  methodCode: z.literal("DDM"),
  modelName: z.string().min(2).max(120).optional(),
  currencyCode: z.enum(["IDR", "USD"]).default("IDR"),
  sharesOutstanding: z.number().gt(0),
  dps0: z.number().gt(0),
  stage1Years: z.number().int().min(0).max(10).default(0),
  currentPrice: z.number().gt(0).nullable().optional(),
  scenarios: z.object({
    bear: ddmScenarioSchema.optional(),
    base: ddmScenarioSchema,
    bull: ddmScenarioSchema.optional(),
  }),
});

export const valuationRequestSchema = z.discriminatedUnion("methodCode", [
  dcfInputSchema,
  compsInputSchema,
  excessReturnInputSchema,
  sotpNavInputSchema,
  ddmInputSchema,
]);

export type ValuationRequestPayload = z.infer<typeof valuationRequestSchema>;

export const compareRequestSchema = z.object({
  dimension: z.enum(["sector", "industry", "company"]),
  entityIds: z
    .array(z.string().trim().min(1).max(32))
    .min(2, "Select at least 2 entities to compare.")
    .max(8, "Maximum 8 entities per comparison table."),
  frequency: z.enum(["annual", "quarterly", "ttm"]).default("annual"),
  currency: z.enum(["reported", "IDR", "USD"]).default("IDR"),
  metricCodes: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
});

export type CompareRequestPayload = z.infer<typeof compareRequestSchema>;
