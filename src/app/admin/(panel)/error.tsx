"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl rounded-[4px] border border-crimson-200 bg-white p-8 text-center">
      <TriangleAlert aria-hidden className="mx-auto size-10 text-crimson-600" />
      <h1 className="mt-4 font-display text-xl font-semibold text-navy-950">This page could not be loaded</h1>
      <p className="mt-2 text-sm leading-relaxed text-stone-600">
        Nothing has been changed. Try again; if it keeps happening, tell the site administrator
        {error.digest ? (
          <>
            {" "}
            and quote reference <code className="font-mono text-navy-950">{error.digest}</code>
          </>
        ) : null}
        .
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <Button variant="navy" onClick={reset}>
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/admin">Dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
