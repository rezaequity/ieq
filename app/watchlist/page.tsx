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
      <div className="mx-auto max-w-2xl rounded-md border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-center gap-2 text-[#172B4D]">
          <Lock className="h-4 w-4 text-[#3973B9]" />
          <h1 className="text-[19px] font-semibold">Watchlist Pribadi &amp; Target Tracking</h1>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Simpan daftar pantauan saham IDX, target harga (IDR), tag conviction, dan catatan pribadi Anda.
          Seluruh data watchlist terisolasi ketat per akun terautentikasi di Cloudflare D1.
        </p>
        <div className="mt-5 flex gap-2 text-[12px]">
          <Link
            href="/auth/sign-in"
            className="rounded bg-[#172B4D] px-4 py-2 font-medium text-white hover:bg-[#294765]"
          >
            Sign In / Daftar Akun
          </Link>
          <Link
            href="/companies"
            className="rounded border border-[#CBD5E1] bg-white px-4 py-2 font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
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
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight text-[#172B4D]">
          Watchlist Pribadi &amp; Target Tracking
        </h1>
        <p className="mt-1 text-[12px] text-[#64748B]">
          Akun aktif: <strong className="text-[#172B4D]">{user.name}</strong> ({user.email}) · Isolasi ketat per pemilik akun.
        </p>
      </div>

      <WatchlistClient
        initialLists={lists}
        tickers={allCompanies.data.map((c) => ({ ticker: c.primaryTicker, name: c.officialName }))}
      />
    </div>
  );
}
