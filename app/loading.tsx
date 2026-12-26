export default function Loading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Memuat halaman...">
      {/* Header Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-64 rounded-lg bg-[#E6ECF5]" />
          <div className="h-3.5 w-80 max-w-full rounded bg-[#EFF3F9]" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-[10px] bg-[#E6ECF5]" />
          <div className="h-9 w-32 rounded-[10px] bg-[#DBEAFE]" />
        </div>
      </div>

      {/* 4 Full-Bleed Sparkline Cards Skeleton (Exact reserved height -> Zero CLS) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="ieq-card flex h-[152px] flex-col justify-between overflow-hidden p-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="h-3 w-24 rounded bg-[#EFF3F9]" />
                <div className="h-4 w-14 rounded-full bg-[#EFF3F9]" />
              </div>
              <div className="h-6 w-28 rounded bg-[#E6ECF5]" />
              <div className="h-2.5 w-36 rounded bg-[#F1F5F9]" />
            </div>
            <div className="h-10 w-full rounded bg-[#F8FAFD]" />
          </div>
        ))}
      </div>

      {/* Dual-Lane Content Skeleton */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
        <div className="ieq-card space-y-3 p-5">
          <div className="h-5 w-48 rounded bg-[#E6ECF5]" />
          <div className="h-10 w-full rounded-[10px] bg-[#F8FAFD]" />
          <div className="space-y-2.5 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-11 w-full rounded-lg bg-[#F8FAFD]" />
            ))}
          </div>
        </div>

        <div className="ieq-card space-y-4 p-5">
          <div className="h-5 w-44 rounded bg-[#E6ECF5]" />
          <div className="flex items-center gap-4 rounded-xl bg-[#F8FAFD] p-4">
            <div className="h-[140px] w-[140px] shrink-0 rounded-full border-[16px] border-[#E6ECF5]" />
            <div className="flex-1 space-y-2.5">
              <div className="h-14 w-full rounded-lg bg-[#EFF6FF]" />
              <div className="h-14 w-full rounded-lg bg-[#ECFDF5]" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-7 rounded-lg bg-[#F8FAFD]" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
