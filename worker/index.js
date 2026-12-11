// Cloudflare Worker in front of the static files in out/.
// It runs only on the paths in run_worker_first (wrangler.jsonc):
// 1. /ingest/*: PostHog proxy, from the rewrites in vercel.json.
// 2. /media/*: videos with byte ranges (answer 206), which iPhones need to play them.
import config from "../vercel.json";

const REWRITES = (config.rewrites ?? []).filter((r) => !/\/:\w+\*\/$/.test(r.source)).map((r) => {
  const name = r.source.match(/:(\w+)\*$/)[1];
  return { from: r.source.slice(0, -(name.length + 3)), to: r.destination.slice(0, -(name.length + 3)) };
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let decoded;
    try { decoded = decodeURIComponent(url.pathname); } catch { return new Response("Bad request", { status: 400 }); }
    if (decoded.includes("..") || decoded.includes("\\")) return new Response("Bad request", { status: 400 });

    const rw = REWRITES.find((r) => url.pathname === r.from || url.pathname.startsWith(r.from + "/"));
    if (rw) return proxy(request, url, rw);
    if (url.pathname.endsWith(".mp4")) return video(request, env);
    return env.ASSETS.fetch(request);
  },
};

async function proxy(request, url, rw) {
  // PostHog sends events with POST; everything else is read only
  if (!["GET", "HEAD", "POST"].includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, POST" } });
  const target = rw.to + url.pathname.slice(rw.from.length) + url.search;
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  headers.delete("host");
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("x-forwarded-for", ip);
  const res = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === "POST" ? request.body : undefined,
    redirect: "manual",
  });
  const out = new Response(res.body, res);
  out.headers.delete("set-cookie");
  const loc = out.headers.get("location");
  if (loc && loc.startsWith(rw.to)) out.headers.set("location", rw.from + loc.slice(rw.to.length));
  return out;
}

async function video(request, env) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  // Ask for the whole file: static files ignore ranges, and local dev gives no size, so we read it
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: "GET", headers: { accept: request.headers.get("accept") ?? "*/*" } }));
  if (asset.status !== 200) return asset;
  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  const headers = new Headers(asset.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.set("accept-ranges", "bytes");
  headers.set("content-type", "video/mp4");

  const range = request.headers.get("range");
  if (!range) {
    headers.set("content-length", String(size));
    return new Response(request.method === "HEAD" ? null : body, { status: 200, headers });
  }
  const m = range.match(/^bytes=(\d*)-(\d*)$/);
  let start, end;
  if (m && m[1] !== "") { start = +m[1]; end = m[2] !== "" ? Math.min(+m[2], size - 1) : size - 1; }
  else if (m && m[2] !== "") { start = Math.max(size - +m[2], 0); end = size - 1; }
  if (start === undefined || start > end || start >= size) {
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return new Response(request.method === "HEAD" ? null : body.slice(start, end + 1), { status: 206, headers });
}
