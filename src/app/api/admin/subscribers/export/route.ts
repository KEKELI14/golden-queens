import { NextResponse, type NextRequest } from "next/server";
import { listConfirmedSubscribers } from "@/features/admin/subscribers/repository";
import { exportFileName, subscribersCsv } from "@/features/admin/subscribers/schema";
import { recordAudit } from "@/lib/audit/audit";
import { getAdminSession, resolveAdminContext } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { hashIp } from "@/lib/security/crypto";

/*
 * Confirmed newsletter subscribers as a CSV download, for sending the
 * newsletter from the club's own email tool. Every export is audited with a
 * count only; the addresses themselves never enter the audit log.
 */

function refuse(message: string, status: number): NextResponse {
  return new NextResponse(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

/** A browser reports a cross-site request; a link on another site must not start a download of the list. */
function isCrossSite(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  if (isCrossSite(request)) return refuse("Open the export from the admin area.", 403);

  const server = await resolveAdminContext();
  if (!server) return refuse("The admin area is not connected to its database on this server.", 503);
  const session = await getAdminSession();
  if (!session) return refuse("Your session has ended. Sign in again, then download the list once more.", 401);
  if (session.user.mustChangePassword) return refuse("Set your own password before exporting.", 403);
  if (!can(session.user.role, "subscribers:manage")) return refuse("Your role does not allow exporting the newsletter list.", 403);

  const now = new Date();
  const rows = await listConfirmedSubscribers(server.db);
  await recordAudit(server.db, {
    actor: { id: session.user.id, email: session.user.email },
    action: "subscriber.export",
    entityType: "subscriber",
    summary: `Exported ${rows.length} confirmed ${rows.length === 1 ? "subscriber" : "subscribers"}`,
    ipHash: server.clientIp ? hashIp(server.secret, server.clientIp, now) : null,
  });

  return new NextResponse(subscribersCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${exportFileName(now)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
