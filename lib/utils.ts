import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNullableNumber(
  value: number | null | undefined,
  options: { decimals?: number; suffix?: string; prefix?: string } = {}
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const decimals = options.decimals ?? 1;
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return `${options.prefix ?? ""}${formatted}${options.suffix ?? ""}`;
}

export function formatNullablePercent(value: number | null | undefined, decimals = 1): string {
  return formatNullableNumber(value, { decimals, suffix: "%" });
}

export function formatNullableMultiple(value: number | null | undefined, decimals = 1): string {
  return formatNullableNumber(value, { decimals, suffix: "x" });
}

export function classificationStatusLabel(status: string): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "provisional":
      return "Provisional";
    case "pending":
      return "Pending";
    case "under_review":
      return "Under Review";
    case "historical":
      return "Historical";
    case "excluded":
      return "Excluded";
    default:
      return status;
  }
}

export function confidenceLabel(confidence: string): string {
  switch (confidence) {
    case "high":
      return "High";
    case "medium":
      return "Medium";
    case "low":
      return "Low";
    case "pending":
      return "Pending";
    default:
      return confidence;
  }
}

export function archetypeLabel(archetype: string): string {
  const map: Record<string, string> = {
    non_financial: "Non-Financial",
    bank: "Banking / Finance",
    insurance: "Insurance",
    mining_energy: "Mining & Energy",
    telecom: "Telecom",
    retail_consumer: "Consumer & Retail",
    property_reit: "Property & REIT",
    healthcare: "Healthcare",
  };
  return map[archetype] ?? archetype;
}
