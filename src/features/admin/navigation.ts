import { can, type Permission, type Role } from "@/lib/auth/permissions";

/*
 * The admin sidebar. Links a role cannot use are left out, but this is only
 * tidiness: every page and action checks the permission again on the server.
 */

export type AdminIcon =
  | "dashboard"
  | "news"
  | "categories"
  | "media"
  | "galleries"
  | "history"
  | "players"
  | "staff"
  | "fixtures"
  | "competitions"
  | "applications"
  | "enquiries"
  | "messages"
  | "subscribers"
  | "settings"
  | "users"
  | "audit";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: AdminIcon;
  permission: Permission | null;
}

export interface AdminNavSection {
  title: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV: readonly AdminNavSection[] = [
  {
    title: "Overview",
    items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", permission: null }],
  },
  {
    title: "Content",
    items: [
      { href: "/admin/news", label: "News", icon: "news", permission: "news:write" },
      { href: "/admin/news/categories", label: "News categories", icon: "categories", permission: "news:publish" },
      { href: "/admin/media", label: "Media library", icon: "media", permission: "media:upload" },
      { href: "/admin/galleries", label: "Galleries", icon: "galleries", permission: "media:manage" },
      { href: "/admin/history", label: "Club history", icon: "history", permission: "club:manage" },
    ],
  },
  {
    title: "Team and matches",
    items: [
      { href: "/admin/players", label: "Players", icon: "players", permission: "team:manage" },
      { href: "/admin/staff", label: "Technical team", icon: "staff", permission: "team:manage" },
      { href: "/admin/fixtures", label: "Fixtures and results", icon: "fixtures", permission: "fixtures:manage" },
      { href: "/admin/competitions", label: "Competitions", icon: "competitions", permission: "fixtures:manage" },
    ],
  },
  {
    title: "Inbox",
    items: [
      { href: "/admin/applications", label: "Applications", icon: "applications", permission: "applications:view" },
      { href: "/admin/enquiries", label: "Partnership enquiries", icon: "enquiries", permission: "enquiries:manage" },
      { href: "/admin/messages", label: "Contact messages", icon: "messages", permission: "enquiries:manage" },
      { href: "/admin/subscribers", label: "Newsletter", icon: "subscribers", permission: "subscribers:manage" },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/admin/settings", label: "Site settings", icon: "settings", permission: "settings:manage" },
      { href: "/admin/users", label: "Accounts", icon: "users", permission: "users:manage" },
      { href: "/admin/audit", label: "Audit log", icon: "audit", permission: "audit:view" },
    ],
  },
];

/** The sections and links a role can open; empty sections are dropped. */
export function navFor(role: Role): AdminNavSection[] {
  return ADMIN_NAV.map((section) => ({
    ...section,
    items: section.items.filter((item) => item.permission === null || can(role, item.permission)),
  })).filter((section) => section.items.length > 0);
}

/** Whether `href` is the current page or one of its children; the dashboard matches only itself. */
export function isActiveHref(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  // "/admin/news" should not light up on "/admin/news/categories", which has its own link.
  const nested = ADMIN_NAV.flatMap((section) => section.items).some(
    (item) => item.href !== href && item.href.startsWith(`${href}/`) && (pathname === item.href || pathname.startsWith(`${item.href}/`)),
  );
  return !nested;
}
