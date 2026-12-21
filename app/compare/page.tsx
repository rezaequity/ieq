import { ComparisonCenterClient } from "@/features/compare/ComparisonCenterClient";
import { executeComparison, getComparisonDirectory } from "@/services/comparison-service";

export const dynamic = "force-dynamic";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ ticker?: string; tickers?: string }>;
}) {
  const params = await searchParams;
  const directory = await getComparisonDirectory();

  let selectedTickers: string[] = [];

  if (params.tickers) {
    selectedTickers = params.tickers
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 8);
  } else if (params.ticker) {
    const focus = params.ticker.trim().toUpperCase();
    const subject = directory.companies.find((c) => c.primaryTicker === focus);
    if (subject) {
      // Find up to 3 same-sub-industry peers, falling back to same-sector peers
      const sameSub = directory.companies
        .filter(
          (c) =>
            c.primaryTicker !== focus &&
            subject.subIndustryCode &&
            c.subIndustryCode === subject.subIndustryCode
        )
        .map((c) => c.primaryTicker);
      const sameSector = directory.companies
        .filter(
          (c) =>
            c.primaryTicker !== focus &&
            !sameSub.includes(c.primaryTicker) &&
            subject.sectorCode &&
            c.sectorCode === subject.sectorCode
        )
        .map((c) => c.primaryTicker);
      const fallback = directory.companies
        .filter((c) => c.primaryTicker !== focus)
        .map((c) => c.primaryTicker);
      selectedTickers = [focus, ...sameSub, ...sameSector, ...fallback].slice(0, 4);
    }
  }

  if (selectedTickers.length < 2) {
    selectedTickers =
      directory.presets[0]?.tickers.slice(0, 4) ??
      directory.companies.slice(0, 4).map((c) => c.primaryTicker);
  }

  const initialComparison = await executeComparison({
    dimension: "company",
    entityIds: selectedTickers.length >= 2 ? selectedTickers : ["BBCA", "BBRI"],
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
