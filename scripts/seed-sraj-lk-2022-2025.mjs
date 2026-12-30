import path from "path";
import { getPlatformProxy } from "wrangler";

const COMPANY_ID = "idx_sraj";
const TICKER = "SRAJ";
const NOW = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Verified Audited Consolidated Financial Statements — PT Sejahteraraya Anugrahjaya Tbk. (SRAJ / Mayapada Hospital)
 * Sources: Official IDX XBRL Annual Filings (FY 2022, FY 2023, FY 2024, FY 2025)
 * All values normalized to IDR_FULL (Full Rupiah).
 *
 * Accounting Notes:
 * - FY 2022 & FY 2023: Reported in IDR Full Amount (Satuan Penuh); gross revenue recognition basis.
 * - FY 2024: Uses FY 2025 Audited Comparative (reclassified under PSAK 72 net doctor-fee basis:
 *   Revenue Rp2,340,431M vs original gross Rp3,148,345M; COGS Rp1,423,988M vs original Rp2,231,902M;
 *   Gross Profit Rp916,443M, EBIT Rp182,517M, EBT -Rp2,640M, Net Income -Rp23,344M unchanged)
 *   so FY 2024-FY 2025 YoY growth and margins are strictly apples-to-apples.
 * - FY 2025: Reported in IDR Millions (Jutaan) -> multiplied by 1,000,000 to IDR_FULL.
 * - EBITDA = EBIT + PPE Depreciation (Note 1611000).
 * - TOTAL_DEBT = Interest-bearing borrowings (bank loans, non-bank loans, consumer financing,
 *   finance leases, MTN, bonds, convertible bonds; excludes non-interest-bearing trade/related-party payables).
 */
