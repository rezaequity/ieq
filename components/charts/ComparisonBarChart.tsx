"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { computeResponsiveAxisDomain } from "@/lib/driver-analytics";

interface ComparisonBarChartProps {
  title: string;
  valueFormat: string;
  data: { entity: string; value: number | null }[];
}

function formatTick(val: number, fmt: string): string {
  if (!Number.isFinite(val)) return "—";
  if (fmt === "percent") return `${(val * 100).toFixed(1)}%`;
  if (fmt === "multiple") return `${val.toFixed(1)}x`;
  if (fmt === "integer") return Math.round(val).toLocaleString("en-US");
  return val.toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function ComparisonBarChart({ title, valueFormat, data }: ComparisonBarChartProps) {
  const numericPoints = data.filter((d) => typeof d.value === "number" && Number.isFinite(d.value));
  if (numericPoints.length === 0) {
    return (
      <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-[12px] text-[#64748B]">
        No numeric observations available to chart for <strong>{title}</strong> yet.
      </div>
    );
  }

  const hasNegative = numericPoints.some((d) => (d.value ?? 0) < 0);
  const yDomain = computeResponsiveAxisDomain(
    numericPoints.map((d) => d.value),
    { paddingRatio: 0.14, clampZeroFloor: !hasNegative }
  );

  return (
    <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[#172B4D]">{title}</h3>
        <span className="text-[11px] text-[#64748B]">
          {numericPoints.length} of {data.length} entities populated
        </span>
      </div>
      <div className="h-[220px] sm:h-[260px] min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.map((d) => ({ entity: d.entity, value: d.value ?? 0, hasValue: d.value !== null }))}
            margin={{ top: 8, right: 16, left: data.length > 5 ? 16 : 6, bottom: data.length > 5 ? 36 : 20 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="entity"
              tick={{ fill: "#172B4D", fontSize: 11 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
              interval={0}
              angle={data.length > 5 ? -20 : 0}
              textAnchor={data.length > 5 ? "end" : "middle"}
            />
            <YAxis
              domain={yDomain}
              tick={{ fill: "#64748B", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={56}
              tickFormatter={(v) => formatTick(Number(v), valueFormat)}
            />
            {hasNegative && <ReferenceLine y={0} stroke="#94A3B8" />}
            <Tooltip
              formatter={(val) => [formatTick(Number(val), valueFormat), title]}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#CBD5E1",
                borderRadius: "6px",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="value" fill="#294765" radius={[3, 3, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
