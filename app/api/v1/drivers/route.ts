import { NextResponse } from "next/server";
import { z } from "zod";
import { listAllTransmissionEdges, listDrivers } from "@/services/driver-service";

const driverQuerySchema = z.object({
  layer: z.coerce.number().int().min(1).max(5).optional(),
  sector: z.string().trim().regex(/^\d{2}$/).optional(),
  subIndustry: z.string().trim().regex(/^\d{8}$/).optional(),
  q: z.string().trim().max(80).optional(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = Object.fromEntries(url.searchParams.entries());
  const parsed = driverQuerySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid driver query parameters.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 }
    );
  }

  try {
    const [drivers, transmissions] = await Promise.all([
      listDrivers(parsed.data),
      listAllTransmissionEdges(),
    ]);
    return NextResponse.json({
      data: {
        drivers,
        transmissions,
      },
      meta: {
        driverCount: drivers.length,
        transmissionCount: transmissions.length,
      },
    });
  } catch (err) {
    console.error("[drivers] error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL_ERROR", message: "Failed to load drivers." } },
      { status: 500 }
    );
  }
}
