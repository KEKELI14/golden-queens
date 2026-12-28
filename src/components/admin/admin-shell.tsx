import Link from "next/link";
import type { ReactNode } from "react";
import { ExternalLink, KeyRound, LogOut } from "lucide-react";
import { Crest } from "@/components/brand/crest";
import { SkipLink } from "@/components/layout/skip-link";
import { signOut } from "@/features/admin/auth/actions";
import { navFor } from "@/features/admin/navigation";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import type { AdminIdentity } from "@/lib/auth/session-store";
import { AdminMobileNav, AdminNav } from "./admin-nav";

function Brand() {
  return (
    <Link href="/admin" className="flex items-center gap-3 rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-gold-400">
      <Crest size={36} decorative />
      <span className="leading-tight">
        <span className="block font-display text-[0.95rem] font-semibold text-white">Golden Queens</span>
        <span className="block text-[0.68rem] font-semibold tracking-[0.2em] text-gold-300 uppercase">Club admin</span>
      </span>
    </Link>
  );
}

function AccountPanel({ user }: { user: AdminIdentity }) {
  return (
    <div className="border-t border-white/10 p-4">
      <p className="truncate text-sm font-semibold text-white">{user.name}</p>
      <p className="truncate text-xs text-ivory-50/55">{ROLE_LABELS[user.role]}</p>
      <div className="mt-3 flex flex-col gap-1 text-sm">
        <Link href="/admin/account" className="flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-ivory-50/75 hover:bg-white/6 hover:text-white">
          <KeyRound aria-hidden className="size-4" />
          Account and password
        </Link>
        <Link href="/" className="flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-ivory-50/75 hover:bg-white/6 hover:text-white">
          <ExternalLink aria-hidden className="size-4" />
          View the public site
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="flex w-full cursor-pointer items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-ivory-50/75 hover:bg-white/6 hover:text-white"
          >
            <LogOut aria-hidden className="size-4" />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

/** The signed-in admin frame: a navy sidebar on large screens, a menu sheet on small ones. */
export function AdminShell({ user, children }: { user: AdminIdentity; children: ReactNode }) {
  const sections = navFor(user.role);
  return (
    <div className="min-h-svh bg-ivory-50 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-svh flex-col bg-navy-950 text-ivory-50 lg:flex">
        <div className="px-5 pt-6 pb-2">
          <Brand />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-6">
          <AdminNav sections={sections} />
        </div>
        <AccountPanel user={user} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 bg-navy-950 px-4 text-ivory-50 lg:hidden">
          <Brand />
          <AdminMobileNav sections={sections} footer={<AccountPanel user={user} />} />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 py-8 outline-none sm:px-6 lg:px-10 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}
