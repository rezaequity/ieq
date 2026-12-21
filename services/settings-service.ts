import { eq } from "drizzle-orm";
import { getDb } from "@/database";
import { platformSettings } from "@/database/schema";
import {
  type HomepageMacroLayout,
  parseHomepageMacroLayout,
} from "@/lib/macro-layout";
import { writeAuditLog } from "@/services/admin-service";

const HOMEPAGE_MACRO_LAYOUT_KEY = "homepage_macro_layout";

export async function getHomepageMacroLayout(): Promise<HomepageMacroLayout> {
  try {
    const db = getDb();
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.key, HOMEPAGE_MACRO_LAYOUT_KEY))
      .limit(1);

    if (!row) return "E";
    try {
      const parsed = JSON.parse(row.valueJson);
      return parseHomepageMacroLayout(parsed);
    } catch {
      return parseHomepageMacroLayout(row.valueJson);
    }
  } catch {
    return "E";
  }
}

export async function setHomepageMacroLayout(
  layout: HomepageMacroLayout,
  actorUserId: string,
  ipAddress?: string | null
): Promise<{ layout: HomepageMacroLayout; updatedAt: string }> {
  const db = getDb();
  const prev = await getHomepageMacroLayout();
  const now = new Date().toISOString();

  await db
    .insert(platformSettings)
    .values({
      key: HOMEPAGE_MACRO_LAYOUT_KEY,
      valueJson: JSON.stringify(layout),
      updatedBy: actorUserId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        valueJson: JSON.stringify(layout),
        updatedBy: actorUserId,
        updatedAt: now,
      },
    });

  await writeAuditLog({
    actorUserId,
    action: "PLATFORM_SETTING_UPDATED",
    entityType: "platform_setting",
    entityId: HOMEPAGE_MACRO_LAYOUT_KEY,
    before: { homepageMacroLayout: prev },
    after: { homepageMacroLayout: layout },
    ipAddress,
  });

  return { layout, updatedAt: now };
}