const FINANCIAL_YEARS = [
  {
    year: 2022,
    periodEnd: "2022-12-31",
    pubDate: "2023-03-29",
    sourceName: "IDX XBRL Audited Financial Statements FY 2022 (KAP Kosasih, Nurdiyaman, Mulyadi, Tjahjo & Rekan)",
    notes: "Audited FY 2022 (IDR Full Amount). Basis pengakuan pendapatan bruto sebelum reklasifikasi PSAK 72 FY25.",
    values: [
      // IS
      ["IS", 1, 1, "REV_TOTAL", "Penjualan dan Pendapatan Usaha", 1934163680964],
      ["IS", 2, 0, "COGS", "Beban Pokok Penjualan dan Pendapatan", 1377109387379],
      ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 557054293585],
      ["IS", 4, 0, "OPEX_SELLING", "Beban Penjualan", 24027267689],
      ["IS", 5, 0, "OPEX_GA", "Beban Umum dan Administrasi", 502013236172],
      ["IS", 6, 1, "OPEX_TOTAL", "Total Beban Usaha", 526040503861],
      ["IS", 7, 1, "EBIT", "Laba Usaha (EBIT)", 31013789724],
      ["IS", 8, 1, "EBITDA", "EBITDA (EBIT + Penyusutan Aset Tetap)", 231072325415],
      ["IS", 9, 0, "INTEREST_INCOME_NF", "Pendapatan Bunga", 19404583424],
      ["IS", 10, 0, "FINANCE_COST", "Beban Bunga dan Keuangan", 96665120830],
      ["IS", 11, 0, "OTHER_INC_EXP", "Pendapatan (Beban) Lainnya Bersih", 4159861446],
      ["IS", 12, 1, "EBT", "Laba (Rugi) Sebelum Pajak Penghasilan", -42086886236],
      ["IS", 13, 0, "TAX_EXPENSE", "Beban (Manfaat) Pajak Penghasilan", 2100344487],
      ["IS", 14, 1, "NET_INCOME", "Laba (Rugi) Tahun Berjalan", -44187230723],
      ["IS", 15, 1, "NET_INCOME_PARENT", "Laba (Rugi) Diatribusikan ke Entitas Induk", -44314949025],
      // BS
      ["BS", 1, 0, "CASH_AND_EQUIV", "Kas dan Setara Kas", 1118254250664],
      ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha (Pihak Ketiga & Berelasi)", 242981358318],
      ["BS", 3, 0, "INVENTORIES", "Persediaan Lancar", 49621868590],
      ["BS", 4, 1, "CURRENT_ASSETS", "Jumlah Aset Lancar", 1445613598592],
      ["BS", 5, 1, "TOTAL_ASSETS", "Jumlah Aset", 5749599247752],
      ["BS", 6, 1, "CURRENT_LIABILITIES", "Jumlah Liabilitas Jangka Pendek", 2602765426046],
      ["BS", 7, 1, "TOTAL_DEBT", "Total Utang Berbunga (Bank, Obligasi Konversi, Pembiayaan)", 1724505334977],
      ["BS", 8, 1, "TOTAL_LIABILITIES", "Jumlah Liabilitas", 3854461126636],
      ["BS", 9, 1, "TOTAL_EQUITY", "Jumlah Ekuitas", 1895138121116],
      // CF
      ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", 210474822261],
      ["CF", 2, 0, "CAPEX", "Belanja Modal (Perolehan Aset Tetap)", -569712834234],
      ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -359238011973],
      ["CF", 4, 0, "DIVIDENDS_PAID", "Dividen Tunai Dibayar", 0],
    ],
  },
  {
    year: 2023,
    periodEnd: "2023-12-31",
    pubDate: "2024-03-27",
    sourceName: "IDX XBRL Audited Financial Statements FY 2023 (KAP Amir Abadi Jusuf, Aryanto, Mawar & Rekan)",
    notes: "Audited FY 2023 (IDR Full Amount). Basis pengakuan pendapatan bruto sebelum reklasifikasi PSAK 72 FY25.",
    values: [
      // IS
      ["IS", 1, 1, "REV_TOTAL", "Penjualan dan Pendapatan Usaha", 2503174432794],
      ["IS", 2, 0, "COGS", "Beban Pokok Penjualan dan Pendapatan", 1785153850535],
      ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 718020582259],
      ["IS", 4, 0, "OPEX_SELLING", "Beban Penjualan", 34838705105],
      ["IS", 5, 0, "OPEX_GA", "Beban Umum dan Administrasi", 576919709183],
      ["IS", 6, 1, "OPEX_TOTAL", "Total Beban Usaha", 611758414288],
      ["IS", 7, 1, "EBIT", "Laba Usaha (EBIT)", 106262167971],
      ["IS", 8, 1, "EBITDA", "EBITDA (EBIT + Penyusutan Aset Tetap)", 361914739092],
      ["IS", 9, 0, "INTEREST_INCOME_NF", "Pendapatan Bunga", 29119276402],
      ["IS", 10, 0, "FINANCE_COST", "Beban Bunga dan Keuangan", 173686710621],
      ["IS", 11, 0, "OTHER_INC_EXP", "Pendapatan (Beban) Lainnya Bersih", 7014959145],
      ["IS", 12, 1, "EBT", "Laba (Rugi) Sebelum Pajak Penghasilan", -31290307103],
      ["IS", 13, 0, "TAX_EXPENSE", "Beban (Manfaat) Pajak Penghasilan", 7021621822],
      ["IS", 14, 1, "NET_INCOME", "Laba (Rugi) Tahun Berjalan", -38311928925],
      ["IS", 15, 1, "NET_INCOME_PARENT", "Laba (Rugi) Diatribusikan ke Entitas Induk", -38489350363],
      // BS
      ["BS", 1, 0, "CASH_AND_EQUIV", "Kas dan Setara Kas", 515180996882],
      ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha (Pihak Ketiga & Berelasi)", 395321588501],
      ["BS", 3, 0, "INVENTORIES", "Persediaan Lancar", 48939898378],
      ["BS", 4, 1, "CURRENT_ASSETS", "Jumlah Aset Lancar", 998249536606],
      ["BS", 5, 1, "TOTAL_ASSETS", "Jumlah Aset", 5606291766385],
      ["BS", 6, 1, "CURRENT_LIABILITIES", "Jumlah Liabilitas Jangka Pendek", 2105525603507],
      ["BS", 7, 1, "TOTAL_DEBT", "Total Utang Berbunga (Bank, Non-Bank, Obligasi Konversi, Sewa)", 1206394299881],
      ["BS", 8, 1, "TOTAL_LIABILITIES", "Jumlah Liabilitas", 3748832994492],
      ["BS", 9, 1, "TOTAL_EQUITY", "Jumlah Ekuitas", 1857458771893],
      // CF
      ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", 55912324067],
      ["CF", 2, 0, "CAPEX", "Belanja Modal (Perolehan Aset Tetap)", -570698935531],
      ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -514786611464],
      ["CF", 4, 0, "DIVIDENDS_PAID", "Dividen Tunai Dibayar", 0],
    ],
  },
  {
    year: 2024,
    periodEnd: "2024-12-31",
    pubDate: "2026-03-30",
    sourceName: "IDX XBRL Audited Financial Statements FY 2025 Comparative (KAP Purwanto, Sungkoro & Surja / EY)",
    notes: "Komparatif FY 2024 Audited dalam LK FY 2025 (direklasifikasi ke basis neto jasa dokter PSAK 72: Pendapatan Rp2.340.431 jt vs penyajian awal bruto Rp3.148.345 jt; Laba Bruto Rp916.443 jt & Laba Bersih -Rp23.344 jt identik).",
    values: [
      // IS (IDR Millions * 1,000,000 -> IDR Full)
      ["IS", 1, 1, "REV_TOTAL", "Penjualan dan Pendapatan Usaha (Neto PSAK 72)", 2340431000000],
      ["IS", 2, 0, "COGS", "Beban Pokok Penjualan dan Pendapatan", 1423988000000],
      ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 916443000000],
      ["IS", 4, 0, "OPEX_SELLING", "Beban Penjualan", 44779000000],
      ["IS", 5, 0, "OPEX_GA", "Beban Umum dan Administrasi", 689147000000],
      ["IS", 6, 1, "OPEX_TOTAL", "Total Beban Usaha", 733926000000],
      ["IS", 7, 1, "EBIT", "Laba Usaha (EBIT)", 182517000000],
      ["IS", 8, 1, "EBITDA", "EBITDA (EBIT + Penyusutan Aset Tetap)", 474099000000],
      ["IS", 9, 0, "INTEREST_INCOME_NF", "Pendapatan Bunga", 13483000000],
      ["IS", 10, 0, "FINANCE_COST", "Beban Bunga dan Keuangan", 173863000000],
      ["IS", 11, 0, "OTHER_INC_EXP", "Pendapatan (Beban) Lainnya Bersih", -24777000000],
      ["IS", 12, 1, "EBT", "Laba (Rugi) Sebelum Pajak Penghasilan", -2640000000],
      ["IS", 13, 0, "TAX_EXPENSE", "Beban (Manfaat) Pajak Penghasilan", 20704000000],
      ["IS", 14, 1, "NET_INCOME", "Laba (Rugi) Tahun Berjalan", -23344000000],
      ["IS", 15, 1, "NET_INCOME_PARENT", "Laba (Rugi) Diatribusikan ke Entitas Induk", -23513000000],
      // BS (IDR Millions * 1,000,000 -> IDR Full)
      ["BS", 1, 0, "CASH_AND_EQUIV", "Kas dan Setara Kas", 277208000000],
      ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha (Pihak Ketiga & Berelasi)", 424298000000],
      ["BS", 3, 0, "INVENTORIES", "Persediaan Lancar", 61316000000],
      ["BS", 4, 1, "CURRENT_ASSETS", "Jumlah Aset Lancar", 832802000000],
      ["BS", 5, 1, "TOTAL_ASSETS", "Jumlah Aset", 5683022000000],
      ["BS", 6, 1, "CURRENT_LIABILITIES", "Jumlah Liabilitas Jangka Pendek", 2597046000000],
      ["BS", 7, 1, "TOTAL_DEBT", "Total Utang Berbunga (Bank, Non-Bank, Obligasi, Sewa)", 1251607000000],
      ["BS", 8, 1, "TOTAL_LIABILITIES", "Jumlah Liabilitas", 3849718000000],
      ["BS", 9, 1, "TOTAL_EQUITY", "Jumlah Ekuitas", 1833304000000],
      // CF (IDR Millions * 1,000,000 -> IDR Full)
      ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", 273248000000],
      ["CF", 2, 0, "CAPEX", "Belanja Modal (Perolehan Aset Tetap)", -525029000000],
      ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -251781000000],
      ["CF", 4, 0, "DIVIDENDS_PAID", "Dividen Tunai Dibayar", 0],
    ],
  },
  {
    year: 2025,
    periodEnd: "2025-12-31",
    pubDate: "2026-03-30",
    sourceName: "IDX XBRL Audited Financial Statements FY 2025 (KAP Purwanto, Sungkoro & Surja / EY)",
    notes: "Audited FY 2025 (disajikan dalam IDR Jutaan di XBRL, dinormalisasi ke IDR Full). Penerbitan MTN Rp3,03T meningkatkan kas menjadi Rp1,83T & beban keuangan menjadi Rp387,55M.",
    values: [
      // IS (IDR Millions * 1,000,000 -> IDR Full)
      ["IS", 1, 1, "REV_TOTAL", "Penjualan dan Pendapatan Usaha (Neto PSAK 72)", 2589440000000],
      ["IS", 2, 0, "COGS", "Beban Pokok Penjualan dan Pendapatan", 1530564000000],
      ["IS", 3, 1, "GROSS_PROFIT", "Laba Bruto", 1058876000000],
      ["IS", 4, 0, "OPEX_SELLING", "Beban Penjualan", 53940000000],
      ["IS", 5, 0, "OPEX_GA", "Beban Umum dan Administrasi", 922332000000],
      ["IS", 6, 1, "OPEX_TOTAL", "Total Beban Usaha", 976272000000],
      ["IS", 7, 1, "EBIT", "Laba Usaha (EBIT)", 82604000000],
      ["IS", 8, 1, "EBITDA", "EBITDA (EBIT + Penyusutan Aset Tetap)", 420410000000],
      ["IS", 9, 0, "INTEREST_INCOME_NF", "Pendapatan Bunga", 66897000000],
      ["IS", 10, 0, "FINANCE_COST", "Beban Bunga dan Keuangan", 387554000000],
      ["IS", 11, 0, "OTHER_INC_EXP", "Pendapatan (Beban) Lainnya Bersih", 2883000000],
      ["IS", 12, 1, "EBT", "Laba (Rugi) Sebelum Pajak Penghasilan", -235170000000],
      ["IS", 13, 0, "TAX_EXPENSE", "Beban (Manfaat) Pajak Penghasilan", -36380000000],
      ["IS", 14, 1, "NET_INCOME", "Laba (Rugi) Tahun Berjalan", -198790000000],
      ["IS", 15, 1, "NET_INCOME_PARENT", "Laba (Rugi) Diatribusikan ke Entitas Induk", -199000000000],
      // BS (IDR Millions * 1,000,000 -> IDR Full)
      ["BS", 1, 0, "CASH_AND_EQUIV", "Kas dan Setara Kas", 1826263000000],
      ["BS", 2, 0, "ACCOUNTS_RECEIVABLE", "Piutang Usaha (Pihak Ketiga & Berelasi)", 557933000000],
      ["BS", 3, 0, "INVENTORIES", "Persediaan Lancar", 73323000000],
      ["BS", 4, 1, "CURRENT_ASSETS", "Jumlah Aset Lancar", 2527917000000],
      ["BS", 5, 1, "TOTAL_ASSETS", "Jumlah Aset", 7623910000000],
      ["BS", 6, 1, "CURRENT_LIABILITIES", "Jumlah Liabilitas Jangka Pendek", 1610030000000],
      ["BS", 7, 1, "TOTAL_DEBT", "Total Utang Berbunga (Bank, Non-Bank, MTN, Obligasi, Sewa)", 3957939000000],
      ["BS", 8, 1, "TOTAL_LIABILITIES", "Jumlah Liabilitas", 6288185000000],
      ["BS", 9, 1, "TOTAL_EQUITY", "Jumlah Ekuitas", 1335725000000],
      // CF (IDR Millions * 1,000,000 -> IDR Full)
      ["CF", 1, 1, "OCF", "Arus Kas Bersih dari Aktivitas Operasi", 129670000000],
      ["CF", 2, 0, "CAPEX", "Belanja Modal (Perolehan Aset Tetap)", -579605000000],
      ["CF", 3, 1, "FCF", "Arus Kas Bebas (FCF)", -449935000000],
      ["CF", 4, 0, "DIVIDENDS_PAID", "Dividen Tunai Dibayar", 0],
    ],
  },
];

