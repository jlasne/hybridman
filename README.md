# Hybridman: Muscles & Miles

Website for Hybridman, the hybrid training app by PHYSIQUE by Diogo.

## Run locally

```bash
npm install
npm run dev
```

## Notes

- Brand tokens (colors, fonts) mirror physiquebydiogo.com.
- Hero clips and portrait come from PHYSIQUE by Diogo assets.
- Newsletter sign-ups go to MailCheap from the browser.
- Race ticker data: `src/lib/races.ts` (read from official calendars on 2026-12-02).

## Hosting (Cloudflare)

The site is built as plain files in `out/` and served by a Cloudflare Worker with static assets.

- Build: `npm run build:cf` (Next.js static export, then `scripts/cf-routes.mjs`).
- Redirects, rewrites and headers: edit `vercel.json` only. The build turns them into `out/_redirects` and `out/_headers`, and stops on anything Cloudflare cannot read.
- `worker/index.js` runs on `/ingest/*` (PostHog proxy, from the rewrites in `vercel.json`) and `/media/*` (videos served with byte ranges, needed by iPhones).
- Deploys: Cloudflare Workers Builds, from `main`. Config: `wrangler.jsonc`.
- Test locally: `npm run build:cf`, then `npx wrangler dev`.
