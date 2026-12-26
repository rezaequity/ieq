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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#0B1221]">
            Pusat Kualitas Data &amp; Tata Kelola Riset (QA &amp; Governance)
          </h1>
          <p className="mt-1 text-[12px] text-[#64748B]">
            Status rekonsiliasi penuh 945 emiten BEI ({m.classifiedIssuers} Core GICS · {m.pendingIssuers} peer-ready pending), pengaturan tampilan homepage, log QA (<span className="font-mono">QA-001..QA-017</span>), dan sumber riset Tier 1–2.
          </p>
        </div>
        <Link
          href="/gics-management"
          className="inline-flex items-center gap-1.5 rounded bg-[#0B1221] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E293B] whitespace-nowrap"
        >
          Kelola GICS Database Management →
        </Link>
      </div>

      {/* Reconciliation Control Strip */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#64748B]">Workbook Issuers</div>
          <div className="mt-1 text-[20px] font-semibold text-[#0B1221] tabular-nums">{m.identifiedIssuers}</div>
          <div className="text-[11px] text-[#64748B]">{m.provisionalIssuers} provisional · {m.pendingIssuers} pending</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#64748B]">IDX Daftar Saham Ref</div>
          <div className="mt-1 text-[20px] font-semibold text-[#0B1221] tabular-nums">{c?.idxDirectoryRowCount ?? 944}</div>
          <div className="text-[11px] text-[#64748B]">Unreconciled directory rows</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#64748B]">IDX Stock Summary Ref</div>
          <div className="mt-1 text-[20px] font-semibold text-[#0B1221] tabular-nums">{c?.idxStockSummaryRowCount ?? 945}</div>
          <div className="text-[11px] text-[#64748B]">Trading feed reference</div>
        </div>
        <div className="rounded-xl border border-[#E6ECF5] bg-white p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#64748B]">Secondary CSV Ref</div>
          <div className="mt-1 text-[20px] font-semibold text-[#0B1221] tabular-nums">{c?.secondaryCsvRowCount ?? 951}</div>
          <div className="text-[11px] text-[#64748B]">Tier 2 cross-check only</div>
        </div>
        <div className="rounded-md border border-[#E11D48]/30 bg-[#FFF8F8] p-3.5">
          <div className="text-[11px] font-medium uppercase text-[#A83838]">Reconciliation Status</div>
          <div className="mt-1 text-[15px] font-semibold text-[#A83838]">
            {c?.reconciliationStatus ?? "NOT COMPLETE"}
          </div>
          <div className="text-[11px] text-[#A83838]">{c?.coverageStatus ?? "PARTIAL / PROVISIONAL"}</div>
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
