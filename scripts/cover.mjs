// Branded article cover, 1200x800 JPG.
// Usage: node scripts/cover.mjs <slug> "<Category>" "<Title>"
// Writes public/covers/<slug>.jpg. Uses the Playwright Chromium already installed.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [slug, category, title] = process.argv.slice(2);
if (!slug || !category || !title) {
  console.error('Usage: node scripts/cover.mjs <slug> "<Category>" "<Title>"');
  process.exit(1);
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const b64 = (p) => readFileSync(path.join(root, p)).toString("base64");
const icon = `data:image/png;base64,${b64("public/brand/hybridman-icon-512.png")}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const size = title.length > 60 ? 64 : title.length > 40 ? 76 : 92;

const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@900&family=Instrument+Serif&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:800px;background:#000;color:#fff;font-family:Archivo,"Arial Black",sans-serif;overflow:hidden;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(60% 55% at 85% 100%,rgba(224,251,172,.55),transparent 70%),radial-gradient(90% 80% at 40% 115%,#24C7D6 0%,#0099FF 38%,rgba(0,40,90,.6) 62%,transparent 80%)}
.wrap{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column;justify-content:flex-end;gap:28px}
.cat{font-family:"Instrument Serif",Georgia,serif;font-size:40px;color:#24C7D6}
h1{font-weight:900;font-size:${size}px;line-height:.95;letter-spacing:-.02em;text-transform:uppercase;max-width:1040px}
.rule{height:6px;width:240px;border-radius:3px;background:linear-gradient(90deg,#E0FBAC,#24C7D6,#0099FF)}
.brand{position:absolute;top:64px;left:80px;display:flex;align-items:center;gap:16px;font-weight:900;font-size:30px;letter-spacing:-.02em}
.brand img{width:48px;height:48px}
</style></head><body>
<div class="glow"></div>
<div class="brand"><img src="${icon}" alt="">HYBRIDMAN</div>
<div class="wrap"><p class="cat">${esc(category)}</p><h1>${esc(title)}</h1><span class="rule"></span></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
await page.setContent(html, { waitUntil: "networkidle" }).catch(() => {});
await page.evaluate(() => document.fonts.ready);
const out = path.join(root, "public/covers", `${slug}.jpg`);
await page.screenshot({ path: out, type: "jpeg", quality: 86 });
await browser.close();
console.log(out);
