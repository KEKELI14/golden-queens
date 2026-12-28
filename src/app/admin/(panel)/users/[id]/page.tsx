import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/admin/action-button";
import { AccessDenied, DetailList, PageHeader, Panel, StatusBadge } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { getDb } from "@/db/client";
import { recordId } from "@/features/admin/form-input";
import { changeAccountAccess, changeAccountRole, resetAccountPassword, unlockAccount } from "@/features/admin/users/actions";
import { getAccount, type AccountRow } from "@/features/admin/users/repository";
import { ACCOUNT_STATE_LABELS, ACCOUNT_STATE_TONES, accountState, ROLE_CHANGE_ITEMS, ROLE_DESCRIPTIONS } from "@/features/admin/users/schema";
import { requirePagePermission } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { formatAdminDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Account" };
export const instant = false;

const ONE_TIME_PASSWORD_STATE = "Not yet: still on a one-time password";

function whenOrNever(value: Date | null, never: string): string {
  return value ? formatAdminDateTime(value) : never;
}

function AccountDetails({ account, now }: { account: AccountRow; now: Date }) {
  const locked = account.lockedUntil && account.lockedUntil > now ? `Until ${formatAdminDateTime(account.lockedUntil)}` : "No";
  return (
    <Panel title="Details">
      <DetailList
        items={[
          { label: "Email address", value: <span className="break-all">{account.email}</span> },
          { label: "Role", value: `${ROLE_LABELS[account.role]}. ${ROLE_DESCRIPTIONS[account.role]}` },
          { label: "Account created", value: formatAdminDateTime(account.createdAt) },
          { label: "Last signed in", value: whenOrNever(account.lastLoginAt, "Never") },
          {
            label: "Own password set",
            // After a reset the old date is still stored, but the one-time password is what is in use.
            value: account.mustChangePassword ? ONE_TIME_PASSWORD_STATE : whenOrNever(account.passwordChangedAt, ONE_TIME_PASSWORD_STATE),
          },
          { label: "Failed sign-ins since the last success", value: String(account.failedLoginCount) },
          { label: "Locked", value: locked },
        ]}
      />
      <p className="mt-6 border-t border-stone-200 pt-4 text-sm">
        <Link href={`/admin/audit?account=${account.id}`} className="font-semibold text-navy-700 hover:text-navy-950">
          See this account&apos;s history in the audit log
        </Link>
      </p>
    </Panel>
  );
}

function SignInPanel({ account, now }: { account: AccountRow; now: Date }) {
  const hasFailures = account.failedLoginCount > 0 || Boolean(account.lockedUntil && account.lockedUntil > now);
  return (
    <Panel title="Signing in">
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            For a forgotten password. Their current password stops working, they are signed out everywhere, and a new one-time password is shown once.
          </p>
          <ActionButton
            action={resetAccountPassword}
            payload={{ id: account.id }}
            variant="outline"
            confirm={{
              title: `Reset the password for ${account.name}?`,
              description: "Their current password stops working at once and they are signed out on every device.",
              confirmLabel: "Reset password",
            }}
          >
            Reset password
          </ActionButton>
        </div>
        {hasFailures ? (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-6">
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
              Clears the failed sign-ins so they can try again now. If they did not make those attempts themselves, reset the password instead.
            </p>
            <ActionButton action={unlockAccount} payload={{ id: account.id }} variant="outline">
              Clear failed sign-ins
            </ActionButton>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

function AccessPanel({ account }: { account: AccountRow }) {
  if (!account.isActive) {
    return (
      <Panel title="Reactivate this account" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
            They can sign in again with their existing password, with the role shown above. Check the role is still right first.
          </p>
          <ActionButton
            action={changeAccountAccess}
            payload={{ id: account.id, active: "true" }}
            variant="navy"
            confirm={{ title: `Reactivate ${account.name}?`, description: `They will be able to sign in again as a ${ROLE_LABELS[account.role].toLowerCase()}.`, confirmLabel: "Reactivate" }}
          >
            Reactivate
          </ActionButton>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title="Deactivate this account" className="mt-10 border-crimson-200">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-stone-600">
          For someone who has left or no longer needs access. They are signed out everywhere and cannot sign in. Their name stays on the work they did.
        </p>
        <ActionButton
          action={changeAccountAccess}
          payload={{ id: account.id, active: "false" }}
          variant="destructive"
          confirm={{
            title: `Deactivate ${account.name}?`,
            description: "They are signed out on every device straight away and cannot sign in until a super administrator reactivates the account.",
            confirmLabel: "Deactivate",
            destructive: true,
          }}
        >
          Deactivate
        </ActionButton>
      </div>
    </Panel>
  );
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, allowed } = await requirePagePermission("users:manage");
  if (!allowed) return <AccessDenied what="administrator accounts" />;

  const parsed = recordId.safeParse(await params);
  if (!parsed.success) notFound();
  const account = await getAccount(getDb(), parsed.data.id);
  if (!account) notFound();

  const now = new Date();
  const state = accountState(account, now);
  const isYou = account.id === session.user.id;

  return (
    <>
      <PageHeader
        eyebrow={ROLE_LABELS[account.role]}
        title={account.name}
        back={{ href: "/admin/users", label: "Accounts" }}
        description={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={ACCOUNT_STATE_TONES[state]}>{ACCOUNT_STATE_LABELS[state]}</StatusBadge>
            {isYou ? <span className="text-sm text-stone-600">This is your account.</span> : null}
          </div>
        }
      />
      <div className="grid gap-6">
        <AccountDetails account={account} now={now} />
        {isYou ? (
          <Panel>
            <p className="text-sm leading-relaxed text-stone-700">
              Nobody can change their own role or access, so the club always keeps a second pair of eyes on who can do what. Ask another super
              administrator. To change your password, use{" "}
              <Link href="/admin/account" className="font-semibold text-navy-700 hover:text-navy-950">
                your account page
              </Link>
              .
            </p>
          </Panel>
        ) : (
          <>
            <Panel title="Role">
              <ResourceForm
                action={changeAccountRole}
                items={ROLE_CHANGE_ITEMS}
                values={{ role: account.role }}
                hidden={{ id: account.id }}
                submitLabel="Change role"
                idPrefix="account-role"
              />
            </Panel>
            {account.isActive ? <SignInPanel account={account} now={now} /> : null}
          </>
        )}
      </div>
      {isYou ? null : <AccessPanel account={account} />}
    </>
  );
}
