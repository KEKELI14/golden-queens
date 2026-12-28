import { z } from "zod";
import { newPasswordSchema, PASSWORD_MAX_LENGTH } from "@/lib/auth/password";

/** Changing your own password: the current one proves it is you, and the new one is typed twice. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string({ error: "Enter your current password." }).min(1, "Enter your current password.").max(PASSWORD_MAX_LENGTH),
    newPassword: z.string({ error: "Choose a new password." }).pipe(newPasswordSchema),
    confirmPassword: z.string({ error: "Type the new password again." }),
  })
  .superRefine((value, ctx) => {
    if (value.newPassword !== value.confirmPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "The two new passwords do not match." });
    }
    if (value.newPassword === value.currentPassword) {
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "Choose a password you have not used here before." });
    }
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export interface SignInState {
  error: string | null;
  /** Kept so the form can show the email again after a refusal; the password never comes back. */
  email: string;
}

export const INITIAL_SIGN_IN_STATE: SignInState = { error: null, email: "" };

export const SIGN_IN_MESSAGES = {
  invalid:
    "That email and password do not match an active account. After 5 wrong passwords in a row an account is paused for 15 minutes.",
  throttled: "Too many sign-in attempts from here. Wait 15 minutes, then try again.",
  missing: "Enter your email address and password.",
  unavailable: "Sign-in is not available: this server is not connected to its database.",
  failed: "Sign-in failed because of a problem on the server. Try again in a moment.",
} as const;
