import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { saveCompetition } from "@/features/admin/competitions/actions";
import { COMPETITION_FORM_ITEMS } from "@/features/admin/competitions/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New competition" };
export const instant = false;

export default async function NewCompetitionPage() {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="competitions" />;

  return (
    <>
      <PageHeader
        title="New competition"
        description="Add the table's rows after saving. The table stays private until you publish it."
        back={{ href: "/admin/competitions", label: "Competitions" }}
      />
      <ResourceForm
        action={saveCompetition}
        items={COMPETITION_FORM_ITEMS}
        values={{ kind: "league" }}
        submitLabel="Add competition"
        idPrefix="competition"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/competitions">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
