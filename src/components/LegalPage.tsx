import fs from "fs";
import path from "path";
import { marked } from "marked";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";

// Legal texts live in docs/legal/*.md. The H1 and the "Last updated" line come from the file.
export function readLegal(name: "privacy" | "terms") {
  const raw = fs.readFileSync(path.join(process.cwd(), "docs/legal", `${name}.md`), "utf8");
  const [, title = "", rest = ""] = raw.match(/^# (.+)\n([\s\S]*)$/) ?? [];
  return { title, html: marked.parse(rest, { async: false }) as string, draft: /\[[A-Z][A-Z /]+\]/.test(raw) };
}

export default function LegalPage({ name }: { name: "privacy" | "terms" }) {
  const { title, html } = readLegal(name);
  return (
    <>
      <SiteHeader base="/" />
      <main id="main">
        <article className="post">
          <header className="post__head">
            <h1 className="post__title">{title}</h1>
            <span className="grad-rule" aria-hidden="true" />
          </header>
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
        </article>
      </main>
      <SiteFooter base="/" />
    </>
  );
}
