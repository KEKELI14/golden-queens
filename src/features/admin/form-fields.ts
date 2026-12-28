/*
 * Serializable descriptions of admin form fields. Server pages describe a
 * form with these and hand it to the ResourceForm client component; the
 * matching Zod schema in each module validates what comes back.
 */

export type FieldWidth = "full" | "half" | "third";

interface FieldBase {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  width?: FieldWidth;
}

export interface TextFieldConfig extends FieldBase {
  kind: "text";
  inputType?: "text" | "email" | "url" | "number" | "date" | "datetime-local" | "password";
  maxLength?: number;
  placeholder?: string;
  min?: number;
  max?: number;
  autoComplete?: string;
}

export interface TextAreaFieldConfig extends FieldBase {
  kind: "textarea";
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  /** Monospaced, for Markdown article bodies. */
  code?: boolean;
}

export interface SelectFieldConfig extends FieldBase {
  kind: "select";
  options: readonly { value: string; label: string }[];
  placeholder: string;
}

export interface CheckboxFieldConfig extends FieldBase {
  kind: "checkbox";
}

/** A choice of image from the media library, previewed beside the list. */
export interface ImageFieldConfig extends FieldBase {
  kind: "image";
  options: readonly { value: string; label: string; url: string }[];
  placeholder: string;
}

export interface SectionConfig {
  kind: "section";
  title: string;
  description?: string;
}

export type FieldConfig = TextFieldConfig | TextAreaFieldConfig | SelectFieldConfig | CheckboxFieldConfig | ImageFieldConfig;
export type FormItem = FieldConfig | SectionConfig;

export type FormValues = Record<string, string | number | boolean | null | undefined>;

export function isField(item: FormItem): item is FieldConfig {
  return item.kind !== "section";
}

/** Select options from a label map, in the map's order. */
export function optionsFrom<Value extends string>(labels: Readonly<Record<Value, string>>): { value: Value; label: string }[] {
  return (Object.entries(labels) as [Value, string][]).map(([value, label]) => ({ value, label }));
}
