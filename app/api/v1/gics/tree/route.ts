import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";

export interface GicsTreeSubIndustry {
  code: string;
  name: string;
  industryCode: string;
  issuerCount: number;
}

export interface GicsTreeIndustry {
  code: string;
  name: string;
  industryGroupCode: string;
  sectorCode: string;
  issuerCount: number;
  subIndustries: GicsTreeSubIndustry[];
}

export interface GicsTreeIndustryGroup {
  code: string;
  name: string;
  sectorCode: string;
  issuerCount: number;
  industries: GicsTreeIndustry[];
}

export interface GicsTreeSector {
  code: string;
  name: string;
  issuerCount: number;
  industryGroups: GicsTreeIndustryGroup[];
}

export interface GicsTreePayload {
  totalIssuers: number;
  pendingIssuers: number;
  representedSubIndustries: number;
  totalSubIndustries: number;
  sectors: GicsTreeSector[];
}

export async function GET() {
  try {
    const [sectorsRes, groupsRes, industriesRes, subsRes, countsRes, totalsRes] = await Promise.all([
      env.DB.prepare(`SELECT code, name FROM gics_sectors ORDER BY code ASC`).all<{ code: string; name: string }>(),
      env.DB.prepare(`SELECT code, name, sector_code AS sectorCode FROM gics_industry_groups ORDER BY code ASC`).all<{
        code: string;
        name: string;
        sectorCode: string;
      }>(),
      env.DB.prepare(
        `SELECT code, name, industry_group_code AS industryGroupCode, sector_code AS sectorCode FROM gics_industries ORDER BY code ASC`
      ).all<{ code: string; name: string; industryGroupCode: string; sectorCode: string }>(),
      env.DB.prepare(
        `SELECT code, name, industry_code AS industryCode FROM gics_sub_industries ORDER BY code ASC`
      ).all<{ code: string; name: string; industryCode: string }>(),
      env.DB.prepare(
        `SELECT
          sector_code AS sectorCode,
          industry_group_code AS industryGroupCode,
          industry_code AS industryCode,
          sub_industry_code AS subIndustryCode,
          COUNT(*) AS cnt
         FROM company_latest_snapshots
         WHERE is_active = 1
         GROUP BY sector_code, industry_group_code, industry_code, sub_industry_code`
      ).all<{
        sectorCode: string | null;
        industryGroupCode: string | null;
        industryCode: string | null;
        subIndustryCode: string | null;
        cnt: number;
      }>(),
      env.DB.prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN sector_code IS NULL OR classification_status = 'pending' THEN 1 ELSE 0 END) AS pending
         FROM company_latest_snapshots
         WHERE is_active = 1`
      ).first<{ total: number; pending: number }>(),
    ]);

    const sectorCounts = new Map<string, number>();
    const groupCounts = new Map<string, number>();
    const indCounts = new Map<string, number>();
    const subCounts = new Map<string, number>();

    for (const row of countsRes.results ?? []) {
      const n = Number(row.cnt) || 0;
      if (row.sectorCode) sectorCounts.set(row.sectorCode, (sectorCounts.get(row.sectorCode) ?? 0) + n);
      if (row.industryGroupCode) groupCounts.set(row.industryGroupCode, (groupCounts.get(row.industryGroupCode) ?? 0) + n);
      if (row.industryCode) indCounts.set(row.industryCode, (indCounts.get(row.industryCode) ?? 0) + n);
      if (row.subIndustryCode) subCounts.set(row.subIndustryCode, (subCounts.get(row.subIndustryCode) ?? 0) + n);
    }

    const subsByInd = new Map<string, GicsTreeSubIndustry[]>();
    let representedSubs = 0;
    for (const s of subsRes.results ?? []) {
      const cnt = subCounts.get(s.code) ?? 0;
      if (cnt > 0) representedSubs++;
      const list = subsByInd.get(s.industryCode) ?? [];
      list.push({ code: s.code, name: s.name, industryCode: s.industryCode, issuerCount: cnt });
      subsByInd.set(s.industryCode, list);
    }

    const indsByGroup = new Map<string, GicsTreeIndustry[]>();
    for (const ind of industriesRes.results ?? []) {
      const list = indsByGroup.get(ind.industryGroupCode) ?? [];
      list.push({
        code: ind.code,
        name: ind.name,
        industryGroupCode: ind.industryGroupCode,
        sectorCode: ind.sectorCode,
        issuerCount: indCounts.get(ind.code) ?? 0,
        subIndustries: subsByInd.get(ind.code) ?? [],
      });
      indsByGroup.set(ind.industryGroupCode, list);
    }

    const groupsBySector = new Map<string, GicsTreeIndustryGroup[]>();
    for (const g of groupsRes.results ?? []) {
      const list = groupsBySector.get(g.sectorCode) ?? [];
      list.push({
        code: g.code,
        name: g.name,
        sectorCode: g.sectorCode,
        issuerCount: groupCounts.get(g.code) ?? 0,
        industries: indsByGroup.get(g.code) ?? [],
      });
      groupsBySector.set(g.sectorCode, list);
    }

    const sectors: GicsTreeSector[] = (sectorsRes.results ?? []).map((sec) => ({
      code: sec.code,
      name: sec.name,
      issuerCount: sectorCounts.get(sec.code) ?? 0,
      industryGroups: groupsBySector.get(sec.code) ?? [],
    }));

    const payload: GicsTreePayload = {
      totalIssuers: totalsRes?.total ?? 0,
      pendingIssuers: totalsRes?.pending ?? 0,
      representedSubIndustries: representedSubs,
      totalSubIndustries: (subsRes.results ?? []).length,
      sectors,
    };

    return NextResponse.json(
      { data: payload },
      { headers: { "Cache-Control": "public, max-age=120" } }
    );
  } catch (err) {
    console.error("[gics/tree GET] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Gagal memuat pohon taksonomi GICS." } },
      { status: 500 }
    );
  }
}
