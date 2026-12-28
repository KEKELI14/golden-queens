import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ArrowUp, ExternalLink, ImageOff } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { ContentStatusActions } from "@/components/admin/content-status-actions";
import { AccessDenied, ContentStatusBadge, DemoBadge, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { addGalleryItem, changeGalleryStatus, deleteGallery, moveGalleryItem, removeGalleryItem, saveGallery } from "@/features/admin/galleries/actions";
import { galleryFormValues, getGallery, listGalleryItems, listGalleryMediaOptions, publishableCount, type GalleryItemRow } from "@/features/admin/galleries/repository";
import { galleryFormItems, galleryItemFormItems, MAX_GALLERY_ITEMS } from "@/features/admin/galleries/schema";
import { listImageOptions } from "@/features/admin/media-options";
import { toVideoEmbed } from "@/features/media/video";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Edit gallery" };
export const instant = false;

function thumbnailFor(item: GalleryItemRow): string | null {
  return item.kind === "image" ? item.url : (toVideoEmbed(item.videoProvider, item.videoId)?.thumbnailUrl ?? null);
}

function ItemTile({ item, index, last }: { item: GalleryItemRow; index: number; last: number }) {
  const src = thumbnailFor(item);
  const label = item.caption || item.mediaCaption || item.altText || "Untitled";
  return (
    <li className="flex flex-col overflow-hidden rounded-[4px] border border-navy-950/10 bg-white">
      <div className="relative aspect-[4/3] bg-ivory-100">
        {src ? (
          // Admin thumbnails skip the image optimiser so browsing does not fill its cache.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center text-stone-400">
            <ImageOff aria-hidden className="size-6" />
          </span>
        )}
        <span className="absolute left-2 top-2 rounded-[3px] bg-navy-950/80 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{index + 1}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-sm text-navy-950">
          {item.kind === "video" ? <span className="font-medium">Video: </span> : null}
          {label}
        </p>
        {item.consented ? null : (
          <span>
            <StatusBadge tone="warning">Consent withdrawn: hidden</StatusBadge>
          </span>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-1">
          {index > 0 ? (
            <ActionButton action={moveGalleryItem} payload={{ id: item.id, direction: "up" }} variant="ghost">
              <ArrowUp aria-hidden />
              <span className="sr-only">Move item {index + 1} up</span>
            </ActionButton>
          ) : null}
          {index < last ? (
            <ActionButton action={moveGalleryItem} payload={{ id: item.id, direction: "down" }} variant="ghost">
              <ArrowDown aria-hidden />
              <span className="sr-only">Move item {index + 1} down</span>
            </ActionButton>
          ) : null}
          <Button asChild variant="ghost" size="sm">
            <Link href={`/admin/media/${item.mediaId}`}>Details</Link>
          </Button>
          <ActionButton
            action={removeGalleryItem}
            payload={{ id: item.id }}
            variant="ghost"
            className="ml-auto"
            confirm={{ title: "Remove this item from the gallery?", description: "It stays in the media library.", confirmLabel: "Remove" }}
          >
            Remove
          </ActionButton>
        </div>
      </div>
    </li>
  );
}

export default async function EditGalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await requirePagePermission("media:manage");
  if (!allowed) return <AccessDenied what="galleries" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const db = getDb();
  const gallery = await getGallery(db, parsed.data.id);
  if (!gallery) notFound();
  const [images, items, mediaOptions] = await Promise.all([listImageOptions(db), listGalleryItems(db, gallery.id), listGalleryMediaOptions(db, gallery.id)]);
  const visible = publishableCount(items);

  return (
    <>
      <PageHeader
        eyebrow="Gallery"
        title={gallery.title}
        back={{ href: "/admin/galleries", label: "Galleries" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <ContentStatusBadge status={gallery.status} />
            {gallery.isDemo ? <DemoBadge /> : null}
            <span className="text-sm">
              {visible} of {items.length} item{items.length === 1 ? "" : "s"} can be shown
            </span>
          </div>
        }
        actions={
          <>
            {gallery.status === "published" ? (
              <Button asChild variant="ghost" size="sm">
                <Link href={`/media/${gallery.slug}`} target="_blank" rel="noopener noreferrer">
                  <ExternalLink aria-hidden />
                  View on site
                </Link>
              </Button>
            ) : null}
            <ContentStatusActions id={gallery.id} status={gallery.status} action={changeGalleryStatus} noun="gallery" />
          </>
        }
      />

      <ResourceForm
        action={saveGallery}
        items={galleryFormItems(images)}
        values={galleryFormValues(gallery)}
        hidden={{ id: gallery.id }}
        submitLabel={gallery.status === "published" ? "Save and update the site" : "Save changes"}
        idPrefix="gallery"
      />

      <section aria-labelledby="items-heading" className="mt-10">
        <h2 id="items-heading" className="mb-3 font-display text-lg font-semibold text-navy-950">
          Photos and videos
        </h2>
        <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
          {items.length === 0 ? (
            <p className="rounded-[4px] border border-dashed border-navy-950/20 bg-white/60 px-6 py-10 text-center text-sm text-stone-600">
              Nothing in this gallery yet. Add items from the media library.
            </p>
          ) : (
            <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, index) => (
                <ItemTile key={item.id} item={item} index={index} last={items.length - 1} />
              ))}
            </ol>
          )}
          <Panel title="Add an item">
            {items.length >= MAX_GALLERY_ITEMS ? (
              <p className="text-sm text-stone-600">This gallery is full. Start a second gallery for more.</p>
            ) : mediaOptions.length === 0 ? (
              <p className="text-sm text-stone-600">
                Every consented item is already here, or none has consent confirmed yet. Upload and confirm items in the{" "}
                <Link href="/admin/media" className="font-medium text-navy-800 underline">
                  media library
                </Link>
                .
              </p>
            ) : (
              <ResourceForm action={addGalleryItem} items={galleryItemFormItems(mediaOptions)} hidden={{ galleryId: gallery.id }} submitLabel="Add to gallery" resetOnSuccess idPrefix="gallery-item" />
            )}
          </Panel>
        </div>
      </section>

      <Panel title="Delete this gallery" className="mt-10 border-crimson-200">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">The gallery is removed; its photos and videos stay in the media library.</p>
          <ActionButton
            action={deleteGallery}
            payload={{ id: gallery.id }}
            variant="destructive"
            confirm={{ title: `Delete "${gallery.title}"?`, description: "The gallery is removed permanently. Its photos and videos stay in the media library.", confirmLabel: "Delete gallery", destructive: true }}
          >
            Delete gallery
          </ActionButton>
        </div>
      </Panel>
    </>
  );
}