function round2(n) {
  return n === null || !Number.isFinite(n) ? null : Math.round(n * 100) / 100;
}

async function main() {
  const { env, dispose } = await getPlatformProxy({
    persist: { path: path.join(process.cwd(), ".cloudflare", "state", "v3") },
  });

  // 1. Update company master & profile
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE companies
       SET reporting_currency = 'IDR',
           accounting_standard = 'PSAK',
           updated_at = ?
       WHERE id = ?`
    ).bind(NOW, COMPANY_ID),
    env.DB.prepare(
      `INSERT INTO company_profiles (
         company_id, latest_financial_period_text, fiscal_year_used, updated_at
       ) VALUES (?, 'FY2025 Audited', '2025', ?)
       ON CONFLICT(company_id) DO UPDATE SET
         latest_financial_period_text = 'FY2025 Audited',
         fiscal_year_used = '2025',
         updated_at = excluded.updated_at`
    ).bind(COMPANY_ID, NOW),
  ]);

  // 2. Upsert Financial Periods, Versions, Reported Values, and Verified Metrics
  const stmts = [];
  for (const fy of FINANCIAL_YEARS) {
    const periodId = `fp_SRAJ_annual_FY${fy.year}`;
    const versionId = `fver_xbrl_SRAJ_FY${fy.year}`;

    stmts.push(
      env.DB.prepare(
        `INSERT INTO financial_periods
          (id, company_id, reporting_frequency, fiscal_year, fiscal_quarter, period_start, period_end, currency_code, unit_scale, is_audited, is_restated, publication_date, source_id, period_basis, fiscal_year_end_month)
         VALUES (?, ?, 'annual', ?, NULL, ?, ?, 'IDR', 'IDR_FULL', 1, ?, ?, NULL, 'annual', 12)
         ON CONFLICT(id) DO UPDATE SET
           is_audited = 1,
           is_restated = excluded.is_restated,
           currency_code = 'IDR',
           unit_scale = 'IDR_FULL',
           publication_date = excluded.publication_date`
      ).bind(periodId, COMPANY_ID, fy.year, `${fy.year}-01-01`, fy.periodEnd, fy.year === 2024 ? 1 : 0, fy.pubDate),
      env.DB.prepare(
        `INSERT INTO financial_report_versions
          (id, company_id, period_id, statement_scope, version_no, version_type, is_active, quality_status, source_id, source_name, source_document_id, import_batch_id, superseded_by, notes, approved_by, created_at)
         VALUES (?, ?, ?, 'ALL', 1, ?, 1, 'complete', NULL, ?, NULL, NULL, NULL, ?, NULL, ?)
         ON CONFLICT(id) DO UPDATE SET
           is_active = 1,
           source_name = excluded.source_name,
           notes = excluded.notes`
      ).bind(versionId, COMPANY_ID, periodId, fy.year === 2024 ? "restated" : "initial", fy.sourceName, fy.notes, NOW),
      env.DB.prepare(`DELETE FROM financial_metrics WHERE company_id = ? AND period_id = ?`).bind(COMPANY_ID, periodId)
    );

    for (const [stType, rowIdx, isSub, mCode, label, val] of fy.values) {
      const rvId = `frv_xbrl_SRAJ_FY${fy.year}_${mCode}`;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO financial_reported_values
            (id, version_id, company_id, period_id, statement_type, row_index, parent_row_index, source_account_label, raw_value, base_value, currency_code, source_unit_scale, mapped_metric_code, mapping_status, is_subtotal, created_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 'IDR', 'IDR_FULL', ?, 'mapped', ?, ?)
           ON CONFLICT(id) DO UPDATE SET raw_value = excluded.raw_value, base_value = excluded.base_value`
        ).bind(rvId, versionId, COMPANY_ID, periodId, stType, rowIdx, label, val, val, mCode, isSub, NOW),
        env.DB.prepare(
          `INSERT INTO financial_metrics
            (company_id, period_id, statement_id, metric_code, value, unit, currency_code, data_type, version_no, source_id, verification_status, publication_date, collected_at, report_version_id, import_batch_id, is_derived_standalone)
           VALUES (?, ?, NULL, ?, ?, 'IDR_FULL', 'IDR', 'reported', 1, NULL, 'verified', ?, ?, ?, NULL, 0)`
        ).bind(COMPANY_ID, periodId, mCode, val, fy.pubDate, NOW, versionId)
      );
    }
  }

  for (let i = 0; i < stmts.length; i += 25) {
    await env.DB.batch(stmts.slice(i, i + 25));
  }

  // 3. Recompute key summary snapshot metrics for FY 2025 in company_latest_snapshots
  const snap = await env.DB.prepare(
    `SELECT market_cap_idr_bn, close_price_idr FROM company_latest_snapshots WHERE company_id = ?`
  ).bind(COMPANY_ID).first();

  const fy25 = Object.fromEntries(FINANCIAL_YEARS[3].values.map((v) => [v[3], v[5]]));
  const fy24 = Object.fromEntries(FINANCIAL_YEARS[2].values.map((v) => [v[3], v[5]]));

  const rev25Bn = round2(fy25.REV_TOTAL / 1e9);
  const ebitda25Bn = round2(fy25.EBITDA / 1e9);
  const ni25Bn = round2(fy25.NET_INCOME / 1e9);
  const revGrowthPct = round2(((fy25.REV_TOTAL - fy24.REV_TOTAL) / fy24.REV_TOTAL) * 100);
  const ebitdaMarginPct = round2((fy25.EBITDA / fy25.REV_TOTAL) * 100);
  const avgEquity = (fy25.TOTAL_EQUITY + fy24.TOTAL_EQUITY) / 2;
  const roePct = round2((fy25.NET_INCOME / avgEquity) * 100);
  const derX = round2(fy25.TOTAL_DEBT / fy25.TOTAL_EQUITY);

  const mcapBn = snap?.market_cap_idr_bn ?? null;
  const equityBn = fy25.TOTAL_EQUITY / 1e9;
  const netDebtBn = (fy25.TOTAL_DEBT - fy25.CASH_AND_EQUIV) / 1e9;
  const peX = mcapBn && fy25.NET_INCOME > 0 ? round2(mcapBn / (fy25.NET_INCOME / 1e9)) : null;
  const pbX = mcapBn && equityBn > 0 ? round2(mcapBn / equityBn) : null;
  const evEbitdaX = mcapBn && ebitda25Bn > 0 ? round2((mcapBn + netDebtBn) / ebitda25Bn) : null;
  const fcfYieldPct = mcapBn ? round2(((fy25.FCF / 1e9) / mcapBn) * 100) : null;

  await env.DB.prepare(
    `UPDATE company_latest_snapshots
     SET latest_period_label = 'FY2025',
         latest_period_id = 'fp_SRAJ_annual_FY2025',
         reporting_currency = 'IDR',
         revenue_idr_bn = ?,
         ebitda_idr_bn = ?,
         net_income_idr_bn = ?,
         rev_growth_pct = ?,
         ebitda_margin_pct = ?,
         roe_pct = ?,
         der_x = ?,
         pe_x = ?,
         pb_x = ?,
         ev_ebitda_x = ?,
         fcf_yield_pct = ?,
         has_financials = 1,
         data_completeness_pct = MAX(COALESCE(data_completeness_pct, 0), 75),
         refreshed_at = ?,
         updated_at = ?
     WHERE company_id = ?`
  )
    .bind(
      rev25Bn,
      ebitda25Bn,
      ni25Bn,
      revGrowthPct,
      ebitdaMarginPct,
      roePct,
      derX,
      peX,
      pbX,
      evEbitdaX,
      fcfYieldPct,
      NOW,
      NOW,
      COMPANY_ID
    )
    .run();

  const verify = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM financial_periods WHERE company_id = ?) AS periods,
      (SELECT COUNT(*) FROM financial_report_versions WHERE company_id = ?) AS versions,
      (SELECT COUNT(*) FROM financial_reported_values WHERE company_id = ?) AS reported_values,
      (SELECT COUNT(*) FROM financial_metrics WHERE company_id = ? AND verification_status = 'verified') AS verified_metrics`
  )
    .bind(COMPANY_ID, COMPANY_ID, COMPANY_ID, COMPANY_ID)
    .first();

  const updatedSnap = await env.DB.prepare(
    `SELECT primary_ticker, latest_period_label, revenue_idr_bn, ebitda_idr_bn, net_income_idr_bn, rev_growth_pct, ebitda_margin_pct, roe_pct, der_x, pe_x, pb_x, ev_ebitda_x, fcf_yield_pct, has_financials FROM company_latest_snapshots WHERE company_id = ?`
  )
    .bind(COMPANY_ID)
    .first();

  console.log("SRAJ_SEED_VERIFY:", JSON.stringify(verify));
  console.log("SRAJ_UPDATED_SNAP:", JSON.stringify(updatedSnap, null, 2));
  await dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
