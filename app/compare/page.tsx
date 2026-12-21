import { ComparisonCenterClient } from "@/features/compare/ComparisonCenterClient";
import { executeComparison, getComparisonDirectory } from "@/services/comparison-service";

export const dynamic = "force-dynamic";

export default async function ComparePage() {
  const directory = await getComparisonDirectory();
  const defaultTickers =
    directory.presets[0]?.tickers.slice(0, 4) ??
    directory.companies.slice(0, 4).map((c) => c.primaryTicker);

  const initialComparison = await executeComparison({
    dimension: "company",
    entityIds: defaultTickers.length >= 2 ? defaultTickers : ["BBCA", "BBRI"],
    frequency: "annual",
    currency: "IDR",
  });

  return (
    <ComparisonCenterClient
      directory={directory}
      initialComparison={initialComparison}
    />
  );
}
