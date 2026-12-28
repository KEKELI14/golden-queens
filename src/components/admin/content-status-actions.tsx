import { ActionButton } from "@/components/admin/action-button";
import type { ActionResult } from "@/features/admin/action-result";
import type { ContentStatus } from "@/features/admin/content-status";

interface ContentStatusActionsProps {
  id: string;
  status: ContentStatus;
  action: (formData: FormData) => Promise<ActionResult>;
  /** "article", "player profile": used in the confirmation text. */
  noun: string;
}

/**
 * The lifecycle buttons for a draft, published or archived record. Taking
 * something off the site asks for confirmation; putting it on does not,
 * since it can be withdrawn again at once.
 */
export function ContentStatusActions({ id, status, action, noun }: ContentStatusActionsProps) {
  const to = (target: ContentStatus) => ({ id, status: target });
  return (
    <>
      {status !== "published" ? (
        <ActionButton action={action} payload={to("published")} variant="navy">
          Publish
        </ActionButton>
      ) : (
        <ActionButton
          action={action}
          payload={to("draft")}
          confirm={{
            title: `Take this ${noun} off the site?`,
            description: `It moves back to drafts and disappears from the public site at once. You can publish it again later.`,
            confirmLabel: "Move to drafts",
          }}
        >
          Unpublish
        </ActionButton>
      )}
      {status === "archived" ? (
        <ActionButton action={action} payload={to("draft")}>
          Restore to drafts
        </ActionButton>
      ) : (
        <ActionButton
          action={action}
          payload={to("archived")}
          confirm={{
            title: `Archive this ${noun}?`,
            description:
              status === "published"
                ? "It disappears from the public site at once but is kept here, where it can be restored."
                : "It is set aside from the working list but kept here, where it can be restored.",
            confirmLabel: "Archive",
          }}
        >
          Archive
        </ActionButton>
      )}
    </>
  );
}
