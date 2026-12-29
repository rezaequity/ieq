import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CompanyWorkstationTabs } from "@/features/company/CompanyWorkstationTabs";
import { getSessionUser, hasRole } from "@/lib/session";
import {
  getCompanyDriversAndBusiness,
  getCompanyFinancials,
} from "@/services/company-intelligence-service";
import { getCompanyResearchWorkspaceData } from "@/services/company-research-service";
import { getCompanyFinancialWorkstationData } from "@/services/financial-data-service";
import { getCompanyMarketSharePayload } from "@/services/market-share-service";
import { getCompanyDetail } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker: rawTicker } = await params;
  const decodedTicker = decodeURIComponent(rawTicker).trim().toUpperCase();
  const reqHeaders = await headers();
  const fakeReq = new Request("http://localhost/companies", {
    headers: { cookie: reqHeaders.get("cookie") ?? "" },
  });

  const detail = await getCompanyDetail(decodedTicker);
  if (!detail) notFound();

  const resolvedTicker = detail.company.primaryTicker;

  const [financials, driversData, researchData, financialWorkstation, marketShareData, sessionUser] = await Promise.all([
    getCompanyFinancials(resolvedTicker, { frequency: "annual", currency: "reported" }),
    getCompanyDriversAndBusiness(resolvedTicker),
    getCompanyResearchWorkspaceData(resolvedTicker),
    getCompanyFinancialWorkstationData(resolvedTicker, { frequency: "quarterly", view: "standardized", currency: "reported" }),
    getCompanyMarketSharePayload({
      companyId: detail.company.id,
      ticker: detail.company.primaryTicker,
      officialName: detail.company.officialName,
      sectorCode: detail.snapshot?.sectorCode ?? null,
      sectorName: detail.snapshot?.sectorName ?? null,
    }),
    getSessionUser(fakeReq),
  ]);

  if (!financials || !driversData || !researchData || !financialWorkstation) notFound();

  const { company, profile, snapshot, classification, industryProfile, peers } = detail;
  const canEdit = Boolean(sessionUser && hasRole(sessionUser, ["researcher", "admin"]));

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
        researchData={researchData}
        financialWorkstation={financialWorkstation}
        marketShareData={marketShareData}
        canEdit={canEdit}
        isAuthenticated={Boolean(sessionUser)}
      />
    </div>
  );
}
