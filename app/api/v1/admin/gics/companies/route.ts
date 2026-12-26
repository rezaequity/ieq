import { NextResponse } from "next/server";
import { getClientIp, getSessionUser, hasRole } from "@/lib/session";
import {
  createGicsCompany,
  getGicsManagementSummary,
  listGicsDatabaseCompanies,
  type GicsCompanyListQuery,
} from "@/services/gics-management-service";
import { gicsCompanyUpsertSchema } from "@/validations/gics-management";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const sp = url.searchParams;
    const query: GicsCompanyListQuery = {
      q: sp.get("q") ?? undefined,
      sector: sp.get("sector") ?? undefined,
      industry: sp.get("industry") ?? undefined,
      country: sp.get("country") ?? undefined,
      exchange: sp.get("exchange") ?? undefined,
      status: (sp.get("status") as GicsCompanyListQuery["status"]) ?? "all",
      classificationStatus:
        (sp.get("classificationStatus") as GicsCompanyListQuery["classificationStatus"]) ?? "all",
      logo: (sp.get("logo") as GicsCompanyListQuery["logo"]) ?? "all",
      sort: (sp.get("sort") as GicsCompanyListQuery["sort"]) ?? "ticker",
      dir: sp.get("dir") === "desc" ? "desc" : "asc",
      page: Number(sp.get("page") ?? 1),
      pageSize: Number(sp.get("pageSize") ?? 25),
    };

    const [list, summary] = await Promise.all([
      listGicsDatabaseCompanies(query),
      getGicsManagementSummary(),
    ]);

    return NextResponse.json({
      data: {
        ...list,
        summary,
      },
    });
  } catch (err) {
    console.error("[gics/companies GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat daftar database GICS." } },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Silakan login untuk menambahkan perusahaan." } },
      { status: 401 }
    );
  }
  if (!hasRole(user, ["researcher", "admin"])) {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Hak akses Researcher atau Admin diperlukan." } },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  const parsed = gicsCompanyUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Data perusahaan tidak valid.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const created = await createGicsCompany(parsed.data, user.id, getClientIp(request));
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menambahkan perusahaan.";
    const status = msg.toLowerCase().includes("duplikasi") ? 409 : 400;
    return NextResponse.json({ error: { code: "CREATE_FAILED", message: msg } }, { status });
  }
}
