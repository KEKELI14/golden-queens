import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: { template: "%s | Admin | Golden Queens SC", default: "Admin | Golden Queens SC" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/** Everything under /admin: private, never indexed, outside the public site's header and footer. */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return children;
}
