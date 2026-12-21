import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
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
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Companies", href: "/companies" },
          ...(snapshot?.sectorCode
            ? [{ label: `${snapshot.sectorCode} · ${snapshot.sectorName}`, href: `/sectors/${snapshot.sectorCode}` }]
            : []),
          ...(snapshot?.subIndustryCode
            ? [
                {
                  label: `${snapshot.subIndustryName ?? snapshot.subIndustryCode}`,
                  href: `/industries/${snapshot.subIndustryCode}`,
                },
              ]
            : []),
          { label: company.primaryTicker },
        ]}
      />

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
