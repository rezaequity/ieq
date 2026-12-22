"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { PillarScoreOutput } from "@/lib/scoring-engine";

const SHORT_LABELS: Record<string, string> = {
  business_quality: "Quality",
  growth: "Growth",
  profitability: "Profit.",
  financial_strength: "Strength",
  cash_flow_quality: "Cash Flow",
  valuation: "Valuation",
  industry_positioning: "Position",
  catalysts: "Catalysts",
  risk_assessment: "Risk/QA",
};

export function PillarRadarChart({
  ticker,
  pillarScores,
}: {
  ticker: string;
  pillarScores: Record<string, PillarScoreOutput>;
}) {
  const data = Object.entries(pillarScores).map(([code, ps]) => ({
    pillar: SHORT_LABELS[code] ?? code,
    score: ps.score ?? 0,
    hasScore: ps.score !== null,
  }));

  if (data.length === 0) return null;

  return (
    <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[#172B4D]">Profil Radar 9 Pilar — {ticker}</span>
        <span className="text-[#64748B]">Skala 0 – 100</span>
      </div>
      <div className="h-[210px] sm:h-[240px] min-w-0 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="72%" data={data}>
            <PolarGrid stroke="#CBD5E1" />
            <PolarAngleAxis dataKey="pillar" tick={{ fill: "#294765", fontSize: 10, fontWeight: 600 }} />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fill: "#94A3B8", fontSize: 9 }}
              tickCount={5}
            />
            <Tooltip
              formatter={(value) => [`${Number(value).toFixed(1)} / 100`, "Skor Pilar"]}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderColor: "#CBD5E1",
                borderRadius: "6px",
                fontSize: "11px",
              }}
            />
            <Radar
              name={ticker}
              dataKey="score"
              stroke="#172B4D"
              strokeWidth={2}
              fill="#3973B9"
              fillOpacity={0.28}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
