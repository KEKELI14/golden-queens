import { z } from "zod";
import { GALLERY_CATEGORIES } from "@/content/gallery-categories";
import { galleries } from "@/db/schema";
import { slugify } from "@/lib/slug";
import type { FormItem } from "../form-fields";
import { optionalBlock, optionalChoice, optionalDate, optionalId, optionalLine, requiredId, requiredLine, slugInput, slugProblem } from "../form-input";
import type { ImageOption } from "../media-options";

/** The most items one gallery holds. */
export const MAX_GALLERY_ITEMS = 200;

export const galleryFormSchema = z
  .object({
    id: optionalId,
    title: requiredLine("Add a title.", 120),
    slug: slugInput,
    description: optionalBlock(1000),
    category: optionalChoice(galleries.category.enumValues, "Choose a category from the list."),
    eventDate: optionalDate("Enter the date of the event, or leave it blank."),
    coverId: optionalId,
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify(input.title) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
  });

export type GalleryValues = Omit<z.output<typeof galleryFormSchema>, "id">;

/** A gallery goes live only with something visitors can see in it. */
export function galleryPublishProblem(publishableItems: number): string | null {
  return publishableItems > 0 ? null : "Add at least one photo or video with publication consent confirmed before publishing.";
}

export const galleryItemSchema = z.object({
  galleryId: requiredId("This gallery could not be found. Reload the page and try again."),
  mediaId: requiredId("Choose a photo or video."),
  caption: optionalLine(200),
});

export const moveItemSchema = z.object({
  id: requiredId("This item could not be found. Reload the page and try again."),
  direction: z.enum(["up", "down"]),
});

export function galleryFormItems(images: readonly ImageOption[]): FormItem[] {
  return [
    { kind: "section", title: "Gallery" },
    { kind: "text", name: "title", label: "Title", required: true, maxLength: 120, width: "half" },
    { kind: "select", name: "category", label: "Category", options: GALLERY_CATEGORIES.map(({ value, label }) => ({ value, label })), placeholder: "None", width: "half" },
    { kind: "text", inputType: "date", name: "eventDate", label: "Event date", width: "half", hint: "When the photos were taken." },
    { kind: "text", name: "slug", label: "URL slug", maxLength: 80, width: "half", hint: "Left blank, it is made from the title." },
    { kind: "textarea", name: "description", label: "Description", rows: 3, maxLength: 1000 },
    { kind: "image", name: "coverId", label: "Cover photo", options: images, placeholder: "First photo in the gallery", width: "half", hint: "Left blank, the first photo is used." },
  ];
}

export function galleryItemFormItems(media: readonly { value: string; label: string }[]): FormItem[] {
  return [
    { kind: "select", name: "mediaId", label: "Photo or video", required: true, options: media, placeholder: "Choose from the media library…", hint: "Only items with publication consent confirmed are listed." },
    { kind: "text", name: "caption", label: "Caption in this gallery", maxLength: 200, hint: "Left blank, the item's own caption is used." },
  ];
}
