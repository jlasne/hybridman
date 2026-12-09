// IndexNow: tells Bing, Yandex, Seznam, Naver and others which pages were added or changed.
// Google does not read IndexNow: use Search Console for Google.
//
// Usage:
//   node scripts/indexnow.mjs                 pages whose date or updated is within the last 2 days
//   node scripts/indexnow.mjs --days 7        a wider window
//   node scripts/indexnow.mjs /letters/x ...  these paths only
//   add --dry to print the list without sending it
//
// The key is public by design: it must be served at https://www.hybridman.app/<key>.txt.
import fs from "node:fs";
import path from "node:path";

const HOST = "www.hybridman.app";
const KEY = "26712ce4e92ed356fd4eae61a9f40ae2";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const daysAt = args.indexOf("--days");
const days = daysAt >= 0 ? Number(args[daysAt + 1]) : 2;
const explicit = args.filter((a, i) => a.startsWith("/") && args[i - 1] !== "--days");

/** Reads `date` and `updated` from a Markdown file's frontmatter. */
function dates(file) {
  const fm = fs.readFileSync(file, "utf8").split("\n---")[0];
  const get = (k) => (fm.match(new RegExp(`^${k}:\\s*"?(\\d{4}-\\d{2}-\\d{2})`, "m")) || [])[1];
  return { date: get("date"), updated: get("updated") };
}

function changedPaths() {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const out = new Set();
  const journal = path.join(ROOT, "content/journal");
  for (const f of fs.readdirSync(journal).filter((f) => f.endsWith(".md"))) {
    const d = dates(path.join(journal, f));
    if ((d.updated ?? d.date) >= since) out.add(`/letters/${f.replace(/\.md$/, "")}`);
  }
  const res = path.join(ROOT, "content/resources");
  for (const cat of fs.readdirSync(res)) {
    for (const f of fs.readdirSync(path.join(res, cat)).filter((f) => f.endsWith(".md"))) {
      const d = dates(path.join(res, cat, f));
      if ((d.updated ?? d.date ?? "") >= since) { out.add(`/resources/${cat}/${f.replace(/\.md$/, "")}`); out.add(`/resources/${cat}`); }
    }
  }
  const races = fs.readFileSync(path.join(ROOT, "src/lib/races.ts"), "utf8").match(/RACES_CHECKED = "(\d{4}-\d{2}-\d{2})"/);
  if (races && races[1] >= since) out.add("/races");
  if ([...out].some((p) => p.startsWith("/letters/"))) out.add("/letters");
  if ([...out].some((p) => p.startsWith("/resources/"))) out.add("/resources");
  return [...out];
}

const paths = explicit.length ? explicit : changedPaths();
const urlList = paths.map((p) => `https://${HOST}${p}`);
console.log(`${urlList.length} URL(s)${dry ? " (dry run)" : ""}:\n${urlList.join("\n")}`);
if (!urlList.length || dry) process.exit(0);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow answered ${res.status} ${res.statusText}`);
// 200 or 202 = received. 403 = key file not found yet (deploy it first). 422 = URL not on this host.
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);
