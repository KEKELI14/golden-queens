import type { ReactNode } from "react";
import { ShieldAlert } from "lucide-react";

/*
 * Pieces for the admin pages that show someone's personal details: player
 * applications, partnership enquiries and contact messages.
 */

const LINK_CLASS = "font-medium text-navy-800 underline underline-offset-2 hover:text-navy-950";

export function NotGiven() {
  return <span className="text-stone-500">Not given</span>;
}

export function orNotGiven(value: string | null | undefined): ReactNode {
  return value ? value : <NotGiven />;
}

export function PhoneLink({ phone }: { phone: string | null }) {
  if (!phone) return <NotGiven />;
  return (
    <a className={LINK_CLASS} href={`tel:${phone.replace(/[^+\d]/g, "")}`}>
      {phone}
    </a>
  );
}

export function EmailLink({ email }: { email: string | null }) {
  if (!email) return <NotGiven />;
  return (
    <a className={`${LINK_CLASS} break-all`} href={`mailto:${email}`}>
      {email}
    </a>
  );
}

/** A website someone gave: linked only when it is a plain http(s) address, and never passed any referrer. */
export function WebsiteLink({ url }: { url: string | null }) {
  if (!url) return <NotGiven />;
  if (!/^https?:\/\//i.test(url)) return <span className="break-all">{url}</span>;
  return (
    <a className={`${LINK_CLASS} break-all`} href={url} target="_blank" rel="noopener noreferrer nofollow">
      {url}
    </a>
  );
}

/** Free text someone wrote, keeping their line breaks. */
export function Writing({ text }: { text: string | null }) {
  if (!text) return <NotGiven />;
  return <p className="whitespace-pre-line leading-relaxed">{text}</p>;
}

export function PrivacyNotice({ children }: { children: ReactNode }) {
  return (
    <div className="mb-6 flex gap-3 rounded-lg border border-gold-200 bg-gold-50 px-4 py-3 text-sm leading-relaxed text-gold-900">
      <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <p>{children}</p>
    </div>
  );
}
