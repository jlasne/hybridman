# Partners tab (Exclusive offers)

Diogo's partner brands and their discount codes, on the 5th tab. Added Dec 16, 2026.

## What the member sees
One card per brand: name, discount ("30% OFF"), the code (tap to copy), the claim button. The claim copies the code
and opens the partner's link in the browser. A line under the list says Diogo earns a commission (FTC disclosure, founder Dec 16, 2026).

## Change a code or add a brand without an app update
The app reads `https://www.hybridman.app/partners.json` each time the tab opens (4 s at most), keeps the last good copy on
the phone, and falls back to the list built into the app (`src/data/partners.ts`, `BUNDLED`).

1. Edit `docs/partners.json` (same shape), then publish it on the website as `public/partners.json` (branch `main`).
2. The website sends `Access-Control-Allow-Origin: *` on that file (iOS and Android load it from the app's own origin):
   the `/partners.json` rule in the site's `vercel.json`, turned into Cloudflare's `_headers` at each build.
3. Rules, checked by the app (one bad entry and the whole file is ignored): `id` lowercase letters and underscores;
   `name`, `discount`, `code`, `cta`, `url` filled; `url` starts with `https://`; `line` optional (120 characters max);
   30 brands max.
4. Analytics counts claims by brand id for `liquid_energy`, `equip`, `wolaco`. A new brand counts as `other` until its
   id is added to `KNOWN_PARTNERS` (src/data/partners.ts) and `PARTNERS` (src/engine/analytics.ts) in an app update.

## Store rules
- Apple 3.1.3(e) and Google Play payments policy: physical goods bought outside the app need no in-app purchase.
- No member data in the links. Opening a link is not tracking under App Tracking Transparency.
- Google Play: answer "Yes" to "Contains ads" (paid promotion of third-party products).
- No brand selling tobacco, vape, cannabis or CBD, and no health claim on a card.
