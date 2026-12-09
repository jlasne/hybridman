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
//   - the answer comes first: the body opens with 1 or 2 short paragraphs before any heading or table
//   - a table (comparison or decision) in the body
//   - a description of 2 sentences max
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

const STUDY = /\b(19|20)\d\d\b|study|studies|review|trial|meta-analysis|athletes|players/i;
const sentences = (text) => text.split(/\n+/).flatMap((line) => line.split(/(?<=[.!?])\s+/));

let errors = 0;
const stale = [];
const cutoff = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const { data, content } = matter(fs.readFileSync(file, "utf8"));
  const fail = (msg) => { errors++; console.log(`✗ ${rel}: ${msg}`); };
  const sources = Array.isArray(data.sources) ? data.sources : [];
  const answers = (data.faq ?? []).map((f) => f.a).join(" ");
  const takeaways = (data.takeaways ?? []).join(" ");
  const prose = [data.title, data.description, takeaways, answers, content].join("\n");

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

  if (data.format === "answer") {
    if (sources.length < 3 || sources.length > 8) fail(`answer page needs 3 to 8 sources, has ${sources.length}`);
    const lead = content.trim().split(/\n(?=#|\|)/)[0].trim();
    const leadParas = lead.split(/\n\s*\n/).filter(Boolean);
    if (!lead || leadParas.length > 2 || lead.split(/\s+/).length > 70) fail("answer missing: open with the answer in 2 short paragraphs, before any heading or table");
    if (!/^\|.*\|\s*$/m.test(content)) fail("answer page needs a comparison or decision table");
    if (sentences(String(data.description ?? "")).length > 2) fail("description over 2 sentences");
  }
}

if (stale.length) console.log(`\nOlder than 90 days, recheck sources, numbers and links (oldest first):\n${stale.sort().join("\n")}`);
console.log(errors ? `\n${errors} problem(s) in ${files.length} pages.` : `✓ ${files.length} pages pass the content check.`);
process.exit(errors ? 1 : 0);
