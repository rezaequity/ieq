import { cn, classificationStatusLabel, confidenceLabel, archetypeLabel } from "@/lib/utils";

export function ClassificationStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    verified: "border-[#23856D]/30 bg-[#23856D]/10 text-[#23856D]",
    provisional: "border-[#D69B32]/40 bg-[#D69B32]/10 text-[#8F6412]",
    pending: "border-[#64748B]/30 bg-[#F1F5F9] text-[#475569]",
    under_review: "border-[#3973B9]/40 bg-[#3973B9]/10 text-[#294765]",
    historical: "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]",
    excluded: "border-[#C65353]/30 bg-[#C65353]/10 text-[#C65353]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        styles[status] ?? styles.pending
      )}
    >
      {classificationStatusLabel(status)}
    </span>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: string }) {
  const styles: Record<string, string> = {
    high: "border-[#23856D]/30 bg-[#23856D]/10 text-[#23856D]",
    medium: "border-[#3973B9]/30 bg-[#3973B9]/10 text-[#294765]",
    low: "border-[#D69B32]/40 bg-[#D69B32]/10 text-[#8F6412]",
    pending: "border-[#CBD5E1] bg-white text-[#64748B]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        styles[confidence] ?? styles.pending
      )}
    >
      {confidenceLabel(confidence)}
    </span>
  );
}

export function ArchetypeBadge({ archetype }: { archetype: string }) {
  return (
    <span className="inline-flex items-center rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-medium text-[#294765] whitespace-nowrap">
      {archetypeLabel(archetype)}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    critical: "border-[#C65353]/40 bg-[#C65353]/10 text-[#A83838]",
    high: "border-[#D69B32]/40 bg-[#D69B32]/10 text-[#8F6412]",
    medium: "border-[#3973B9]/30 bg-[#3973B9]/10 text-[#294765]",
    low: "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide leading-4",
        styles[priority] ?? styles.medium
      )}
    >
      {priority}
    </span>
  );
}
