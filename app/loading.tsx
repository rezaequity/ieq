export default function Loading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Memuat halaman...">
      {/* Top Strip Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#E2E8F0] bg-white px-5 py-4">
        <div className="space-y-2">
          <div className="h-5 w-56 rounded bg-[#E2E8F0]" />
          <div className="h-3 w-80 rounded bg-[#EEF2F6]" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-28 rounded bg-[#E2E8F0]" />
          <div className="h-8 w-24 rounded bg-[#EEF2F6]" />
        </div>
      </div>

      {/* Golden Ratio Split Skeleton */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]">
        <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <div className="h-9 w-full rounded bg-[#EEF2F6]" />
          <div className="flex gap-2">
            <div className="h-6 w-20 rounded-full bg-[#E2E8F0]" />
            <div className="h-6 w-24 rounded-full bg-[#EEF2F6]" />
            <div className="h-6 w-28 rounded-full bg-[#EEF2F6]" />
          </div>
          <div className="space-y-2 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-9 w-full rounded bg-[#F5F7FA]" />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
            <div className="h-4 w-40 rounded bg-[#E2E8F0]" />
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-12 rounded bg-[#F5F7FA]" />
              ))}
            </div>
          </div>
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4 space-y-2.5">
            <div className="h-4 w-44 rounded bg-[#E2E8F0]" />
            <div className="h-8 w-full rounded bg-[#F5F7FA]" />
            <div className="h-8 w-full rounded bg-[#F5F7FA]" />
          </div>
        </div>
      </div>
    </div>
  );
}
