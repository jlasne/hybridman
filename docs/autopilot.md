# Daily article autopilot

Runs once a day from a scheduled task. Approved by Jeremy on 2026-12-03: "programmer la rédaction de tout le content du site en automatique et push tout en ligne".
Goal: 1 new letter a day in content/journal, live on www.hybridman.app/letters, as good as /letters/build-muscle-and-train-for-hyrox.
The new letter is never skipped. An upgrade or a resource page is extra work, never the page of the day.
Guard: only a file in content/journal dated today means today's letter is done.
Where it runs: the scheduled task fires into the main Hybridman session, which has push access. A fresh session per run was tried on 2026-12-12: GitHub refused its push (the repository is not in its sources). The 7:53 publish check writes the letter if the 6:47 run left none.

## 0. Setup

1. Run `date` and use today's date for everything below.
2. Repository: jlasne/hybridman, branch `claude/tender-brown-xjmcek`. Fetch it, check it out and pull. If the repository is missing, attach it and clone it.
3. Read content/PLAN.md (SEO and AEO plan, hard rules, daily routine), docs/voice.md, docs/science-library.md and content/journal/zone-2-vs-intervals.md (the reference letter).

## 1. Pick the topic

- First: the priority pages in content/PLAN.md section 4 (skip blocked ones and done ones), written as a letter in content/journal.
- Then: open docs/article-backlog.md. Take the first line without "· published:".
- Order: the Science section (31 to 36) first, then 1 to 30.
- If every topic is published: find 10 new topics from Google search suggestions (US), append them under "## Autopilot suggestions" with level and searches, then take the first one.
- If an article on the same subject already exists in content/journal, take the next topic.

## 2. Research and fact-check

- Every number, rule, weight, date and fun fact comes from a source you opened today:
  - HYROX: hyrox.com pages (the-fitness-race, the-history, the-science-of-hyrox, rulebook, find-my-race).
  - DEKA: spartan.com/en/deka. ATHX: athxgames.com.
  - Science: PubMed or PMC abstracts. Reuse docs/science-library.md first. Add any new study to that file after reading its abstract.
- A claim you cannot verify is removed. Never invent a number, a study, a story or a quote.
- Nothing in Diogo's name. Byline stays "Hybridman editorial team" with `reviewedBy: null`.
- Race results and news: only from the organizer's official page, with the date checked.

## 3. Write

- File: `content/journal/<slug>.md`. Slug: short, lowercase, words joined by hyphens, with the main search term.
- Frontmatter: copy the fields of the reference article: title, description, date (today), category (Training, Races, Nutrition, Recovery or Gear), cover, level, updated, reviewedBy, keywords (4 to 6 search terms), takeaways (exactly 4, each with a number, under 20 words), faq (3 to 4 questions people type into Google), sources (https only), next.
- Body: follow docs/voice.md section 6 (short format, 500 to 800 words) and 6b. Copy the shape of content/journal/zone-2-vs-intervals.md: opening scene, 3 to 5 rule sections each ending with a "> **Do this:**" box, 0 to 1 fun fact.
- Every training letter ends with tables: "## Your cheat sheet" and/or "## Your week to copy" (1 session or mini program with sets, reps, distances or paces).
- Training claims cite a study from the science library with 1 action after each.
- Links: at least 4 links by hand to existing articles, guides, tools or /races. `next` points to the best follow-up page.
- Add 2 to 4 phrases for the new article to TERMS in src/lib/linker.ts, so other pages link to it.
- Add 1 line in an older related article or guide that links to the new article.

## 4. Cover

`node scripts/cover.mjs <slug>` picks a photo of Diogo training from assets/cover-library, writes public/covers/<slug>.jpg and sets `cover:` in the frontmatter.
- It takes the least-used photo first, then the one that best fits the title and keywords.
- To choose one by hand: `node scripts/cover.mjs <slug> <frame>`, a file name listed in assets/cover-library/library.json.
- Every letter needs a photo cover. Text covers fail the content check.
- `node scripts/cover.mjs --missing` covers every letter that has none.

## 4b. Standing rules

Follow content/PLAN.md section 8. The address must hold the search words. The content check fails it otherwise.

## 5. Checks (all must pass)

- `grep -nP '—|–|;'` on the new file finds nothing.
- None of the words in docs/voice.md section 5.
- Every sentence 25 words max.
- `node scripts/check-content.mjs` passes.
- `npx tsc --noEmit` passes.
- `npm run build:cf` passes (the Cloudflare build: static pages, then redirects).
- In the built page: FAQ data present, sources listed, at least 4 internal links.
If a check fails and you cannot fix it, publish nothing and stop with a short note of what failed.

## 6. Publish

1. Mark the topic in docs/article-backlog.md: add "· published: /letters/<slug>" at the end of its line.
2. Commit with a message like "Article: <title>". End the message with the attribution lines your session gives you.
3. Push to `claude/tender-brown-xjmcek`.
4. Publish: Jeremy approved on 2026-12-12 pushing to main every day. Cloudflare Workers Builds builds and serves main.
   - `git fetch origin main`, then check main is an ancestor of the branch: `git merge-base --is-ancestor origin/main HEAD`.
   - If yes: `git push origin claude/tender-brown-xjmcek:main` (fast-forward only).
   - If no: `git merge --no-edit origin/main`, run every check again, push the branch, then push to main. Never force-push main.
   - Do not deploy to Vercel. The site left Vercel on 2026-12-11.
5. Poll the new page (https://www.hybridman.app/letters/<slug> or its /resources/ address) every 15 seconds, up to 10 minutes, until it answers 200 with the title. curl works on Cloudflare.
6. Tell IndexNow: `node scripts/indexnow.mjs --days 1`.
7. End with the short founders' report from content/PLAN.md section 5.

## Never

- Send a newsletter or any email.
- Change files outside content/journal, content/resources, content/PLAN.md, public/covers, docs/article-backlog.md, docs/science-library.md, src/lib/races.ts (dates and RACES_CHECKED only) and src/lib/linker.ts (plus the 1 linking line in an older page).
- Break a hard rule in content/PLAN.md section 1.
- Force-push or rewrite history.
- Publish a page that failed a check.
