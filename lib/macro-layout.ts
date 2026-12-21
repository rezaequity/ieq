export type HomepageMacroLayout = "A" | "B" | "C" | "D" | "E" | "F";

export const VALID_MACRO_LAYOUTS: readonly HomepageMacroLayout[] = ["A", "B", "C", "D", "E", "F"] as const;

export interface MacroLayoutOptionMeta {
  id: HomepageMacroLayout;
  shortLabel: string;
  title: string;
  subtitle: string;
  recommended?: boolean;
}

export const MACRO_LAYOUT_OPTIONS: readonly MacroLayoutOptionMeta[] = [
  {
    id: "E",
    shortLabel: "Opsi E · Hybrid",
    title: "Opsi E — Hybrid Research Dashboard",
    subtitle: "Summary KPI cards, filter sektor, tabel transmisi utama, dan panel detail 5-Layer di samping.",
    recommended: true,
  },
  {
    id: "A",
    shortLabel: "Opsi A · Table",
    title: "Opsi A — Compact Transmission Table",
    subtitle: "Tabel riset profesional dengan filter pill sektor, badge arah dampak, lag, dan 5 driver utama.",
  },
  {
    id: "B",
    shortLabel: "Opsi B · Cards",
    title: "Opsi B — Macro Driver Cards",
    subtitle: "Kartu grid responsif (3–4 kolom) berisi nilai terkini, perubahan terakhir, arah dampak, dan lag.",
  },
  {
    id: "C",
    shortLabel: "Opsi C · Flow",
    title: "Opsi C — Interactive Transmission Flow",
    subtitle: "Alur sebab-akibat visual antar-node (Makro → Operasional → Finansial → Sektor) dengan inspeksi klik.",
  },
  {
    id: "D",
    shortLabel: "Opsi D · Sector",
    title: "Opsi D — Sector Impact Dashboard",
    subtitle: "Kartu sektor IDX (Financials, Energy, Materials, Consumer, Real Estate) dengan driver & lag relevan.",
  },
  {
    id: "F",
    shortLabel: "Opsi F · Executive",
    title: "Opsi F — Executive Homepage",
    subtitle: "Tampilan terminal riset minimalis: 3–5 driver terpenting dengan mini flow horizontal ringkas.",
  },
] as const;

export function parseHomepageMacroLayout(raw: unknown): HomepageMacroLayout {
  if (typeof raw === "string") {
    const cleaned = raw.trim().replace(/^"+|"+$/g, "").toUpperCase();
    if ((VALID_MACRO_LAYOUTS as readonly string[]).includes(cleaned)) {
      return cleaned as HomepageMacroLayout;
    }
  }
  return "E";
}

export interface MacroTransmissionEdge {
  id: string;
  sourceDriverCode: string;
  sourceDriverName: string;
  sourceLayer: number;
  sourceDescription: string | null;
  sourceUnit: string | null;
  sourceFrequency: string | null;
  targetDriverCode: string | null;
  targetDriverName: string | null;
  targetDriverLayer: number | null;
  targetMetricCode: string | null;
  targetMetricName: string | null;
  sectorCode: string | null;
  sectorName: string | null;
  subIndustryCode: string | null;
  direction: string;
  typicalLagQuarters: number | null;
  mechanismDescription: string;
  confidenceLevel: string;
}

export interface CausalChainNode {
  id: string;
  code: string;
  label: string;
  layerTag: string;
  kind: "driver" | "metric" | "sector";
  href: string;
  description: string;
  direction?: string;
  lagQuarters?: number | null;
}

export interface CausalChainPath {
  id: string;
  sectorCode: string | null;
  sectorName: string;
  primaryDirection: string;
  totalLagQuarters: number | null;
  confidenceLevel: string;
  nodes: CausalChainNode[];
  mechanisms: Array<{
    edgeId: string;
    from: string;
    to: string;
    direction: string;
    lagQuarters: number | null;
    mechanism: string;
  }>;
}

/**
 * Pure graph builder that composes multi-hop 5-Layer transmission chains strictly
 * from actual database edges (zero fabricated hops, zero fabricated lags).
 */
