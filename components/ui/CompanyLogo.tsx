"use client";

import { useState } from "react";
import { getSectorMonogramTheme, resolveCompanyLogoSrc } from "@/lib/company-logos";

export interface CompanyLogoProps {
  ticker: string;
  name?: string;
  sectorCode?: string | null;
  logoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  shape?: "rounded" | "circle";
}

const SIZE_STYLES = {
  xs: { box: "h-6 w-6", radius: "rounded", text: "text-[8px]", pad: "p-0.5" },
  sm: { box: "h-7 w-7", radius: "rounded-md", text: "text-[9px]", pad: "p-1" },
  md: { box: "h-8 w-8", radius: "rounded-md", text: "text-[9.5px]", pad: "p-1" },
  lg: { box: "h-11 w-11", radius: "rounded-lg", text: "text-[12px]", pad: "p-1.5" },
} as const;

export function CompanyLogo({
  ticker,
  name,
  sectorCode,
  logoUrl,
  size = "sm",
  shape = "rounded",
}: CompanyLogoProps) {
  const cleanTicker = ticker.trim().toUpperCase();
  const bareTicker = cleanTicker.includes(":")
    ? (cleanTicker.split(":").pop() ?? cleanTicker).trim()
    : cleanTicker;
  const src = resolveCompanyLogoSrc(cleanTicker, logoUrl) ?? resolveCompanyLogoSrc(bareTicker, logoUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const dims = SIZE_STYLES[size];
  const radiusCls = shape === "circle" ? "rounded-full" : dims.radius;
  const theme = getSectorMonogramTheme(sectorCode);

  if (src && failedSrc !== src) {
    return (
      <span
        title={name ? `${cleanTicker} — ${name}` : cleanTicker}
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#E6ECF5] bg-white ${dims.box} ${radiusCls} ${dims.pad}`}
      >
        <img
          src={src}
          alt={`${bareTicker} logo`}
          loading="lazy"
          onError={() => setFailedSrc(src)}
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
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border font-mono font-bold tracking-tighter ${dims.box} ${radiusCls} ${dims.text}`}
    >
      {shape !== "circle" && (
        <span
          style={{ backgroundColor: theme.accentBar }}
          className="absolute inset-x-0 top-0 h-[2px]"
        />
      )}
      <span className={shape === "circle" ? "leading-none" : "mt-[1px] leading-none"}>
        {bareTicker.slice(0, 4)}
      </span>
    </span>
  );
}
