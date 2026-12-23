-- Indonesia Equity Intelligence
-- Migration 0007: Financials & Ratios Workstation + Central Financial Database
-- Strictly additive & backward-compatible with 0001..0006 and import_financials.py (zero PRAGMA statements).

-- 1. Extend metric_dictionary with bilingual ID/EN labels, hierarchy, display order & archetype scope
ALTER TABLE metric_dictionary ADD COLUMN label_id TEXT;
ALTER TABLE metric_dictionary ADD COLUMN parent_metric_code TEXT;
ALTER TABLE metric_dictionary ADD COLUMN statement_group TEXT;
ALTER TABLE metric_dictionary ADD COLUMN archetype_scope TEXT NOT NULL DEFAULT 'all';
ALTER TABLE metric_dictionary ADD COLUMN display_order INTEGER NOT NULL DEFAULT 500;
ALTER TABLE metric_dictionary ADD COLUMN is_subtotal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE metric_dictionary ADD COLUMN is_expandable INTEGER NOT NULL DEFAULT 0;
ALTER TABLE metric_dictionary ADD COLUMN sign_convention TEXT NOT NULL DEFAULT 'positive';
ALTER TABLE metric_dictionary ADD COLUMN percentage_basis TEXT DEFAULT 'none';

-- 2. Extend financial_periods with period basis (standalone vs ytd vs annual) & fiscal year end month
ALTER TABLE financial_periods ADD COLUMN period_basis TEXT NOT NULL DEFAULT 'annual';
ALTER TABLE financial_periods ADD COLUMN fiscal_year_end_month INTEGER NOT NULL DEFAULT 12;

-- 3. Extend financial_metrics with version & batch lineage
ALTER TABLE financial_metrics ADD COLUMN report_version_id TEXT;
ALTER TABLE financial_metrics ADD COLUMN import_batch_id TEXT;
ALTER TABLE financial_metrics ADD COLUMN is_derived_standalone INTEGER NOT NULL DEFAULT 0;

-- 4. Extend financial_ratios with explicit calculation status & transparent input audit JSON
ALTER TABLE financial_ratios ADD COLUMN calc_status TEXT NOT NULL DEFAULT 'available';
ALTER TABLE financial_ratios ADD COLUMN inputs_json TEXT;

