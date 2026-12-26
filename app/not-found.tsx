import Link from "next/link";
import { Activity, Building2, Compass, Home, PieChart } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto my-12 max-w-xl">
      <div className="ieq-card p-6 text-center sm:p-8">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
          <Compass className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="mt-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[#2563EB]">
          404 · Halaman Tidak Ditemukan
        </div>
        <h1 className="mt-1.5 font-display text-[22px] font-extrabold text-[#0B1221]">
          Ticker atau Rute Riset Tidak Tersedia
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Periksa kembali kode ticker atau gunakan <span className="font-mono text-[#0B1221]">Ctrl+K</span> untuk mencari di seluruh 1.579 emiten lintas 7 bursa, 11 sektor GICS, dan 121 driver makro.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-2.5 text-left sm:grid-cols-4">
          <Link
            href="/"
            className="ieq-press flex flex-col gap-1 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3 hover:border-[#2563EB]/45 hover:bg-white"
          >
            <Home className="h-4 w-4 text-[#2563EB]" />
            <span className="text-[12px] font-bold text-[#0B1221]">Command</span>
            <span className="text-[10.5px] text-[#64748B]">Beranda</span>
          </Link>
          <Link
            href="/companies"
            className="ieq-press flex flex-col gap-1 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3 hover:border-[#2563EB]/45 hover:bg-white"
          >
            <Building2 className="h-4 w-4 text-[#2563EB]" />
            <span className="text-[12px] font-bold text-[#0B1221]">Companies</span>
            <span className="text-[10.5px] text-[#64748B]">1.579 Emiten</span>
          </Link>
          <Link
            href="/sectors"
            className="ieq-press flex flex-col gap-1 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3 hover:border-[#2563EB]/45 hover:bg-white"
          >
            <PieChart className="h-4 w-4 text-[#059669]" />
            <span className="text-[12px] font-bold text-[#0B1221]">Sectors</span>
            <span className="text-[10.5px] text-[#64748B]">11 GICS</span>
          </Link>
          <Link
            href="/drivers"
            className="ieq-press flex flex-col gap-1 rounded-xl border border-[#E6ECF5] bg-[#F8FAFD] p-3 hover:border-[#2563EB]/45 hover:bg-white"
          >
            <Activity className="h-4 w-4 text-[#D97706]" />
            <span className="text-[12px] font-bold text-[#0B1221]">Drivers</span>
            <span className="text-[10.5px] text-[#64748B]">121 Makro</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
