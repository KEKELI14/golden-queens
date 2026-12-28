import type { Metadata } from "next";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, ListToolbar, PageHeader, Pagination, RowLink, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { getDb } from "@/db/client";
import { listAdminMessages } from "@/features/admin/inbox/repository";
import { INBOX_FILTER_OPTIONS, INBOX_FILTERS, INBOX_STATUS_LABELS, INBOX_STATUS_TONES } from "@/features/admin/inbox/schema";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { CONTACT_TOPICS } from "@/features/enquiries/options";
import { choiceLabel } from "@/lib/forms/fields";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Contact messages" };
export const instant = false;

const BASE_PATH = "/admin/messages";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("enquiries:manage");
  if (!allowed) return <AccessDenied what="contact messages" />;

  const params = parseListParams(await searchParams, INBOX_FILTERS);
  const { rows, total, page, pageCount } = await listAdminMessages(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Contact messages"
        description="Messages sent through the Contact page. Requests to remove a photo or video come in here under Photos, videos and consent: deal with those first."
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search by name, email, subject or reference" statuses={INBOX_FILTER_OPTIONS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No messages match" : "No messages yet"}>
          {filtered ? "Try a different search or clear the filters." : "Messages sent through the Contact page arrive here."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable caption="Contact messages, newest first" columns={[{ label: "Received" }, { label: "Subject" }, { label: "Topic" }, { label: "Status" }]}>
            {rows.map((message) => (
              <tr key={message.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(message.createdAt)}</td>
                <td className={CELL_CLASS}>
                  <RowLink href={`${BASE_PATH}/${message.id}`} detail={`${message.name} · ${message.reference}`}>
                    {message.subject}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-700`}>{choiceLabel(CONTACT_TOPICS, message.topic) ?? message.topic}</td>
                <td className={CELL_CLASS}>
                  <StatusBadge tone={INBOX_STATUS_TONES[message.status]}>{INBOX_STATUS_LABELS[message.status]}</StatusBadge>
                </td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["message", "messages"]} />
    </>
  );
}
