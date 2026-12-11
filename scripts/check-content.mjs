// Content check: run before every commit that touches content/.
//   node scripts/check-content.mjs          checks every page, exits 1 on any error
//
// Rules for every page (letters and resources):
//   - at least 1 source, each with an https URL
//   - no em dash or en dash in the text
//   - "best" only inside a question, or in a sentence that reports a study result (has a year or a study word)
//   - a title with " vs " is a comparison: it carries the year, like "(2026)"
// Also lists pages not checked in the last 90 days (a warning, not an error).
// Extra rules for answer pages (frontmatter `format: "answer"`, see content/PLAN.md):
//   - 3 to 8 sources
//   - the answer comes first: the description (shown right under the H1) is the answer, 2 sentences max
//   - a table (comparison or decision) in the body
//   - a description of 2 sentences max
// Extra rule for letters (content/journal): a photo cover. `cover` is set, the file exists and it is
// a frame from assets/cover-library (or a hand-made photo cover listed in legacy.json).
// Make one with `node scripts/cover.mjs <slug>`.
// Every page: the address (slug) holds the search. At least 2 of 3 slug words appear in the title or keywords.
// "To improve" list (a warning, not an error): answer pages with under 4 FAQ questions, or an FAQ answer
// without a number. The daily routine upgrades 1 of them a day (content/PLAN.md section 5).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const files = [];
const walk = (dir) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith(".md")) files.push(p);
  }
};
walk(path.join(ROOT, "content/journal"));
walk(path.join(ROOT, "content/resources"));

const md5 = (p) => createHash("md5").update(fs.readFileSync(p)).digest("hex");
const LIB = path.join(ROOT, "assets/cover-library");
const PHOTOS = new Set([
  ...JSON.parse(fs.readFileSync(path.join(LIB, "library.json"), "utf8")).map((f) => md5(path.join(LIB, f.file))),
  ...Object.values(JSON.parse(fs.readFileSync(path.join(LIB, "legacy.json"), "utf8")).covers),
]);

const STUDY = /\b(19|20)\d\d\b|study|studies|review|trial|meta-analysis|athletes|players/i;
const sentences = (text) => text.split(/\n+/).flatMap((line) => line.split(/(?<=[.!?])\s+/));

let errors = 0;
const stale = [];
const improve = [];
const cutoff = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const { data, content } = matter(fs.readFileSync(file, "utf8"));
  const fail = (msg) => { errors++; console.log(`✗ ${rel}: ${msg}`); };
  const sources = Array.isArray(data.sources) ? data.sources : [];
  const answers = (data.faq ?? []).map((f) => f.a).join(" ");
  const takeaways = (data.takeaways ?? []).join(" ");
  const prose = [data.title, data.description, takeaways, answers, content].join("\n");

  if (rel.startsWith("content/journal/")) {
    const cover = data.cover ? path.join(ROOT, "public", String(data.cover)) : null;
    if (!cover) fail("no cover: run node scripts/cover.mjs <slug>");
    else if (!fs.existsSync(cover)) fail(`cover file missing: ${data.cover}`);
    else if (!PHOTOS.has(md5(cover))) fail(`cover is not a photo from assets/cover-library: run node scripts/cover.mjs <slug>`);
  }

  const checked = String(data.updated ?? data.date ?? "");
  if (checked < cutoff) stale.push(`${checked}  ${rel}`);
  if (!sources.length) fail("no sources");
  for (const s of sources) if (!/^https:\/\//.test(s.url ?? "")) fail(`source without https URL: ${s.title}`);
  if (/[—–]/.test(prose)) fail("em dash or en dash");

  for (const s of sentences(prose)) {
    if (!/\bbest\b/i.test(s)) continue;
    if (/\?\s*$/.test(s.trim()) || STUDY.test(s)) continue;
    fail(`"best" used as a claim: "${s.trim().slice(0, 90)}"`);
  }

  if (/ vs /i.test(data.title ?? "") && !/\(20\d\d\)/.test(data.title)) fail(`comparison title without the year: "${data.title}"`);

  const slug = path.basename(file, ".md");
  const slugWords = slug.split("-").filter((w) => w.length > 2 && !/^\d+$/.test(w));
  const searchText = [data.title, ...(data.keywords ?? [])].join(" ").toLowerCase();
  const slugHits = slugWords.filter((w) => searchText.includes(w)).length;
  if (slugWords.length && slugHits * 3 < slugWords.length * 2)
    fail(`address "${slug}" does not hold the search: only ${slugHits} of ${slugWords.length} words appear in the title or keywords`);

  if (data.format === "answer") {
    const faq = data.faq ?? [];
    if (faq.length < 4) improve.push(`${rel}: ${faq.length} FAQ questions, add the next questions people ask (4 to 8)`);
    for (const f of faq) if (!/\d/.test(f.a ?? "")) improve.push(`${rel}: FAQ "${f.q}" gives no number`);
    if (sources.length < 3 || sources.length > 8) fail(`answer page needs 3 to 8 sources, has ${sources.length}`);
    if (!String(data.description ?? "").trim()) fail("answer missing: the description is the answer, shown under the H1");
    if (!/^\|.*\|\s*$/m.test(content)) fail("answer page needs a comparison or decision table");
    if (sentences(String(data.description ?? "")).length > 2) fail("answer (description) over 2 sentences");
  }
}

if (improve.length) console.log(`\nTo improve (1 a day, see content/PLAN.md section 5):\n${improve.join("\n")}`);
if (stale.length) console.log(`\nOlder than 90 days, recheck sources, numbers and links (oldest first):\n${stale.sort().join("\n")}`);
console.log(errors ? `\n${errors} problem(s) in ${files.length} pages.` : `✓ ${files.length} pages pass the content check.`);
process.exit(errors ? 1 : 0);
