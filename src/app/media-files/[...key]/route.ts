import { MEDIA_CACHE_SECONDS, readLocalFile } from "@/features/admin/media/storage";

/*
 * Serves photos kept by the local storage driver (development and
 * self-hosting). Keys are checked against a strict pattern before any disk
 * access, so no path outside .data/uploads can be requested. On Vercel the
 * Blob store serves uploads instead and this route finds nothing.
 */

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }): Promise<Response> {
  const { key } = await params;
  const file = await readLocalFile(key.join("/"));
  if (!file) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(file.byteLength),
      // Each upload gets a new random name, so a file never changes; but a deleted photo (a withdrawn
      // consent, say) must not live on in caches for long, so copies are kept for one day only.
      "Cache-Control": `public, max-age=${MEDIA_CACHE_SECONDS}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
