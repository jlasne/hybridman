# Hybridman SEO and AEO plan

The goal: be the page that Google and AI assistants (ChatGPT, Perplexity, Gemini, Claude, Google AI) quote when a hybrid athlete asks a question. A fresh session can follow this file alone, every morning.

Read first: docs/voice.md (how we write) and docs/autopilot.md (how a page gets made and published).

## 1. Hard rules

1. Never change the landing page, the home redirect (/ goes to /letters), prices, the app status or store links.
2. Never contact anyone: no emails, no messages, no posts, no outreach.
3. Publish 2 new resource pages in content/resources (/resources) every day, no more (Jeremy, 2026-12-14: 1 at 6:47, 1 at 14:47 Paris). An upgrade never replaces one. Since 2026-12-13 (Jeremy): no new letter is written for content/journal. /letters keeps the letters already published and adds each newsletter issue as "Hybridman Notes · No. N" (`node scripts/notes.mjs`, Jeremy, 2026-12-14: "comme healthclass").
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
| 1 | How should a beginner train for HYROX? | /resources/made-for-you/hyrox-training-plan-for-beginners | ✓ |
| 2 | HYROX vs CrossFit: which one should I do? (2026) | /resources/side-by-side/hyrox-vs-crossfit | ✓ |
| 3 | HYROX vs ATHX vs DEKA: which hybrid race should I do? (2026) | /resources/side-by-side/hyrox-vs-athx-vs-deka | ✓ |
| 4 | HYROX Open vs Pro: which division should I race? (2026) | /resources/side-by-side/hyrox-open-vs-pro | ✓ |
| 5 | How many weeks do I need to train for HYROX? | /resources/tools/how-long-to-train-for-hyrox | ✓ |
| 6 | Can I build muscle and train for HYROX at the same time? | /letters/build-muscle-and-train-for-hyrox | ✓ |
| 7 | What is a good HYROX time for a first race? | /letters/good-hyrox-time | ✎ |
| 8 | What shoes should I wear for HYROX? | /letters/hyrox-shoes | ✓ |
| 9 | How much does it cost to enter HYROX? | /resources/made-for-you/how-much-does-hyrox-cost | ✓ |
| 10 | Should I use a training app, an online plan or a coach for HYROX? (2026) | /resources/side-by-side/hyrox-app-vs-coach | ⏸ |

## 4. Priority pages, in order

Write these before the backlog. Skip a blocked one and take the next.

