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
      <div className="mx-auto max-w-2xl rounded-md border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-center gap-2 text-[#172B4D]">
          <Lock className="h-4 w-4 text-[#3973B9]" />
          <h1 className="text-[19px] font-semibold">Research Workspace Pribadi</h1>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Kelola catatan riset terversi (dengan riwayat revisi penuh), Investment Theses beserta syarat
          invalidation, Saved Comparisons, dan Stock Picker Snapshots — terisolasi ketat per akun.
        </p>
        <div className="mt-5 flex gap-2 text-[12px]">
          <Link
            href="/auth/sign-in"
            className="rounded bg-[#172B4D] px-4 py-2 font-medium text-white hover:bg-[#294765]"
          >
            Sign In / Daftar Akun
          </Link>
          <Link
            href="/watchlist"
            className="rounded border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
            Research Workspace — {user.name}
          </h1>
          <p className="mt-0.5 text-[12px] text-[#64748B]">
            Role: <strong className="font-mono uppercase text-[#294765]">{user.roleCode}</strong> · {user.email} · Seluruh catatan &amp; tesis terisolasi per pemilik akun.
          </p>
        </div>
        <Link
          href="/watchlist"
          className="rounded border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
        >
          Buka Watchlist →
        </Link>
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
