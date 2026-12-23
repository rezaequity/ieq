import { NextResponse } from "next/server";
import { buildFinancialTemplateCsv } from "@/lib/financial-import-parser";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const archetype = url.searchParams.get("archetype") ?? "non_financial";
  const modeRaw = url.searchParams.get("mode") ?? "single";
  const mode = (modeRaw === "multi_long" || modeRaw === "multi_wide" ? modeRaw : "single") as
    | "single"
    | "multi_long"
    | "multi_wide";

  const csv = buildFinancialTemplateCsv(archetype, mode);
  const filename = `template_lk_${archetype}_${mode}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
