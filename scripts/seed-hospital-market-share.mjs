import path from "path";
import { getPlatformProxy } from "wrangler";

const NOW = new Date().toISOString();

const ISSUERS = [
  { ticker: "SILO", id: "idx_silo", brand: "Siloam Hospitals", group: "core", excluded: false, rev23: 11191.0, rev24: 12208.0, rev25: 12847.0, rs: 41, opBeds: 4310, maxBeds: 7906, opVisits: 4350035, rounded: false, spec: "MRCCC Oncology, 4 RS dengan Oncology CoE, 6 LINAC, 2 PET-CT, cardiovascular, neuroscience, orthopedic", loc: "Nasional (Jabodetabek, Jawa, Sumatera, Kalimantan, Sulawesi, Bali, NTT, Maluku)" },
  { ticker: "HEAL", id: "idx_heal", brand: "Hermina Hospitals", group: "core", excluded: false, rev23: 5784.0, rev24: 6717.0, rev25: 7133.5, rs: 52, opBeds: 8666, maxBeds: null, opVisits: 8987107, rounded: false, spec: "Ibu & Anak, Oncology, Fertility, Stroke Center, Robotic Rehabilitation", loc: "Nasional (Jabodetabek, Jawa, Sumatera, Kalimantan, Sulawesi, IKN)" },
  { ticker: "MIKA", id: "idx_mika", brand: "Mitra Keluarga", group: "core", excluded: false, rev23: 4264.28, rev24: 4874.37, rev25: 5368.32, rs: 32, opBeds: 4248, maxBeds: 5161, opVisits: 2900000, rounded: true, spec: "MIRACLE Oncology, HAVE Cardiology, BINAR Brain & Spine, Orthopedic, Urology, Digestive, MBrio IVF", loc: "Jabodetabek, Jawa Barat, Jawa Tengah, Jawa Timur" },
  { ticker: "SRAJ", id: "idx_sraj", brand: "Mayapada Healthcare", group: "core", excluded: false, rev23: 2503.17, rev24: 2340.43, rev25: 2589.44, rs: 7, opBeds: 864, maxBeds: null, opVisits: 651871, rounded: false, spec: "Oncology, Tahir Neuroscience, Tahir Uro-Nephrology, Cardiovascular, Gastrohepatology, Autoimmune", loc: "Jakarta, Tangerang, Bogor, Bandung, Surabaya, Nusantara/IKN" },
  { ticker: "PRAY", id: "idx_pray", brand: "Primaya Hospital", group: "core", excluded: false, rev23: 1839.2, rev24: 2103.06, rev25: 2436.37, rs: 20, opBeds: null, maxBeds: 3000, opVisits: 1884238, rounded: false, spec: "Cancer Center, Heart & Vascular, Brain & Spine, Urology, Orthopedic, EyeQu, Smart Fertility", loc: "Jabodetabek, Jawa, Sumatera, Kalimantan, Sulawesi" },
  { ticker: "SAME", id: "idx_same", brand: "EMC Healthcare", group: "core", excluded: false, rev23: 1531.66, rev24: 1706.38, rev25: 1861.97, rs: 8, opBeds: null, maxBeds: 1428, opVisits: 729578, rounded: false, spec: "Oncology, PET/CT, Cardiovascular, Neuroscience, Orthopedic, Digestive, Urology", loc: "Jabodetabek & Jawa Barat (termasuk RSGK Kedoya & Cibitung)" },
  { ticker: "BMHS", id: "idx_bmhs", brand: "Bundamedik", group: "extended", excluded: false, rev23: null, rev24: null, rev25: 1614.34, rs: null, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "Bunda, Morula IVF, Robotic Surgery, Genomic Testing, Diagnostics", loc: "Jakarta, Padang, Palembang, Bali & jejaring Morula IVF / DGNS" },
  { ticker: "MTMH", id: "idx_mtmh", brand: "Murni Teguh Hospitals", group: "extended", excluded: false, rev23: null, rev24: null, rev25: 1360.0, rs: 11, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "Oncology, Cardiovascular, Stem Cell", loc: "Sumatera Utara (Medan), Jakarta, Tangerang, Bandung, Bali" },
  { ticker: "RSGK", id: "idx_rsgk", brand: "Grha Hospitals", group: "subsidiary", excluded: true, rev23: null, rev24: null, rev25: 470.0, rs: 2, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "Grha Kedoya, Cibitung, layanan spesialis EMC", loc: "Jakarta Barat (Kedoya) & Bekasi/Cibitung (terkonsolidasi SAME)" },
  { ticker: "JECX", id: "idx_jecx", brand: "JEC Eye Hospitals & Clinics", group: "extended", excluded: false, rev23: null, rev24: null, rev25: 926.76, rs: 5, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "Ophthalmology, Cataract, Retina, LASIK/SMILE", loc: "Jakarta, Bekasi, Surabaya, Semarang, Makassar" },
  { ticker: "DKHH", id: "idx_dkhh", brand: "DKH Hospitals", group: "extended", excluded: false, rev23: null, rev24: null, rev25: null, rs: 3, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "General Hospital, ICU, NICU, PICU", loc: "Jawa Barat & sekitarnya" },
  { ticker: "RSCH", id: "idx_rsch", brand: "Charlie Hospital", group: "extended", excluded: false, rev23: null, rev24: null, rev25: 114.4, rs: null, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "General Hospital", loc: "Semarang / Kendal & Demak, Jawa Tengah" },
  { ticker: "CARE", id: "idx_care", brand: "Metro Healthcare", group: "extended", excluded: false, rev23: null, rev24: null, rev25: null, rs: null, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "General Hospital Network", loc: "Jabodetabek & regional" },
  { ticker: "PRIM", id: "idx_prim", brand: "Royal Prima", group: "extended", excluded: false, rev23: null, rev24: null, rev25: null, rs: null, opBeds: null, maxBeds: null, opVisits: null, rounded: false, spec: "General Hospital Network", loc: "Medan, Jambi & sekitarnya" },
];

