import type { Metadata } from "next";
import Link from "next/link";
import { CirclePlay, ImageOff, TriangleAlert, Video } from "lucide-react";
import { MediaUploader } from "@/components/admin/media-uploader";
import { AccessDenied, EmptyState, ListToolbar, PageHeader, Pagination, Panel, StatusBadge } from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { firstParam, parseListParams, type SearchParams } from "@/features/admin/list-params";
import { CONSENT_FILTERS, listMedia, type MediaTile } from "@/features/admin/media/repository";
import { MEDIA_KIND_FILTERS, MEDIA_KINDS } from "@/features/admin/media/schema";
import { resolveStorage, serverStorageEnvironment, STORAGE_UNAVAILABLE_MESSAGE } from "@/features/admin/media/storage";
import { toVideoEmbed } from "@/features/media/video";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Media library" };
export const instant = false;

const BASE_PATH = "/admin/media";

function Thumbnail({ tile }: { tile: MediaTile }) {
  const src = tile.kind === "image" ? tile.url : (toVideoEmbed(tile.videoProvider, tile.videoId)?.thumbnailUrl ?? null);
  return (
    <div className="relative aspect-[4/3] overflow-hidden bg-stone-100">
      {src ? (
        // Admin thumbnails skip the image optimiser so browsing the library does not fill its cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
      ) : (
        <div className="flex size-full items-center justify-center text-stone-400">
          {tile.kind === "video" ? <Video aria-hidden className="size-8" /> : <ImageOff aria-hidden className="size-8" />}
        </div>
      )}
      {tile.kind === "video" ? (
        <CirclePlay aria-hidden className="absolute top-1/2 left-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow-md" />
      ) : null}
    </div>
  );
}

export default async function MediaLibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("media:upload");
  if (!allowed) return <AccessDenied what="the media library" />;

  const query = await searchParams;
  const rawConsent = firstParam(query.consent);
  const consent = CONSENT_FILTERS.find((option) => option.value === rawConsent)?.value ?? null;
  const params = { ...parseListParams(query, MEDIA_KINDS), consent };
  const { rows, total, page, pageCount } = await listMedia(getDb(), params);
  const canUpload = resolveStorage(serverStorageEnvironment()) !== null;
  const filtered = Boolean(params.q || params.status || params.consent);

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="Media library"
        description="Photos and videos for articles, profiles and galleries. Nothing here appears on the site until consent to publish it is confirmed."
        actions={
          <Button asChild variant="outline">
            <Link href={`${BASE_PATH}/video`}>
              <Video aria-hidden />
              Add a video link
            </Link>
          </Button>
        }
      />

      <div className="mb-8">
        {canUpload ? (
          <MediaUploader />
        ) : (
          <Panel className="border-gold-300 bg-gold-50">
            <p className="flex gap-3 text-sm leading-relaxed text-gold-900">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {STORAGE_UNAVAILABLE_MESSAGE}
            </p>
          </Panel>
        )}
      </div>

      <ListToolbar
        basePath={BASE_PATH}
        params={params}
        searchLabel="Search descriptions, captions and credits"
        statuses={MEDIA_KIND_FILTERS}
        statusLabel="Type"
        filters={[{ name: "consent", label: "Consent", value: params.consent, options: CONSENT_FILTERS }]}
      />

      {rows.length === 0 ? (
        <EmptyState title={filtered ? "Nothing matches" : "The library is empty"}>
          {filtered ? "Try a different search or clear the filters." : "Upload the club's first photos above, or add a link to a video."}
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((tile) => (
            <li key={tile.id}>
              <Link
                href={`${BASE_PATH}/${tile.id}`}
                className="group block overflow-hidden rounded-[4px] border border-navy-950/10 bg-white shadow-[0_1px_2px_rgb(4_10_28/0.04)] transition-colors hover:border-gold-500/60 focus-visible:ring-3 focus-visible:ring-gold-400/45 focus-visible:outline-none"
              >
                <Thumbnail tile={tile} />
                <div className="space-y-1.5 p-3">
                  <p className={tile.altText ? "line-clamp-2 text-sm font-medium text-navy-950" : "text-sm text-stone-400 italic"}>
                    {tile.altText || "No description yet"}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {tile.usageConsentConfirmed ? <StatusBadge tone="success">Consent confirmed</StatusBadge> : <StatusBadge tone="warning">Consent needed</StatusBadge>}
                    <span className="text-xs text-stone-500">{formatAdminDate(tile.createdAt)}</span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["item", "items"]} />
    </>
  );
}
