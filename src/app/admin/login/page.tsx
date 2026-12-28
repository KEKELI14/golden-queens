import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Crest } from "@/components/brand/crest";
import { ACCOUNT_PATH, getAdminSession } from "@/lib/auth/dal";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

// Reads the session cookie to send signed-in admins straight on, so it renders per request.
export const instant = false;

export default async function AdminLoginPage() {
  const session = await getAdminSession();
  if (session) redirect(session.user.mustChangePassword ? ACCOUNT_PATH : "/admin");

  return (
    <main
      id="main"
      className="relative flex min-h-svh items-center justify-center overflow-hidden bg-navy-950 px-4 py-16"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_50%_-10%,rgb(251_197_22/0.14),transparent_60%)]"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Crest size={72} priority />
          <p className="mt-5 text-xs font-semibold tracking-[0.22em] text-gold-300 uppercase">Golden Queens SC</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-white">Club admin</h1>
          <p className="mt-2 text-sm text-ivory-50/60">For club staff with an admin account.</p>
        </div>
        <div className="rounded-[4px] bg-ivory-50 p-6 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] sm:p-8">
          <SignInForm />
        </div>
        <p className="mt-6 text-center text-xs leading-relaxed text-ivory-50/50">
          Accounts are created by a super administrator. Forgotten your password? Ask one to reset it.
        </p>
      </div>
    </main>
  );
}