1. **Done 2026-12-10: /resources/tools/how-long-to-train-for-hyrox** (question 5). Title: "How many weeks do I need to train for HYROX?". Answer first: 12 weeks, with the phases. Decision table: weeks left → what to do. Sources: hyrox.com/the-fitness-race, the HYROX study (Brandt 2025, PMC11994925), 1 taper study from docs/science-library.md.
2. **Done 2026-12-11: /letters/build-muscle-and-train-for-hyrox** (question 6). Title: "Can I build muscle and train for HYROX at the same time?". It already has 10 studies. Add the answer in 2 lines, a decision table and 1 official source (a national body's activity guidelines).
3. **Blocked (checked 2026-12-10): /letters/good-hyrox-time** (question 7). The HYROX science report prints only the 11-athlete study (median 86.2 minutes). No official finish-time bands found yet. A founder can point to an official results summary, then write it. Format: answer page with a table of finish-time bands. Sources: the official HYROX results and rankings (hyrox.com, results pages), the HYROX study (median 86.5 minutes for 11 recreational athletes), the HYROX sports science report if its PDF can be read. Use only times the sources print. No invented averages by age.
4. **Done 2026-12-10 as /letters/hyrox-shoes** (question 8). Format: decision table by station (runs, sleds, burpee broad jumps, lunges). Sources: the official HYROX rulebook (hyrox.com/rulebook, equipment rules), the HYROX tip already on the beginner plan page (grippy shoes help on the sled push), 1 study on running shoes and injury or economy. No brand recommendations unless a source names them.
5. **Done 2026-12-12 as /resources/made-for-you/how-much-does-hyrox-cost** (question 9). UK and NL prices rechecked on the ticket pages on 2026-12-12. Prices read by a founder on 2026-12-10 on the official HYROX event pages, no checkout started. Use these numbers as they are, with the date "read on 10 Dec 2026". Prices change by wave and many slots were sold out.
   - Manchester, UK, 20 to 31 Jan 2027: Singles Open £125.00 incl. VAT. Singles Pro £125.00. Doubles £120.00 per ticket, 2 tickets per team. Booking fee not shown. https://gb.hyrox.com/event/hyrox-manchester-season-26-27-mn4iut
   - Amsterdam, NL, 22 to 31 Jan 2027: Singles Open €120.00 incl. VAT. Singles Pro €120.00. Doubles €115.00 per ticket, 2 tickets per team. Booking fee not shown. https://benelux.hyrox.com/event/hyrox-amsterdam-season-26-27-rf7w1x
   - Chicago, US, 11 to 15 Feb 2027: Singles Open $207.68 all-in ($195.00 plus $12.68 fees, before tax). Singles Pro $207.68. Doubles: the page shows $394.05 and does not say if that is per person or per team, so leave Chicago Doubles out. https://usa.hyrox.com/events/hyrox-chicago-season-26-27-jdc8lw
   - Format: answer page. Answer first: about £125, €120 or $208 for 1 Singles entry. Table: city, Singles Open, Singles Pro, Doubles per ticket. Say prices rise by wave and to check the event page. Sources: the 3 event pages, hyrox.com/find-my-race.
6. **Blocked: /resources/side-by-side/hyrox-app-vs-coach** (question 10). Needs the founders: what Hybridman offers today (app status, coaching offer), and which named competitors to compare. HYROX itself lists training clubs, performance coaches and online training partners on hyrox.com.

After the list, continue with docs/article-backlog.md in its order.

## 5. The daily routine

Every morning, in this order. Stop at the first blocker and report it.

1. **Get up to date.** Pull the working branch. Read this file, docs/voice.md and docs/autopilot.md.
2. **2 new resource pages, every day.** They go in content/resources/<category> and show on /resources. Page 1 (6:47): the first priority page in section 4 that isn't blocked and isn't done, else the next line of docs/seo-topics.md (the biggest search first). Page 2 (14:47): a topic in the news this week (docs/autopilot.md section 1). Follow section 2. The only new pages in content/journal are newsletter issues, made by `node scripts/notes.mjs`.
3. **Upgrade 1 older page.** First take the top line of the "To improve" list that `node scripts/check-content.mjs` prints: give the FAQ answer a sourced number, or add the next question people ask. If the list is empty, take the page with the oldest `updated` date. Add an official source it lacks, move it to the answer format if it answers a question in section 3, and set `updated` to today.
4. **Keep pages fresh.** Every page is rechecked within 90 days: sources still live, numbers still true, links still working. Then set `updated` to today. `node scripts/check-content.mjs` lists the pages over 90 days.
5. **In January.** Change "(2026)" to "(2027)" in titles, only on pages checked in the last 90 days. Recheck the others first.
6. **Race calendar.** Once a week, check the dates in src/lib/races.ts against the official calendars and set RACES_CHECKED to today.
7. **Checks before every commit:**
   - `node scripts/check-content.mjs` (must pass)
   - `npx tsc --noEmit`
   - `npm run build:cf`
8. **Commit, 1 per page.** Push the working branch, then push it to main (fast-forward). Cloudflare publishes main. Details in docs/autopilot.md.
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

## 7. AI answer test (baseline 2026-12-10)

A founder asked the 10 questions of section 3 to ChatGPT (free), Perplexity (free), Gemini, Claude and Google (French). 49 answers collected.
- hybridman.app was cited in 0 of 49 answers.
- Google AI Overviews and Perplexity cite sources every time: they are the first targets. ChatGPT cited sources in 3 of 10 answers, Gemini in 4, Claude in 5.
- Small HYROX sites already cited: roxhype.com, roxlyfe.com, roxtribe.com, findyouredge.app, hyroxdatalab.com, regymenfitnessascension.com, crossfitzeeburg.com, puregym.com, runrepeat.com, redbull.com. Study their pages. Outreach drafts stay unsent.
- Update 2026-12-12: Google indexing is working. The Search Console domain property for hybridman.app exists. It shows 18 pages indexed and 3 not indexed (2 reasons), with 301 impressions, 0 clicks and an average position of 64.9 over 3 months.
- So the blocker is ranking, not indexing: position 65 is page 7 of Google. AI answers cite pages from the top results.
- Monthly: export Performance (queries and pages) from Search Console. Upgrade first the pages that rank 5 to 20 for a query, then the pages with impressions and no click.
- Run the same test again once a month and compare with this baseline.

## 8. Standing rules (every lesson becomes a daily rule)

Each improvement we make once becomes a rule here. The content check enforces what it can. The rest is in the daily routine.

| Rule | Why | How it is kept |
|---|---|---|
| Every page (resource pages and letters) has a photo cover at the top | 12 of 13 pages cited by AI have images. Founder requests 2026-12-11 and 2026-12-13 | `node scripts/cover.mjs <slug>`. The check fails a page without one |
| The address holds the search words | 13 of 13 cited pages do this | The check fails an address with under 2 of 3 words in the title or keywords |
| The answer comes first, in 2 sentences, with a table | 10 of 13 cited pages answer before any intro | The check, for answer pages |
| Every FAQ answer gives a number, and answer pages have 4 to 8 FAQ questions | Cited pages give concrete numbers (13 of 13) and longer FAQs | The check prints a "To improve" list. Routine step 3 fixes 1 line a day |
| Every page gives the same answer on gaps, order and easy pace | Pages contradicted each other until 2026-12-11 | docs/voice.md section 6c. Read it before writing |
| A renamed page keeps its old address working | Links and search results keep working | A permanent redirect in vercel.json, done by a human session |
| AI answer test once a month | Baseline 0 of 49 on 2026-12-10 (section 7) | A founder reruns the 10 questions. Compare with the baseline |

When a new lesson comes up, add a line to this table the same day.
