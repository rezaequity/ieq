import { StockPickerClient } from "@/features/screener/StockPickerClient";
import { listScreeningTemplates, runScreenerPreview } from "@/services/screener-service";
import { listSectorsWithStats } from "@/services/universe-service";

export const dynamic = "force-dynamic";

export default async function StockPickerPage() {
  const [templates, sectors, initialPreview] = await Promise.all([
    listScreeningTemplates(),
    listSectorsWithStats(),
    runScreenerPreview({
      templateCode: "non_financial",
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
