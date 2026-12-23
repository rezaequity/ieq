import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { stageCompanyFinancialUpload } from "@/services/financial-data-service";
import type { FinancialStatementType } from "@/lib/financial-import-parser";

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } }, { status: 403 });
  }

  try {
    const ct = request.headers.get("content-type") ?? "";
    if (ct.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const ticker = String(form.get("ticker") ?? "").trim();
      if (!(file instanceof File) || !ticker) {
        return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Ticker dan file Excel/CSV wajib diisi." } }, { status: 400 });
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const fiscalYearRaw = Number(form.get("fiscalYear"));
      const fiscalQuarterRaw = form.get("fiscalQuarter") ? Number(form.get("fiscalQuarter")) : null;

      const data = await stageCompanyFinancialUpload({
        ticker,
        filename: file.name,
        content: bytes,
        statementTypeHint: (String(form.get("statementType") ?? "IS") as FinancialStatementType),
        reportingFrequency: (String(form.get("reportingFrequency") ?? "annual") as "annual" | "quarterly" | "ytd"),
        periodBasis: (String(form.get("periodBasis") ?? "annual") as "standalone" | "ytd" | "annual"),
        fiscalYear: Number.isFinite(fiscalYearRaw) && fiscalYearRaw > 1990 ? fiscalYearRaw : undefined,
        fiscalQuarter: fiscalQuarterRaw && Number.isFinite(fiscalQuarterRaw) ? fiscalQuarterRaw : null,
        periodEnd: String(form.get("periodEnd") ?? "").trim() || undefined,
        currencyCode: String(form.get("currencyCode") ?? "IDR").trim(),
        sourceUnitScale: String(form.get("sourceUnitScale") ?? "IDR_BN").trim(),
      });
      return NextResponse.json({ data });
    }

    const body = (await request.json()) as {
      ticker?: string;
      filename?: string;
      csvText?: string;
      statementType?: FinancialStatementType;
      reportingFrequency?: "annual" | "quarterly" | "ytd";
      periodBasis?: "standalone" | "ytd" | "annual";
      fiscalYear?: number;
      fiscalQuarter?: number | null;
      periodEnd?: string;
      currencyCode?: string;
      sourceUnitScale?: string;
    };
    if (!body.ticker || !body.csvText) {
      return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Ticker dan isi CSV wajib diisi." } }, { status: 400 });
    }

    const data = await stageCompanyFinancialUpload({
      ticker: body.ticker,
      filename: body.filename ?? `${body.ticker}_report.csv`,
      content: body.csvText,
      statementTypeHint: body.statementType,
      reportingFrequency: body.reportingFrequency,
      periodBasis: body.periodBasis,
      fiscalYear: body.fiscalYear,
      fiscalQuarter: body.fiscalQuarter,
      periodEnd: body.periodEnd,
      currencyCode: body.currencyCode,
      sourceUnitScale: body.sourceUnitScale,
    });
    return NextResponse.json({ data, meta: { ip: getClientIp(request) } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses staging laporan keuangan.";
    return NextResponse.json({ error: { code: "STAGE_FAILED", message: msg } }, { status: 400 });
  }
}
