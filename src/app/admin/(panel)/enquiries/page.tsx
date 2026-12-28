import type { Metadata } from "next";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, ListToolbar, PageHeader, Pagination, RowLink, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { getDb } from "@/db/client";
import { listAdminEnquiries } from "@/features/admin/inbox/repository";
import { INBOX_FILTER_OPTIONS, INBOX_FILTERS, INBOX_STATUS_LABELS, INBOX_STATUS_TONES } from "@/features/admin/inbox/schema";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { PARTNER_TYPES, PARTNERSHIP_INTERESTS } from "@/features/enquiries/options";
import { choiceLabel } from "@/lib/forms/fields";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate } from "@/lib/format";

export const metadata: Metadata = { title: "Partnership enquiries" };
export const instant = false;

const BASE_PATH = "/admin/enquiries";

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("enquiries:manage");
  if (!allowed) return <AccessDenied what="partnership enquiries" />;

  const params = parseListParams(await searchParams, INBOX_FILTERS);
  const { rows, total, page, pageCount } = await listAdminEnquiries(getDb(), params);
  const filtered = Boolean(params.q || params.status);

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Partnership enquiries"
        description="Enquiries sent through the Partnerships page. An enquiry is not a partnership: nothing appears on the site until the club confirms an agreement."
      />
      <ListToolbar basePath={BASE_PATH} params={params} searchLabel="Search by organisation, name, email or reference" statuses={INBOX_FILTER_OPTIONS} />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No enquiries match" : "No enquiries yet"}>
          {filtered ? "Try a different search or clear the filters." : "Enquiries sent through the Partnerships page arrive here."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable
            caption="Partnership enquiries, newest first"
            columns={[{ label: "Received" }, { label: "From" }, { label: "Kind" }, { label: "Interested in" }, { label: "Status" }]}
          >
            {rows.map((enquiry) => (
              <tr key={enquiry.id} className="hover:bg-ivory-50">
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(enquiry.createdAt)}</td>
                <td className={CELL_CLASS}>
                  <RowLink href={`${BASE_PATH}/${enquiry.id}`} detail={enquiry.organisation ? `${enquiry.contactName} · ${enquiry.reference}` : enquiry.reference}>
                    {enquiry.organisation ?? enquiry.contactName}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-700`}>{choiceLabel(PARTNER_TYPES, enquiry.partnerType) ?? enquiry.partnerType}</td>
                <td className={`${CELL_CLASS} text-stone-700`}>
                  {enquiry.interests.length > 0 ? enquiry.interests.map((interest) => choiceLabel(PARTNERSHIP_INTERESTS, interest) ?? interest).join(", ") : "Not said"}
                </td>
                <td className={CELL_CLASS}>
                  <StatusBadge tone={INBOX_STATUS_TONES[enquiry.status]}>{INBOX_STATUS_LABELS[enquiry.status]}</StatusBadge>
                </td>
              </tr>
            ))}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["enquiry", "enquiries"]} />
    </>
  );
}
