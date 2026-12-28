import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, DetailList, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { deleteMedia, saveMediaDetails } from "@/features/admin/media/actions";
import { getMedia, mediaFormValues, mediaUsage, usageTotal, type MediaUsage } from "@/features/admin/media/repository";
import { mediaDetailsItems } from "@/features/admin/media/schema";
import { toVideoEmbed } from "@/features/media/video";
import { requirePagePermission } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Media item" };
export const instant = false;

const USAGE_LABELS: Record<keyof MediaUsage, [string, string]> = {
  articles: ["article cover", "article covers"],
  players: ["player photo", "player photos"],
  staff: ["staff photo", "staff photos"],
  galleries: ["gallery cover", "gallery covers"],
  galleryItems: ["gallery", "galleries"],
  fixtures: ["opponent crest", "opponent crests"],
};

function describeUsage(usage: MediaUsage): string {
  const parts = (Object.keys(USAGE_LABELS) as (keyof MediaUsage)[])
    .filter((key) => usage[key] > 0)
    .map((key) => `${usage[key]} ${usage[key] === 1 ? USAGE_LABELS[key][0] : USAGE_LABELS[key][1]}`);
  return parts.length ? `Used as ${parts.join(", ")}.` : "Not used anywhere yet.";
}

function formatBytes(bytes: number | null): string | null {
  if (!bytes) return null;
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export default async function MediaItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, allowed } = await requirePagePermission("media:upload");
  if (!allowed) return <AccessDenied what="the media library" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const [asset, usage] = await Promise.all([getMedia(db, parsed.data.id), mediaUsage(db, parsed.data.id)]);
  if (!asset) notFound();

  const canManage = can(session.user.role, "media:manage");
  const video = asset.kind === "video" ? toVideoEmbed(asset.videoProvider, asset.videoId) : null;
  const used = usageTotal(usage);

  return (
    <>
      <PageHeader
        eyebrow={asset.kind === "image" ? "Photo" : "Video"}
        title={asset.altText || "Untitled item"}
        back={{ href: "/admin/media", label: "Media library" }}
        description={
          <div className="flex flex-wrap items-center gap-3">
            {asset.usageConsentConfirmed ? <StatusBadge tone="success">Consent confirmed</StatusBadge> : <StatusBadge tone="warning">Consent needed: not shown on the site</StatusBadge>}
            <span className="text-sm">{describeUsage(usage)}</span>
          </div>
        }
      />

      <div className="mb-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="overflow-hidden rounded-[4px] border border-navy-950/10 bg-navy-950">
          {asset.kind === "image" && asset.url ? (
            // The stored file is already resized WebP; the admin preview shows it as it is.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={asset.url} alt={asset.altText} className="mx-auto max-h-[32rem] w-auto object-contain" />
          ) : video ? (
            <div className="aspect-video">
              <iframe
                src={video.embedUrl.replace("autoplay=1", "autoplay=0")}
                title={asset.altText || "Video preview"}
                className="size-full"
                allow="encrypted-media; picture-in-picture; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                loading="lazy"
              />
            </div>
          ) : (
            <p className="p-8 text-center text-sm text-ivory-200">This item cannot be previewed.</p>
          )}
        </div>
        <Panel title="About this file">
          <DetailList
            columns={1}
            items={[
              ...(asset.kind === "image"
                ? [
                    { label: "Size", value: asset.width && asset.height ? `${asset.width} × ${asset.height} pixels, ${formatBytes(asset.byteSize) ?? "size unknown"}` : null },
                    { label: "Stored in", value: asset.storageDriver === "blob" ? "Vercel Blob" : asset.storageDriver === "local" ? "This server's disk" : asset.storageDriver },
                  ]
                : [{ label: "Hosted on", value: video ? `${video.provider === "youtube" ? "YouTube" : "Vimeo"} (${video.watchUrl})` : null }]),
              { label: "Added", value: `${formatAdminDateTime(asset.createdAt)}${asset.uploaderName ? ` by ${asset.uploaderName}` : ""}` },
            ]}
          />
        </Panel>
      </div>

      <ResourceForm
        action={saveMediaDetails}
        items={mediaDetailsItems(canManage)}
        values={mediaFormValues(asset)}
        hidden={{ id: asset.id }}
        submitLabel="Save details"
        idPrefix="media"
      />

      {canManage ? (
        <Panel title="Delete this item" className="mt-10 border-crimson-200">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
              {used > 0
                ? `${describeUsage(usage)} Deleting leaves those places without it and removes it from any gallery.`
                : "It is not used anywhere, so nothing on the site changes."}{" "}
              If consent is withdrawn, unticking consent above hides it everywhere without deleting it.
            </p>
            <ActionButton
              action={deleteMedia}
              payload={{ id: asset.id }}
              variant="destructive"
              confirm={{
                title: "Delete this item for good?",
                description: used > 0 ? `${describeUsage(usage)} It will disappear from all of them. This cannot be undone.` : "It will be removed from the library. This cannot be undone.",
                confirmLabel: "Delete item",
                destructive: true,
              }}
            >
              Delete item
            </ActionButton>
          </div>
        </Panel>
      ) : null}
    </>
  );
}
