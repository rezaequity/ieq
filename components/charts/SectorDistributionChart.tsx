"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { computeResponsiveAxisDomain } from "@/lib/driver-analytics";

export interface SubIndustryDistributionPoint {
  code: string;
  name: string;
  issuerCount: number;
}

export function SectorDistributionChart({
  sectorName,
  data,
}: {
  sectorName: string;
  data: SubIndustryDistributionPoint[];
}) {
  if (data.length === 0) {
    return (
      <div className="rounded-md border border-[#E2E8F0] bg-white p-4 text-[12px] text-[#64748B]">
        No mapped issuers in {sectorName} in Research Build v0.1.
      </div>
    );
  }

  const chartHeight = Math.max(180, data.length * 36 + 40);
  const xDomain = computeResponsiveAxisDomain(
    data.map((d) => d.issuerCount),
    { paddingRatio: 0.14, includeZero: true, clampZeroFloor: true }
  );

  return (
    <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Issuer Distribution by GICS Sub-Industry
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Count of analyst-provisional mapped IDX issuers in {sectorName} (unit: issuers)
          </p>
        </div>
        <span className="text-[11px] text-[#64748B] tabular-nums">
          {data.length} represented Sub-Industries
        </span>
      </div>

      <div className="mt-3 min-w-0 w-full" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
            <XAxis
              type="number"
              domain={xDomain}
              allowDecimals={false}
              tick={{ fill: "#64748B", fontSize: 10 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={150}
              tickFormatter={(val: string) => (val.length > 22 ? `${val.slice(0, 21)}…` : val)}
              tick={{ fill: "#17202D", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#F5F7FA" }}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "6px",
                fontSize: "12px",
              }}
              formatter={(value) => [`${value} issuers`, "Mapped Count"]}
            />
            <Bar dataKey="issuerCount" fill="#3973B9" radius={[0, 3, 3, 0]} barSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 border-t border-[#F1F5F9] pt-2 text-[10px] text-[#64748B]">
        Source: Indonesia_GICS_Industry_Mapping_Research_Build_2026-12-13.xlsx (Provisional subset; not full IDX universe).
      </div>
    </section>
  );
}
