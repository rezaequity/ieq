"use client";

import Link from "next/link";

export default function SectorDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto max-w-xl rounded-xl border border-[#FECACA] bg-white p-6 text-center shadow-xs"
    >
      <h1 className="text-[16px] font-semibold text-[#172B4D]">
        Gagal Memuat Workstation Sektor
      </h1>
      <p className="mt-1.5 text-[12.5px] text-[#64748B]">
        {error?.message || "Terjadi kendala saat mengambil data sektor dari database."}
      </p>
      <div className="mt-4 flex items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-md bg-[#172B4D] px-3.5 py-2 text-[12px] font-medium text-white hover:bg-[#294765]"
        >
          Coba Lagi
        </button>
        <Link
          href="/sectors"
          className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-[12px] font-medium text-[#172B4D] hover:bg-[#F5F7FA]"
        >
          Kembali ke Peta Sektor
        </Link>
      </div>
    </div>
  );
}
