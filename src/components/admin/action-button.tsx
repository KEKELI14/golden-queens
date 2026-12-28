"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult, Reveal } from "@/features/admin/action-result";
import { NETWORK_ERROR_MESSAGE } from "./resource-form";
import { RevealDialog } from "./reveal-dialog";

interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
}

interface ActionButtonProps {
  action: (formData: FormData) => Promise<ActionResult>;
  /** Posted as form fields, for example { id, status }. */
  payload: Record<string, string>;
  children: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** Asks first; use for anything destructive or that changes what the public sees. */
  confirm?: ConfirmOptions;
  className?: string;
}

/** One button that runs a server action (publish, archive, delete), with an optional confirmation dialog. */
export function ActionButton({ action, payload, children, variant = "outline", size = "sm", confirm, className }: ActionButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [revealed, setRevealed] = useState<{ reveal: Reveal; redirectTo?: string } | null>(null);

  function run() {
    const formData = new FormData();
    for (const [name, value] of Object.entries(payload)) formData.set(name, value);
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await action(formData);
      } catch {
        toast.error(NETWORK_ERROR_MESSAGE);
        return;
      }
      setOpen(false);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      if (result.reveal) setRevealed({ reveal: result.reveal, redirectTo: result.redirectTo });
      else if (result.redirectTo) router.push(result.redirectTo);
    });
  }

  const revealDialog = (
    <RevealDialog
      reveal={revealed?.reveal ?? null}
      onClose={() => {
        const redirectTo = revealed?.redirectTo;
        setRevealed(null);
        if (redirectTo) router.push(redirectTo);
      }}
    />
  );

  const spinner = isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : null;

  if (!confirm) {
    return (
      <>
        <Button type="button" variant={variant} size={size} disabled={isPending} onClick={run} className={className}>
          {spinner}
          {children}
        </Button>
        {revealDialog}
      </>
    );
  }

  return (
    <>
      <AlertDialog open={open} onOpenChange={(next) => (isPending ? undefined : setOpen(next))}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant={variant} size={size} disabled={isPending} className={className}>
            {children}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm.destructive ? "destructive" : "navy"}
              disabled={isPending}
              onClick={(event) => {
                event.preventDefault();
                run();
              }}
            >
              {spinner}
              {confirm.confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {revealDialog}
    </>
  );
}
