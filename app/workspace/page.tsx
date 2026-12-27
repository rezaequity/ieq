import Link from "next/link";
import { Lock } from "lucide-react";
import { WorkspaceClient } from "@/features/workspace/WorkspaceClient";
import { getServerSessionUser } from "@/lib/session";
import { listUserRankingSnapshots } from "@/services/screener-service";
import { listCompanies } from "@/services/universe-service";
import {
  listUserNotes,
  listUserSavedComparisons,
  listUserTheses,
} from "@/services/workspace-service";

export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  const user = await getServerSessionUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#E6ECF5] bg-white p-6">
        <div className="flex items-center gap-2 text-[#0B1221]">
          <Lock className="h-4 w-4 text-[#2563EB]" />
          <h1 className="text-[19px] font-semibold">Research Workspace Pribadi</h1>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Kelola catatan riset terversi (dengan riwayat revisi penuh), Investment Theses beserta syarat
          invalidation, Saved Comparisons, dan Stock Picker Snapshots — terisolasi ketat per akun.
        </p>
        <div className="mt-5 flex gap-2 text-[12px]">
          <Link
            href="/auth/sign-in"
            className="rounded bg-[#0B1221] px-4 py-2 font-medium text-white hover:bg-[#1E293B]"
          >
            Sign In / Daftar Akun
          </Link>
          <Link
            href="/watchlist"
            className="rounded border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
          >
            Lihat Watchlist
          </Link>
        </div>
      </div>
    );
  }

  const [notes, theses, comparisons, snapshots, allCompanies] = await Promise.all([
    listUserNotes(user.id),
    listUserTheses(user.id),
    listUserSavedComparisons(user.id),
    listUserRankingSnapshots(user.id),
    listCompanies({ sort: "ticker", order: "asc", page: 1, limit: 100 }),
  ]);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[19px] font-bold tracking-tight text-[#0B1221] sm:text-[21px]">
            Workspace — {user.name}
          </h1>
          <Link
            href="/watchlist"
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
          >
            Watchlist →
          </Link>
        </div>
        <p className="text-[11px] text-[#64748B]">
          Role: <strong className="font-mono uppercase text-[#1E293B]">{user.roleCode}</strong> · {user.email} · Terisolasi per akun
        </p>
      </div>

      <WorkspaceClient
        initialNotes={notes}
        initialTheses={theses}
        initialComparisons={comparisons}
        initialSnapshots={snapshots}
        tickers={allCompanies.data.map((c) => c.primaryTicker)}
      />
    </div>
  );
}
