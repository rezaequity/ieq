import Link from "next/link";
import { notFound } from "next/navigation";
import { CompanyWorkstationTabs } from "@/features/company/CompanyWorkstationTabs";
import {
  getCompanyDriversAndBusiness,
  getCompanyFinancials,
} from "@/services/company-intelligence-service";
import { getCompanyDetail } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  const [detail, financials, driversData] = await Promise.all([
    getCompanyDetail(ticker),
    getCompanyFinancials(ticker, { frequency: "annual", currency: "reported" }),
    getCompanyDriversAndBusiness(ticker),
  ]);

  if (!detail || !financials || !driversData) notFound();

  const { company, profile, snapshot, classification, industryProfile, peers } = detail;

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#64748B]">
        <Link href="/" className="hover:text-[#172B4D]">Home</Link>
        <span>/</span>
        <Link href="/companies" className="hover:text-[#172B4D]">Companies</Link>
        {snapshot?.sectorCode && (
          <>
            <span>/</span>
            <Link href={`/sectors/${snapshot.sectorCode}`} className="hover:text-[#172B4D]">
              {snapshot.sectorCode} {snapshot.sectorName}
            </Link>
          </>
        )}
        {snapshot?.subIndustryCode && (
          <>
            <span>/</span>
            <Link href={`/industries/${snapshot.subIndustryCode}`} className="hover:text-[#172B4D]">
              {snapshot.subIndustryCode} {snapshot.subIndustryName}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="font-semibold text-[#172B4D]">{company.primaryTicker}</span>
      </nav>

      <CompanyWorkstationTabs
        company={company}
        profile={profile}
        snapshot={snapshot}
        classification={classification}
        industryProfile={industryProfile}
        peers={peers}
        financials={financials}
        driversData={driversData}
      />
    </div>
  );
}
