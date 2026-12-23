import { NextResponse } from "next/server";
import { buildFinancialTemplateCsv } from "@/lib/financial-import-parser";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const archetype = url.searchParams.get("archetype") ?? "non_financial";
  const csv = buildFinancialTemplateCsv(archetype);
  const filename = `template_laporan_keuangan_${archetype}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
