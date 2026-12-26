import Link from "next/link";
import type { HomepageSparklineCardDto } from "@/services/driver-service";

function formatPulseValue(card: HomepageSparklineCardDto): { main: string; suffix?: string } {
  const v = card.latestValue;
  if (v === null || !Number.isFinite(v)) return { main: "—" };
  if (card.driverCode === "USD_IDR_RATE") {
    return { main: Math.round(v).toLocaleString("en-US") };
  }
  if (card.unit === "%" || card.driverCode === "BI_POLICY_RATE") {
    return { main: `${v.toFixed(2)}%` };
  }
  if (card.driverCode === "NEWCASTLE_COAL_USD") {
    return { main: `$${v.toFixed(1)}`, suffix: "/t" };
  }
  if (card.driverCode === "LBMA_GOLD_USD") {
    return { main: `$${Math.round(v).toLocaleString("en-US")}`, suffix: "/oz" };
  }
  if (card.driverCode === "BRENT_CRUDE_USD") {
    return { main: `$${v.toFixed(1)}`, suffix: "/bbl" };
  }
  return { main: v.toLocaleString("en-US", { maximumFractionDigits: 2 }), suffix: card.unit || undefined };
}

function buildSparkGeometry(values: number[], width = 280, height = 52) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padY = 5;
  const pts = values.map((v, i) => {
    const x = Number((i * (width / (values.length - 1))).toFixed(1));
    const y = Number((height - padY - ((v - min) / span) * (height - padY * 2)).toFixed(1));
    return { x, y };
  });
  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `M 0,${height} L ${pts.map((p) => `${p.x},${p.y}`).join(" L ")} L ${width},${height} Z`;
  return { polyline, area };
}

export function MacroPulseSparklines({ cards }: { cards: HomepageSparklineCardDto[] }) {
  if (cards.length === 0) return null;

  return (
    <section aria-label="Indikator Makro & Komoditas Utama" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const formatted = formatPulseValue(card);
        const geom = buildSparkGeometry(card.series);
        const isPos = card.deltaPct !== null && card.deltaPct > 0;
        const isNeg = card.deltaPct !== null && card.deltaPct < 0;
        const gradId = `pulse-grad-${card.driverCode}`;

        return (
          <Link
            key={card.driverCode}
            href={`/drivers/${card.driverCode}`}
            className="ieq-card group flex flex-col justify-between overflow-hidden transition-colors hover:border-[#2563EB]/45"
          >
            <div className="px-4 pt-3.5 pb-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-semibold text-[#64748B] group-hover:text-[#0B1221]">
                  {card.label}
                </span>
                {card.deltaPct !== null ? (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      isPos
                        ? "bg-[#ECFDF5] text-[#059669]"
                        : isNeg
                          ? "bg-[#FFF1F2] text-[#E11D48]"
                          : "bg-[#F1F5F9] text-[#64748B]"
                    }`}
                  >
                    {isPos ? "▲ +" : isNeg ? "▼ " : "• "}
                    {card.deltaPct.toFixed(2)}%
                  </span>
                ) : (
                  <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 font-mono text-[10px] text-[#64748B]">
                    —
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-baseline gap-0.5 font-mono text-[22px] font-bold tracking-tight text-[#0B1221] tabular-nums">
                <span>{formatted.main}</span>
                {formatted.suffix && (
                  <span className="text-[12px] font-medium text-[#64748B]">{formatted.suffix}</span>
                )}
              </div>

              <div className="mt-0.5 truncate font-mono text-[10px] text-[#94A3B8] tabular-nums">
                {card.sourceLabel} {card.latestDate ? `· ${card.latestDate}` : ""}
              </div>
            </div>

            {/* Reserved 52px Full-Bleed SVG Container (Zero CLS) */}
            <div className="mt-1 h-[52px] w-full">
              {geom ? (
                <svg
                  width="100%"
                  height="52"
                  viewBox="0 0 280 52"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="block"
                >
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={card.accentHex} stopOpacity="0.18" />
                      <stop offset="100%" stopColor={card.accentHex} stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <path d={geom.area} fill={`url(#${gradId})`} />
                  <polyline
                    points={geom.polyline}
                    fill="none"
                    stroke={card.accentHex}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <div className="flex h-full items-center justify-center text-[10px] text-[#94A3B8]">
                  Observasi tunggal
                </div>
              )}
            </div>
          </Link>
        );
      })}
    </section>
  );
}
