"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Reveal } from "@/features/admin/action-result";

/**
 * Shows a value the server will never show again (a one-time password) and
 * stays open until the administrator confirms they have it.
 */
export function RevealDialog({ reveal, onClose }: { reveal: Reveal | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error("Copying was blocked by the browser. Select the text and copy it instead.");
    }
  }

  return (
    <AlertDialog
      open={reveal !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false);
          onClose();
        }
      }}
    >
      {reveal ? (
        // Escape would dismiss it before the value was copied; closing takes the explicit button.
        <AlertDialogContent onEscapeKeyDown={(event) => event.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{reveal.title}</AlertDialogTitle>
            <AlertDialogDescription>{reveal.note}</AlertDialogDescription>
          </AlertDialogHeader>
          {/* Stacked, and wrapping only at the hyphens, so no group of characters is ever split across lines. */}
          <div className="grid justify-items-center gap-3 rounded-lg border border-navy-950/15 bg-ivory-50 p-4">
            <code className="select-all break-words text-center font-mono text-lg tracking-wide text-navy-950">{reveal.value}</code>
            <Button type="button" variant="outline" size="sm" onClick={() => copy(reveal.value)}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <AlertDialogFooter>
            <AlertDialogAction variant="navy">I have passed it on</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      ) : null}
    </AlertDialog>
  );
}