-- 5. NEW TABLE #1: financial_import_batches (manual Excel/CSV & future API provider batches)
CREATE TABLE IF NOT EXISTS financial_import_batches (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL DEFAULT 'manual_excel' CHECK (source_type IN ('manual_excel', 'manual_csv', 'api_provider', 'scheduled_sync')),
    adapter_name TEXT NOT NULL DEFAULT 'manual_upload',
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    source_name TEXT NOT NULL,
    filename TEXT,
    r2_object_key TEXT,
    status TEXT NOT NULL DEFAULT 'staged' CHECK (status IN ('staged', 'committed', 'failed', 'cancelled')),
    total_rows INTEGER NOT NULL DEFAULT 0,
    inserted_rows INTEGER NOT NULL DEFAULT 0,
    updated_rows INTEGER NOT NULL DEFAULT 0,
    unmapped_rows INTEGER NOT NULL DEFAULT 0,
    error_count INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    validation_summary_json TEXT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    committed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_fin_import_batches_company ON financial_import_batches(company_id, created_at DESC);

-- 6. NEW TABLE #2: financial_report_versions (initial, revised, restated lifecycle per period)
CREATE TABLE IF NOT EXISTS financial_report_versions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    statement_scope TEXT NOT NULL DEFAULT 'ALL' CHECK (statement_scope IN ('ALL', 'IS', 'BS', 'CF')),
    version_no INTEGER NOT NULL DEFAULT 1,
    version_type TEXT NOT NULL DEFAULT 'initial' CHECK (version_type IN ('initial', 'revised', 'restated')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    quality_status TEXT NOT NULL DEFAULT 'complete' CHECK (quality_status IN ('complete', 'partial', 'needs_mapping', 'needs_review', 'restated')),
    source_id TEXT REFERENCES research_sources(source_id) ON DELETE SET NULL,
    source_name TEXT,
    source_document_id TEXT REFERENCES source_documents(id) ON DELETE SET NULL,
    import_batch_id TEXT REFERENCES financial_import_batches(id) ON DELETE SET NULL,
    superseded_by TEXT,
    notes TEXT,
    approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    UNIQUE (company_id, period_id, statement_scope, version_no)
);
CREATE INDEX IF NOT EXISTS idx_fin_report_versions_active
    ON financial_report_versions(company_id, is_active, quality_status);

-- 7. NEW TABLE #3: financial_reported_values (exact "As Reported" line items in base units)
CREATE TABLE IF NOT EXISTS financial_reported_values (
    id TEXT PRIMARY KEY,
    version_id TEXT NOT NULL REFERENCES financial_report_versions(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_id TEXT NOT NULL REFERENCES financial_periods(id) ON DELETE CASCADE,
    statement_type TEXT NOT NULL CHECK (statement_type IN ('IS', 'BS', 'CF')),
    row_index INTEGER NOT NULL,
    parent_row_index INTEGER,
    source_account_label TEXT NOT NULL,
    raw_value REAL,
    base_value REAL,
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    source_unit_scale TEXT NOT NULL DEFAULT 'IDR_FULL',
    mapped_metric_code TEXT REFERENCES metric_dictionary(metric_code) ON DELETE SET NULL,
    mapping_status TEXT NOT NULL DEFAULT 'unmapped' CHECK (mapping_status IN ('mapped', 'auto_mapped', 'unmapped', 'ignored')),
    is_subtotal INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_fin_reported_vals_version
    ON financial_reported_values(version_id, statement_type, row_index);
CREATE INDEX IF NOT EXISTS idx_fin_reported_vals_company
    ON financial_reported_values(company_id, period_id, statement_type);

-- 8. NEW TABLE #4: financial_account_mappings (reusable company & archetype mapping rules)
CREATE TABLE IF NOT EXISTS financial_account_mappings (
    id TEXT PRIMARY KEY,
    company_id TEXT REFERENCES companies(id) ON DELETE CASCADE,
    archetype TEXT NOT NULL DEFAULT 'non_financial',
    statement_type TEXT NOT NULL CHECK (statement_type IN ('IS', 'BS', 'CF')),
    source_label_normalized TEXT NOT NULL,
    source_label_example TEXT NOT NULL,
    target_metric_code TEXT NOT NULL REFERENCES metric_dictionary(metric_code) ON DELETE CASCADE,
    sign_multiplier INTEGER NOT NULL DEFAULT 1 CHECK (sign_multiplier IN (-1, 1)),
    approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('suggested', 'approved', 'rejected')),
    approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_fin_acct_map_unique
    ON financial_account_mappings(COALESCE(company_id, ''), archetype, statement_type, source_label_normalized);

-- 9. Idempotent PSAK/IFRS bilingual (ID/EN) Account Dictionary Seed across all 5 archetypes
-- Income Statement (Non-Financial + Property)
INSERT INTO metric_dictionary (metric_code, metric_name, label_id, category, statement_group, archetype_scope, default_unit, value_format, display_order, is_subtotal, is_expandable, sign_convention, percentage_basis, description)
VALUES
('REV_TOTAL', 'Total Revenue', 'Total Pendapatan', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 100, 1, 0, 'positive', 'revenue', 'Total penjualan dan pendapatan usaha konsolidasian'),
('REV_DEVELOPMENT', 'Property Development Revenue', 'Pendapatan Pengembangan Properti', 'income_statement', 'IS', 'property_reit', 'IDR', 'currency', 102, 0, 0, 'positive', 'revenue', 'Pendapatan penjualan unit properti/lahan'),
('REV_RECURRING', 'Recurring / Rental Revenue', 'Pendapatan Berulang & Sewa', 'income_statement', 'IS', 'property_reit', 'IDR', 'currency', 104, 0, 0, 'positive', 'revenue', 'Pendapatan sewa mal, kantor, hotel, dan utilitas kawasan'),
('COGS', 'Cost of Revenue', 'Total Beban Pokok Penjualan', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 110, 0, 0, 'expense_negative', 'revenue', 'Beban pokok penjualan dan pendapatan langsung'),
('GROSS_PROFIT', 'Gross Profit', 'Laba Kotor', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 120, 1, 0, 'positive', 'revenue', 'Total Pendapatan dikurangi Beban Pokok Penjualan'),
('OPEX_TOTAL', 'Total Operating Expenses', 'Total Beban Usaha', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 130, 0, 1, 'expense_negative', 'revenue', 'Total beban penjualan, umum, dan administrasi'),
('OPEX_SELLING', 'Selling & Marketing Expenses', 'Beban Penjualan & Pemasaran', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 131, 0, 0, 'expense_negative', 'revenue', 'Beban pemasaran, distribusi, dan penjualan'),
('OPEX_GA', 'General & Administrative Expenses', 'Beban Umum & Administrasi', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 132, 0, 0, 'expense_negative', 'revenue', 'Beban gaji, manajemen, dan administrasi umum'),
('EBIT', 'Operating Income (EBIT)', 'Laba Usaha', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 140, 1, 0, 'positive', 'revenue', 'Laba sebelum bunga dan pajak (EBIT)'),
('EBITDA', 'EBITDA', 'EBITDA', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 145, 0, 0, 'positive', 'revenue', 'Laba usaha ditambah depresiasi dan amortisasi'),
('OTHER_INC_EXP', 'Other Income / (Expenses)', 'Penghasilan / (Beban) Lain-Lain', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 150, 0, 1, 'positive', 'revenue', 'Penghasilan bunga, biaya keuangan, selisih kurs, dan bagian laba entitas asosiasi'),
('INTEREST_INCOME_NF', 'Interest Income', 'Pendapatan Bunga', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 151, 0, 0, 'positive', 'revenue', 'Pendapatan bunga dari kas dan penempatan'),
('FINANCE_COST', 'Finance / Interest Expense', 'Biaya Keuangan / Beban Bunga', 'income_statement', 'IS', 'non_financial', 'IDR', 'currency', 152, 0, 0, 'expense_negative', 'revenue', 'Beban bunga pinjaman dan obligasi'),
('EBT', 'Income Before Tax', 'Laba Sebelum Pajak', 'income_statement', 'IS', 'all', 'IDR', 'currency', 160, 1, 0, 'positive', 'revenue', 'Laba sebelum beban pajak penghasilan'),
('TAX_EXPENSE', 'Income Tax Expense', 'Beban Pajak Penghasilan', 'income_statement', 'IS', 'all', 'IDR', 'currency', 170, 0, 0, 'expense_negative', 'revenue', 'Beban pajak kini dan tangguhan'),
('NET_INCOME', 'Net Income', 'Laba Bersih Tahun Berjalan', 'income_statement', 'IS', 'all', 'IDR', 'currency', 180, 1, 0, 'positive', 'revenue', 'Laba bersih konsolidasian periode berjalan'),
('NCI_INCOME', 'Non-Controlling Interest', 'Hak Minoritas (Kepentingan Nonpengendali)', 'income_statement', 'IS', 'all', 'IDR', 'currency', 185, 0, 0, 'positive', 'revenue', 'Bagian laba yang diatribusikan ke kepentingan nonpengendali'),
('NET_INCOME_PARENT', 'Net Income Attributable to Parent', 'Laba Bersih Diatribusikan ke Pemilik Entitas Induk', 'income_statement', 'IS', 'all', 'IDR', 'currency', 190, 1, 0, 'positive', 'revenue', 'Laba bersih hak pemegang saham induk'),
('EPS_BASIC', 'Basic EPS', 'Laba per Saham Dasar (EPS)', 'income_statement', 'IS', 'all', 'IDR/sh', 'decimal', 195, 0, 0, 'positive', 'none', 'Laba bersih per saham dasar'),

-- Income Statement (Banking, Multifinance, Insurance)
('BANK_INT_INCOME', 'Interest Income', 'Pendapatan Bunga', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 100, 0, 0, 'positive', 'operating_income', 'Pendapatan bunga dari kredit, surat berharga, dan penempatan'),
('BANK_INT_EXPENSE', 'Interest Expense', 'Beban Bunga', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 105, 0, 0, 'expense_negative', 'operating_income', 'Beban bunga atas DPK dan pendanaan'),
('BANK_NII', 'Net Interest Income (NII)', 'Pendapatan Bunga Bersih (NII)', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 110, 1, 0, 'positive', 'operating_income', 'Pendapatan bunga dikurangi beban bunga'),
('BANK_NON_INT_INCOME', 'Non-Interest & Fee Income', 'Pendapatan Operasional Selain Bunga', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 120, 0, 0, 'positive', 'operating_income', 'Provisi, komisi, transaksi perdagangan, dan fee digital'),
('BANK_OPEX', 'Operating Expenses', 'Beban Operasional Lainnya', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 130, 0, 0, 'expense_negative', 'operating_income', 'Beban tenaga kerja, umum, dan operasional bank'),
('BANK_PPOP', 'Pre-Provision Operating Profit (PPOP)', 'Laba Operasional Sebelum Pencadangan (PPOP)', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 140, 1, 0, 'positive', 'operating_income', 'NII + Pendapatan Non-Bunga dikurangi Beban Operasional'),
('BANK_PROVISION', 'Provision for Credit Losses (CKPN)', 'Beban Pencadangan Kerugian Kredit (CKPN)', 'income_statement', 'IS', 'bank', 'IDR', 'currency', 150, 0, 0, 'expense_negative', 'operating_income', 'Pembentukan cadangan kerugian penurunan nilai kredit'),
('MF_FINANCING_INCOME', 'Financing Income', 'Pendapatan Pembiayaan', 'income_statement', 'IS', 'multifinance', 'IDR', 'currency', 100, 1, 0, 'positive', 'revenue', 'Pendapatan pembiayaan konsumen, sewa pembiayaan, dan anjak piutang'),
('MF_FUNDING_COST', 'Funding & Borrowing Costs', 'Beban Pendanaan & Bunga', 'income_statement', 'IS', 'multifinance', 'IDR', 'currency', 110, 0, 0, 'expense_negative', 'revenue', 'Beban bunga pinjaman bank dan obligasi multifinance'),
('INS_REVENUE', 'Insurance Revenue / Net Premiums', 'Pendapatan Asuransi / Premi Neto', 'income_statement', 'IS', 'insurance', 'IDR', 'currency', 100, 1, 0, 'positive', 'revenue', 'Pendapatan jasa asuransi (PSAK 117) / premi neto'),
('INS_SERVICE_EXP', 'Insurance Service / Claims Expense', 'Beban Jasa Asuransi & Klaim', 'income_statement', 'IS', 'insurance', 'IDR', 'currency', 110, 0, 0, 'expense_negative', 'revenue', 'Beban klaim, manfaat, dan akuisisi asuransi'),
('INS_INVEST_RESULT', 'Net Investment Result', 'Hasil Investasi Neto', 'income_statement', 'IS', 'insurance', 'IDR', 'currency', 120, 0, 0, 'positive', 'revenue', 'Pendapatan hasil investasi portofolio asuransi'),

-- Balance Sheet
('CASH_AND_EQUIV', 'Cash & Cash Equivalents', 'Kas & Setara Kas', 'balance_sheet', 'BS', 'all', 'IDR', 'currency', 201, 0, 0, 'positive', 'total_assets', 'Kas, bank, dan deposito berjangka <= 3 bulan'),
('ACCOUNTS_RECEIVABLE', 'Trade Receivables', 'Piutang Usaha', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 202, 0, 0, 'positive', 'total_assets', 'Piutang usaha bersih'),
('INVENTORIES', 'Inventories', 'Persediaan', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 203, 0, 0, 'positive', 'total_assets', 'Persediaan barang jadi, bahan baku, dan properti'),
('CURRENT_ASSETS', 'Total Current Assets', 'Total Aset Lancar', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 210, 1, 1, 'positive', 'total_assets', 'Jumlah aset lancar'),
('PPE_NET', 'Property, Plant & Equipment (Net)', 'Aset Tetap (Neto)', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 221, 0, 0, 'positive', 'total_assets', 'Aset tetap setelah akumulasi penyusutan'),
('INVESTMENT_PROPERTY', 'Investment Properties', 'Properti Investasi', 'balance_sheet', 'BS', 'property_reit', 'IDR', 'currency', 222, 0, 0, 'positive', 'total_assets', 'Mal, gedung kantor, dan properti sewa'),
('BANK_GROSS_LOANS', 'Gross Loans', 'Kredit Yang Diberikan (Bruto)', 'balance_sheet', 'BS', 'bank', 'IDR', 'currency', 215, 0, 0, 'positive', 'total_assets', 'Total kredit bruto yang disalurkan'),
('BANK_ALLOWANCE', 'Allowance for Credit Losses', 'Cadangan Kerugian Penurunan Nilai (CKPN)', 'balance_sheet', 'BS', 'bank', 'IDR', 'currency', 216, 0, 0, 'expense_negative', 'total_assets', 'Saldo CKPN pada neraca'),
('BANK_EARNING_ASSETS', 'Average / Total Earning Assets', 'Aset Produktif', 'balance_sheet', 'BS', 'bank', 'IDR', 'currency', 218, 0, 0, 'positive', 'total_assets', 'Total aset produktif penghasil bunga'),
('MF_RECEIVABLES', 'Financing Receivables', 'Piutang Pembiayaan', 'balance_sheet', 'BS', 'multifinance', 'IDR', 'currency', 215, 0, 0, 'positive', 'total_assets', 'Piutang pembiayaan konsumen neto'),
('TOTAL_ASSETS', 'Total Assets', 'Total Aset', 'balance_sheet', 'BS', 'all', 'IDR', 'currency', 230, 1, 0, 'positive', 'total_assets', 'Jumlah seluruh aset'),
('CURRENT_LIABILITIES', 'Total Current Liabilities', 'Total Liabilitas Jangka Pendek', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 240, 1, 0, 'positive', 'total_assets', 'Jumlah liabilitas jangka pendek'),
('TOTAL_DEBT', 'Total Interest-Bearing Debt', 'Total Utang Berbunga', 'balance_sheet', 'BS', 'non_financial', 'IDR', 'currency', 245, 0, 0, 'positive', 'total_assets', 'Pinjaman bank jangka pendek/panjang, obligasi, dan liabilitas sewa'),
('BANK_DEPOSITS', 'Total Customer Deposits (DPK)', 'Dana Pihak Ketiga (DPK)', 'balance_sheet', 'BS', 'bank', 'IDR', 'currency', 242, 0, 0, 'positive', 'total_assets', 'Giro, tabungan, dan deposito nasabah'),
('BANK_CASA', 'CASA (Current + Savings Deposits)', 'Dana Murah (CASA)', 'balance_sheet', 'BS', 'bank', 'IDR', 'currency', 243, 0, 0, 'positive', 'total_assets', 'Total giro dan tabungan'),
('INS_LIABILITIES', 'Insurance Contract Liabilities', 'Liabilitas Kontrak Asuransi', 'balance_sheet', 'BS', 'insurance', 'IDR', 'currency', 242, 0, 0, 'positive', 'total_assets', 'Cadangan teknis dan liabilitas kontrak asuransi'),
('TOTAL_LIABILITIES', 'Total Liabilities', 'Total Liabilitas', 'balance_sheet', 'BS', 'all', 'IDR', 'currency', 250, 1, 0, 'positive', 'total_assets', 'Jumlah seluruh liabilitas'),
('TOTAL_EQUITY', 'Total Equity', 'Total Ekuitas', 'balance_sheet', 'BS', 'all', 'IDR', 'currency', 260, 1, 0, 'positive', 'total_assets', 'Jumlah ekuitas konsolidasian'),
('EQUITY_PARENT', 'Equity Attributable to Parent', 'Ekuitas Diatribusikan ke Pemilik Induk', 'balance_sheet', 'BS', 'all', 'IDR', 'currency', 265, 0, 0, 'positive', 'total_assets', 'Ekuitas pemegang saham induk'),
('SHARES_OUTSTANDING', 'Shares Outstanding', 'Jumlah Saham Beredar', 'balance_sheet', 'BS', 'all', 'shares', 'integer', 270, 0, 0, 'positive', 'none', 'Jumlah lembar saham beredar penuh'),

-- Cash Flow
('OCF', 'Operating Cash Flow', 'Arus Kas Dari Aktivitas Operasi', 'cash_flow', 'CF', 'all', 'IDR', 'currency', 310, 1, 0, 'positive', 'revenue', 'Kas bersih diperoleh dari / (digunakan untuk) aktivitas operasi'),
('CAPEX', 'Capital Expenditure (CapEx)', 'Belanja Modal (CapEx)', 'cash_flow', 'CF', 'all', 'IDR', 'currency', 320, 0, 0, 'expense_negative', 'revenue', 'Perolehan aset tetap dan aset takberwujud'),
('ICF', 'Investing Cash Flow', 'Arus Kas Dari Aktivitas Investasi', 'cash_flow', 'CF', 'all', 'IDR', 'currency', 330, 1, 0, 'positive', 'revenue', 'Kas bersih dari aktivitas investasi'),
('DIVIDENDS_PAID', 'Dividends Paid', 'Pembayaran Dividen Kas', 'cash_flow', 'CF', 'all', 'IDR', 'currency', 340, 0, 0, 'expense_negative', 'revenue', 'Kas dibayarkan untuk dividen pemegang saham'),
('CFF', 'Financing Cash Flow', 'Arus Kas Dari Aktivitas Pendanaan', 'cash_flow', 'CF', 'all', 'IDR', 'currency', 350, 1, 0, 'positive', 'revenue', 'Kas bersih dari aktivitas pendanaan'),
('FCF', 'Free Cash Flow (FCF)', 'Arus Kas Bebas (FCF)', 'cash_flow', 'CF', 'non_financial', 'IDR', 'currency', 360, 1, 0, 'positive', 'revenue', 'Arus Kas Operasi dikurangi Belanja Modal (CapEx)'),

-- Core Ratios & DuPont
('GROSS_MARGIN', 'Gross Profit Margin', 'Margin Laba Kotor (GPM)', 'ratio', 'RATIO', 'non_financial', '%', 'percent', 401, 0, 0, 'positive', 'none', 'Laba Kotor / Total Pendapatan'),
('OP_MARGIN', 'Operating Margin (EBIT)', 'Margin Laba Usaha (OPM)', 'ratio', 'RATIO', 'non_financial', '%', 'percent', 402, 0, 0, 'positive', 'none', 'Laba Usaha / Total Pendapatan'),
('EBITDA_MARGIN', 'EBITDA Margin', 'Margin EBITDA', 'ratio', 'RATIO', 'non_financial', '%', 'percent', 403, 0, 0, 'positive', 'none', 'EBITDA / Total Pendapatan'),
('NET_MARGIN', 'Net Profit Margin (NPM)', 'Margin Laba Bersih (NPM)', 'ratio', 'RATIO', 'all', '%', 'percent', 404, 0, 0, 'positive', 'none', 'Laba Bersih / Pendapatan (atau Total Op. Income untuk Bank)'),
('ROE', 'Return on Equity (ROE)', 'ROE (Imbal Hasil Ekuitas)', 'ratio', 'DUPONT', 'all', '%', 'percent', 410, 0, 0, 'positive', 'none', 'Laba Bersih / Rata-Rata Ekuitas'),
('ROA', 'Return on Assets (ROA)', 'ROA (Imbal Hasil Aset)', 'ratio', 'RATIO', 'all', '%', 'percent', 411, 0, 0, 'positive', 'none', 'Laba Bersih / Rata-Rata Aset'),
('CURRENT_RATIO', 'Current Ratio', 'Rasio Lancar (Current Ratio)', 'ratio', 'RATIO', 'non_financial', 'x', 'ratio', 420, 0, 0, 'positive', 'none', 'Aset Lancar / Liabilitas Jangka Pendek'),
('DER', 'Debt to Equity Ratio (DER)', 'Rasio Utang terhadap Ekuitas (DER)', 'ratio', 'RATIO', 'non_financial', 'x', 'ratio', 430, 0, 0, 'positive', 'none', 'Total Utang Berbunga / Total Ekuitas'),
('NET_DEBT', 'Net Debt', 'Utang Bersih (Net Debt)', 'ratio', 'RATIO', 'non_financial', 'IDR', 'currency', 431, 0, 0, 'positive', 'none', 'Total Utang Berbunga dikurangi Kas & Setara Kas'),
('NET_DEBT_EBITDA', 'Net Debt / EBITDA', 'Utang Bersih / EBITDA', 'ratio', 'RATIO', 'non_financial', 'x', 'multiple', 432, 0, 0, 'positive', 'none', 'Net Debt dibagi EBITDA'),
('INTEREST_COVERAGE', 'Interest Coverage Ratio', 'Rasio Cakupan Bunga (ICR)', 'ratio', 'RATIO', 'non_financial', 'x', 'ratio', 433, 0, 0, 'positive', 'none', 'Laba Usaha (EBIT) / Biaya Keuangan'),
('ASSET_TURNOVER', 'Asset Turnover', 'Perputaran Aset (Asset Turnover)', 'ratio', 'DUPONT', 'all', 'x', 'ratio', 440, 0, 0, 'positive', 'none', 'Pendapatan / Rata-Rata Total Aset'),
('EQUITY_MULTIPLIER', 'Equity Multiplier', 'Pengganda Ekuitas (Equity Multiplier)', 'ratio', 'DUPONT', 'all', 'x', 'ratio', 441, 0, 0, 'positive', 'none', 'Rata-Rata Total Aset / Rata-Rata Ekuitas'),
('OCF_TO_NI', 'OCF / Net Income', 'Kualitas Kas Laba (OCF / Laba Bersih)', 'ratio', 'RATIO', 'all', 'x', 'ratio', 450, 0, 0, 'positive', 'none', 'Arus Kas Operasi dibagi Laba Bersih'),
('BANK_NIM', 'Net Interest Margin (NIM)', 'Margin Bunga Bersih (NIM)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 460, 0, 0, 'positive', 'none', 'NII / Rata-Rata Aset Produktif'),
('BANK_LDR', 'Loan-to-Deposit Ratio (LDR)', 'Rasio Kredit terhadap DPK (LDR)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 461, 0, 0, 'positive', 'none', 'Kredit Bruto / Dana Pihak Ketiga (DPK)'),
('BANK_CASA_RATIO', 'CASA Ratio', 'Rasio Dana Murah (CASA)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 462, 0, 0, 'positive', 'none', 'CASA / Dana Pihak Ketiga (DPK)'),
('BANK_CIR', 'Cost-to-Income Ratio (CIR)', 'Rasio Efisiensi (CIR / BOPO)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 463, 0, 0, 'positive', 'none', 'Beban Operasional / (NII + Pendapatan Non-Bunga)'),
('BANK_NPL', 'NPL Gross', 'Rasio Kredit Bermasalah (NPL Gross)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 464, 0, 0, 'positive', 'none', 'Kredit bermasalah bruto terhadap total kredit'),
('BANK_CAR', 'Capital Adequacy Ratio (CAR)', 'Rasio Kecukupan Modal (CAR)', 'banking_kpi', 'RATIO', 'bank', '%', 'percent', 465, 0, 0, 'positive', 'none', 'Kewajiban Penyediaan Modal Minimum (KPMM / CAR)')
ON CONFLICT(metric_code) DO UPDATE SET
  label_id = COALESCE(excluded.label_id, metric_dictionary.label_id),
  statement_group = COALESCE(excluded.statement_group, metric_dictionary.statement_group),
  archetype_scope = excluded.archetype_scope,
  display_order = excluded.display_order,
  is_subtotal = excluded.is_subtotal,
  is_expandable = excluded.is_expandable,
  sign_convention = excluded.sign_convention,
  percentage_basis = excluded.percentage_basis;

-- Link child line items to parent rows for expandable hierarchy
UPDATE metric_dictionary SET parent_metric_code = 'OPEX_TOTAL' WHERE metric_code IN ('OPEX_SELLING', 'OPEX_GA');
UPDATE metric_dictionary SET parent_metric_code = 'OTHER_INC_EXP' WHERE metric_code IN ('INTEREST_INCOME_NF', 'FINANCE_COST');
UPDATE metric_dictionary SET parent_metric_code = 'CURRENT_ASSETS' WHERE metric_code IN ('CASH_AND_EQUIV', 'ACCOUNTS_RECEIVABLE', 'INVENTORIES');
