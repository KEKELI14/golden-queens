import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { DemoBadge, EmptyState, Panel, StatusBadge } from "@/components/admin/page-parts";
import { getDb } from "@/db/client";
import { loadDashboard, type DashboardFixture } from "@/features/admin/dashboard/repository";
import { requireAdmin } from "@/lib/auth/dal";
import { can } from "@/lib/auth/permissions";
import { formatAdminDateTime, formatKickoffTime, formatMatchDay } from "@/lib/format";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

function StatTile({ label, value, detail, href }: { label: string; value: ReactNode; detail?: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-semibold tracking-[0.14em] text-stone-500 uppercase">{label}</p>
      <p className="mt-3 font-display text-3xl font-semibold text-navy-950 tabular-nums">{value}</p>
      {detail ? <p className="mt-1 text-sm text-stone-600">{detail}</p> : null}
    </>
  );
  const tileClass = "flex flex-col rounded-[4px] border border-navy-950/10 bg-white p-5 shadow-[0_1px_2px_rgb(4_10_28/0.04)]";
  return href ? (
    <Link href={href} className={`${tileClass} group transition-colors hover:border-gold-500/60 focus-visible:ring-3 focus-visible:ring-gold-400/45 focus-visible:outline-none`}>
      {body}
      <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold text-navy-700 group-hover:text-navy-950">
        Open
        <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  ) : (
    <div className={tileClass}>{body}</div>
  );
}

const VENUE = { home: "Home", away: "Away", neutral: "Neutral venue" } as const;

function FixtureList({ fixtures, showScore }: { fixtures: DashboardFixture[]; showScore?: boolean }) {
  return (
    <ul className="divide-y divide-navy-950/8">
      {fixtures.map((fixture) => (
        <li key={fixture.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <Link href={`/admin/fixtures/${fixture.id}`} className="font-semibold text-navy-950 hover:underline">
              {VENUE[fixture.venueSide] === "Away" ? "at " : "v "}
              {fixture.opponentName}
            </Link>
            <p className="text-sm text-stone-500">
              {formatMatchDay(fixture.kickoffAt)}, {formatKickoffTime(fixture.kickoffAt, fixture.kickoffTimeTbc)} · {VENUE[fixture.venueSide]}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {fixture.isDemo ? <DemoBadge /> : null}
            {fixture.publishStatus !== "published" ? <StatusBadge>Not public</StatusBadge> : null}
            {showScore ? (
              <span className="font-display text-lg font-semibold text-navy-950 tabular-nums">
                {fixture.goalsFor}:{fixture.goalsAgainst}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminDashboardPage() {
  const session = await requireAdmin();
  const { role } = session.user;
  const seesAudit = can(role, "audit:view");
  const data = await loadDashboard(getDb(), {
    now: new Date(),
    includeApplications: can(role, "applications:view"),
    includeInbox: can(role, "enquiries:manage"),
    activityActorId: seesAudit ? null : session.user.id,
  });
  const next = data.upcoming[0];
  const firstName = session.user.name.split(" ")[0];

  return (
    <>
      <header className="mb-8">
        <p className="text-xs font-semibold tracking-[0.16em] text-gold-700 uppercase">Club admin</p>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">Welcome back, {firstName}</h1>
        <p className="mt-2 text-[0.95rem] text-stone-600">Every figure here is counted from the club&apos;s own records.</p>
      </header>

      <section aria-label="At a glance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Published articles"
          value={data.articles.published}
          detail={`${data.articles.drafts} ${data.articles.drafts === 1 ? "draft" : "drafts"} in progress`}
          href={can(role, "news:write") ? "/admin/news" : undefined}
        />
        <StatTile
          label="Public player profiles"
          value={data.squad.published}
          detail={`${data.squad.total} in the squad list, drafts included`}
          href={can(role, "team:manage") ? "/admin/players" : undefined}
        />
        <StatTile
          label="Next match"
          value={next ? formatMatchDay(next.kickoffAt) : "None"}
          detail={next ? `v ${next.opponentName}` : "No upcoming fixture is scheduled"}
          href={can(role, "fixtures:manage") ? "/admin/fixtures" : undefined}
        />
        {data.applications ? (
          <StatTile
            label="Applications to review"
            value={data.applications.pending}
            detail={`${data.applications.total} received in total`}
            href="/admin/applications?status=pending"
          />
        ) : data.inbox ? null : (
          <StatTile label="Your role" value={role === "editor" ? "Editor" : "Admin"} detail="Drafts are published by a content administrator" />
        )}
      </section>

      {data.inbox ? (
        <section aria-label="Inbox" className="mt-4 grid gap-4 sm:grid-cols-2">
          <StatTile label="New partnership enquiries" value={data.inbox.enquiries} detail="Still marked as new" href="/admin/enquiries?status=new" />
          <StatTile label="New contact messages" value={data.inbox.messages} detail="Still marked as new" href="/admin/messages?status=new" />
        </section>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel title="Upcoming fixtures">
          {data.upcoming.length ? (
            <FixtureList fixtures={data.upcoming} />
          ) : (
            <p className="text-sm text-stone-500">No fixtures are scheduled. Add one when it is confirmed.</p>
          )}
        </Panel>
        <Panel title="Recent results">
          {data.results.length ? (
            <FixtureList fixtures={data.results} showScore />
          ) : (
            <p className="text-sm text-stone-500">No results have been recorded yet.</p>
          )}
        </Panel>
      </div>

      <Panel
        title={seesAudit ? "Recent admin activity" : "Your recent activity"}
        className="mt-6"
        actions={
          seesAudit ? (
            <Link href="/admin/audit" className="text-sm font-semibold text-navy-700 hover:text-navy-950">
              Full audit log
            </Link>
          ) : null
        }
      >
        {data.activity.length ? (
          <ol className="divide-y divide-navy-950/8">
            {data.activity.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                <span className="min-w-0 text-navy-950">
                  {entry.summary ?? entry.action}
                  {seesAudit && entry.actorEmail ? <span className="text-stone-500"> by {entry.actorEmail}</span> : null}
                </span>
                <time dateTime={entry.createdAt.toISOString()} className="text-stone-500 tabular-nums">
                  {formatAdminDateTime(entry.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState title="Nothing yet">Changes made in the admin area are listed here as they happen.</EmptyState>
        )}
      </Panel>
    </>
  );
}
