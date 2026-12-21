import Link from "next/link";

export default function WorkspacePage() {
  return (
    <div className="mx-auto max-w-3xl rounded-md border border-[#E2E8F0] bg-white p-6">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#3973B9]">
        Module 07 · Research Workspace · Scheduled Phase 7
      </div>
      <h1 className="mt-1 text-[20px] font-semibold text-[#172B4D]">
        Investment Theses, Versioned Notes &amp; Saved Screens
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
        Centralize evidence-linked research notes (with full change history), investment theses,
        invalidation triggers, saved peer comparisons, and Stock Picker snapshots.
      </p>
      <div className="mt-5 flex gap-2 text-[12px]">
        <Link
          href="/auth/sign-in"
          className="rounded bg-[#172B4D] px-3 py-1.5 font-medium text-white hover:bg-[#294765]"
        >
          Sign In
        </Link>
        <Link
          href="/"
          className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
        >
          Back to Universe
        </Link>
      </div>
    </div>
  );
}
