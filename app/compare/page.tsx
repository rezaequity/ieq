import Link from "next/link";

function PhaseRoadmapNotice({
  moduleLabel,
  title,
  phase,
  description,
  prerequisites,
}: {
  moduleLabel: string;
  title: string;
  phase: string;
  description: string;
  prerequisites: string[];
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="rounded-md border border-[#E2E8F0] bg-white p-6">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
          {moduleLabel} · Scheduled {phase}
        </div>
        <h1 className="mt-1 text-[20px] font-semibold text-[#172B4D]">{title}</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">{description}</p>

        <div className="mt-4 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#294765]">
            Required Data &amp; Engine Prerequisites (No Fabricated Mockups)
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-[#17202D]">
            {prerequisites.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 text-[12px]">
          <Link
            href="/companies"
            className="rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765]"
          >
            Browse Issuer Directory
          </Link>
          <Link
            href="/industries?representedOnly=true"
            className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
          >
            Inspect 35 Industry Profiles
          </Link>
          <Link
            href="/admin"
            className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
          >
            View Data Quality &amp; Roadmap Status
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ComparePage() {
  return (
    <PhaseRoadmapNotice
      moduleLabel="Module 05 · Comparison Center"
      title="Sector, Industry & Company Comparison Center"
      phase="Phase 5"
      description="Multi-dimension analytical benchmarking (Sector vs Sector, Industry vs Industry, Company vs Company) with strict period alignment, accounting archetype gating, and USD/IDR FX normalization."
      prerequisites={[
        "Phase 4 normalized financial statements, operating KPIs, and FX normalization engine.",
        "Period-aligned financial ratios materialized into financial_ratios & company_latest_snapshots.",
        "Banking vs. non-financial metric suppression rules verified by golden unit tests.",
      ]}
    />
  );
}
