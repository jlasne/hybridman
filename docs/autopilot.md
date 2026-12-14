# Daily resource pages autopilot

Runs twice a day from 2 scheduled tasks: 6:47 (page 1) and 14:47 (page 2), Paris time. Approved by Jeremy on 2026-12-03: "programmer la rédaction de tout le content du site en automatique et push tout en ligne".
Goal: 2 new resource pages a day (Jeremy, 2026-12-14) in content/resources/<category>, live on www.hybridman.app/resources, as good as /resources/made-for-you/how-much-does-hyrox-cost.
Rule since 2026-12-13 (Jeremy): the daily pages are resource pages. Never write a letter for content/journal. The letters already there stay. The only new pages in /letters are the newsletter issues ("Hybridman Notes · No. N"), added by the newsletter routine with `node scripts/notes.mjs`.
A new page is never skipped. An upgrade is extra work, never a page of the day.
Guard: count the files in content/resources with `date:` set to today (on the branch or on origin/main). The 6:47 run writes a page when the count is 0, the 14:47 run when it is under 2. Never 3 in a day.
Where it runs: the scheduled task fires into the main Hybridman session, which has push access. A fresh session per run was tried on 2026-12-12: GitHub refused its push (the repository is not in its sources). The 7:53 publish check writes page 1 if the 6:47 run left none.

## 0. Setup

1. Run `date` and use today's date for everything below.
2. Repository: jlasne/hybridman, branch `claude/tender-brown-xjmcek`. Fetch it, check it out and pull. If the repository is missing, attach it and clone it.
3. Read content/PLAN.md (SEO and AEO plan, hard rules, daily routine), docs/voice.md, docs/science-library.md and content/resources/made-for-you/how-much-does-hyrox-cost.md (the reference page).

## 1. Pick the topic

**Page 1 (6:47): the plan.**
- First: the priority pages in content/PLAN.md section 4 (skip blocked ones and done ones), written as a resource page.
- Then: open docs/article-backlog.md. Take the first line without "· published:".
- Order: the Science section (31 to 36) first, then 1 to 30.
- If every topic is published: take the top line of "## Autopilot suggestions".

**Page 2 (14:47): the news.** A topic people search this week because of something that just happened.
- Read the official news first: hyrox.com (news, find-my-race, rulebook, World Championships), spartan.com/en/deka, athxgames.com. Note what changed in the last 14 days: a new race or city, a new season, rule or weight changes, championship qualification, ticket waves, results of a big race.
- Turn 1 change into a question people type, written as a page that stays useful after the news ("HYROX World Championships 2027: how to qualify", not "HYROX announced X today").
- If no change in 14 days gives a topic, take the next page 1 topic.
- Add the topic to docs/article-backlog.md under "## News topics" with the date and the source URL.

**Search volumes (DataForSEO).** Jeremy, 2026-12-14: choose topics with DataForSEO data.
- `node scripts/keywords.mjs volume "kw 1" "kw 2" ...` gives US monthly searches for the 3 to 10 ways people phrase the topic. Use the phrase with the most searches in the title, the slug and the keywords.
- `node scripts/keywords.mjs ideas "seed"` gives 50 related searches. Once a week (Monday, page 1 run), run it on 2 seeds, then append the 10 best new topics with their volume under "## Autopilot suggestions".
- The script stops itself when the balance is under $0.50 or after 2 paid calls in a day. Then pick the topic without volumes and say "DataForSEO: no balance" in the report.
- Note the volume at the end of the backlog line: "· 210 searches/month (DataForSEO, <date>)".
- If a page on the same subject already exists in content/journal or content/resources, take the next topic.
- Category: stations for a station topic, side-by-side for an "X vs Y" topic, tools for a calculator or a table of numbers, plans for a week-by-week plan, made-for-you for everything else.

## 2. Research and fact-check

- Every number, rule, weight, date and fun fact comes from a source you opened today:
  - HYROX: hyrox.com pages (the-fitness-race, the-history, the-science-of-hyrox, rulebook, find-my-race).
  - DEKA: spartan.com/en/deka. ATHX: athxgames.com.
  - Science: PubMed or PMC abstracts. Reuse docs/science-library.md first. Add any new study to that file after reading its abstract.
- A claim you cannot verify is removed. Never invent a number, a study, a story or a quote.
- Nothing in Diogo's name. Byline stays "Hybridman editorial team" with `reviewedBy: null`.
- Race results and news: only from the organizer's official page, with the date checked.

## 3. Write

- File: `content/resources/<category>/<slug>.md`. Slug: short, lowercase, words joined by hyphens, with the main search words.
- Frontmatter: copy the fields of the reference page: title, description (the answer, 2 sentences max), date (today), updated (today), order (next number in its category), format "answer", level, next, keywords (4 to 6 search terms), takeaways (exactly 4, each with a number, under 20 words), faq (4 to 8 questions people type into Google, each answer with a number), sources (3 to 8, https only).
- Body: answer first, then a comparison or decision table, then 3 to 5 short sections. Follow docs/voice.md sections 6, 6b and 6c. End with a table people can copy: a cheat sheet, a week or a session with sets, reps, distances or paces.
- Training claims cite a study from the science library with 1 action after each.
- Links: at least 4 links by hand to existing letters, resources, tools or /races. `next` points to the best follow-up page.
- Add 2 to 4 phrases for the new page to TERMS in src/lib/linker.ts, so other pages link to it.
- Add 1 line in an older related page that links to the new page.

## 4. Cover

`node scripts/cover.mjs <slug>` picks a photo of Diogo training from assets/cover-library, writes public/covers/<slug>.jpg and sets `cover:` in the frontmatter. It works for resource pages and letters.
- It takes the least-used photo first, then the one that best fits the title and keywords.
- To choose one by hand: `node scripts/cover.mjs <slug> <frame>`, a file name listed in assets/cover-library/library.json.
- Every page needs a photo cover (rule since 2026-12-13). The content check fails a page without one.
- `node scripts/cover.mjs --missing` covers every page that has none.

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

1. Mark the topic in docs/article-backlog.md: add "· published: /resources/<category>/<slug>" at the end of its line.
2. Commit with a message like "Resources: <title>". End the message with the attribution lines your session gives you.
3. Push to `claude/tender-brown-xjmcek`.
4. Publish: Jeremy approved on 2026-12-12 pushing to main every day. Cloudflare Workers Builds builds and serves main.
   - `git fetch origin main`, then check main is an ancestor of the branch: `git merge-base --is-ancestor origin/main HEAD`.
   - If yes: `git push origin claude/tender-brown-xjmcek:main` (fast-forward only).
   - If no: `git merge --no-edit origin/main`, run every check again, push the branch, then push to main. Never force-push main.
   - Do not deploy to Vercel. The site left Vercel on 2026-12-11.
5. Poll the new page (https://www.hybridman.app/resources/<category>/<slug>) every 15 seconds, up to 10 minutes, until it answers 200 with the title. curl works on Cloudflare.
6. Tell IndexNow: `node scripts/indexnow.mjs --days 1`.
7. End with the short founders' report from content/PLAN.md section 5.

## Never

- Send a newsletter or any email.
- Change files outside content/journal, content/resources, content/PLAN.md, public/covers, docs/article-backlog.md, docs/science-library.md, src/lib/races.ts (dates and RACES_CHECKED only) and src/lib/linker.ts (plus the 1 linking line in an older page).
- Break a hard rule in content/PLAN.md section 1.
- Force-push or rewrite history.
- Publish a page that failed a check.
