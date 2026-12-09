// Optional frontmatter shared by articles and guides. It feeds the reader boxes
// (takeaways, FAQ, sources, level) and the structured data read by Google and AI search tools.
export type Level = "New to hybrid" | "Beginner" | "Intermediate" | "Advanced" | "All levels";
export type Faq = { q: string; a: string };
export type Source = { title: string; url: string };

export type Extras = {
  level: Level | null;
  takeaways: string[];
  faq: Faq[];
  sources: Source[];
  updated: string | null;
  reviewedBy: string | null;
  keywords: string[];
  next: string | null;
};

const LEVELS: Level[] = ["New to hybrid", "Beginner", "Intermediate", "Advanced", "All levels"];

export function parseExtras(data: Record<string, unknown>): Extras {
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const level = LEVELS.includes(data.level as Level) ? (data.level as Level) : null;
  return {
    level,
    takeaways: arr(data.takeaways).map(String),
    faq: arr(data.faq)
      .map((f) => f as Record<string, unknown>)
      .filter((f) => f && f.q && f.a)
      .map((f) => ({ q: String(f.q), a: String(f.a) })),
    sources: arr(data.sources)
      .map((s) => s as Record<string, unknown>)
      .filter((s) => s && s.url && /^https:\/\//.test(String(s.url)))
      .map((s) => ({ title: String(s.title ?? s.url), url: String(s.url) })),
    updated: data.updated ? String(data.updated) : null,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : null,
    keywords: arr(data.keywords).map(String),
    next: data.next ? String(data.next) : null,
  };
}

/** Turns Markdown quotes that start with "Fun fact:" or "From Diogo:" into styled boxes. */
export function enhanceHtml(html: string): string {
  return html
    .replace(/<blockquote>\s*<p><strong>Fun fact:?<\/strong>:?\s*/g, '<aside class="xfact"><p class="xfact__h">Fun fact</p><p>')
    .replace(/<blockquote>\s*<p><strong>From Diogo:?<\/strong>:?\s*/g, '<aside class="xfact xfact--coach"><p class="xfact__h">From Diogo</p><p>')
    .replace(/<blockquote>\s*<p><strong>Do this:?<\/strong>:?\s*/g, '<aside class="xfact xfact--do"><p class="xfact__h">Do this</p><p>')
    .replace(/(<aside class="xfact[^"]*">[\s\S]*?)<\/blockquote>/g, "$1</aside>");
}
