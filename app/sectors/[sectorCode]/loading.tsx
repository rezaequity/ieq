export default function SectorDetailLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Memuat Workstation Sektor">
      <div className="h-5 w-56 rounded bg-[#E2E8F0]" />
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="h-40 bg-[#CBD5E1]/60" />
        <div className="grid grid-cols-2 gap-4 p-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="space-y-2">
              <div className="h-3 w-24 rounded bg-[#E2E8F0]" />
              <div className="h-6 w-16 rounded bg-[#CBD5E1]" />
            </div>
          ))}
        </div>
      </div>
      <div className="h-11 w-full rounded-lg bg-[#E2E8F0]" />
      <div className="h-64 w-full rounded-lg bg-white border border-[#E2E8F0]" />
    </div>
  );
}
