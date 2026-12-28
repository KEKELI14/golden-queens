import type { Metadata } from "next";
import { Download } from "lucide-react";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, ListToolbar, PageHeader, Pagination, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { deleteSubscriber, unsubscribeSubscriber } from "@/features/admin/subscribers/actions";
import { listAdminSubscribers, subscriberCounts } from "@/features/admin/subscribers/repository";
import { SUBSCRIBER_FILTER_OPTIONS, SUBSCRIBER_STATUS_LABELS, SUBSCRIBER_STATUS_TONES, SUBSCRIBER_STATUSES } from "@/features/admin/subscribers/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Newsletter subscribers" };
export const instant = false;

const BASE_PATH = "/admin/subscribers";
const EXPORT_PATH = "/api/admin/subscribers/export";

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export default async function SubscribersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("subscribers:manage");
  if (!allowed) return <AccessDenied what="the newsletter list" />;

  const db = getDb();
  const params = parseListParams(await searchParams, SUBSCRIBER_STATUSES);
  const [{ rows, total, page, pageCount }, counts] = await Promise.all([listAdminSubscribers(db, params), subscriberCounts(db)]);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Newsletter subscribers"
        description={
          <>
            {plural(counts.confirmed, "person has", "people have")} confirmed, {counts.pending} not confirmed yet, {counts.unsubscribed} unsubscribed. The
            site does not send newsletters: download the confirmed list and send from the club&apos;s own email tool. Only people who confirmed are in
            the download.
          </>
        }
        actions={
          counts.confirmed > 0 ? (
            <Button asChild variant="navy">
              <a href={EXPORT_PATH} download>
                <Download aria-hidden />
                Download confirmed list
              </a>
            </Button>
          ) : null
        }
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search by email or first name" statuses={SUBSCRIBER_FILTER_OPTIONS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No subscribers match" : "No subscribers yet"}>
          {filtered
            ? "Try a different search or clear the filters."
            : "People who sign up on the site appear here once they have asked to join. They count as subscribed after confirming by email."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable
            caption="Newsletter subscribers, newest first"
            columns={[{ label: "Email" }, { label: "First name" }, { label: "Status" }, { label: "Signed up" }, { label: "Actions", srOnly: true }]}
          >
            {rows.map((subscriber) => (
              <tr key={subscriber.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} break-all font-medium text-navy-950`}>{subscriber.email}</td>
                <td className={`${CELL_CLASS} text-stone-700`}>{subscriber.firstName ?? <span className="text-stone-500">Not given</span>}</td>
                <td className={CELL_CLASS}>
                  <StatusBadge tone={SUBSCRIBER_STATUS_TONES[subscriber.status]}>{SUBSCRIBER_STATUS_LABELS[subscriber.status]}</StatusBadge>
                  {subscriber.unsubscribedAt ? <p className="mt-1 text-xs text-stone-600">Left {formatAdminDate(subscriber.unsubscribedAt)}</p> : null}
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(subscriber.createdAt)}</td>
                <td className={`${CELL_CLASS} text-right`}>
                  <div className="flex flex-wrap justify-end gap-2">
                    {subscriber.status !== "unsubscribed" ? (
                      <ActionButton
                        action={unsubscribeSubscriber}
                        payload={{ id: subscriber.id }}
                        variant="outline"
                        size="sm"
                        confirm={{
                          title: `Unsubscribe ${subscriber.email}?`,
                          description: "Use this when someone asks to stop receiving the newsletter. They can sign up again themselves later.",
                          confirmLabel: "Unsubscribe",
                        }}
                      >
                        Unsubscribe
                      </ActionButton>
                    ) : null}
                    <ActionButton
                      action={deleteSubscriber}
                      payload={{ id: subscriber.id }}
                      variant="ghost"
                      size="sm"
                      className="text-crimson-700 hover:bg-crimson-50 hover:text-crimson-800"
                      confirm={{
                        title: `Erase ${subscriber.email}?`,
                        description: "The address and the record of their consent are removed permanently. Use this when someone asks the club to delete their details.",
                        confirmLabel: "Erase",
                        destructive: true,
                      }}
                    >
                      Erase
                    </ActionButton>
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["subscriber", "subscribers"]} />
    </>
  );
}
