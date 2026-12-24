"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Clock, Database, Info, TrendingUp } from "lucide-react";
import { formatTilePct } from "@/lib/sector-tiles";
import {
  formatRatioMetricValue,
  type SectorWorkstationData,
  type WorkstationDriverItem,
  type WorkstationTransmissionItem,
} from "@/lib/sector-workstation";

function directionBadgeClass(direction: string): string {
  const d = direction.toLowerCase();
  if (d.includes("pos")) return "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]";
  if (d.includes("neg")) return "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]";
  return "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
}

function directionLabel(direction: string): string {
  const d = direction.toLowerCase();
  if (d.includes("pos")) return "Positif";
  if (d.includes("neg")) return "Negatif";
  return "Campuran";
}

function formatDriverNumber(val: number | null, unit: string): string {
  if (val === null || !Number.isFinite(val)) return "Belum ada observasi";
  const u = unit.toLowerCase();
  if (u.includes("%")) return `${val.toFixed(2)}%`;
  if (Math.abs(val) >= 1000) return val.toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return val.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

function DriverSparklineSvg({ points }: { points: { date: string; value: number }[] }) {
  if (points.length < 2) {
    return (
      <div className="flex h-10 items-center justify-center rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-2 text-[10px] text-[#64748B]">
        Belum ada histori
      </div>
    );
  }

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 128;
  const height = 36;
  const pad = 3;

  const coords = points.map((p, idx) => {
    const x = pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((p.value - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const delta = values[values.length - 1] - values[0];
  const stroke = delta > 0 ? "#23856D" : delta < 0 ? "#C65353" : "#3973B9";

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-10 w-32 shrink-0 overflow-visible"
      role="img"
      aria-label={`Tren historis ${points.length} titik observasi`}
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
      />
    </svg>
  );
}

export function SectorDriversTab({
  sectorCode,
  sectorName,
  drivers,
  transmissions,
}: {
  sectorCode: string;
  sectorName: string;
  drivers: WorkstationDriverItem[];
  transmissions: WorkstationTransmissionItem[];
}) {
  return (
    <div className="space-y-5">
      {/* Driver Makro & Struktural */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#172B4D]">
              Driver Makro &amp; Struktural Sektor ({drivers.length})
            </h2>
            <p className="text-[11.5px] text-[#64748B]">
              Nilai observasi terakhir, satuan, tanggal, sumber, dan tren historis aktual D1 untuk {sectorName}.
            </p>
          </div>
          <Link
            href={`/drivers?sector=${encodeURIComponent(sectorCode)}`}
            className="text-[12px] font-medium text-[#3973B9] hover:underline"
          >
            Buka Repositori Driver Lengkap →
          </Link>
        </div>

        {drivers.length === 0 ? (
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 text-center text-[12px] text-[#64748B]">
            Belum ada driver makro yang ditautkan ke sektor {sectorName}.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {drivers.map((d) => (
              <article
                key={d.driverCode}
                className="flex flex-col justify-between rounded-lg border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#3973B9]"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#294765]">
                          L{d.layer}
                        </span>
                        <span className="text-[10.5px] font-medium text-[#64748B]">
                          {d.category}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${directionBadgeClass(
                            d.impactDirection
                          )}`}
                        >
                          {directionLabel(d.impactDirection)}
                        </span>
                      </div>
                      <Link
                        href={`/drivers/${d.driverCode}`}
                        className="mt-1 inline-block text-[13.5px] font-semibold text-[#172B4D] hover:text-[#3973B9] hover:underline"
                      >
                        {d.driverName}
                      </Link>
                    </div>

                    <DriverSparklineSvg points={d.sparkline} />
                  </div>

                  {/* Latest Observation Row */}
                  <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 tabular-nums">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-[#64748B]">
                        Observasi Terakhir
                      </span>
                      <div className="text-[15px] font-bold text-[#172B4D]">
                        {formatDriverNumber(d.latestValue, d.unit)}{" "}
                        {d.latestValue !== null && d.unit && !d.unit.includes("%") && (
                          <span className="text-[11px] font-normal text-[#64748B]">
                            {d.unit}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-[10.5px] text-[#64748B]">
                      <div>{d.latestDate ? `Tgl: ${d.latestDate}` : "Belum ada data"}</div>
                      <div>{d.sourceName ?? "Sumber internal riset"}</div>
                    </div>
                  </div>

                  {(d.analyticalNote || d.scenarioText) && (
                    <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#475569]">
                      {d.scenarioText || d.analyticalNote}
                    </p>
                  )}

                  {d.impactChannels && (
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px]">
                      {(
                        [
                          ["revenue", "Pendapatan"],
                          ["cost", "Biaya"],
                          ["balanceSheet", "Neraca"],
                          ["valuation", "Valuasi"],
                        ] as const
                      ).map(([k, lbl]) => {
                        const dir = d.impactChannels?.[k];
                        if (!dir || dir === "neutral") return null;
                        const cls =
                          dir === "positive"
                            ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]"
                            : dir === "negative"
                              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                              : "border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]";
                        return (
                          <span key={k} className={`rounded border px-1.5 py-0.5 font-semibold ${cls}`}>
                            {lbl} {dir === "positive" ? "+" : dir === "negative" ? "−" : "±"}
                          </span>
                        );
                      })}
                      {d.subIndustryScope && (
                        <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-medium text-[#475569]">
                          Sub: {d.subIndustryScope}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[10.5px] text-[#64748B]">
                  <span>
                    {d.targetMetricText ? `Target: ${d.targetMetricText}` : `Frekuensi: ${d.frequency}`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#294765]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {d.lagText ?? `${d.observationCount} obs. tersimpan`}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Jalur Transmisi */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-4">
        <h2 className="text-[14px] font-semibold text-[#172B4D]">
          Jalur Transmisi Makro ke Laba &amp; Metrik ({transmissions.length})
        </h2>
        <p className="mt-0.5 text-[11.5px] text-[#64748B]">
          Mekanisme transmisi dari perubahan makro/industri menuju kinerja keuangan emiten beserta estimasi lag kuartalan.
        </p>

        {transmissions.length === 0 ? (
          <p className="mt-3 rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-[12px] text-[#64748B]">
            Belum ada jalur transmisi tingkat sektor yang dipetakan untuk {sectorName}.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {transmissions.map((t) => (
              <div
                key={String(t.id)}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[12px]"
              >
                <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#172B4D]">
                  <Link
                    href={`/drivers/${t.sourceDriverCode}`}
                    className="text-[#3973B9] hover:underline"
                  >
                    {t.sourceDriverName}
                  </Link>
                  <ArrowRight className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                  <span>
                    {t.targetDriverName
                      ? t.targetDriverName
                      : `Metrik: ${t.targetMetricName ?? t.targetMetricCode ?? "Kinerja Emiten"}`}
                  </span>
                  <span className="ml-auto flex items-center gap-1.5 text-[11px] font-normal text-[#64748B] tabular-nums">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${directionBadgeClass(
                        t.direction
                      )}`}
                    >
                      {directionLabel(t.direction)}
                    </span>
                    {t.typicalLagQuarters !== null && (
                      <span className="font-semibold text-[#172B4D]">
                        Lag {t.typicalLagQuarters}Q
                      </span>
                    )}
                  </span>
                </div>
                {t.mechanismDescription && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#475569]">
                    {t.mechanismDescription}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function SectorFundamentalsTab({
  sectorName,
  fundamentals,
  marketDataReadiness,
}: {
  sectorName: string;
  fundamentals: SectorWorkstationData["fundamentals"];
  marketDataReadiness: SectorWorkstationData["marketDataReadiness"];
}) {
  return (
    <div className="space-y-5">
      {/* Banner Periode & Coverage LK */}
      <section className="rounded-lg border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#172B4D]">
              Ringkasan Median Rasio Fundamental — {sectorName}
            </h2>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">
              Agregasi median lintas emiten menggunakan periode terbaru yang tersedia di database LK.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] tabular-nums">
            <span className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[#172B4D]">
              Periode Acuan:{" "}
              <strong>{fundamentals.dominantPeriodLabel ?? "Belum ada periode LK"}</strong>
            </span>
            <span className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[#172B4D]">
              Coverage LK:{" "}
              <strong>
                {fundamentals.issuersWithFinancials}/{fundamentals.totalIssuers} (
                {formatTilePct(fundamentals.financialCoveragePct, 1)})
              </strong>
            </span>
          </div>
        </div>

        {fundamentals.isFinancialSector && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[11.5px] text-[#92400E]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Kebijakan Rasio Sektor Financials:</strong> Rasio <strong>DER</strong>,{" "}
              <strong>EV/EBITDA</strong>, Gross Margin, dan EBITDA Margin disupresi secara otomatis
              karena tidak relevan untuk struktur neraca bank &amp; lembaga keuangan. Prioritas rasio
              perbankan (ROE, ROA, NIM, CASA, NPL, LDR, CAR) ditampilkan di bawah.
            </p>
          </div>
        )}

        {fundamentals.issuersWithFinancials === 0 && (
          <div
            data-testid="fundamentals-empty-banner"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-[12px]"
          >
            <div className="flex items-start gap-2.5">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-[#3973B9]" aria-hidden="true" />
              <div>
                <div className="font-semibold text-[#172B4D]">
                  Data Laporan Keuangan belum tersedia untuk emiten di {sectorName}
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#64748B]">
                  Seluruh median rasio ditampilkan sebagai <strong>N/A</strong> (tidak menggunakan angka dummy). Unggah laporan keuangan emiten melalui Database LK untuk mengaktifkan agregasi median otomatis.
                </p>
              </div>
            </div>
            <Link
              href="/financial-database"
              className="shrink-0 rounded-md bg-[#172B4D] px-3 py-1.5 text-[11.5px] font-medium text-white hover:bg-[#294765]"
            >
              Buka Database LK →
            </Link>
          </div>
        )}

        {/* Tabel Median Rasio */}
        <div className="mt-4 overflow-x-auto rounded-md border border-[#E2E8F0]">
          <table className="w-full min-w-[600px] border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="px-4 py-2.5">Rasio</th>
                <th className="px-4 py-2.5">Kategori</th>
                <th className="px-4 py-2.5 text-right">Median Sektor</th>
                <th className="px-4 py-2.5 text-right">Rentang (Min – Max)</th>
                <th className="px-4 py-2.5 text-right">Observasi Valid (n)</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {fundamentals.ratios.map((r) => (
                <tr key={r.metricCode} className="hover:bg-[#FAFBFD]">
                  <td className="px-4 py-2.5 font-semibold text-[#172B4D]">{r.label}</td>
                  <td className="px-4 py-2.5 text-[#64748B]">{r.category}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-[#17202D] tabular-nums">
                    {r.suppressed ? (
                      <span className="font-normal text-[#94A3B8]">—</span>
                    ) : (
                      formatRatioMetricValue(r.median, r.format)
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right text-[#475569] tabular-nums">
                    {r.suppressed || r.validCount < 2
                      ? "—"
                      : `${formatRatioMetricValue(r.min, r.format)} – ${formatRatioMetricValue(
                          r.max,
                          r.format
                        )}`}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[#475569]">
                    {r.suppressed ? "—" : `n = ${r.validCount} / ${r.totalIssuers}`}
                  </td>
                  <td className="px-4 py-2.5 text-[11px]">
                    {r.suppressed ? (
                      <span
                        title={r.suppressionReason}
                        className="inline-flex rounded bg-[#FEF3C7] px-2 py-0.5 font-medium text-[#92400E]"
                      >
                        Disupresi (Non-Bank)
                      </span>
                    ) : r.validCount > 0 ? (
                      <span className="inline-flex rounded bg-[#F0FDF4] px-2 py-0.5 font-medium text-[#166534]">
                        Valid ({r.periodLabel ?? "Terbaru"})
                      </span>
                    ) : (
                      <span className="inline-flex rounded bg-[#F1F5F9] px-2 py-0.5 text-[#64748B]">
                        Menunggu LK
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Kesiapan Data Pasar (Jujur, Nol Dummy) */}
      <MarketDataReadinessCard readiness={marketDataReadiness} sectorName={sectorName} />
    </div>
  );
}

export function MarketDataReadinessCard({
  readiness,
  sectorName,
}: {
  readiness: SectorWorkstationData["marketDataReadiness"];
  sectorName: string;
}) {
  return (
    <section
      data-testid="market-data-readiness"
      aria-label="Kesiapan Data Pasar"
      className="rounded-lg border border-dashed border-[#CBD5E1] bg-white p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="rounded-md bg-[#EEF4FB] p-2 text-[#3973B9]">
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-[13.5px] font-semibold text-[#172B4D]">
              Performa Sektor vs IHSG &amp; Valuasi Berbasis Harga — Menunggu Integrasi Feed Pasar
            </h3>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#64748B]">
              Metrik harga pasar untuk {sectorName} belum diaktifkan karena feed harga penutupan harian,
              kapitalisasi pasar, dan indeks acuan IHSG belum terhubung. Sistem tidak menampilkan angka simulasi/dummy.
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#475569]">
          Menunggu Feed Harga
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-[11px]">
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
            Return 1D / 1W / 1M / YTD / 1Y
          </div>
          <div className="mt-1 font-bold text-[#94A3B8]">N/A</div>
          <div className="mt-0.5 text-[10px] text-[#64748B]">
            {readiness.hasBenchmarkIndex ? "Aktif" : "Butuh indeks sektoral & IHSG"}
          </div>
        </div>
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
            Valuasi Median P/E
          </div>
          <div className="mt-1 font-bold text-[#94A3B8]">N/A</div>
          <div className="mt-0.5 text-[10px] text-[#64748B]">
            {readiness.hasPriceFeed ? "Sebagian" : "Butuh harga penutupan & EPS"}
          </div>
        </div>
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
            Valuasi Median P/B
          </div>
          <div className="mt-1 font-bold text-[#94A3B8]">N/A</div>
          <div className="mt-0.5 text-[10px] text-[#64748B]">
            {readiness.hasPriceFeed ? "Sebagian" : "Butuh harga penutupan & BVPS"}
          </div>
        </div>
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
          <div className="text-[10px] font-semibold uppercase text-[#64748B]">
            Bobot Kapitalisasi Pasar
          </div>
          <div className="mt-1 flex items-center gap-1 font-bold text-[#94A3B8]">
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>N/A</span>
          </div>
          <div className="mt-0.5 text-[10px] text-[#64748B]">
            {readiness.hasMarketCapFeed ? "Sebagian" : "Butuh market_capitalization"}
          </div>
        </div>
      </div>
    </section>
  );
}
