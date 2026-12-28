import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied, PageHeader } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listImageOptions } from "@/features/admin/media-options";
import { savePlayer } from "@/features/admin/players/actions";
import { playerFormItems } from "@/features/admin/players/schema";
import { requirePagePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "New player" };
export const instant = false;

export default async function NewPlayerPage() {
  const { allowed } = await requirePagePermission("team:manage");
  if (!allowed) return <AccessDenied what="player profiles" />;

  const images = await listImageOptions(getDb());

  return (
    <>
      <PageHeader
        title="New player"
        description="The profile is saved as a private draft. Publish it once consent is recorded."
        back={{ href: "/admin/players", label: "Players" }}
      />
      <ResourceForm
        action={savePlayer}
        items={playerFormItems(images)}
        values={{ squad: "first_team" }}
        submitLabel="Save draft"
        idPrefix="player"
        secondary={
          <Button asChild variant="ghost">
            <Link href="/admin/players">Cancel</Link>
          </Button>
        }
      />
    </>
  );
}
