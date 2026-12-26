import { cn, classificationStatusLabel, confidenceLabel, archetypeLabel } from "@/lib/utils";

const STATUS_SYMBOL: Record<string, string> = {
  verified: "✓",
  provisional: "◐",
  pending: "○",
  under_review: "⚑",
  historical: "◷",
  excluded: "×",
};

export function ClassificationStatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    verified: "border-[#23856D]/35 bg-[#ECFDF5] text-[#166534]",
    provisional: "border-[#D69B32]/45 bg-[#FFFBF0] text-[#7A540E]",
    pending: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
    under_review: "border-[#3973B9]/40 bg-[#EFF6FF] text-[#1E3A8A]",
    historical: "border-[#CBD5E1] bg-[#F8FAFC] text-[#64748B]",
    excluded: "border-[#C65353]/35 bg-[#FFF5F5] text-[#991B1B]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        styles[status] ?? styles.pending
      )}
    >
      <span aria-hidden="true" className="text-[10px]">
        {STATUS_SYMBOL[status] ?? "○"}
      </span>
      <span>{classificationStatusLabel(status)}</span>
    </span>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: string }) {
  const styles: Record<string, string> = {
    high: "border-[#23856D]/35 bg-[#ECFDF5] text-[#166534]",
    medium: "border-[#3973B9]/35 bg-[#EFF6FF] text-[#1E3A8A]",
    low: "border-[#D69B32]/45 bg-[#FFFBF0] text-[#7A540E]",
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
    critical: "border-[#C65353]/40 bg-[#FFF5F5] text-[#991B1B]",
    high: "border-[#D69B32]/45 bg-[#FFFBF0] text-[#7A540E]",
    medium: "border-[#3973B9]/35 bg-[#EFF6FF] text-[#1E3A8A]",
    low: "border-[#CBD5E1] bg-[#F8FAFC] text-[#475569]",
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
