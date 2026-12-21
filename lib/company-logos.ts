/**
 * Official Company Logo Registry & Sector-Coded Monogram Theme Map
 *
 * Zero-404 Architecture:
 * - Add verified official issuer logo assets under `public/logos/<TICKER>.svg` (or `.png`)
 *   and register the path in `COMPANY_LOGO_MAP`, OR pass a verified `logoUrl` from D1 / R2.
 * - Any issuer without a verified corporate logo yet renders an institutional
 *   sector-coded squircle monogram with zero broken images and zero 404 console noise.
 */

export const COMPANY_LOGO_MAP: Record<string, string> = {
  // Example once official media-kit logos are added to public/logos/:
  // BBCA: "/logos/BBCA.svg",
  // BBRI: "/logos/BBRI.svg",
};

export interface SectorMonogramTheme {
  bg: string;
  text: string;
  border: string;
  accentBar: string;
}

const SECTOR_THEMES: Record<string, SectorMonogramTheme> = {
  "10": {
    // Energy
    bg: "#FEF7E6",
    text: "#8F6412",
    border: "#E9CF94",
    accentBar: "#D69B32",
  },
  "15": {
    // Materials
    bg: "#EEF2FF",
    text: "#3730A3",
    border: "#C7D2FE",
    accentBar: "#4F46E5",
  },
  "20": {
    // Industrials
    bg: "#F1F5F9",
    text: "#294765",
    border: "#CBD5E1",
    accentBar: "#475569",
  },
  "25": {
    // Consumer Discretionary
    bg: "#FFF1F2",
    text: "#9F1239",
    border: "#FECDD3",
    accentBar: "#E11D48",
  },
  "30": {
    // Consumer Staples
    bg: "#ECFDF5",
    text: "#166534",
    border: "#BBF7D0",
    accentBar: "#23856D",
  },
  "35": {
    // Health Care
    bg: "#F0F9FF",
    text: "#0369A1",
    border: "#BAE6FD",
    accentBar: "#0284C7",
  },
  "40": {
    // Financials
    bg: "#EBF2FA",
    text: "#172B4D",
    border: "#BFDBFE",
    accentBar: "#3973B9",
  },
  "45": {
    // Information Technology
    bg: "#F5F3FF",
    text: "#5B21B6",
    border: "#DDD6FE",
    accentBar: "#7C3AED",
  },
  "50": {
    // Communication Services
    bg: "#F0FDFA",
    text: "#115E59",
    border: "#99F6E4",
    accentBar: "#0D9488",
  },
  "55": {
    // Utilities
    bg: "#F7FEE7",
    text: "#3F6212",
    border: "#D9F99D",
    accentBar: "#65A30D",
  },
  "60": {
    // Real Estate
    bg: "#FFF7ED",
    text: "#9A3412",
    border: "#FED7AA",
    accentBar: "#EA580C",
  },
};

const DEFAULT_PENDING_THEME: SectorMonogramTheme = {
  bg: "#F8FAFC",
  text: "#475569",
  border: "#CBD5E1",
  accentBar: "#64748B",
};

export function resolveCompanyLogoSrc(ticker: string, explicitLogoUrl?: string | null): string | null {
  if (explicitLogoUrl && explicitLogoUrl.trim().length > 0) {
    return explicitLogoUrl.trim();
  }
  const key = ticker.trim().toUpperCase();
  return COMPANY_LOGO_MAP[key] ?? null;
}

export function getSectorMonogramTheme(sectorCode?: string | null): SectorMonogramTheme {
  if (!sectorCode) return DEFAULT_PENDING_THEME;
  return SECTOR_THEMES[sectorCode] ?? DEFAULT_PENDING_THEME;
}