async function main() {
  const { env, dispose } = await getPlatformProxy({
    persist: { path: path.join(process.cwd(), ".cloudflare", "state", "v3") },
  });

  // Ensure market share tables exist
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS market_definitions (
        id TEXT PRIMARY KEY,
        sector_code TEXT,
        product_category TEXT NOT NULL,
        product_name TEXT NOT NULL,
        region TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        unit TEXT NOT NULL,
        market_scope TEXT NOT NULL DEFAULT 'full_market',
        market_definition_text TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS market_total_observations (
        id TEXT PRIMARY KEY,
        market_definition_id TEXT NOT NULL REFERENCES market_definitions(id) ON DELETE CASCADE,
        period_label TEXT NOT NULL,
        period_end TEXT NOT NULL,
        total_value REAL,
        unit TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        market_scope TEXT NOT NULL DEFAULT 'full_market',
        is_estimate INTEGER NOT NULL DEFAULT 0,
        estimate_basis TEXT,
        source_name TEXT NOT NULL,
        source_url TEXT,
        published_date TEXT,
        methodology_note TEXT,
        updated_at TEXT NOT NULL
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS company_market_observations (
        id TEXT PRIMARY KEY,
        company_id TEXT REFERENCES companies(id) ON DELETE CASCADE,
        ticker TEXT,
        entity_name TEXT NOT NULL,
        market_definition_id TEXT NOT NULL REFERENCES market_definitions(id) ON DELETE CASCADE,
        period_label TEXT NOT NULL,
        period_end TEXT NOT NULL,
        value REAL,
        reported_share_pct REAL,
        unit TEXT NOT NULL,
        measurement_basis TEXT NOT NULL,
        is_estimate INTEGER NOT NULL DEFAULT 0,
        estimate_basis TEXT,
        exclude_from_peer_sum INTEGER NOT NULL DEFAULT 0,
        source_name TEXT NOT NULL,
        source_url TEXT,
        published_date TEXT,
        methodology_note TEXT,
        updated_at TEXT NOT NULL
      )`
    ),
  ]);

  const stmts = [];

  // 1. Seed 4 Hospital Market Definitions
  const defs = [
    {
      id: "mkt_id_hospital_rev_core",
      cat: "Layanan Rumah Sakit",
      name: "Pendapatan RS — Core Listed Peers",
      region: "Indonesia",
      basis: "revenue",
      unit: "Rp miliar",
      scope: "covered_peers_only",
      text: "Listed Peer Revenue Share pada 6 emiten rumah sakit inti IDX (SILO, HEAL, MIKA, SRAJ, PRAY, SAME). Bukan pangsa pasar nasional.",
    },
    {
      id: "mkt_id_hospital_rev_ext",
      cat: "Layanan Rumah Sakit",
      name: "Pendapatan RS — Extended Listed Peers",
      region: "Indonesia",
      basis: "revenue",
      unit: "Rp miliar",
      scope: "covered_peers_only",
      text: "Listed Peer Revenue Share pada kelompok Extended Peers IDX FY 2025 (RSGK dikecualikan karena konsolidasi SAME).",
    },
    {
      id: "mkt_id_hospital_units_nat",
      cat: "Jaringan Rumah Sakit",
      name: "Jumlah Unit Rumah Sakit Nasional",
      region: "Indonesia",
      basis: "units",
      unit: "RS",
      scope: "full_market",
      text: "Estimated Unit Share terhadap estimasi awal 3.288 rumah sakit nasional (wajib verifikasi Kemenkes). RSGK dikecualikan karena konsolidasi SAME.",
    },
    {
      id: "mkt_id_hospital_outpatient_core",
      cat: "Volume Pasien RS",
      name: "Kunjungan Rawat Jalan (Outpatient Visits) — Core Peers",
      region: "Indonesia",
      basis: "volume",
      unit: "kunjungan",
      scope: "covered_peers_only",
      text: "Listed Peer Share kunjungan rawat jalan pada 6 Core Peers FY 2025 (total awal 19.502.829 kunjungan; MIKA angka pembulatan*).",
    },
  ];

  for (const d of defs) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO market_definitions
          (id, sector_code, product_category, product_name, region, measurement_basis, unit, market_scope, market_definition_text, updated_at)
         VALUES (?, '35', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           product_category = excluded.product_category,
           product_name = excluded.product_name,
           market_scope = excluded.market_scope,
           market_definition_text = excluded.market_definition_text,
           updated_at = excluded.updated_at`
      ).bind(d.id, d.cat, d.name, d.region, d.basis, d.unit, d.scope, d.text, NOW)
    );
  }

  // 2. Seed Market Total Observations
  const totals = [
    ["mto_hosp_rev_core_2023", "mkt_id_hospital_rev_core", "FY2023", "2023-12-31", 27113.31, "Rp miliar", "revenue", "covered_peers_only", 0, null, "Dataset Riset Industri RS Indonesia (Core Peers FY2023)", "Total 6 Core Peers FY2023"],
    ["mto_hosp_rev_core_2024", "mkt_id_hospital_rev_core", "FY2024", "2024-12-31", 29949.24, "Rp miliar", "revenue", "covered_peers_only", 0, null, "Dataset Riset Industri RS Indonesia (Core Peers FY2024)", "Total 6 Core Peers FY2024"],
    ["mto_hosp_rev_core_2025", "mkt_id_hospital_rev_core", "FY2025", "2025-12-31", 32236.60, "Rp miliar", "revenue", "covered_peers_only", 0, null, "Dataset Riset Industri RS Indonesia (Core Peers FY2025)", "Total 6 Core Peers FY2025"],
    ["mto_hosp_rev_ext_2025", "mkt_id_hospital_rev_ext", "FY2025", "2025-12-31", 36252.10, "Rp miliar", "revenue", "covered_peers_only", 0, null, "Dataset Riset Industri RS Indonesia (Extended Peers FY2025)", "Total Extended Peers FY2025 (RSGK excluded)"],
    ["mto_hosp_units_nat_2025", "mkt_id_hospital_units_nat", "FY2025", "2025-12-31", 3288, "RS", "units", "full_market", 1, "Estimasi awal 3.288 RS nasional — perlu verifikasi Kemenkes", "Estimasi Awal Kemenkes / Dataset Riset RS Indonesia", "Wajib verifikasi tahun, klasifikasi & status operasional Kemenkes"],
    ["mto_hosp_outpatient_2025", "mkt_id_hospital_outpatient_core", "FY2025", "2025-12-31", 19502829, "kunjungan", "volume", "covered_peers_only", 1, "MIKA menggunakan angka pembulatan 2.900.000*", "Dataset Riset Industri RS Indonesia (Core Peers FY2025)", "Total kunjungan rawat jalan 6 Core Peers FY2025"],
  ];

  for (const t of totals) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO market_total_observations
          (id, market_definition_id, period_label, period_end, total_value, unit, measurement_basis, market_scope, is_estimate, estimate_basis, source_name, methodology_note, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           total_value = excluded.total_value,
           is_estimate = excluded.is_estimate,
           estimate_basis = excluded.estimate_basis,
           methodology_note = excluded.methodology_note,
           updated_at = excluded.updated_at`
      ).bind(...t, NOW)
    );
  }

  // 3. Seed Company Market Observations & Company Assets for all 14 hospital companies
  let obsCount = 0;
  let assetCount = 0;

  for (const h of ISSUERS) {
    // Core Peers 2023-2025
    if (h.group === "core") {
      for (const [yr, end, val] of [
        ["FY2023", "2023-12-31", h.rev23],
        ["FY2024", "2024-12-31", h.rev24],
        ["FY2025", "2025-12-31", h.rev25],
      ]) {
        if (val !== null) {
          obsCount++;
          stmts.push(
            env.DB.prepare(
              `INSERT INTO company_market_observations
                (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, methodology_note, updated_at)
               VALUES (?, ?, ?, ?, 'mkt_id_hospital_rev_core', ?, ?, ?, NULL, 'Rp miliar', 'revenue', 0, NULL, 0, 'Dataset Riset Industri RS Indonesia', 'Listed Peer Revenue Share (Core Peers)', ?)
               ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
            ).bind(`cmo_${h.ticker.toLowerCase()}_rev_core_${yr.toLowerCase()}`, h.id, h.ticker, h.brand, yr, end, val, NOW)
          );
        }
      }
    }

    // Extended Peers FY2025 (including RSGK with exclude_from_peer_sum = 1)
    if (h.rev25 !== null) {
      obsCount++;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO company_market_observations
            (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, methodology_note, updated_at)
           VALUES (?, ?, ?, ?, 'mkt_id_hospital_rev_ext', 'FY2025', '2025-12-31', ?, NULL, 'Rp miliar', 'revenue', 0, NULL, ?, 'Dataset Riset Industri RS Indonesia', ?, ?)
           ON CONFLICT(id) DO UPDATE SET value = excluded.value, exclude_from_peer_sum = excluded.exclude_from_peer_sum, updated_at = excluded.updated_at`
        ).bind(
          `cmo_${h.ticker.toLowerCase()}_rev_ext_fy2025`,
          h.id,
          h.ticker,
          h.brand,
          h.rev25,
          h.excluded ? 1 : 0,
          h.excluded ? "Excluded: terkonsolidasi penuh dalam SAME" : "Listed Peer Revenue Share (Extended Peers)",
          NOW
        )
      );
    }

    // National Units FY2025
    if (h.rs !== null) {
      obsCount++;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO company_market_observations
            (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, methodology_note, updated_at)
           VALUES (?, ?, ?, ?, 'mkt_id_hospital_units_nat', 'FY2025', '2025-12-31', ?, NULL, 'RS', 'units', 0, NULL, ?, 'Dataset Riset Industri RS Indonesia', ?, ?)
           ON CONFLICT(id) DO UPDATE SET value = excluded.value, exclude_from_peer_sum = excluded.exclude_from_peer_sum, updated_at = excluded.updated_at`
        ).bind(
          `cmo_${h.ticker.toLowerCase()}_units_fy2025`,
          h.id,
          h.ticker,
          h.brand,
          h.rs,
          h.excluded ? 1 : 0,
          h.excluded ? "Excluded: 2 RS RSGK sudah termasuk dalam 8 RS SAME" : "Estimated Unit Share terhadap 3.288 RS nasional",
          NOW
        )
      );
    }

    // Outpatient Visits FY2025
    if (h.opVisits !== null) {
      obsCount++;
      stmts.push(
        env.DB.prepare(
          `INSERT INTO company_market_observations
            (id, company_id, ticker, entity_name, market_definition_id, period_label, period_end, value, reported_share_pct, unit, measurement_basis, is_estimate, estimate_basis, exclude_from_peer_sum, source_name, methodology_note, updated_at)
           VALUES (?, ?, ?, ?, 'mkt_id_hospital_outpatient_core', 'FY2025', '2025-12-31', ?, NULL, 'kunjungan', 'volume', ?, ?, 0, 'Dataset Riset Industri RS Indonesia', 'Kunjungan rawat jalan FY 2025 (Core Peers)', ?)
           ON CONFLICT(id) DO UPDATE SET value = excluded.value, is_estimate = excluded.is_estimate, updated_at = excluded.updated_at`
        ).bind(
          `cmo_${h.ticker.toLowerCase()}_outpatient_fy2025`,
          h.id,
          h.ticker,
          h.brand,
          h.opVisits,
          h.rounded ? 1 : 0,
          h.rounded ? "Angka pembulatan dari riset (~2,90 juta)" : null,
          NOW
        )
      );
    }

    // Seed Hospital Network Business Asset into company_assets
    assetCount++;
    const capVal = h.opBeds ?? h.maxBeds ?? h.rs ?? null;
    const capUnit = h.opBeds ? "operating beds" : h.maxBeds ? "capacity beds" : h.rs ? "hospitals" : null;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO company_assets
          (id, company_id, asset_code, asset_name, asset_type, sector_module, commodity_or_focus, status, province, capacity_value, capacity_unit, source_name, as_of_date, notes, updated_at)
         VALUES (?, ?, ?, ?, 'hospital_network', 'healthcare', ?, 'operating', ?, ?, ?, 'Dataset Riset Industri RS Indonesia', '2025-12-31', ?, ?)
         ON CONFLICT(company_id, asset_code) DO UPDATE SET
           asset_name = excluded.asset_name,
           commodity_or_focus = excluded.commodity_or_focus,
           capacity_value = excluded.capacity_value,
           capacity_unit = excluded.capacity_unit,
           notes = excluded.notes,
           updated_at = excluded.updated_at`
      ).bind(
        `asset_${h.ticker.toLowerCase()}_hospital_network`,
        h.id,
        `${h.ticker}_NETWORK_2025`,
        `Jaringan ${h.brand}${h.rs ? ` (${h.rs} RS)` : ""}`,
        h.spec,
        h.loc,
        capVal,
        capUnit,
        `Peer Group: ${h.group.toUpperCase()}. ${h.excluded ? "Terkonsolidasi penuh dalam SAME (excluded dari agregasi peer). " : ""}Spesialisasi: ${h.spec}.`,
        NOW
      )
    );
  }

  // Execute in chunks of 30 statements
  for (let i = 0; i < stmts.length; i += 30) {
    await env.DB.batch(stmts.slice(i, i + 30));
  }

  const verify = await env.DB.prepare(
    `SELECT
      (SELECT COUNT(*) FROM market_definitions) AS defs,
      (SELECT COUNT(*) FROM market_total_observations) AS totals,
      (SELECT COUNT(*) FROM company_market_observations) AS obs,
      (SELECT COUNT(*) FROM company_assets WHERE asset_type = 'hospital_network') AS assets`
  ).first();

  console.log("SEED_RESULT:", JSON.stringify({ obsCount, assetCount, verify }));
  await dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
