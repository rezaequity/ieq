"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeResponsiveAxisDomain,
  formatResponsiveAxisTick,
} from "@/lib/driver-analytics";
import { formatNullableNumber } from "@/lib/utils";

export interface DriverObsPoint {
  observationDate: string;
  value: number | null;
  unit: string;
  dataType: string;
  sourceId: string | null;
}

export function DriverTrendChart({
  driverName,
  unit,
  frequency,
  observations,
}: {
  driverName: string;
  unit: string;
  frequency: string;
  observations: DriverObsPoint[];
}) {
  const validPoints = observations.filter((o) => o.value !== null);

  if (validPoints.length === 0) {
    return (
      <section className="rounded-md border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold text-[#172B4D]">
              Historical Time Series — {driverName}
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Unit: {unit} · Frequency: {frequency}
            </p>
          </div>
          <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#64748B]">
            0 Observations Ingested
          </span>
        </div>

        <div className="mt-4 rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center">
          <div className="text-[13px] font-semibold text-[#172B4D]">
            No Verified Historical Observations Captured Yet
          </div>
          <p className="mx-auto mt-1 max-w-xl text-[12px] text-[#64748B]">
            Per the platform&apos;s zero-fabrication data integrity rule, no placeholder curves are
            rendered. Ingest verified Tier 1/Tier 2 series using{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#294765]">
              data-pipeline/import_drivers.py
            </code>{" "}
            with{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#294765]">
              data/templates/driver_observations_template.csv
            </code>
            .
          </p>
        </div>
      </section>
    );
  }

  const latest = validPoints[validPoints.length - 1];
  const prev = validPoints.length > 1 ? validPoints[validPoints.length - 2] : null;
  const delta =
    latest.value !== null && prev && prev.value !== null ? latest.value - prev.value : null;
  const hasNegative = validPoints.some((p) => (p.value ?? 0) < 0);
  const yDomain = computeResponsiveAxisDomain(
    validPoints.map((p) => p.value),
    { paddingRatio: 0.12, clampZeroFloor: !hasNegative }
  );

  return (
    <section className="rounded-md border border-[#E2E8F0] bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[#172B4D]">
            Historical Trend — {driverName}
          </h2>
          <p className="text-[11px] text-[#64748B]">
            Unit: {unit} · Frequency: {frequency} · {validPoints.length} verified observations
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-[18px] font-semibold text-[#172B4D]">
            {formatNullableNumber(latest.value, { decimals: 2 })} {unit}
          </div>
          <div className="text-[11px] text-[#64748B]">
            As of {latest.observationDate}
            {delta !== null && (
              <span className={delta >= 0 ? " ml-2 text-[#23856D]" : " ml-2 text-[#C65353]"}>
                ({delta >= 0 ? "+" : ""}
                {formatNullableNumber(delta, { decimals: 2 })})
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 h-56 sm:h-64 min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={validPoints} margin={{ top: 8, right: 14, left: 2, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="observationDate"
              minTickGap={24}
              tick={{ fill: "#64748B", fontSize: 10 }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              domain={yDomain}
              tickFormatter={formatResponsiveAxisTick}
              tick={{ fill: "#64748B", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={54}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "6px",
                fontSize: "12px",
              }}
              formatter={(value) => [`${value} ${unit}`, driverName]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke="#172B4D"
              strokeWidth={2}
              dot={{ r: 3, fill: "#3973B9" }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 border-t border-[#F1F5F9] pt-2 text-[10px] text-[#64748B]">
        Source attribution: {latest.sourceId ?? "Registered Tier 1/2 Source"} · Data type: {latest.dataType}
      </div>
    </section>
  );
}
