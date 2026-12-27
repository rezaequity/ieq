import Link from "next/link";
import { Lock } from "lucide-react";
import { WatchlistClient } from "@/features/workspace/WatchlistClient";
import { getServerSessionUser } from "@/lib/session";
import { listCompanies } from "@/services/universe-service";
import { listUserWatchlists } from "@/services/workspace-service";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  const user = await getServerSessionUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-[#E6ECF5] bg-white p-6">
        <div className="flex items-center gap-2 text-[#0B1221]">
          <Lock className="h-4 w-4 text-[#2563EB]" />
          <h1 className="text-[19px] font-semibold">Watchlist Pribadi &amp; Target Tracking</h1>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Simpan daftar pantauan saham IDX, target harga (IDR), tag conviction, dan catatan pribadi Anda.
          Seluruh data watchlist terisolasi ketat per akun terautentikasi di Cloudflare D1.
        </p>
        <div className="mt-5 flex gap-2 text-[12px]">
          <Link
            href="/auth/sign-in"
            className="rounded bg-[#0B1221] px-4 py-2 font-medium text-white hover:bg-[#1E293B]"
          >
            Sign In / Daftar Akun
          </Link>
          <Link
            href="/companies"
            className="rounded border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
          >
            Jelajahi 85 Emiten
          </Link>
        </div>
      </div>
    );
  }

  const [lists, allCompanies] = await Promise.all([
    listUserWatchlists(user.id),
    listCompanies({ sort: "ticker", order: "asc", page: 1, limit: 100 }),
  ]);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-[19px] font-bold tracking-tight text-[#0B1221] sm:text-[21px]">
            Watchlist &amp; Target Tracking
          </h1>
          <Link
            href="/workspace"
            className="rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0B1221] hover:bg-[#F6F8FC]"
          >
            Workspace →
          </Link>
        </div>
        <p className="text-[11px] text-[#64748B]">
          Akun: <strong className="text-[#0B1221]">{user.name}</strong> ({user.email}) · Terisolasi per akun
        </p>
      </div>

      <WatchlistClient
        initialLists={lists}
        tickers={allCompanies.data.map((c) => ({ ticker: c.primaryTicker, name: c.officialName }))}
      />
    </div>
  );
}
