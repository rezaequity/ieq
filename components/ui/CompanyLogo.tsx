"use client";

import { useState } from "react";
import { getSectorMonogramTheme, resolveCompanyLogoSrc } from "@/lib/company-logos";

export interface CompanyLogoProps {
  ticker: string;
  name?: string;
  sectorCode?: string | null;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}

const SIZE_STYLES = {
  xs: { box: "h-6 w-6 rounded", text: "text-[8px]", pad: "p-0.5" },
  sm: { box: "h-7 w-7 rounded-md", text: "text-[9px]", pad: "p-1" },
  md: { box: "h-9 w-9 rounded-md", text: "text-[10px]", pad: "p-1" },
  lg: { box: "h-11 w-11 rounded-lg", text: "text-[12px]", pad: "p-1.5" },
} as const;

export function CompanyLogo({
  ticker,
  name,
  sectorCode,
  logoUrl,
  size = "sm",
}: CompanyLogoProps) {
  const cleanTicker = ticker.trim().toUpperCase();
  const src = resolveCompanyLogoSrc(cleanTicker, logoUrl);
  const [imgFailed, setImgFailed] = useState(false);

  const dims = SIZE_STYLES[size];
  const theme = getSectorMonogramTheme(sectorCode);

  if (src && !imgFailed) {
    return (
      <span
        title={name ? `${cleanTicker} — ${name}` : cleanTicker}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E2E8F0] bg-white ${dims.box} ${dims.pad}`}
      >
        <img
          src={src}
          alt={`${cleanTicker} logo`}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      title={name ? `${cleanTicker} — ${name}` : cleanTicker}
      aria-hidden="true"
      style={{
        backgroundColor: theme.bg,
        color: theme.text,
        borderColor: theme.border,
      }}
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border font-mono font-bold tracking-tighter ${dims.box} ${dims.text}`}
    >
      <span
        style={{ backgroundColor: theme.accentBar }}
        className="absolute inset-x-0 top-0 h-[2px]"
      />
      <span className="mt-[1px] leading-none">{cleanTicker.slice(0, 4)}</span>
    </span>
  );
}
