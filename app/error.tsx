"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto my-12 max-w-lg">
      <div className="ieq-card p-6 text-center sm:p-8">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF1F2] text-[#E11D48]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-[20px] font-extrabold text-[#0B1221]">
          Gagal Memuat Halaman Riset
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
          Terjadi gangguan sementara saat mengambil data dari database D1. Data yang sudah tersimpan tetap aman.
        </p>
        {error?.message && (
          <div className="mt-4 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 py-2 font-mono text-[11px] text-[#BE123C]">
            {error.message}
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="ieq-press inline-flex items-center gap-1.5 rounded-[10px] bg-[#2563EB] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#1D4ED8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Coba Muat Ulang</span>
          </button>
          <Link
            href="/"
            className="ieq-press inline-flex items-center gap-1.5 rounded-[10px] border border-[#E6ECF5] bg-white px-4 py-2 text-[12.5px] font-semibold text-[#0B1221] hover:border-[#2563EB]/45 hover:text-[#2563EB]"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Kembali ke Command Center</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
