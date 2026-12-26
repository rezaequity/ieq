"use client";

import { useMemo, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import type {
  GicsCompanyRecord,
  GicsTaxonomyLookup,
} from "@/services/gics-management-service";

interface GicsCompanyModalProps {
  mode: "create" | "edit";
  initialCompany: GicsCompanyRecord | null;
  taxonomy: GicsTaxonomyLookup;
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenLogoUpload?: (company: GicsCompanyRecord) => void;
}

export function GicsCompanyModal({
  mode,
  initialCompany,
  taxonomy,
  onClose,
  onSaved,
  onOpenLogoUpload,
}: GicsCompanyModalProps) {
  const [primaryTicker, setPrimaryTicker] = useState(initialCompany?.primaryTicker ?? "");
  const [officialName, setOfficialName] = useState(initialCompany?.officialName ?? "");
  const [exchangeCode, setExchangeCode] = useState(initialCompany?.exchangeCode ?? "IDX");
  const [countryName, setCountryName] = useState(initialCompany?.countryName ?? "Indonesia");
  const [listingBoard, setListingBoard] = useState(initialCompany?.listingBoard ?? "Main");
  const [officialWebsite, setOfficialWebsite] = useState(initialCompany?.officialWebsite ?? "");
  const [dataSourceLabel, setDataSourceLabel] = useState(
    initialCompany?.dataSourceLabel ?? "IDX Official Registry + MSCI GICS Methodology Apr-2026"
  );
  const [isActive, setIsActive] = useState(initialCompany?.isActive ?? true);
  const [rationale, setRationale] = useState("");

  // 4-level cascading GICS state
  const [sectorCode, setSectorCode] = useState(initialCompany?.sectorCode ?? "");
  const [industryGroupCode, setIndustryGroupCode] = useState(
    initialCompany?.industryGroupCode ?? ""
  );
  const [industryCode, setIndustryCode] = useState(initialCompany?.industryCode ?? "");
  const [subIndustryCode, setSubIndustryCode] = useState(initialCompany?.subIndustryCode ?? "");

  const [submitting, setSubmitting] = useState(false);
  const [deletingLogo, setDeletingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredGroups = useMemo(() => {
    if (!sectorCode) return taxonomy.industryGroups;
    return taxonomy.industryGroups.filter((g) => g.sectorCode === sectorCode);
  }, [taxonomy.industryGroups, sectorCode]);

  const filteredIndustries = useMemo(() => {
    if (industryGroupCode) {
      return taxonomy.industries.filter((i) => i.industryGroupCode === industryGroupCode);
    }
    if (sectorCode) {
      return taxonomy.industries.filter((i) => i.sectorCode === sectorCode);
    }
    return taxonomy.industries;
  }, [taxonomy.industries, sectorCode, industryGroupCode]);

  const filteredSubIndustries = useMemo(() => {
    if (industryCode) {
      return taxonomy.subIndustries.filter((s) => s.industryCode === industryCode);
    }
    if (industryGroupCode) {
      return taxonomy.subIndustries.filter((s) => s.industryGroupCode === industryGroupCode);
    }
    if (sectorCode) {
      return taxonomy.subIndustries.filter((s) => s.sectorCode === sectorCode);
    }
    return taxonomy.subIndustries;
  }, [taxonomy.subIndustries, sectorCode, industryGroupCode, industryCode]);

  function handleSectorChange(nextSector: string) {
    setSectorCode(nextSector);
    setIndustryGroupCode("");
    setIndustryCode("");
    setSubIndustryCode("");
  }

  function handleGroupChange(nextGroup: string) {
    setIndustryGroupCode(nextGroup);
    const group = taxonomy.industryGroups.find((g) => g.code === nextGroup);
    if (group) setSectorCode(group.sectorCode);
    setIndustryCode("");
    setSubIndustryCode("");
  }

  function handleIndustryChange(nextIndustry: string) {
    setIndustryCode(nextIndustry);
    const ind = taxonomy.industries.find((i) => i.code === nextIndustry);
    if (ind) {
      setSectorCode(ind.sectorCode);
      setIndustryGroupCode(ind.industryGroupCode);
    }
    setSubIndustryCode("");
  }

  function handleSubIndustryChange(nextSub: string) {
    setSubIndustryCode(nextSub);
    const sub = taxonomy.subIndustries.find((s) => s.code === nextSub);
    if (sub) {
      setSectorCode(sub.sectorCode);
      setIndustryGroupCode(sub.industryGroupCode);
      setIndustryCode(sub.industryCode);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (sectorCode && !subIndustryCode) {
      setError(
        "Silakan lengkapi pilihan sampai level GICS Sub-Industry (8 digit), atau kosongkan Sektor jika statusnya masih Pending."
      );
      return;
    }

    setSubmitting(true);
    try {
      const url =
        mode === "create"
          ? "/api/v1/admin/gics/companies"
          : `/api/v1/admin/gics/companies/${encodeURIComponent(initialCompany!.companyId)}`;
      const res = await fetch(url, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryTicker: primaryTicker.trim().toUpperCase(),
          officialName: officialName.trim(),
          exchangeCode: exchangeCode.trim().toUpperCase() || "IDX",
          countryName: countryName.trim() || "Indonesia",
          subIndustryCode: subIndustryCode || null,
          officialWebsite: officialWebsite.trim() || null,
          listingBoard: listingBoard || null,
          dataSourceLabel: dataSourceLabel.trim() || null,
          isActive,
          rationale: rationale.trim() || null,
        }),
      });
      const json = (await res.json()) as {
        error?: { message?: string };
        data?: { primaryTicker?: string };
      };
      if (!res.ok) {
        setError(json.error?.message || "Gagal menyimpan data perusahaan.");
        return;
      }
      onSaved(
        mode === "create"
          ? `Perusahaan ${json.data?.primaryTicker ?? primaryTicker.toUpperCase()} berhasil ditambahkan ke database GICS.`
          : `Data perusahaan ${json.data?.primaryTicker ?? primaryTicker.toUpperCase()} berhasil diperbarui.`
      );
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan data.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteLogo() {
    if (!initialCompany) return;
    setDeletingLogo(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/admin/gics/logos?ticker=${encodeURIComponent(initialCompany.primaryTicker)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setError(json.error?.message || "Gagal menghapus logo.");
        return;
      }
      onSaved(`Logo untuk ${initialCompany.primaryTicker} berhasil dihapus.`);
    } catch {
      setError("Gagal menghubungi server saat menghapus logo.");
    } finally {
      setDeletingLogo(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gics-company-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6ECF5] bg-[#F8FAFD] px-5 py-3.5">
          <div>
            <h2 id="gics-company-modal-title" className="text-[15px] font-semibold text-[#0B1221]">
              {mode === "create" ? "Tambah Perusahaan Baru (GICS)" : `Edit Perusahaan — ${initialCompany?.primaryTicker}`}
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Klasifikasi GICS 4-level tervalidasi secara otomatis terhadap taksonomi resmi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded p-1 text-[#64748B] hover:bg-[#E6ECF5] hover:text-[#0B1221]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="rounded border border-[#E11D48]/40 bg-[#FFF5F5] px-3 py-2 text-[12px] text-[#A83838]">
              {error}
            </div>
          )}

          {/* Existing Logo Preview & Controls (Edit mode) */}
          {mode === "edit" && initialCompany && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E6ECF5] bg-[#F8FAFD] px-3.5 py-2.5">
              <div className="flex items-center gap-3">
                <CompanyLogo
                  ticker={initialCompany.primaryTicker}
                  name={initialCompany.officialName}
                  sectorCode={initialCompany.sectorCode}
                  logoUrl={initialCompany.logoUrl}
                  size="lg"
                />
                <div>
                  <div className="text-[12px] font-semibold text-[#0B1221]">
                    {initialCompany.logoUrl ? "Logo Perusahaan Tersimpan (R2)" : "Belum Ada Logo Perusahaan"}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    {initialCompany.logoUrl
                      ? `${initialCompany.logoMimeType ?? "image"} · ${initialCompany.logoWidth ?? "?"}×${initialCompany.logoHeight ?? "?"}px`
                      : "Menampilkan monogram sektor otomatis hingga logo resmi diunggah."}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {onOpenLogoUpload && (
                  <button
                    type="button"
                    onClick={() => onOpenLogoUpload(initialCompany)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#2563EB] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0B1221] hover:bg-[#EBF2FA]"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#2563EB]" />
                    {initialCompany.logoUrl ? "Ganti Logo" : "Upload Logo"}
                  </button>
                )}
                {initialCompany.logoUrl && (
                  <button
                    type="button"
                    disabled={deletingLogo}
                    onClick={handleDeleteLogo}
                    className="inline-flex items-center gap-1 rounded border border-[#E11D48]/40 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#A83838] hover:bg-[#FFF5F5] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {deletingLogo ? "Menghapus..." : "Hapus Logo"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Identity Fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Ticker / Symbol *
              </label>
              <input
                type="text"
                required
                value={primaryTicker}
                onChange={(e) => setPrimaryTicker(e.target.value.toUpperCase())}
                placeholder="BBCA"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[12px] font-semibold text-[#0B1221] uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Nama Perusahaan *
              </label>
              <input
                type="text"
                required
                value={officialName}
                onChange={(e) => setOfficialName(e.target.value)}
                placeholder="Bank Central Asia Tbk."
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Stock Exchange *
              </label>
              <input
                type="text"
                required
                value={exchangeCode}
                onChange={(e) => setExchangeCode(e.target.value.toUpperCase())}
                placeholder="IDX"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono text-[12px] text-[#0B1221] uppercase focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Negara *
              </label>
              <input
                type="text"
                required
                value={countryName}
                onChange={(e) => setCountryName(e.target.value)}
                placeholder="Indonesia"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Papan Pencatatan
              </label>
              <select
                value={listingBoard}
                onChange={(e) => setListingBoard(e.target.value)}
                className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              >
                <option value="">— Belum Ditentukan —</option>
                <option value="Main">Main (Papan Utama)</option>
                <option value="Development">Development (Pengembangan)</option>
                <option value="Acceleration">Acceleration (Akselerasi)</option>
                <option value="New Economy">New Economy (Ekonomi Baru)</option>
                <option value="Watchlist">Watchlist (Pemantauan Khusus)</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          {/* 4-Level GICS Classification */}
          <div className="rounded-md border border-[#E6ECF5] bg-[#F8FAFD] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[12px] font-semibold text-[#0B1221]">
                Klasifikasi GICS (4-Level Hirarki)
              </div>
              {subIndustryCode && (
                <button
                  type="button"
                  onClick={() => handleSectorChange("")}
                  className="text-[11px] font-medium text-[#2563EB] hover:underline"
                >
                  Reset ke Pending
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  1. GICS Sector (2-digit)
                </label>
                <select
                  value={sectorCode}
                  onChange={(e) => handleSectorChange(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">Pending / Belum Dipetakan</option>
                  {taxonomy.sectors.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  2. GICS Industry Group (4-digit)
                </label>
                <select
                  value={industryGroupCode}
                  onChange={(e) => handleGroupChange(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">Pilih Industry Group...</option>
                  {filteredGroups.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.code} — {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  3. GICS Industry (6-digit)
                </label>
                <select
                  value={industryCode}
                  onChange={(e) => handleIndustryChange(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">Pilih Industry...</option>
                  {filteredIndustries.map((i) => (
                    <option key={i.code} value={i.code}>
                      {i.code} — {i.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                  4. GICS Sub-Industry (8-digit)
                </label>
                <select
                  value={subIndustryCode}
                  onChange={(e) => handleSubIndustryChange(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">Pilih Sub-Industry...</option>
                  {filteredSubIndustries.map((sub) => (
                    <option key={sub.code} value={sub.code}>
                      {sub.code} — {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Website, Source, Status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Website Perusahaan
              </label>
              <input
                type="url"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://www.bca.co.id"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Sumber Data
              </label>
              <input
                type="text"
                value={dataSourceLabel}
                onChange={(e) => setDataSourceLabel(e.target.value)}
                placeholder="IDX Official + MSCI GICS Review"
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Status Perusahaan
              </label>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsActive(true)}
                  className={`rounded border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    isActive
                      ? "border-[#059669] bg-[#ECFDF5] text-[#166534]"
                      : "border-[#CBD5E1] bg-white text-[#64748B]"
                  }`}
                >
                  Aktif
                </button>
                <button
                  type="button"
                  onClick={() => setIsActive(false)}
                  className={`rounded border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    !isActive
                      ? "border-[#E11D48] bg-[#FFF5F5] text-[#A83838]"
                      : "border-[#CBD5E1] bg-white text-[#64748B]"
                  }`}
                >
                  Nonaktif
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                Catatan Perubahan (Opsional)
              </label>
              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Alasan pembaruan klasifikasi atau metadata..."
                className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 text-[12px] text-[#0B1221] focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E6ECF5] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#475569] hover:bg-[#F8FAFD]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded bg-[#0B1221] px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-[#1E293B] disabled:opacity-50"
            >
              {submitting
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan Perusahaan"
                  : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
