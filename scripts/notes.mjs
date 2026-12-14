// Publish a newsletter issue on the site, as a "Hybridman Notes" page in /letters.
//   node scripts/notes.mjs docs/newsletters/2026-12-16.md     1 issue
//   node scripts/notes.mjs --all                               every issue not on the site yet
// Reads the issue saved by the newsletter routine (subject, previewText, body, "Sources:" line),
// writes content/journal/<slug>.md (slug = the subject, like the MailCheap archive), numbers it
// in date order, then gives it a photo cover with scripts/cover.mjs.
// Web changes, nothing else: site links become relative, "Best letters this week" becomes
// "Read this week", and the "Hit reply" line goes (replying only works in the email).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ISSUES = path.join(ROOT, "docs/newsletters");
const JOURNAL = path.join(ROOT, "content/journal");

const slugify = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Issues already on the site, by issue date
function published() {
  const map = new Map();
  for (const f of fs.readdirSync(JOURNAL).filter((n) => n.endsWith(".md"))) {
    const { data } = matter(fs.readFileSync(path.join(JOURNAL, f), "utf8"));
    if (data.series === "notes") map.set(String(data.date), f.replace(/\.md$/, ""));
  }
  return map;
}

function publish(file) {
  const date = path.basename(file, ".md");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`issue file must be named <YYYY-MM-DD>.md: ${file}`);
  const done = published();
  if (done.has(date)) return console.log(`already on the site: /letters/${done.get(date)}`);

  const { data, content } = matter(fs.readFileSync(file, "utf8"));
  const title = String(data.subject ?? "").trim();
  const description = String(data.previewText ?? "").trim();
  if (!title || !description) throw new Error(`${file}: subject and previewText are required`);

  const lines = content.trim().split("\n");
  const srcLine = lines.findIndex((l) => /^Sources:/.test(l));
  if (srcLine < 0) throw new Error(`${file}: no "Sources:" line`);
  const sources = [...lines[srcLine].matchAll(/\[([^\]]+)\]\((https:\/\/[^)]+)\)/g)].map((m) => ({ title: m[1], url: m[2] }));
  if (!sources.length) throw new Error(`${file}: the "Sources:" line has no https link`);

  let body = lines.slice(0, srcLine).join("\n").trim().replace(/\n-{3,}\s*$/, "").trim();
  body = body
    .replace(/https:\/\/www\.hybridman\.app(\/[^)\s]*)/g, "$1")
    .replace(/^## Best letters this week$/m, "## Read this week")
    .replace(/^Hit reply\b.*\n?/m, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Numbers follow the send dates
  const dates = [...done.keys(), date].sort();
  const number = dates.indexOf(date) + 1;
  if (number !== dates.length) console.log(`note: ${date} is older than an issue already on the site, check the numbers`);

  const slug = slugify(title);
  const out = path.join(JOURNAL, `${slug}.md`);
  if (fs.existsSync(out)) throw new Error(`content/journal/${slug}.md already exists`);

  const fm = {
    title,
    description,
    date,
    category: "Hybridman Notes",
    series: "notes",
    number,
    reviewedBy: null,
    sources,
  };
  fs.writeFileSync(out, matter.stringify(`${body}\n`, fm).replace(/\n*$/, "\n"));
  execFileSync("node", [path.join(ROOT, "scripts/cover.mjs"), slug], { stdio: "inherit" });
  console.log(`Hybridman Notes No. ${number}: /letters/${slug}`);
}

const arg = process.argv[2];
if (arg === "--all") {
  for (const f of fs.readdirSync(ISSUES).filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort()) publish(path.join(ISSUES, f));
} else if (arg) {
  publish(path.resolve(arg));
} else {
  console.log("usage: node scripts/notes.mjs <docs/newsletters/YYYY-MM-DD.md> | --all");
  process.exit(1);
}
