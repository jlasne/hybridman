# Hybridman SEO and AEO plan

The goal: be the page that Google and AI assistants (ChatGPT, Perplexity, Gemini, Claude, Google AI) quote when a hybrid athlete asks a question. A fresh session can follow this file alone, every morning.

Read first: docs/voice.md (how we write) and docs/autopilot.md (how a page gets made and published).

## 1. Hard rules

1. Never change the landing page, the home redirect (/ goes to /letters), prices, the app status or store links.
2. Never contact anyone: no emails, no messages, no posts, no outreach.
3. Publish at most 1 new page a day. The daily letter from docs/article-backlog.md counts as that page.
4. Never invent a claim, a number, a quote, a testimonial or an expert opinion. A gap goes to the founders' to-do list.
5. Never write that Diogo wrote, reviewed or approved a page. The byline stays "Hybridman editorial team".
6. No secrets and no personal data in the repo. No model names in commits.
7. Work on the working branch, never on main.

## 2. The answer-page format

Every new page uses it. An older page moves to it each time it is touched. Mark these pages with `format: "answer"` in the frontmatter, so the content check holds them to it.

1. **Check first.** Search content/ for a page that already answers the question. If one does, improve it.
2. **Title = the exact question** people type, when the search is a question. Comparisons carry the year: "(2026)".
3. **The answer in 2 lines at the top.** The description is the answer: 2 sentences max, shown right under the H1. The text does not repeat it.
4. **Then a table.** A comparison table when the page compares. Otherwise a decision table ("If you... / Then...").
5. **Say what the other option does better**, honestly, in its own section.
6. **3 to 5 sources** (up to 8 on a long page):
   - 1 official body: the race organizer's rules or site (hyrox.com, crossfit.com, spartan.com), or a national health or sports body.
   - 1 study: PubMed or a sports science journal. Read the abstract with NCBI E-utilities, quote only what it says.
   - 1 recognized organization or expert source.
   - Name the source in the sentence: "The official HYROX site says...". Link the original page, never a news story about it.
   - Under 5 years old, unless it is the reference study.
7. **No promises.** No "guaranteed", "fix" or "cure". "best" only inside the reader's question, never as our claim.
8. **Copy:** sentences under 25 words, 1 comma max, no em dashes, plain English. Letters also follow the short format in docs/voice.md section 6.
9. **Links:** 2 to 4 links to related pages, and 1 or 2 strong, indexed pages link to the new page. Add its key phrase to src/lib/linker.ts.

## 3. The 10 questions buyers ask an AI assistant

Status: ✓ live in the answer format · ↑ live, upgrade to the answer format · ✎ to write · ⏸ blocked (needs the founders)

| # | Question | Page | Status |
|---|---|---|---|
| 1 | How should a beginner train for HYROX? | /resources/made-for-you/your-first-hyrox | ✓ |
| 2 | HYROX vs CrossFit: which one should I do? (2026) | /resources/side-by-side/hyrox-vs-crossfit | ✓ |
| 3 | HYROX vs ATHX vs DEKA: which hybrid race should I do? (2026) | /resources/side-by-side/hyrox-vs-athx-vs-deka | ✓ |
| 4 | HYROX Open vs Pro: which division should I race? (2026) | /resources/side-by-side/hyrox-open-vs-pro | ✓ |
| 5 | How many weeks do I need to train for HYROX? | /resources/tools/race-countdown | ✓ |
| 6 | Can I build muscle and train for HYROX at the same time? | /letters/hybrid-training-science | ✓ |
| 7 | What is a good HYROX time for a first race? | /letters/good-hyrox-time | ✎ |
| 8 | What shoes should I wear for HYROX? | /letters/hyrox-shoes | ✓ |
| 9 | How much does it cost to enter HYROX? | /resources/made-for-you/hyrox-entry-price | ⏸ |
| 10 | Should I use a training app, an online plan or a coach for HYROX? (2026) | /resources/side-by-side/hyrox-app-vs-coach | ⏸ |

## 4. Priority pages, in order

Write these before the backlog. Skip a blocked one and take the next.

