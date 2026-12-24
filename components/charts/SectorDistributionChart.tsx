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
  onSelectSubIndustry,
}: {
  sectorName: string;
  data: SubIndustryDistributionPoint[];
  onSelectSubIndustry?: (subIndustryCode: string) => void;
}) {
  if (data.length === 0) {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 text-[12px] text-[#64748B]">
        Belum ada emiten terpetakan pada sektor {sectorName}.
      </div>
    );
  }

  const chartHeight = Math.max(190, data.length * 36 + 40);
  const xDomain = computeResponsiveAxisDomain(
    data.map((d) => d.issuerCount),
    { paddingRatio: 0.14, includeZero: true, clampZeroFloor: true }
  );

  return (
    <section className="rounded-lg border border-[#E2E8F0] bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Distribusi Emiten per Sub-Industri GICS
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Jumlah emiten IDX terpetakan di {sectorName}
            {onSelectSubIndustry ? " · Klik batang atau chip di bawah untuk memfilter daftar emiten" : ""}
          </p>
        </div>
        <span className="text-[11px] text-[#64748B] tabular-nums">
          {data.length} Sub-Industri terwakili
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
              formatter={(value) => [`${value} emiten`, "Jumlah Terpetakan"]}
            />
            <Bar
              dataKey="issuerCount"
              fill="#3973B9"
              radius={[0, 3, 3, 0]}
              barSize={18}
              className={onSelectSubIndustry ? "cursor-pointer" : undefined}
              onClick={(entry) => {
                const payload = (entry as { payload?: SubIndustryDistributionPoint })?.payload;
                if (onSelectSubIndustry && payload?.code) {
                  onSelectSubIndustry(payload.code);
                }
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Keyboard-accessible clickable chips for direct sub-industry drilldown */}
      {onSelectSubIndustry && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-2.5">
          {data.map((d) => (
            <button
              key={d.code}
              type="button"
              data-testid={`dist-chip-${d.code}`}
              onClick={() => onSelectSubIndustry(d.code)}
              className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[10.5px] font-medium text-[#172B4D] transition-colors hover:border-[#3973B9] hover:bg-[#EEF4FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3973B9]"
            >
              <span>{d.name}</span>
              <span className="font-mono text-[10px] font-bold text-[#3973B9] tabular-nums">
                {d.issuerCount}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
