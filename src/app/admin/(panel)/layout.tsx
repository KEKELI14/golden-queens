import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { getAdminSession, LOGIN_PATH } from "@/lib/auth/dal";

// Every admin page depends on who is signed in, so the panel renders per request.
// This check is not the only one: each page and each server action checks again.
export const instant = false;

export default async function AdminPanelLayout({ children }: { children: ReactNode }) {
  const session = await getAdminSession();
  if (!session) redirect(LOGIN_PATH);
  return <AdminShell user={session.user}>{children}</AdminShell>;
}