export function buildCausalChainsFromEdges(edges: MacroTransmissionEdge[]): CausalChainPath[] {
  const bySource = new Map<string, MacroTransmissionEdge[]>();
  const targetedCodes = new Set<string>();

  for (const e of edges) {
    const arr = bySource.get(e.sourceDriverCode) ?? [];
    arr.push(e);
    bySource.set(e.sourceDriverCode, arr);
    if (e.targetDriverCode) targetedCodes.add(e.targetDriverCode);
  }

  // Prefer root macro/sector drivers (not targeted by an upstream edge, or Layer 1-2)
  const rootEdges = edges.filter(
    (e) => e.sourceLayer <= 2 || !targetedCodes.has(e.sourceDriverCode)
  );
  const startEdges = rootEdges.length > 0 ? rootEdges : edges;
  const chains: CausalChainPath[] = [];
  const seenKeys = new Set<string>();

  for (const first of startEdges) {
    const key = `${first.sourceDriverCode}_${first.sectorCode ?? "all"}_${first.targetDriverCode ?? first.targetMetricCode ?? ""}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const nodes: CausalChainNode[] = [
      {
        id: `${first.id}_n0`,
        code: first.sourceDriverCode,
        label: first.sourceDriverName,
        layerTag: `L${first.sourceLayer}`,
        kind: "driver",
        href: `/drivers/${first.sourceDriverCode}`,
        description:
          first.sourceDescription ??
          `Driver Layer ${first.sourceLayer} (${first.sourceUnit ?? "—"}, ${first.sourceFrequency ?? "—"}).`,
      },
    ];
    const mechanisms: CausalChainPath["mechanisms"] = [];
    const visitedDrivers = new Set<string>([first.sourceDriverCode]);

    let curr: MacroTransmissionEdge | undefined = first;
    let totalLag: number | null = null;
    let hops = 0;

    while (curr && hops < 4) {
      hops += 1;
      if (curr.typicalLagQuarters !== null && curr.typicalLagQuarters !== undefined) {
        totalLag = (totalLag ?? 0) + curr.typicalLagQuarters;
      }

      if (curr.targetDriverCode) {
        const nextLabel = curr.targetDriverName ?? curr.targetDriverCode;
        nodes.push({
          id: `${first.id}_n${hops}`,
          code: curr.targetDriverCode,
          label: nextLabel,
          layerTag: curr.targetDriverLayer ? `L${curr.targetDriverLayer}` : "Driver",
          kind: "driver",
          href: `/drivers/${curr.targetDriverCode}`,
          description: curr.mechanismDescription,
          direction: curr.direction,
          lagQuarters: curr.typicalLagQuarters,
        });
        mechanisms.push({
          edgeId: curr.id,
          from: curr.sourceDriverName,
          to: nextLabel,
          direction: curr.direction,
          lagQuarters: curr.typicalLagQuarters,
          mechanism: curr.mechanismDescription,
        });

        if (visitedDrivers.has(curr.targetDriverCode)) break;
        visitedDrivers.add(curr.targetDriverCode);

        const nextCandidates: MacroTransmissionEdge[] = (
          bySource.get(curr.targetDriverCode) ?? []
        ).filter((n) => !first.sectorCode || !n.sectorCode || n.sectorCode === first.sectorCode);
        curr = nextCandidates[0];
      } else if (curr.targetMetricCode) {
        const metricLabel = curr.targetMetricName ?? curr.targetMetricCode;
        nodes.push({
          id: `${first.id}_m${hops}`,
          code: curr.targetMetricCode,
          label: metricLabel,
          layerTag: "L5 KPI",
          kind: "metric",
          href: first.sectorCode ? `/sectors/${first.sectorCode}` : "/drivers",
          description: curr.mechanismDescription,
          direction: curr.direction,
          lagQuarters: curr.typicalLagQuarters,
        });
        mechanisms.push({
          edgeId: curr.id,
          from: curr.sourceDriverName,
          to: metricLabel,
          direction: curr.direction,
          lagQuarters: curr.typicalLagQuarters,
          mechanism: curr.mechanismDescription,
        });
        break;
      } else {
        break;
      }
    }

    if (first.sectorCode && first.sectorName) {
      nodes.push({
        id: `${first.id}_sec`,
        code: first.sectorCode,
        label: first.sectorName,
        layerTag: "Sektor",
        kind: "sector",
        href: `/sectors/${first.sectorCode}`,
        description: `Sektor GICS ${first.sectorCode} (${first.sectorName}) terdampak oleh rantai transmisi ini.`,
      });
    }

    chains.push({
      id: first.id,
      sectorCode: first.sectorCode,
      sectorName: first.sectorName ?? "Lintas Sektor",
      primaryDirection: first.direction,
      totalLagQuarters: totalLag,
      confidenceLevel: first.confidenceLevel,
      nodes,
      mechanisms,
    });
  }

  return chains;
}
