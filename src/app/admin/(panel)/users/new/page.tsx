import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader, Panel } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { createAccount } from "@/features/admin/users/actions";
import { NEW_ACCOUNT_ITEMS } from "@/features/admin/users/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New account" };
export const instant = false;

export default async function NewAccountPage() {
  const { allowed } = await requirePagePermission("users:manage");
  if (!allowed) return <AccessDenied what="administrator accounts" />;

  return (
    <>
      <PageHeader
        title="New account"
        description="Saving shows a one-time password once. Pass it on in person or by phone: the new administrator replaces it with their own the first time they sign in."
        back={{ href: "/admin/users", label: "Accounts" }}
      />
      <Panel>
        <ResourceForm
          action={createAccount}
          items={NEW_ACCOUNT_ITEMS}
          values={{ role: "editor" }}
          submitLabel="Create account"
          idPrefix="account"
          secondary={
            <Button asChild variant="ghost">
              <Link href="/admin/users">Cancel</Link>
            </Button>
          }
        />
      </Panel>
    </>
  );
}
