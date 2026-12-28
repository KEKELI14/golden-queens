import { NextResponse, type NextRequest } from "next/server";
import { mediaAssets } from "@/db/schema";
import { describeDbError } from "@/db/errors";
import { ImageRejectedError, MAX_UPLOAD_BYTES, processImage, type ProcessedImage } from "@/features/admin/media/image-processing";
import { resolveStorage, serverStorageEnvironment, STORAGE_UNAVAILABLE_MESSAGE } from "@/features/admin/media/storage";
import { recordAudit } from "@/lib/audit/audit";
import { getAdminSession, resolveAdminContext } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { hashIp } from "@/lib/security/crypto";
import { consumeRateLimit } from "@/lib/security/rate-limit";

/*
 * Photo uploads for the media library. A route handler rather than a server
 * action because phone photos exceed the 1 MB server action body limit, and
 * raising that limit would raise it for every public form too. Server actions
 * get Next.js's origin check for free; here it is done by hand.
 */

const UPLOAD_LIMIT = { action: "admin-media-upload", limit: 60, windowMs: 15 * 60_000 } as const;
/** Room for the multipart envelope and the alt text around the file itself. */
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;
const MAX_ALT_LENGTH = 300;
const TOO_LARGE_MESSAGE = "That file is larger than 15 MB. Export a smaller copy and try again.";

export type UploadResponse =
  | { ok: true; message: string; asset: { id: string; url: string; width: number; height: number } }
  | { ok: false; message: string };

function reply(body: UploadResponse, status: number): NextResponse<UploadResponse> {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** True when the request was sent by a page on this site (blocks cross-site form posts). */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse<UploadResponse>> {
  if (!isSameOrigin(request)) return reply({ ok: false, message: "This upload did not come from the admin area." }, 403);

  const server = await resolveAdminContext();
  if (!server) return reply({ ok: false, message: "The admin area is not connected to its database on this server." }, 503);
  const session = await getAdminSession();
  if (!session) return reply({ ok: false, message: "Your session has ended. Sign in again, then upload once more." }, 401);
  if (session.user.mustChangePassword) return reply({ ok: false, message: "Set your own password before uploading." }, 403);
  if (!can(session.user.role, "media:upload")) return reply({ ok: false, message: "Your role does not allow uploads." }, 403);

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_REQUEST_BYTES) return reply({ ok: false, message: TOO_LARGE_MESSAGE }, 413);

  const storage = resolveStorage(serverStorageEnvironment());
  if (!storage) return reply({ ok: false, message: STORAGE_UNAVAILABLE_MESSAGE }, 503);

  const now = new Date();
  const limit = await consumeRateLimit(server.db, UPLOAD_LIMIT, session.user.id, now);
  if (!limit.allowed) return reply({ ok: false, message: "That is a lot of uploads in a short time. Wait a few minutes, then carry on." }, 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, message: "The upload was incomplete. Try again." }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return reply({ ok: false, message: "Choose a photo to upload." }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return reply({ ok: false, message: TOO_LARGE_MESSAGE }, 413);
  const rawAlt = form.get("altText");
  const altText = typeof rawAlt === "string" ? rawAlt.replace(/\s+/g, " ").trim().slice(0, MAX_ALT_LENGTH) : "";

  let processed: ProcessedImage;
  try {
    processed = await processImage(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    if (error instanceof ImageRejectedError) return reply({ ok: false, message: error.message }, 422);
    throw error;
  }

  let stored: Awaited<ReturnType<typeof storage.save>>;
  try {
    stored = await storage.save(processed.data, processed.mimeType);
  } catch (error) {
    console.error("[admin] media storage failed", error instanceof Error ? error.message : "unknown error");
    return reply({ ok: false, message: "The photo could not be stored. Try again in a moment." }, 502);
  }

  try {
    const [asset] = await server.db
      .insert(mediaAssets)
      .values({
        kind: "image",
        storageDriver: stored.driver,
        storageKey: stored.key,
        url: stored.url,
        mimeType: processed.mimeType,
        byteSize: processed.byteSize,
        width: processed.width,
        height: processed.height,
        blurDataUrl: processed.blurDataUrl,
        altText,
        uploadedBy: session.user.id,
      })
      .returning({ id: mediaAssets.id });

    await recordAudit(server.db, {
      actor: { id: session.user.id, email: session.user.email },
      action: "media.upload",
      entityType: "media",
      entityId: asset!.id,
      summary: `Uploaded a photo (${processed.width}×${processed.height})`,
      ipHash: server.clientIp ? hashIp(server.secret, server.clientIp, now) : null,
    });

    return reply(
      {
        ok: true,
        message: "Photo uploaded. Add a description, and confirm consent before it is used on the site.",
        asset: { id: asset!.id, url: stored.url, width: processed.width, height: processed.height },
      },
      201,
    );
  } catch (error) {
    // Do not leave an orphaned file behind when the record could not be saved.
    await storage.remove(stored).catch(() => undefined);
    console.error("[admin] media upload failed", describeDbError(error));
    return reply({ ok: false, message: "The photo could not be saved. Try again; if it keeps happening, tell the site administrator." }, 500);
  }
}
