import { NextResponse } from "next/server";
import {
  buildDriverObservationsCsvTemplate,
  buildPriorityMacroDriversCsvTemplate,
} from "@/lib/driver-import-parser";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const preset = url.searchParams.get("preset") ?? "priority_macro";

  const csv =
    preset === "priority_macro"
      ? buildPriorityMacroDriversCsvTemplate()
      : buildDriverObservationsCsvTemplate();

  const filename =
    preset === "priority_macro"
      ? "ieq_priority_8_macro_drivers_template.csv"
      : "ieq_driver_observations_template.csv";

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
