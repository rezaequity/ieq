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
    verified: "border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]",
    provisional: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
    pending: "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]",
    under_review: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
    historical: "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]",
    excluded: "border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-4 whitespace-nowrap",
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
    high: "border-[#A7F3D0] bg-[#ECFDF5] text-[#059669]",
    medium: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
    low: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
    pending: "border-[#E6ECF5] bg-white text-[#64748B]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-4 whitespace-nowrap",
        styles[confidence] ?? styles.pending
      )}
    >
      {confidenceLabel(confidence)}
    </span>
  );
}

export function ArchetypeBadge({ archetype }: { archetype: string }) {
  return (
    <span className="inline-flex items-center rounded-lg border border-[#E6ECF5] bg-[#F8FAFD] px-2 py-0.5 text-[10.5px] font-semibold text-[#334155] whitespace-nowrap">
      {archetypeLabel(archetype)}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const styles: Record<string, string> = {
    critical: "border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48]",
    high: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
    medium: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
    low: "border-[#E6ECF5] bg-[#F8FAFD] text-[#64748B]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-4 whitespace-nowrap",
        styles[priority] ?? styles.medium
      )}
    >
      {priority}
    </span>
  );
}
