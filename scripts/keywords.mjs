// Search volumes and keyword ideas from DataForSEO (Google Ads data, United States, English).
//   node scripts/keywords.mjs balance                         money left on the account
//   node scripts/keywords.mjs volume "hyrox roxzone" "..."    monthly searches for up to 100 keywords
//   node scripts/keywords.mjs ideas "hyrox" "hybrid training" up to 50 related keywords, by searches
// The proxy adds the DataForSEO login: no key in the repo. Each call costs money (about $0.08),
// so the script stops when the balance is under $0.50 and never makes more than 2 calls a day
// (counted in .keywords-calls, not committed). Results are printed, never saved to content.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Node's fetch only goes through the proxy (which adds the login) with NODE_USE_ENV_PROXY=1 at startup
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } });
  process.exit(r.status ?? 1);
}

const API = "https://api.dataforseo.com/v3";
const AUTH = "Basic " + Buffer.from("proxy:proxy").toString("base64"); // replaced by the proxy
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LOG = path.join(ROOT, ".keywords-calls");
const MIN_BALANCE = 0.5;
const MAX_CALLS_A_DAY = 2;

async function call(endpoint, body) {
  const res = await fetch(`${API}/${endpoint}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: AUTH, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (data.status_code !== 20000) throw new Error(`DataForSEO: ${data.status_message}`);
  const task = data.tasks?.[0];
  if (task?.status_code !== 20000) throw new Error(`DataForSEO: ${task?.status_message}`);
  return task.result ?? [];
}

async function balance() {
  const [user] = await call("appendix/user_data");
  return Number(user?.money?.balance ?? 0);
}

async function guard() {
  const today = new Date().toISOString().slice(0, 10);
  const calls = fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("\n").filter((l) => l.startsWith(today)).length : 0;
  if (calls >= MAX_CALLS_A_DAY) throw new Error(`${calls} paid calls already today (max ${MAX_CALLS_A_DAY}). Pick the topic without volumes.`);
  const left = await balance();
  if (left < MIN_BALANCE) throw new Error(`DataForSEO balance is $${left.toFixed(2)} (under $${MIN_BALANCE}). Pick the topic without volumes and say so in the report.`);
  fs.appendFileSync(LOG, `${today} ${process.argv.slice(2).join(" ")}\n`);
}

const [mode, ...words] = process.argv.slice(2);
const where = { location_code: 2840, language_code: "en" };
const print = (rows) =>
  rows
    .filter((r) => r.keyword)
    .sort((a, b) => (b.search_volume ?? 0) - (a.search_volume ?? 0))
    .forEach((r) => console.log(`${String(r.search_volume ?? 0).padStart(7)}  ${r.keyword}`));

try {
  if (mode === "balance") {
    console.log(`$${(await balance()).toFixed(2)}`);
  } else if (mode === "volume" && words.length) {
    await guard();
    print(await call("keywords_data/google_ads/search_volume/live", [{ keywords: words.slice(0, 100), ...where }]));
  } else if (mode === "ideas" && words.length) {
    await guard();
    print((await call("keywords_data/google_ads/keywords_for_keywords/live", [{ keywords: words.slice(0, 20), ...where }])).slice(0, 50));
  } else {
    console.log('usage: node scripts/keywords.mjs balance | volume "kw" ... | ideas "seed" ...');
    process.exit(1);
  }
} catch (e) {
  console.log(String(e.message ?? e));
  process.exit(2);
}
