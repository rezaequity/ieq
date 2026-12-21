import Link from "next/link";

export default function StockPickerPage() {
  return (
    <div className="mx-auto max-w-3xl rounded-md border border-[#E2E8F0] bg-white p-6">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
        Module 06 · Explainable Stock Selection Engine · Scheduled Phase 6
      </div>
      <h1 className="mt-1 text-[20px] font-semibold text-[#172B4D]">
        Stock Picker &amp; Best Candidate Engine
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
        Industry-aware 9-pillar explainable ranking engine with peer-relative normalization, minimum
        cohort winsorization, strict null preservation, and minimum data-sufficiency gating. Per
        methodology governance, no rankings are generated until verified financial and operating
        metrics are ingested.
      </p>
      <div className="mt-4 rounded border border-[#D69B32]/40 bg-[#FFFBF0] px-3.5 py-2.5 text-[12px] text-[#7A540E]">
        <strong>Eligibility Safeguard Active:</strong> Currently 0 / 85 issuers meet the minimum
        financial data completeness threshold (`60%`) required for definitive scoring.
      </div>
      <div className="mt-5 flex gap-2 text-[12px]">
        <Link
          href="/admin"
          className="rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765]"
        >
          Inspect Data Coverage
        </Link>
        <Link
          href="/companies"
          className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
        >
          Explore Issuers
        </Link>
      </div>
    </div>
  );
}
