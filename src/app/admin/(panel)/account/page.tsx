import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { DetailList, PageHeader, Panel } from "@/components/admin/page-parts";
import { ResourceForm } from "@/components/admin/resource-form";
import { changePassword } from "@/features/admin/auth/actions";
import type { FormItem } from "@/features/admin/form-fields";
import { requireAdmin } from "@/lib/auth/dal";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Your account" };
export const instant = false;

const PASSWORD_ITEMS: readonly FormItem[] = [
  { kind: "text", inputType: "password", name: "currentPassword", label: "Current password", required: true, autoComplete: "current-password", maxLength: 128 },
  {
    kind: "text",
    inputType: "password",
    name: "newPassword",
    label: "New password",
    required: true,
    autoComplete: "new-password",
    maxLength: 128,
    hint: `At least ${PASSWORD_MIN_LENGTH} characters. A short sentence you will remember works well.`,
  },
  { kind: "text", inputType: "password", name: "confirmPassword", label: "New password again", required: true, autoComplete: "new-password", maxLength: 128 },
];

export default async function AccountPage() {
  const session = await requireAdmin({ allowPendingPassword: true });
  const { user } = session;

  return (
    <>
      <PageHeader title="Your account" description="Your sign-in details. Changing your password signs out every other device." />
      {user.mustChangePassword ? (
        <div role="status" className="mb-6 flex gap-3 rounded-[4px] border border-gold-300 bg-gold-50 p-4 text-sm leading-relaxed text-gold-900">
          <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p>
            <strong className="font-semibold">Choose your own password to continue.</strong> You signed in with a one-time password,
            so the rest of the admin area opens once you have replaced it.
          </p>
        </div>
      ) : null}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="Change password">
          <ResourceForm action={changePassword} items={PASSWORD_ITEMS} submitLabel="Change password" resetOnSuccess idPrefix="password" />
        </Panel>
        <Panel title="Your details">
          <DetailList
            columns={1}
            items={[
              { label: "Name", value: user.name },
              { label: "Email", value: user.email },
              { label: "Role", value: `${ROLE_LABELS[user.role]}. ${ROLE_DESCRIPTIONS[user.role]}` },
            ]}
          />
          <p className="mt-5 text-sm leading-relaxed text-stone-500">Your name, email and role are changed by a super administrator.</p>
        </Panel>
      </div>
    </>
  );
}
