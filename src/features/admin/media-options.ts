import { and, desc, eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { mediaAssets } from "@/db/schema";
import { formatAdminDate } from "@/lib/format";

/*
 * Choices for the image pickers on article, player, staff and gallery forms.
 * Only photographs with publication consent confirmed are offered: public
 * pages drop any other image anyway (see consentedImageOn), so offering them
 * would only let an editor attach a photo that silently never appears.
 */

/** How many recent images a picker lists; older ones are found in the media library. */
export const IMAGE_OPTION_LIMIT = 300;

export interface ImageOption {
  value: string;
  label: string;
  url: string;
  width: number | null;
  height: number | null;
}

export async function listImageOptions(db: Database, limit: number = IMAGE_OPTION_LIMIT): Promise<ImageOption[]> {
  const rows = await db
    .select({
      id: mediaAssets.id,
      url: mediaAssets.url,
      altText: mediaAssets.altText,
      caption: mediaAssets.caption,
      width: mediaAssets.width,
      height: mediaAssets.height,
      createdAt: mediaAssets.createdAt,
    })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.kind, "image"), eq(mediaAssets.usageConsentConfirmed, true)))
    .orderBy(desc(mediaAssets.createdAt))
    .limit(limit);

  return rows.flatMap((row) =>
    row.url
      ? [
          {
            value: row.id,
            label: `${row.altText || row.caption || "Untitled image"} · ${formatAdminDate(row.createdAt)}`,
            url: row.url,
            width: row.width,
            height: row.height,
          },
        ]
      : [],
  );
}
