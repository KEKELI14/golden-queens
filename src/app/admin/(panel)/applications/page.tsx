import type { Metadata } from "next";
import { AccessDenied, AdminTable, CELL_CLASS, EmptyState, ListToolbar, PageHeader, Pagination, RowLink, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { getDb } from "@/db/client";
import { listAdminApplications } from "@/features/admin/applications/repository";
import { APPLICATION_FILTER_OPTIONS, APPLICATION_FILTERS, APPLICATION_STATUS_LABELS, APPLICATION_STATUS_TONES, applicantAge } from "@/features/admin/applications/schema";
import { parseListParams, type SearchParams } from "@/features/admin/list-params";
import { choiceLabel, POSITION_CHOICES } from "@/features/recruitment/options";
import { requirePagePermission } from "@/lib/auth/dal";
import { formatAdminDate, toClubIsoDate } from "@/lib/format";

export const metadata: Metadata = { title: "Player applications" };
export const instant = false;

const BASE_PATH = "/admin/applications";

export default async function ApplicationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await requirePagePermission("applications:view");
  if (!allowed) return <AccessDenied what="player applications" />;

  const params = parseListParams(await searchParams, APPLICATION_FILTERS);
  const { rows, total, page, pageCount } = await listAdminApplications(getDb(), params);
  const filtered = Boolean(params.q || params.status);
  const today = toClubIsoDate(new Date());

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Player applications"
        description="Applications sent through the Join page. These are personal details, often of girls under 18: open an application only to review it, and keep what you read inside the club."
      />
      <ListToolbar
        basePath={BASE_PATH}
        params={params}
        searchLabel="Search by name, reference or area"
        statuses={APPLICATION_FILTER_OPTIONS}
      />
      {rows.length === 0 ? (
        <EmptyState title={filtered ? "No applications match" : "No applications yet"}>
          {filtered
            ? "Try a different search or clear the filters."
            : "Applications sent through the Join page arrive here. Each family gets a reference to quote when they contact the club."}
        </EmptyState>
      ) : (
        <TableCard>
          <AdminTable
            caption="Player applications, newest first"
            columns={[{ label: "Received" }, { label: "Player" }, { label: "Age" }, { label: "Area" }, { label: "Position" }, { label: "Status" }]}
          >
            {rows.map((application) => {
              const age = applicantAge(application.dateOfBirth, today, toClubIsoDate(application.createdAt));
              return (
                <tr key={application.id} className="hover:bg-ivory-50">
                  <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>{formatAdminDate(application.createdAt)}</td>
                  <td className={CELL_CLASS}>
                    <RowLink href={`${BASE_PATH}/${application.id}`} detail={application.reference}>
                      {application.firstName} {application.lastName}
                    </RowLink>
                  </td>
                  <td className={`${CELL_CLASS} whitespace-nowrap`}>
                    <span className="font-medium text-navy-950">{age.now}</span>
                    {age.isMinor ? <span className="ml-2 text-xs text-stone-600">Under 18</span> : null}
                  </td>
                  <td className={`${CELL_CLASS} text-stone-700`}>{application.area}</td>
                  <td className={`${CELL_CLASS} text-stone-700`}>{choiceLabel(POSITION_CHOICES, application.preferredPosition) ?? "No preference"}</td>
                  <td className={CELL_CLASS}>
                    <StatusBadge tone={APPLICATION_STATUS_TONES[application.status]}>{APPLICATION_STATUS_LABELS[application.status]}</StatusBadge>
                  </td>
                </tr>
              );
            })}
          </AdminTable>
        </TableCard>
      )}
      <Pagination basePath={BASE_PATH} params={params} page={page} pageCount={pageCount} total={total} noun={["application", "applications"]} />
    </>
  );
}
