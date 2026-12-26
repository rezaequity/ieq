export function CoverageRing({
  pct,
  color = "#2563EB",
  size = 20,
}: {
  pct: number;
  color?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const r = 7.5;
  const c = 2 * Math.PI * r;
  const dash = c * (clamped / 100);

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11.5px] font-semibold text-[#334155] tabular-nums whitespace-nowrap">
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="10"
          cy="10"
          r={r}
          fill="none"
          stroke="#E6ECF5"
          strokeWidth="2.5"
        />
        <circle
          cx="10"
          cy="10"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={`${dash.toFixed(1)} ${c.toFixed(1)}`}
          strokeLinecap="round"
          transform="rotate(-90 10 10)"
        />
      </svg>
      <span>{Math.round(clamped)}%</span>
    </span>
  );
}
