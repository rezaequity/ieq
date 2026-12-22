import { StockPickerClient } from "@/features/screener/StockPickerClient";
import { listScreeningTemplates, runScreenerPreview } from "@/services/screener-service";
import { listSectorsWithStats } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function StockPickerPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const sp = await searchParams;
  const templates = await listScreeningTemplates();
  const requested = sp.template?.trim().toLowerCase();
  type TemplateCode = NonNullable<Parameters<typeof runScreenerPreview>[0]["templateCode"]>;
  const matched = requested ? templates.find((t) => t.code === requested) : undefined;
  const validTemplateCode: TemplateCode = (matched?.code ?? "non_financial") as TemplateCode;

  const [sectors, initialPreview] = await Promise.all([
    listSectorsWithStats(),
    runScreenerPreview({
      templateCode: validTemplateCode,
      lens: "best_overall",
      minCompletenessPct: 60,
      peerRelative: true,
      simulationMode: false,
    }),
  ]);

  return (
    <StockPickerClient
      templates={templates}
      sectors={sectors.map((s) => ({ code: s.code, name: s.name }))}
      initialPreview={initialPreview}
    />
  );
}