1. **Done 2026-12-10: /resources/tools/race-countdown** (question 5). Title: "How many weeks do I need to train for HYROX?". Answer first: 12 weeks, with the phases. Decision table: weeks left → what to do. Sources: hyrox.com/the-fitness-race, the HYROX study (Brandt 2025, PMC11994925), 1 taper study from docs/science-library.md.
2. **Done 2026-12-11: /letters/hybrid-training-science** (question 6). Title: "Can I build muscle and train for HYROX at the same time?". It already has 10 studies. Add the answer in 2 lines, a decision table and 1 official source (a national body's activity guidelines).
3. **Blocked (checked 2026-12-10): /letters/good-hyrox-time** (question 7). The HYROX science report prints only the 11-athlete study (median 86.2 minutes). No official finish-time bands found yet. A founder can point to an official results summary, then write it. Format: answer page with a table of finish-time bands. Sources: the official HYROX results and rankings (hyrox.com, results pages), the HYROX study (median 86.5 minutes for 11 recreational athletes), the HYROX sports science report if its PDF can be read. Use only times the sources print. No invented averages by age.
4. **Done 2026-12-10 as /letters/hyrox-shoes** (question 8). Format: decision table by station (runs, sleds, burpee broad jumps, lunges). Sources: the official HYROX rulebook (hyrox.com/rulebook, equipment rules), the HYROX tip already on your-first-hyrox (grippy shoes help on the sled push), 1 study on running shoes and injury or economy. No brand recommendations unless a source names them.
5. **Blocked: /resources/made-for-you/hyrox-entry-price** (question 9). Ticket prices load inside the HYROX ticket widget and change by city and wave. A founder reads the prices for 3 cities (1 US, 1 UK, 1 EU) with the date, then the page can be written.
6. **Blocked: /resources/side-by-side/hyrox-app-vs-coach** (question 10). Needs the founders: what Hybridman offers today (app status, coaching offer), and which named competitors to compare. HYROX itself lists training clubs, performance coaches and online training partners on hyrox.com.

After the list, continue with docs/article-backlog.md in its order.

## 5. The daily routine

Every morning, in this order. Stop at the first blocker and report it.

1. **Get up to date.** Pull the working branch. Read this file, docs/voice.md and docs/autopilot.md.
2. **1 new page, max.** Take the first priority page in section 4 that isn't blocked and isn't done. If none is left, take the next backlog item. Follow section 2.
3. **Upgrade 1 older page.** Take the page with the oldest `updated` date. Add an official source it lacks, move it to the answer format if it answers a question in section 3, and set `updated` to today.
4. **Keep pages fresh.** Every page is rechecked within 90 days: sources still live, numbers still true, links still working. Then set `updated` to today. `node scripts/check-content.mjs` lists the pages over 90 days.
5. **In January.** Change "(2026)" to "(2027)" in titles, only on pages checked in the last 90 days. Recheck the others first.
6. **Race calendar.** Once a week, check the dates in src/lib/races.ts against the official calendars and set RACES_CHECKED to today.
7. **Checks before every commit:**
   - `node scripts/check-content.mjs` (must pass)
   - `npx tsc --noEmit`
   - `npx next build`
8. **Commit, 1 per page.** Push the working branch. Deploy as docs/autopilot.md says.
9. **Tell IndexNow** after the deploy is live: `node scripts/indexnow.mjs --days 1`. Bing, Yandex and others read it. Google does not: new URLs go in the report for Search Console.
10. **Report to the founders**, short:
    - the page published (URL) and the page upgraded (URL)
    - the URLs to request in Search Console
    - anything blocked, and what a human needs to do
    - any fact that could not be checked

## 6. Technical checklist (keep it true)

- robots.txt: allows search and AI bots, no Host line, points to the sitemap.
- Sitemap: every public page, real lastmod dates, no redirect or noindex URL.
- llms.txt: 1 line per key page, no duplicates, no redirecting link.
- Every page: 1 H1, title with the search first and the brand last, a meta description, a canonical, an Open Graph image.
- Article + FAQPage data where a page has an article and a FAQ. Breadcrumb data on every page.
- /races: each SportsEvent has an image and a description. Offers only with the official event page, never an invented price. No performer.
- Hubs (/letters, /resources) list every live page. Every page links to 2 to 4 related pages.
- IndexNow key file: public/26712ce4e92ed356fd4eae61a9f40ae2.txt.
