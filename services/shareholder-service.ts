import { env } from "cloudflare:workers";
import {
  parseShareholdersCsv,
  type ShareholderRecord,
  type ShareholderRowInput,
} from "@/lib/shareholders";

let shareholdersTableReady = false;

export async function ensureShareholdersTable(): Promise<void> {
  if (shareholdersTableReady) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS company_shareholders (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      holder_name TEXT NOT NULL,
      holder_type TEXT NOT NULL DEFAULT 'other',
      shares_held INTEGER,
      ownership_pct REAL NOT NULL,
      as_of_date TEXT NOT NULL,
      source_name TEXT NOT NULL DEFAULT 'Manual / KSEI',
      updated_at TEXT NOT NULL
    )`
  ).run();
  await env.DB.prepare(
    `CREATE INDEX IF NOT EXISTS idx_shareholders_company_date ON company_shareholders(company_id, as_of_date DESC, ownership_pct DESC)`
  ).run();
  shareholdersTableReady = true;
}

export async function listCompanyShareholders(companyId: string): Promise<{
  asOfDate: string | null;
  sourceName: string | null;
  items: ShareholderRecord[];
}> {
  await ensureShareholdersTable();
  const latest = await env.DB.prepare(
    `SELECT MAX(as_of_date) AS maxDate FROM company_shareholders WHERE company_id = ?`
  )
    .bind(companyId)
    .first<{ maxDate: string | null }>();

  if (!latest?.maxDate) {
    return { asOfDate: null, sourceName: null, items: [] };
  }

  const res = await env.DB.prepare(
    `SELECT id, company_id AS companyId, holder_name AS holderName, holder_type AS holderType,
            shares_held AS sharesHeld, ownership_pct AS ownershipPct,
            as_of_date AS asOfDate, source_name AS sourceName, updated_at AS updatedAt
     FROM company_shareholders
     WHERE company_id = ? AND as_of_date = ?
     ORDER BY ownership_pct DESC, holder_name ASC`
  )
    .bind(companyId, latest.maxDate)
    .all<ShareholderRecord>();

  const items = res.results ?? [];
  return {
    asOfDate: latest.maxDate,
    sourceName: items[0]?.sourceName ?? null,
    items,
  };
}

export async function upsertShareholdersBatch(params: {
  rows: ShareholderRowInput[];
}): Promise<{
  accepted: number;
  skippedUnknownTicker: string[];
}> {
  await ensureShareholdersTable();
  if (params.rows.length === 0) {
    return { accepted: 0, skippedUnknownTicker: [] };
  }

  const compRes = await env.DB.prepare(
    `SELECT id AS companyId, UPPER(primary_ticker) AS primaryTicker FROM companies`
  ).all<{ companyId: string; primaryTicker: string }>();

  const lookup = new Map<string, string>();
  for (const c of compRes.results ?? []) {
    lookup.set(c.primaryTicker, c.companyId);
    if (c.primaryTicker.includes(":")) {
      const bare = c.primaryTicker.split(":").pop()!;
      if (!lookup.has(bare)) lookup.set(bare, c.companyId);
    }
  }

  const nowIso = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];
  const skipped = new Set<string>();
  let accepted = 0;

  for (const r of params.rows) {
    const tk = r.ticker.trim().toUpperCase();
    const companyId = lookup.get(tk);
    if (!companyId) {
      skipped.add(tk);
      continue;
    }
    const slug = r.holderName.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 48);
    const id = `sh_${companyId}_${r.asOfDate}_${slug}`;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO company_shareholders
          (id, company_id, holder_name, holder_type, shares_held, ownership_pct, as_of_date, source_name, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           holder_type = excluded.holder_type,
           shares_held = excluded.shares_held,
           ownership_pct = excluded.ownership_pct,
           source_name = excluded.source_name,
           updated_at = excluded.updated_at`
      ).bind(
        id,
        companyId,
        r.holderName,
        r.holderType,
        r.sharesHeld,
        r.ownershipPct,
        r.asOfDate,
        r.sourceName,
        nowIso
      )
    );
    accepted++;
  }

  // Batch in chunks of 50
  for (let i = 0; i < stmts.length; i += 50) {
    await env.DB.batch(stmts.slice(i, i + 50));
  }

  return { accepted, skippedUnknownTicker: Array.from(skipped) };
}

export async function importShareholdersCsvText(params: {
  csvText: string;
  defaultSourceName?: string;
}) {
  const parsed = parseShareholdersCsv(params.csvText, params.defaultSourceName);
  const upserted = await upsertShareholdersBatch({ rows: parsed.rows });
  return {
    parsedCount: parsed.rows.length,
    rejectedCount: parsed.rejected.length,
    rejected: parsed.rejected.slice(0, 20),
    acceptedCount: upserted.accepted,
    skippedUnknownTicker: upserted.skippedUnknownTicker.slice(0, 20),
  };
}
