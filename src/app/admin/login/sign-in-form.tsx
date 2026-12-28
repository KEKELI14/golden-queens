"use client";

import { useActionState } from "react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { TextField } from "@/components/forms/form-controls";
import { Button } from "@/components/ui/button";
import { signIn } from "@/features/admin/auth/actions";
import { INITIAL_SIGN_IN_STATE } from "@/features/admin/auth/schema";

/** A native form posting to the sign-in action: it works before JavaScript loads, too. */
export function SignInForm() {
  const [state, formAction, isPending] = useActionState(signIn, INITIAL_SIGN_IN_STATE);

  return (
    <form action={formAction} className="space-y-6">
      {state.error ? (
        <div role="alert" className="flex gap-2.5 rounded-[3px] border border-crimson-200 bg-crimson-50 p-3.5 text-sm leading-relaxed text-crimson-800">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>{state.error}</p>
        </div>
      ) : null}
      <TextField
        id="email"
        name="email"
        type="email"
        label="Email address"
        autoComplete="username"
        required
        maxLength={254}
        defaultValue={state.email}
        // A remount restores the email after the action resets the form.
        key={state.email}
      />
      <TextField
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="current-password"
        required
        maxLength={128}
      />
      <Button type="submit" variant="navy" size="lg" className="w-full" disabled={isPending}>
        {isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
        {isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
