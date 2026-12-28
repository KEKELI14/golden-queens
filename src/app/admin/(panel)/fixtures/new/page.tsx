import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listCompetitionOptions } from "@/features/admin/competitions/repository";
import { saveFixture } from "@/features/admin/fixtures/actions";
import { listReportOptions } from "@/features/admin/fixtures/repository";
import { fixtureFormItems } from "@/features/admin/fixtures/schema";
import { listImageOptions } from "@/features/admin/media-options";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New fixture" };
export const instant = false;

export default async function NewFixturePage() {
  const { allowed } = await requirePagePermission("fixtures:manage");
  if (!allowed) return <AccessDenied what="fixtures and results" />;

  const db = getDb();
  const [competitions, images, articles] = await Promise.all([listCompetitionOptions(db), listImageOptions(db), listReportOptions(db)]);

  return (
    <>
      <PageHeader
        title="New fixture"
        description="Saved as a private draft. Publish it once the date and opponent are confirmed."
        back={{ href: "/admin/fixtures", label: "Fixtures and results" }}
      />
      <ResourceForm
        action={saveFixture}
        items={fixtureFormItems({ competitions, images, articles })}
        values={{ venueSide: "home", status: "scheduled" }}
        submitLabel="Save draft"
        idPrefix="fixture"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/fixtures">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
