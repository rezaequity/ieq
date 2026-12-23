import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  commitCompanyFinancialUpload,
  commitMultiPeriodFinancialUpload,
} from "@/services/financial-data-service";

const rowSchema = z.object({
  rowIndex: z.number().int().nonnegative(),
  statementType: z.enum(["IS", "BS", "CF"]),
  sourceLabel: z.string().trim().min(1).max(240),
  rawValue: z.number().nullable(),
  mappedMetricCode: z.string().trim().max(64).nullable(),
  isSubtotal: z.boolean().optional(),
});

const legacySingleCommitSchema = z.object({
  ticker: z.string().trim().min(2).max(16),
  filename: z.string().trim().min(1).max(200),
  sourceName: z.string().trim().min(2).max(180),
  sourceType: z.enum(["manual_excel", "manual_csv", "api_provider", "scheduled_sync"]).optional(),
  reportingFrequency: z.enum(["annual", "quarterly", "ytd"]),
  periodBasis: z.enum(["standalone", "ytd", "annual"]),
  fiscalYear: z.number().int().min(1990).max(2100),
  fiscalQuarter: z.number().int().min(1).max(4).nullable(),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currencyCode: z.string().trim().min(3).max(8),
  sourceUnitScale: z.string().trim().min(1).max(24),
  versionType: z.enum(["initial", "revised", "restated"]).default("initial"),
  isAudited: z.boolean().optional(),
  saveApprovedMappings: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
  rows: z.array(rowSchema).min(1).max(500),
});

const multiPeriodCommitSchema = z.object({
  sourceName: z.string().trim().min(2).max(180),
  sourceType: z.enum(["manual_excel", "manual_csv", "api_provider", "scheduled_sync"]).optional(),
  conflictPolicy: z.enum(["skip", "update", "replace"]).default("skip"),
  isAudited: z.boolean().optional(),
  saveApprovedMappings: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
  periodGroups: z
    .array(
      z.object({
        periodKey: z.string().min(1),
        ticker: z.string().trim().min(2).max(16),
        filename: z.string().trim().min(1).max(200),
        periodLabel: z.string().trim().min(1).max(60),
        reportingFrequency: z.enum(["annual", "quarterly", "ytd", "ttm"]),
        periodBasis: z.enum(["standalone", "ytd", "annual", "ttm"]),
        fiscalYear: z.number().int().min(1990).max(2100),
        fiscalQuarter: z.number().int().min(1).max(4).nullable(),
        periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        currencyCode: z.string().trim().min(3).max(8),
        sourceUnitScale: z.string().trim().min(1).max(24),
        rows: z.array(rowSchema).min(1).max(500),
      })
    )
    .min(1)
    .max(60),
});

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: { code: "UNAUTHORIZED", message: "Silakan login terlebih dahulu." } }, { status: 401 });
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json({ error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } }, { status: 400 });
  }

  // Multi-period commit path
  if (Array.isArray(body.periodGroups)) {
    const parsed = multiPeriodCommitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: "VALIDATION_ERROR", message: "Payload multi-periode tidak valid.", details: parsed.error.flatten().fieldErrors } },
        { status: 400 }
      );
    }
    try {
      const result = await commitMultiPeriodFinancialUpload({
        ...parsed.data,
        actorUserId: user.id,
        ipAddress: getClientIp(request),
      });
      return NextResponse.json({ data: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal menyimpan batch multi-periode.";
      return NextResponse.json({ error: { code: "COMMIT_FAILED", message: msg } }, { status: 400 });
    }
  }

  // Backward-compatible legacy single-period commit path
  const parsed = legacySingleCommitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Payload commit laporan tidak valid.", details: parsed.error.flatten().fieldErrors } },
      { status: 400 }
    );
  }

  try {
    const result = await commitCompanyFinancialUpload({
      ...parsed.data,
      actorUserId: user.id,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ data: result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menyimpan laporan keuangan ke database.";
    return NextResponse.json({ error: { code: "COMMIT_FAILED", message: msg } }, { status: 400 });
  }
}
