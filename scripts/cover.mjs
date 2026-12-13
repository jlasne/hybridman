// Page cover: a photo frame from Diogo's training clips, 1200x844 JPG.
// Works for letters (content/journal) and resource pages (content/resources/<category>).
// Usage:
//   node scripts/cover.mjs <slug> [frame]   cover for 1 page (frame = a file name in the library, optional)
//   node scripts/cover.mjs --missing        cover for every page that has none
// Picks the least-used frame in assets/cover-library, then the one whose tags best match
// the article's title, keywords and category. Writes public/covers/<slug>.jpg and sets
// `cover:` in the article's frontmatter.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LIB = path.join(ROOT, "assets/cover-library");
const COVERS = path.join(ROOT, "public/covers");
const JOURNAL = path.join(ROOT, "content/journal");
const RESOURCES = path.join(ROOT, "content/resources");

// Every page that takes a cover: letters, then resource pages
function pages() {
  const list = readdirSync(JOURNAL).filter((n) => n.endsWith(".md")).map((n) => path.join(JOURNAL, n));
  for (const cat of readdirSync(RESOURCES, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const n of readdirSync(path.join(RESOURCES, cat.name)).filter((n) => n.endsWith(".md"))) list.push(path.join(RESOURCES, cat.name, n));
  }
  return list;
}

// Words in an article that point to a tag
const HINTS = {
  run: ["run", "running", "pace", "km", "zone 2", "interval", "marathon", "treadmill"],
  shoes: ["shoe", "shoes", "gear"],
  row: ["row", "rowing", "erg", "ski", "zone 2", "interval"],
  cardio: ["cardio", "endurance", "vo2", "aerobic", "conditioning"],
  lunge: ["lunge", "lunges", "sandbag"],
  station: ["station", "sled", "wall ball", "burpee", "farmers", "hyrox"],
  legs: ["leg", "legs", "squat", "knee"],
  strength: ["strength", "lift", "lifting", "gym", "weights", "press"],
  upper: ["pull", "push", "press", "shoulder", "back"],
  muscle: ["muscle", "protein", "gains", "hypertrophy", "physique"],
  recovery: ["recovery", "sleep", "rest", "twice a day", "taper"],
  race: ["race", "races", "calendar", "deka", "athx", "division"],
};

const hash = (p) => createHash("md5").update(readFileSync(p)).digest("hex");
const library = JSON.parse(readFileSync(path.join(LIB, "library.json"), "utf8"));
for (const f of library) f.hash = hash(path.join(LIB, f.file));

function uses() {
  const count = Object.fromEntries(library.map((f) => [f.file, 0]));
  for (const c of readdirSync(COVERS).filter((n) => n.endsWith(".jpg"))) {
    const h = hash(path.join(COVERS, c));
    const f = library.find((x) => x.hash === h);
    if (f) count[f.file]++;
  }
  return count;
}

function pick(data) {
  const text = [data.title, data.category, ...(data.keywords ?? [])].join(" ").toLowerCase();
  const score = (f) => f.tags.reduce((s, t) => s + (HINTS[t] ?? [t]).filter((w) => text.includes(w)).length, 0);
  const used = uses();
  return [...library].sort((a, b) => used[a.file] - used[b.file] || score(b) - score(a))[0];
}

function coverFor(slug, frame) {
  const file = pages().find((p) => path.basename(p) === `${slug}.md`);
  if (!file) throw new Error(`no page named ${slug}.md in content/journal or content/resources`);
  const raw = readFileSync(file, "utf8");
  const { data } = matter(raw);
  const f = frame ? library.find((x) => x.file === frame || x.file === `${frame}.jpg`) : pick(data);
  if (!f) throw new Error(`no frame "${frame}" in assets/cover-library`);
  copyFileSync(path.join(LIB, f.file), path.join(COVERS, `${slug}.jpg`));
  const line = `cover: "/covers/${slug}.jpg"`;
  const anchor = /^date:.*$/m.test(raw) ? /^date:.*$/m : /^updated:.*$/m;
  const next = /^cover:.*$/m.test(raw) ? raw.replace(/^cover:.*$/m, line) : raw.replace(anchor, (d) => `${d}\n${line}`);
  if (next !== raw) writeFileSync(file, next);
  console.log(`${slug} ← ${f.file}`);
}

const [arg, frame] = process.argv.slice(2);
if (!arg) {
  console.error("Usage: node scripts/cover.mjs <slug> [frame] | --missing");
  process.exit(1);
}
if (arg === "--missing") {
  for (const file of pages()) {
    const slug = path.basename(file).replace(/\.md$/, "");
    const { data } = matter(readFileSync(file, "utf8"));
    const p = data.cover ? path.join(ROOT, "public", String(data.cover)) : null;
    if (!p || !existsSync(p)) coverFor(slug);
  }
} else {
  coverFor(arg, frame);
}
