// Display helpers with no file access, safe in client components.
import type { PostMeta } from "./journal";

/** The label above a title: "Hybridman Notes · No. 4" for an issue, the category for a letter. */
export function postLabel(p: Pick<PostMeta, "series" | "number" | "category">) {
  return p.series === "notes" ? `Hybridman Notes · No. ${p.number}` : p.category;
}

export function formatDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
