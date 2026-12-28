"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ImageOff, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/forms/form-controls";
import { Button } from "@/components/ui/button";
import type { ActionResult, Reveal } from "@/features/admin/action-result";
import { isField, type FieldConfig, type FormItem, type FormValues, type ImageFieldConfig } from "@/features/admin/form-fields";
import type { FieldErrors } from "@/features/admin/form-input";
import { RevealDialog } from "./reveal-dialog";

const WIDTH_CLASS = { full: "sm:col-span-6", half: "sm:col-span-3", third: "sm:col-span-2" } as const;

export const NETWORK_ERROR_MESSAGE = "The server could not be reached, so nothing was saved. Check your connection and try again.";

interface ResourceFormProps {
  action: (formData: FormData) => Promise<ActionResult>;
  items: readonly FormItem[];
  values?: FormValues;
  /** Fixed values posted with the form, such as the id of the record being edited. */
  hidden?: Record<string, string>;
  submitLabel: string;
  resetOnSuccess?: boolean;
  /** Extra controls beside the submit button, such as a Cancel link. */
  secondary?: ReactNode;
  idPrefix?: string;
}

function stringValue(value: FormValues[string]): string {
  return value === null || value === undefined || typeof value === "boolean" ? "" : String(value);
}

function Field({ field, value, error, id }: { field: FieldConfig; value: FormValues[string]; error?: string; id: string }) {
  const optional = !field.required;
  switch (field.kind) {
    case "text":
      return (
        <TextField
          id={id}
          name={field.name}
          label={field.label}
          hint={field.hint}
          error={error}
          optional={optional}
          type={field.inputType ?? "text"}
          defaultValue={stringValue(value)}
          required={field.required}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          min={field.min}
          max={field.max}
          autoComplete={field.autoComplete ?? "off"}
        />
      );
    case "textarea":
      return (
        <TextAreaField
          id={id}
          name={field.name}
          label={field.label}
          hint={field.hint}
          error={error}
          optional={optional}
          rows={field.rows ?? 4}
          defaultValue={stringValue(value)}
          required={field.required}
          maxLength={field.maxLength}
          placeholder={field.placeholder}
          className={field.code ? "[&_textarea]:font-mono [&_textarea]:text-sm" : undefined}
        />
      );
    case "select":
      return (
        <SelectField
          id={id}
          name={field.name}
          label={field.label}
          hint={field.hint}
          error={error}
          optional={optional}
          options={field.options}
          placeholder={field.placeholder}
          defaultValue={stringValue(value)}
          required={field.required}
        />
      );
    case "checkbox":
      return (
        <div>
          <CheckboxField id={id} name={field.name} label={field.label} error={error} defaultChecked={value === true} />
          {field.hint ? <p className="mt-1 pl-8 text-sm leading-relaxed text-stone-500">{field.hint}</p> : null}
        </div>
      );
    case "image":
      return <ImageField field={field} value={stringValue(value)} error={error} id={id} />;
  }
}

/** A library image chosen from a list, with a thumbnail of the current choice. */
function ImageField({ field, value, error, id }: { field: ImageFieldConfig; value: string; error?: string; id: string }) {
  const [selected, setSelected] = useState(value);
  const preview = field.options.find((option) => option.value === selected);
  return (
    <div className="flex items-end gap-4">
      <SelectField
        id={id}
        name={field.name}
        label={field.label}
        hint={field.hint}
        error={error}
        optional={!field.required}
        options={field.options}
        placeholder={field.placeholder}
        defaultValue={value}
        required={field.required}
        onChange={(event) => setSelected(event.currentTarget.value)}
        className="min-w-0 flex-1"
      />
      <div className="mb-0.5 flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-[3px] border border-navy-950/10 bg-stone-100">
        {preview ? (
          // A plain thumbnail: admin previews skip the image optimiser, which would cache every library image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.url} alt="" className="size-full object-cover" />
        ) : (
          <ImageOff aria-hidden className="size-6 text-stone-400" />
        )}
      </div>
    </div>
  );
}

/** A form described by field configs, submitted to a server action, with inline errors and toasts. */
export function ResourceForm({
  action,
  items,
  values = {},
  hidden = {},
  submitLabel,
  resetOnSuccess = false,
  secondary,
  idPrefix = "field",
}: ResourceFormProps) {
  const router = useRouter();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();
  const [revealed, setRevealed] = useState<{ reveal: Reveal; redirectTo?: string } | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await action(formData);
      } catch {
        toast.error(NETWORK_ERROR_MESSAGE);
        return;
      }
      if (result.ok) {
        setErrors({});
        toast.success(result.message);
        if (resetOnSuccess) form.reset();
        // A value shown once stays on screen; the redirect waits until it is dismissed.
        if (result.reveal) setRevealed({ reveal: result.reveal, redirectTo: result.redirectTo });
        else if (result.redirectTo) router.push(result.redirectTo);
        return;
      }
      const fieldErrors = result.fieldErrors ?? {};
      setErrors(fieldErrors);
      toast.error(result.message);
      const firstInvalid = items.filter(isField).find((field) => fieldErrors[field.name]);
      if (firstInvalid) document.getElementById(`${idPrefix}-${firstInvalid.name}`)?.focus();
    });
  }

  return (
    <form onSubmit={handleSubmit} aria-busy={isPending || undefined}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="grid gap-x-6 gap-y-7 sm:grid-cols-6">
        {items.map((item, index) =>
          item.kind === "section" ? (
            <div key={`section-${index}`} className={cn("sm:col-span-6", index > 0 && "mt-4 border-t border-navy-950/10 pt-8")}>
              <h2 className="font-display text-lg font-semibold text-navy-950">{item.title}</h2>
              {item.description ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-stone-500">{item.description}</p> : null}
            </div>
          ) : (
            <div key={item.name} className={cn("col-span-1", WIDTH_CLASS[item.width ?? "full"])}>
              <Field field={item} value={values[item.name]} error={errors[item.name]} id={`${idPrefix}-${item.name}`} />
            </div>
          ),
        )}
      </div>
      <div className="sticky bottom-0 z-10 -mx-1 mt-10 flex flex-wrap items-center justify-end gap-3 border-t border-navy-950/10 bg-ivory-50/95 px-1 py-4 backdrop-blur-sm">
        {secondary}
        <Button type="submit" variant="navy" disabled={isPending}>
          {isPending ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
          {isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
      <RevealDialog
        reveal={revealed?.reveal ?? null}
        onClose={() => {
          const redirectTo = revealed?.redirectTo;
          setRevealed(null);
          if (redirectTo) router.push(redirectTo);
        }}
      />
    </form>
  );
}
