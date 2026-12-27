import Link from "next/link";
import { PriorityBadge } from "@/components/ui/Badges";
import { AdminOperationsPanel } from "@/features/admin/AdminOperationsPanel";
import { getServerSessionUser, hasRole } from "@/lib/session";
import {
  listAuditLogs,
  listClassificationReviews,
  listIngestionRuns,
} from "@/services/admin-service";
import { getHomepageMacroLayout } from "@/services/settings-service";
import { getDataQualityDashboard } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function AdminDataQualityPage() {
  const [dashboard, user, macroLayout] = await Promise.all([
    getDataQualityDashboard(),
    getServerSessionUser(),
    getHomepageMacroLayout(),
  ]);
  const { overview, qaLogs, sources, pendingCompanies } = dashboard;
  const [reviews, runs, auditLogs] = await Promise.all([
    hasRole(user, ["researcher", "admin"]) ? listClassificationReviews() : Promise.resolve([]),
    hasRole(user, ["admin"]) ? listIngestionRuns() : Promise.resolve([]),
    hasRole(user, ["admin"]) ? listAuditLogs() : Promise.resolve([]),
  ]);
  const c = overview.control;
  const m = overview.metrics;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[19px] font-extrabold tracking-[-0.03em] text-[#0B1221] sm:text-[21px]">
            QA &amp; Governance
          </h1>
          <Link
            href="/gics-management"
            className="ieq-press inline-flex items-center gap-1 rounded-[7px] bg-[#2563EB] px-2.5 py-1 text-[11.5px] font-semibold text-white shadow-2xs hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            Kelola GICS DB →
          </Link>
        </div>
        <p className="text-[11px] text-[#64748B] tabular-nums">
          Rekonsiliasi 945 emiten ({m.classifiedIssuers} Core · {m.pendingIssuers} pending) · <span className="font-mono">QA-001..QA-017</span> · Sumber Tier 1–2
        </p>
      </div>

      {/* Reconciliation Control Strip */}
      <section className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
        <div className="ieq-card min-w-0 px-3 py-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">Workbook Issuers</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-mono text-[18px] font-bold text-[#0B1221] tabular-nums">{m.identifiedIssuers}</span>
            <span className="text-[10.5px] text-[#64748B]">{m.provisionalIssuers} prov · {m.pendingIssuers} pend</span>
          </div>
        </div>
        <div className="ieq-card min-w-0 px-3 py-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">IDX Daftar Saham</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-mono text-[18px] font-bold text-[#0B1221] tabular-nums">{c?.idxDirectoryRowCount ?? 944}</span>
            <span className="text-[10.5px] text-[#64748B]">directory rows</span>
          </div>
        </div>
        <div className="ieq-card min-w-0 px-3 py-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">IDX Stock Summary</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-mono text-[18px] font-bold text-[#0B1221] tabular-nums">{c?.idxStockSummaryRowCount ?? 945}</span>
            <span className="text-[10.5px] text-[#64748B]">trading feed</span>
          </div>
        </div>
        <div className="ieq-card min-w-0 px-3 py-2.5">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">Secondary CSV Ref</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-mono text-[18px] font-bold text-[#0B1221] tabular-nums">{c?.secondaryCsvRowCount ?? 951}</span>
            <span className="text-[10.5px] text-[#64748B]">Tier 2 cross-check</span>
          </div>
        </div>
        <div className="ieq-card col-span-2 min-w-0 border-[#FECDD3] bg-[#FFF1F2]/70 px-3 py-2.5 md:col-span-1">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-[#BE123C]">Reconciliation</div>
          <div
            title={c?.reconciliationStatus ?? "NOT COMPLETE"}
            className="mt-0.5 break-words font-display text-[12px] font-bold leading-snug text-[#BE123C]"
          >
            {(c?.reconciliationStatus ?? "NOT COMPLETE").replace(/_/g, " ")}
          </div>
          <div
            title={c?.coverageStatus ?? "PARTIAL / PROVISIONAL"}
            className="mt-0.5 break-words text-[10px] leading-snug text-[#BE123C]/90"
          >
            {(c?.coverageStatus ?? "PARTIAL / PROVISIONAL").replace(/_/g, " ")}
          </div>
        </div>
      </section>

      {/* RBAC Admin Operations: Homepage Settings, R2 Ingestion Upload, Classification Review & Audit Logs */}
      <AdminOperationsPanel
        userRole={user?.roleCode ?? null}
        initialReviews={reviews}
        initialRuns={runs}
        initialAuditLogs={auditLogs}
        pendingTickers={pendingCompanies.map((p) => p.primaryTicker)}
        initialMacroLayout={macroLayout}
      />

      {/* Pending Conglomerate Queue */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white p-4">
        <h2 className="text-[14px] font-semibold text-[#0B1221]">
          Pending Classification Queue — Diversified Special Cases ({pendingCompanies.length})
        </h2>
        <p className="mt-0.5 text-[12px] text-[#64748B]">
          Primary GICS assignment intentionally withheld until audited consolidated segment revenue and earnings tests are completed.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {pendingCompanies.map((p) => (
            <Link
              key={p.companyId}
              href={`/companies/${p.primaryTicker}`}
              className="rounded border border-[#D97706]/40 bg-[#FFFBF0] px-2.5 py-1 text-[12px] font-medium text-[#7A540E] hover:border-[#0B1221]"
            >
              <strong>{p.primaryTicker}</strong> · {p.officialName}
            </Link>
          ))}
        </div>
      </section>

      {/* Exceptions QA Table */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white">
        <div className="border-b border-[#E6ECF5] px-4 py-3">
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            Exceptions &amp; Completeness QA Register ({qaLogs.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="px-3 py-2">QA ID</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Category &amp; Scope</th>
                <th className="px-3 py-2">Observation &amp; Required Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5]">
              {qaLogs.map((q) => (
                <tr key={q.id} className="align-top hover:bg-[#F6F8FC]">
                  <td className="px-3 py-2 font-mono font-semibold text-[#0B1221] whitespace-nowrap">
                    {q.qaCode}
                  </td>
                  <td className="px-3 py-2">
                    <PriorityBadge priority={q.priority} />
                  </td>
                  <td className="px-3 py-2 capitalize text-[#1E293B] whitespace-nowrap">
                    {q.status.replace("_", " ")}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[#0B1221]">{q.category}</div>
                    <div className="text-[11px] text-[#64748B]">{q.entityScope}</div>
                  </td>
                  <td className="px-3 py-2 space-y-1">
                    <div className="text-[#0B1221]">{q.issueObservation}</div>
                    {q.requiredAction && (
                      <div className="text-[11px] text-[#1E293B]">
                        <strong>Action:</strong> {q.requiredAction}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sources Registry */}
      <section className="rounded-xl border border-[#E6ECF5] bg-white">
        <div className="border-b border-[#E6ECF5] px-4 py-3">
          <h2 className="text-[14px] font-semibold text-[#0B1221]">
            Authoritative Source Registry ({sources.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-[#E6ECF5] bg-[#F8FAFD] text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Tier</th>
                <th className="px-3 py-2">Source Name</th>
                <th className="px-3 py-2">Accessed</th>
                <th className="px-3 py-2">Reliability &amp; Limitations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF5]">
              {sources.map((s) => (
                <tr key={s.sourceId} className="align-top hover:bg-[#F6F8FC]">
                  <td className="px-3 py-2 font-mono font-semibold text-[#0B1221]">{s.sourceId}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="rounded border border-[#E6ECF5] bg-[#F8FAFD] px-1.5 py-0.5 text-[11px] font-semibold text-[#1E293B]">
                      Tier {s.sourceTier}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-[#0B1221]">{s.sourceName}</div>
                    {s.url && (
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-[#2563EB] hover:underline break-all"
                      >
                        {s.url}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-[#64748B] whitespace-nowrap">
                    {s.dateAccessed ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-[#64748B]">{s.reliabilityNotes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
