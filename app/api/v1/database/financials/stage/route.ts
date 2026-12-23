import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import { stageCompanyFinancialUpload } from "@/services/financial-data-service";
import type {
  FinancialStatementType,
  MultiFileImportInput,
  PeriodBasisType,
  ReportingFreq,
} from "@/lib/financial-import-parser";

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
      const ticker = String(form.get("ticker") ?? "").trim();

      const rawFiles = [...form.getAll("files"), ...form.getAll("file")].filter(
        (v): v is File => v instanceof File && v.size > 0
      );
      const csvText = String(form.get("csvText") ?? "").trim();

      const files: MultiFileImportInput[] = [];
      for (const f of rawFiles) {
        files.push({ filename: f.name, content: new Uint8Array(await f.arrayBuffer()) });
      }
      if (files.length === 0 && csvText) {
        files.push({ filename: `${ticker || "pasted"}_report.csv`, content: csvText });
      }
      if (files.length === 0) {
        return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Minimal 1 file Excel/CSV atau teks CSV wajib diisi." } }, { status: 400 });
      }

      const fiscalYearRaw = Number(form.get("fiscalYear"));
      const fiscalQuarterRaw = form.get("fiscalQuarter") ? Number(form.get("fiscalQuarter")) : null;

      const data = await stageCompanyFinancialUpload({
        ticker,
        files,
        statementTypeHint: (String(form.get("statementType") ?? "IS") as FinancialStatementType),
        reportingFrequency: (String(form.get("reportingFrequency") ?? "quarterly") as ReportingFreq),
        periodBasis: (String(form.get("periodBasis") ?? "standalone") as PeriodBasisType),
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
      files?: Array<{ filename: string; csvText: string }>;
      statementType?: FinancialStatementType;
      reportingFrequency?: ReportingFreq;
      periodBasis?: PeriodBasisType;
      fiscalYear?: number;
      fiscalQuarter?: number | null;
      periodEnd?: string;
      currencyCode?: string;
      sourceUnitScale?: string;
    };

    const files: MultiFileImportInput[] = [];
    if (body.files && body.files.length > 0) {
      for (const f of body.files) {
        files.push({ filename: f.filename, content: f.csvText });
      }
    } else if (body.csvText) {
      files.push({ filename: body.filename ?? `${body.ticker || "multi"}_report.csv`, content: body.csvText });
    }

    if (files.length === 0) {
      return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Isi CSV atau daftar file wajib disediakan." } }, { status: 400 });
    }

    const data = await stageCompanyFinancialUpload({
      ticker: body.ticker,
      files,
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
