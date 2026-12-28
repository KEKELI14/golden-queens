"use client";

import { useRef, useState, useTransition, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, ImageUp, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

/** Mirrors the server's limits so obvious mistakes are caught before a slow upload. */
const MAX_BYTES = 15 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const ENDPOINT = "/api/admin/media";

type UploadState = { name: string; status: "waiting" | "uploading" | "done" | "failed"; message?: string };

function precheck(file: File): string | null {
  if (file.size > MAX_BYTES) return "Larger than 15 MB.";
  if (file.type && !ACCEPTED_TYPES.includes(file.type)) return "Not a JPEG, PNG, WebP or AVIF photo.";
  return null;
}

async function uploadOne(file: File): Promise<{ ok: boolean; message: string }> {
  const body = new FormData();
  body.set("file", file);
  try {
    const response = await fetch(ENDPOINT, { method: "POST", body, credentials: "same-origin" });
    const result = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
    if (response.ok && result?.ok) return { ok: true, message: result.message ?? "Uploaded." };
    return { ok: false, message: result?.message ?? `The server refused the upload (${response.status}).` };
  } catch {
    return { ok: false, message: "The server could not be reached. Check your connection." };
  }
}

/** Drop photos here or choose them; each is uploaded in turn and listed with its outcome. */
export function MediaUploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [isDragging, setDragging] = useState(false);
  const [isPending, startTransition] = useTransition();

  function setOne(index: number, change: Partial<UploadState>) {
    setUploads((current) => current.map((upload, position) => (position === index ? { ...upload, ...change } : upload)));
  }

  function start(files: File[]) {
    if (files.length === 0 || isPending) return;
    setUploads(files.map((file) => ({ name: file.name, status: "waiting" })));
    startTransition(async () => {
      let succeeded = 0;
      for (const [index, file] of files.entries()) {
        const problem = precheck(file);
        if (problem) {
          setOne(index, { status: "failed", message: problem });
          continue;
        }
        setOne(index, { status: "uploading" });
        const result = await uploadOne(file);
        setOne(index, { status: result.ok ? "done" : "failed", message: result.ok ? undefined : result.message });
        if (result.ok) succeeded += 1;
      }
      if (succeeded > 0) {
        toast.success(
          succeeded === 1
            ? "Photo uploaded. Add its description and confirm consent before it is used."
            : `${succeeded} photos uploaded. Add descriptions and confirm consent before they are used.`,
        );
        router.refresh();
      }
      if (succeeded < files.length) toast.error("Some files were not uploaded. See the list for why.");
      if (inputRef.current) inputRef.current.value = "";
    });
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    start(Array.from(event.dataTransfer.files));
  }

  return (
    <div>
      <label
        htmlFor="media-upload"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[4px] border-2 border-dashed px-6 py-8 text-center transition-colors",
          "focus-within:ring-3 focus-within:ring-gold-400/45",
          isDragging ? "border-gold-500 bg-gold-50" : "border-navy-950/20 bg-white hover:border-navy-950/40",
          isPending && "pointer-events-none opacity-70",
        )}
      >
        {isPending ? <LoaderCircle aria-hidden className="size-7 animate-spin text-navy-700" /> : <ImageUp aria-hidden className="size-7 text-navy-700" />}
        <span className="font-semibold text-navy-950">{isPending ? "Uploading…" : "Drop photos here, or choose files"}</span>
        <span className="text-sm text-stone-500">JPEG, PNG, WebP or AVIF, up to 15 MB each. Location data and other metadata are removed.</span>
        <input
          ref={inputRef}
          id="media-upload"
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          multiple
          className="sr-only"
          disabled={isPending}
          onChange={(event) => start(Array.from(event.currentTarget.files ?? []))}
        />
      </label>

      {uploads.length > 0 ? (
        <ul className="mt-3 divide-y divide-navy-950/[0.07] rounded-[4px] border border-navy-950/10 bg-white text-sm" aria-live="polite">
          {uploads.map((upload, index) => (
            <li key={`${upload.name}-${index}`} className="flex items-start gap-3 px-4 py-2.5">
              {upload.status === "done" ? (
                <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : upload.status === "failed" ? (
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-crimson-600" />
              ) : (
                <LoaderCircle aria-hidden className={cn("mt-0.5 size-4 shrink-0 text-stone-400", upload.status === "uploading" && "animate-spin text-navy-700")} />
              )}
              <div className="min-w-0">
                <p className="truncate font-medium text-navy-950">{upload.name}</p>
                <p className="text-stone-500">
                  {upload.status === "waiting" ? "Waiting" : upload.status === "uploading" ? "Uploading" : upload.status === "done" ? "Uploaded" : upload.message}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
