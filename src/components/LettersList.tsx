"use client";

import { useState } from "react";
import PostCard from "@/components/PostCard";
import type { PostMeta } from "@/lib/journal";

type Tab = "all" | "notes" | "letters";

/** Every letter and every Hybridman Notes issue, newest first, with a filter. */
export default function LettersList({ posts }: { posts: PostMeta[] }) {
  const [tab, setTab] = useState<Tab>("all");
  const notes = posts.filter((p) => p.series === "notes").length;
  const tabs: { value: Tab; label: string; count: number }[] = [
    { value: "all", label: "All", count: posts.length },
    { value: "notes", label: "Hybridman Notes", count: notes },
    { value: "letters", label: "Letters", count: posts.length - notes },
  ];
  const shown = posts.filter((p) => tab === "all" || (tab === "notes") === (p.series === "notes"));

  return (
    <>
      <div className="rg__filters lfilters" role="group" aria-label="Filter letters">
        <div className="rg__group">
          {tabs.map((t) => (
            <button key={t.value} type="button" className="rg__filter" aria-pressed={tab === t.value} onClick={() => setTab(t.value)}>
              {t.label} <span className="lfilters__count">{t.count}</span>
            </button>
          ))}
        </div>
      </div>
      <ul className="jgrid">
        {shown.map((p, i) => {
          const wide = i === 0 && p.series === "notes"; // the latest issue, full width
          return (
            <li key={p.slug} className={wide ? "jgrid__wide" : undefined}>
              <PostCard post={p} featured={wide} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
