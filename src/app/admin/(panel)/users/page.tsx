import type { Metadata } from "next";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { AccessDenied, AdminTable, CELL_CLASS, PageHeader, RowLink, StatusBadge, TableCard } from "@/components/admin/page-parts";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listAccounts } from "@/features/admin/users/repository";
import { ACCOUNT_STATE_LABELS, ACCOUNT_STATE_TONES, accountState } from "@/features/admin/users/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Accounts" };
export const instant = false;

export default async function AccountsPage() {
  const { session, allowed } = await requirePagePermission("users:manage");
  if (!allowed) return <AccessDenied what="administrator accounts" />;

  const accounts = await listAccounts(getDb());
  const now = new Date();

  return (
    <>
      <PageHeader
        eyebrow="Club"
        title="Accounts"
        description="Everyone who can sign in to this admin area. Give each person their own account and the lowest role that lets them do their job. Accounts are deactivated rather than deleted, so the audit log keeps who did what."
        actions={
          <Button asChild variant="navy">
            <Link href="/admin/users/new">
              <UserPlus aria-hidden />
              New account
            </Link>
          </Button>
        }
      />
      <TableCard>
        <AdminTable
          caption="Administrator accounts, active first"
          columns={[{ label: "Person" }, { label: "Role" }, { label: "State" }, { label: "Last signed in" }]}
        >
          {accounts.map((account) => {
            const state = accountState(account, now);
            const isYou = account.id === session.user.id;
            return (
              <tr key={account.id} className="hover:bg-ivory-50">
                <td className={CELL_CLASS}>
                  <RowLink href={`/admin/users/${account.id}`} detail={<span className="break-all">{account.email}</span>}>
                    {account.name}
                    {isYou ? <span className="ml-2 text-xs font-normal text-stone-600">(you)</span> : null}
                  </RowLink>
                </td>
                <td className={`${CELL_CLASS} text-stone-700`}>{ROLE_LABELS[account.role]}</td>
                <td className={CELL_CLASS}>
                  <StatusBadge tone={ACCOUNT_STATE_TONES[state]}>{ACCOUNT_STATE_LABELS[state]}</StatusBadge>
                </td>
                <td className={`${CELL_CLASS} whitespace-nowrap text-stone-600`}>
                  {account.lastLoginAt ? formatAdminDateTime(account.lastLoginAt) : <span className="text-stone-500">Never</span>}
                </td>
              </tr>
            );
          })}
        </AdminTable>
      </TableCard>
    </>
  );
}
