// Turns vercel.json (the single source) into Cloudflare's out/_redirects and out/_headers.
// Runs after `next build`. Stops the deploy on anything it cannot convert.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const OUT = "out";
const cfg = JSON.parse(readFileSync("vercel.json", "utf8"));
const wrangler = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""));
const workerFirst = wrangler.assets?.run_worker_first ?? [];
const errors = [];
const fail = (msg) => errors.push(msg);

if (!existsSync(OUT)) fail("out/ is missing: run next build first");

// Path patterns Cloudflare understands: plain segments, :name segments, and a final :name* (splat)
const convert = (source, where) => {
  if (!source.startsWith("/")) return fail(`${where}: "${source}" must start with /`);
  const parts = source.split("/");
  const out = parts.map((p, i) => {
    if (/^:\w+\*$/.test(p)) {
      if (i !== parts.length - 1) fail(`${where}: "${source}" has a splat before the end`);
      return "*";
    }
    if (/^:\w+$/.test(p) || /^[\w.\-~@]*$/.test(p)) return p;
    fail(`${where}: "${source}" uses a pattern Cloudflare cannot read`);
    return p;
  });
  return out.join("/");
};
const splatName = (source) => source.match(/:(\w+)\*$/)?.[1];
const underWorker = (path) => workerFirst.some((g) => path.startsWith(g.replace(/\*$/, "")));

// Redirects
const allowedRedirectKeys = new Set(["source", "destination", "permanent", "statusCode"]);
const lines = [];
for (const r of cfg.redirects ?? []) {
  for (const k of Object.keys(r)) if (!allowedRedirectKeys.has(k)) fail(`redirect ${r.source}: "${k}" is not supported`);
  const from = convert(r.source, "redirect");
  let to = r.destination;
  const s = splatName(r.source);
  if (s) to = to.replace(`:${s}*`, ":splat");
  const status = r.statusCode ?? (r.permanent === false ? 307 : 308);
  if (underWorker(r.source)) fail(`redirect ${r.source}: path is handled by the Worker, the redirect would never run`);
  lines.push(`${from} ${to} ${status}`);
}
const dynamic = lines.filter((l) => /[:*]/.test(l.split(" ")[0])).length;
if (lines.length > 2000) fail(`${lines.length} redirects: Cloudflare allows 2,000`);
if (dynamic > 100) fail(`${dynamic} redirects with patterns: Cloudflare allows 100`);

// Rewrites: only to another domain, served by the Worker (worker/index.js).
// A source ending in "/:name*/" is a Vercel-only twin (Vercel drops the final slash otherwise); the Worker keeps the slash already.
for (const r of (cfg.rewrites ?? []).filter((r) => !/\/:\w+\*\/$/.test(r.source))) {
  if (!/^https:\/\//.test(r.destination)) fail(`rewrite ${r.source}: internal rewrites are not supported`);
  if (!splatName(r.source) || !r.destination.endsWith(`:${splatName(r.source)}*`)) fail(`rewrite ${r.source}: must end with /:name* on both sides`);
  if (!underWorker(r.source)) fail(`rewrite ${r.source}: add its path to run_worker_first in wrangler.jsonc`);
}

// Headers: drop a rule already covered by a shorter one, else Cloudflare sends the header twice
const rules = (cfg.headers ?? []).map((h) => ({ path: convert(h.source, "header"), headers: h.headers, source: h.source }));
const kept = rules.filter((r) => !rules.some((o) => o !== r && o.path.endsWith("*") && r.path.startsWith(o.path.slice(0, -1)) && o.path.length < r.path.length &&
  r.headers.every((h) => o.headers.some((x) => x.key.toLowerCase() === h.key.toLowerCase()))));
if (kept.length > 100) fail(`${kept.length} header rules: Cloudflare allows 100`);
for (const r of kept) if (r.headers.some((h) => /[\r\n]/.test(h.value))) fail(`header ${r.source}: value has a line break`);
const headers = kept.map((r) => [r.path, ...r.headers.map((h) => `  ${h.key}: ${h.value}`)].join("\n")).join("\n");

// Videos must sit under a Worker path, so byte ranges work (iPhone playback)
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
if (existsSync(OUT)) for (const f of walk(OUT).filter((f) => f.endsWith(".mp4"))) {
  const p = "/" + f.slice(OUT.length + 1);
  if (!underWorker(p)) fail(`video ${p}: move it under a run_worker_first path, or byte ranges will not work`);
}

if (errors.length) {
  console.error("cf-routes: cannot convert vercel.json\n- " + errors.join("\n- "));
  process.exit(1);
}
writeFileSync(join(OUT, "_redirects"), lines.join("\n") + "\n");
writeFileSync(join(OUT, "_headers"), headers + "\n");
console.log(`cf-routes: ${lines.length} redirects, ${kept.length} header rules (${rules.length - kept.length} dropped), ${(cfg.rewrites ?? []).length} rewrites via the Worker`);
