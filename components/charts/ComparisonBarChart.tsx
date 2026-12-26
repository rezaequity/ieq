"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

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

function computeBarYDomain(values: number[], valueFormat: string): [number, number] {
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  // Bar charts MUST anchor at 0 when values are non-negative so bar heights represent true magnitude
  if (minVal >= 0) {
    if (valueFormat === "percent" && maxVal <= 1) {
      const top = Math.min(1, Math.max(maxVal * 1.25, maxVal + 0.1));
      return [0, Number(top.toFixed(2))];
    }
    const top = maxVal === 0 ? 1 : maxVal * 1.2;
    return [0, Number(top.toPrecision(3))];
  }

  const absMax = Math.max(Math.abs(minVal), Math.abs(maxVal));
  const pad = absMax * 0.18 || 1;
  return [Number((minVal - pad).toPrecision(3)), Number((maxVal + pad).toPrecision(3))];
}

export function ComparisonBarChart({ title, valueFormat, data }: ComparisonBarChartProps) {
  const numericPoints = data.filter((d) => typeof d.value === "number" && Number.isFinite(d.value));
  if (numericPoints.length === 0) {
    return (
      <div className="rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFD] p-5 text-[12px] text-[#64748B]">
        No numeric observations available to chart for <strong>{title}</strong> yet.
      </div>
    );
  }

  const rawValues = numericPoints.map((d) => d.value as number);
  const hasNegative = rawValues.some((v) => v < 0);
  const yDomain = computeBarYDomain(rawValues, valueFormat);

  const chartData = data.map((d) => ({
    entity: d.entity,
    value: d.value ?? 0,
    displayLabel: d.value !== null && Number.isFinite(d.value) ? formatTick(d.value, valueFormat) : "—",
    hasValue: d.value !== null,
  }));

  return (
    <div className="rounded-xl border border-[#E6ECF5] bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[#0B1221]">{title}</h3>
        <span className="text-[11px] text-[#64748B] tabular-nums">
          {numericPoints.length} of {data.length} entities populated · Skala mulai dari 0
        </span>
      </div>
      <div className="h-[220px] sm:h-[250px] min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            barCategoryGap="28%"
            margin={{ top: 20, right: 16, left: 6, bottom: data.length > 5 ? 36 : 16 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF5" vertical={false} />
            <XAxis
              dataKey="entity"
              tick={{ fill: "#0B1221", fontSize: 11, fontWeight: 600 }}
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
            <Bar dataKey="value" fill="#1E293B" radius={[4, 4, 0, 0]} maxBarSize={56}>
              <LabelList
                dataKey="displayLabel"
                position="top"
                offset={6}
                style={{ fill: "#0B1221", fontSize: 11, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
