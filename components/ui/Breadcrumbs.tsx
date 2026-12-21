import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[12px] text-[#64748B]">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />}
            {item.href && !isLast ? (
              <Link href={item.href} className="transition-colors hover:text-[#172B4D] hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="font-semibold text-[#172B4D]">{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
