import { buildExchangeCsvTemplate, resolveExchangeConfig } from "@/lib/exchange-registry";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const rawEx = url.searchParams.get("exchange") ?? "NSE";
  const ex = resolveExchangeConfig(rawEx);
  const csv = buildExchangeCsvTemplate(ex.code);

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gics-template-${ex.code}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
