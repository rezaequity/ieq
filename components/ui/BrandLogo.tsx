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
      <rect width="32" height="32" rx="7" fill="url(#ieq-grad)" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="6.25" stroke="white" strokeOpacity="0.16" strokeWidth="1.5" />
      {/* 3 ascending structured equity pillars */}
      <rect x="6.5" y="17.5" width="4.2" height="8" rx="1.2" fill="#93C5FD" />
      <rect x="13.9" y="12.5" width="4.2" height="13" rx="1.2" fill="#E0F2FE" />
      <rect x="21.3" y="7" width="4.2" height="18.5" rx="1.2" fill="#FFFFFF" />
      {/* Precision analytical baseline */}
      <path d="M6.5 14.5L15.8 9.8L23.4 5.8" stroke="#60A5FA" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.85" />
      <defs>
        <linearGradient id="ieq-grad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3973B9" />
          <stop offset="1" stopColor="#1D3E68" />
        </linearGradient>
      </defs>
    </svg>
  );
}
