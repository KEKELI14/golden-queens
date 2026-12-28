import { z } from "zod";
import { RESERVED_ARTICLE_SLUGS } from "@/db/schema";
import { slugify } from "@/lib/slug";
import type { FormItem } from "../form-fields";
import {
  checkbox,
  integerOr,
  markdown,
  optionalBlock,
  optionalClubDateTime,
  optionalId,
  optionalInteger,
  optionalLine,
  requiredLine,
  slugInput,
  slugProblem,
} from "../form-input";
import type { ImageOption } from "../media-options";

export const ARTICLE_LIMITS = {
  title: 160,
  excerpt: 320,
  body: 60_000,
  byline: 80,
  seoTitle: 70,
  seoDescription: 170,
} as const;

/** What the article form posts. A blank slug is made from the headline. */
export const articleFormSchema = z
  .object({
    id: optionalId,
    title: requiredLine("Add a headline.", ARTICLE_LIMITS.title),
    slug: slugInput,
    categoryId: optionalId,
    excerpt: optionalBlock(ARTICLE_LIMITS.excerpt).transform((value) => value ?? ""),
    body: markdown(ARTICLE_LIMITS.body),
    coverId: optionalId,
    bylineName: optionalLine(ARTICLE_LIMITS.byline),
    readingMinutes: optionalInteger(1, 120, "Enter a whole number of minutes from 1 to 120, or leave it blank."),
    publishedAt: optionalClubDateTime("Enter a date and time, or leave it blank."),
    isFeatured: checkbox,
    seoTitle: optionalLine(ARTICLE_LIMITS.seoTitle),
    seoDescription: optionalLine(ARTICLE_LIMITS.seoDescription),
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify(input.title) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug, RESERVED_ARTICLE_SLUGS);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
  });

export type ArticleFormInput = z.output<typeof articleFormSchema>;
export type ArticleValues = Omit<ArticleFormInput, "id">;

/** An article needs words before it can go live. */
export function publishProblem(article: { title: string; body: string }): string | null {
  if (!article.title.trim()) return "Add a headline before publishing.";
  if (!article.body.trim()) return "Write the article before publishing: the body is empty.";
  return null;
}

export const categoryFormSchema = z
  .object({
    id: optionalId,
    name: requiredLine("Add a name.", 60),
    slug: slugInput,
    description: optionalBlock(300),
    sortOrder: integerOr(0, 0, 999, "Enter a whole number from 0 to 999."),
  })
  .transform((input) => ({ ...input, slug: input.slug || slugify(input.name) }))
  .superRefine((input, context) => {
    const problem = slugProblem(input.slug);
    if (problem) context.addIssue({ code: "custom", path: ["slug"], message: problem });
  });

export type CategoryValues = Omit<z.output<typeof categoryFormSchema>, "id">;

interface ArticleFormOptions {
  categories: readonly { value: string; label: string }[];
  images: readonly ImageOption[];
}

export function articleFormItems({ categories, images }: ArticleFormOptions): FormItem[] {
  return [
    { kind: "section", title: "Article" },
    { kind: "text", name: "title", label: "Headline", required: true, maxLength: ARTICLE_LIMITS.title },
    {
      kind: "text",
      name: "slug",
      label: "URL slug",
      width: "half",
      maxLength: 80,
      placeholder: "made-from-the-headline",
      hint: "The end of the article's web address. Left blank, it is made from the headline. Changing it later breaks links already shared.",
    },
    { kind: "select", name: "categoryId", label: "Category", width: "half", options: categories, placeholder: "No category" },
    {
      kind: "textarea",
      name: "excerpt",
      label: "Summary",
      rows: 3,
      maxLength: ARTICLE_LIMITS.excerpt,
      hint: "One or two sentences shown on news cards and in search results.",
    },
    {
      kind: "textarea",
      name: "body",
      label: "Article text",
      rows: 22,
      code: true,
      maxLength: ARTICLE_LIMITS.body,
      hint: "Markdown: a blank line between paragraphs, ## for a subheading, **bold**, - for a list, [words](https://…) for a link.",
    },
    { kind: "section", title: "Presentation", description: "How the article appears on news listings and the article page." },
    {
      kind: "image",
      name: "coverId",
      label: "Cover photo",
      width: "half",
      options: images,
      placeholder: "No cover photo",
      hint: "Only photos with publication consent confirmed in the media library are listed.",
    },
    {
      kind: "text",
      name: "bylineName",
      label: "Byline",
      width: "half",
      maxLength: ARTICLE_LIMITS.byline,
      hint: "The name shown as the author. Left blank, the article is credited to the club.",
    },
    {
      kind: "text",
      inputType: "datetime-local",
      name: "publishedAt",
      label: "Publication date",
      width: "third",
      hint: "Club time (GMT). Left blank, it is set when you publish. A future time schedules the article.",
    },
    {
      kind: "text",
      inputType: "number",
      name: "readingMinutes",
      label: "Reading time in minutes",
      width: "third",
      min: 1,
      max: 120,
      hint: "Left blank, it is estimated from the length.",
    },
    { kind: "checkbox", name: "isFeatured", label: "Feature on the news page", width: "third", hint: "The newest featured stories lead the news page." },
    { kind: "section", title: "Search engines", description: "Optional. Left blank, the headline and summary are used." },
    { kind: "text", name: "seoTitle", label: "Search title", width: "half", maxLength: ARTICLE_LIMITS.seoTitle },
    { kind: "text", name: "seoDescription", label: "Search description", width: "half", maxLength: ARTICLE_LIMITS.seoDescription },
  ];
}

export const CATEGORY_FORM_ITEMS: FormItem[] = [
  { kind: "text", name: "name", label: "Name", required: true, maxLength: 60, width: "half" },
  {
    kind: "text",
    name: "slug",
    label: "URL slug",
    maxLength: 80,
    width: "half",
    hint: "Used in /news/category/… Left blank, it is made from the name.",
  },
  { kind: "textarea", name: "description", label: "Description", rows: 3, maxLength: 300, hint: "Shown at the top of the category page." },
  { kind: "text", inputType: "number", name: "sortOrder", label: "Order", width: "third", min: 0, max: 999, hint: "Lower numbers come first." },
];
