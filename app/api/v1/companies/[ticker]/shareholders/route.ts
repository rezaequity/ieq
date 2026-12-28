import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { getSessionUser, hasRole } from "@/lib/session";
import { buildShareholdersCsvTemplate } from "@/lib/shareholders";
import {
  importShareholdersCsvText,
  listCompanyShareholders,
} from "@/services/shareholder-service";

export async function GET(
  request: Request,
  context: { params: Promise<{ ticker: string }> }
) {
  const url = new URL(request.url);
  if (url.searchParams.get("template") === "csv") {
    return new NextResponse(buildShareholdersCsvTemplate(), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="ieq-shareholders-ksei-template.csv"',
      },
    });
  }

  const { ticker } = await context.params;
  const cleanTicker = decodeURIComponent(ticker).trim().toUpperCase();
  const comp = await env.DB.prepare(
    `SELECT id FROM companies WHERE UPPER(primary_ticker) = ? LIMIT 1`
  )
    .bind(cleanTicker)
    .first<{ id: string }>();

  if (!comp) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Emiten ${cleanTicker} tidak ditemukan.` } },
      { status: 404 }
    );
  }

  const data = await listCompanyShareholders(comp.id);
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user || !hasRole(user, ["admin", "researcher"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Akses admin/researcher diperlukan." } },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as {
      csvText?: string;
      sourceName?: string;
    };
    if (!body.csvText || !body.csvText.trim()) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "csvText wajib diisi." } },
        { status: 400 }
      );
    }

    const res = await importShareholdersCsvText({
      csvText: body.csvText,
      defaultSourceName: body.sourceName || "KSEI 5% IDX",
    });
    return NextResponse.json({ data: res }, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengimpor data pemegang saham.";
    return NextResponse.json(
      { error: { code: "SHAREHOLDER_IMPORT_FAILED", message } },
      { status: 400 }
    );
  }
}
