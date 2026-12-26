export function BrandLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="32" height="32" rx="8" fill="url(#ieq-brand-grad)" />
      <rect
        x="0.6"
        y="0.6"
        width="30.8"
        height="30.8"
        rx="7.4"
        stroke="#FFFFFF"
        strokeOpacity="0.2"
        strokeWidth="1.2"
      />
      {/* 3 ascending structured equity pillars (Opsi 1 — Cobalt-Indigo) */}
      <rect x="6.5" y="17.5" width="4.4" height="8" rx="1.4" fill="#BFDBFE" />
      <rect x="13.8" y="12.5" width="4.4" height="13" rx="1.4" fill="#E0E7FF" />
      <rect x="21.1" y="6.8" width="4.4" height="18.7" rx="1.4" fill="#FFFFFF" />
      <defs>
        <linearGradient
          id="ieq-brand-grad"
          x1="0"
          y1="0"
          x2="32"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
    </svg>
  );
}
