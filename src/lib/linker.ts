// Internal links, healthclass style: the first mention of a key topic in the text links to the
// page that covers it. 1 link per target, never inside a heading or an existing link,
// never to the page itself, at most MAX_LINKS per page.
type Term = { href: string; phrases: string[] };

const TERMS: Term[] = [
  { href: "/resources/tools/hyrox-pace-calculator", phrases: ["HYROX pace calculator", "pace calculator", "goal time"] },
  { href: "/resources/tools/how-long-to-train-for-hyrox", phrases: ["race countdown", "weeks you have left", "12 weeks to prepare", "12-week prep", "12 weeks"] },
  { href: "/resources/tools/hyrox-weights", phrases: ["HYROX weights", "weights by division", "station weights", "heavier loads", "heavier weights"] },
  { href: "/races", phrases: ["race calendar", "official calendars", "next 6 months"] },
  { href: "/resources/plans/hyrox-workouts", phrases: ["HYROX workouts", "HYROX workout", "race-order session"] },
  { href: "/resources/made-for-you/hyrox-results", phrases: ["HYROX results", "your splits", "leaderboard"] },
  { href: "/resources/made-for-you/hyrox-near-me", phrases: ["HYROX near me", "HYROX gym near you", "Gym Finder"] },
  { href: "/resources/side-by-side/hyrox-doubles", phrases: ["HYROX Doubles", "Mixed Doubles", "You Go, I Go"] },
  { href: "/resources/stations/hyrox-wall-balls", phrases: ["HYROX wall balls", "wall ball target", "100 wall balls"] },
  { href: "/resources/stations/hyrox-sled-push-and-pull", phrases: ["HYROX sled push", "HYROX sled pull", "sled push and pull"] },
  { href: "/resources/stations/hyrox-farmers-carry", phrases: ["HYROX farmers carry", "farmers carry weight", "kettlebell carry"] },
  { href: "/resources/made-for-you/hyrox-youngstars", phrases: ["HYROX Youngstars", "Youngstars race", "HYROX for kids"] },
  { href: "/resources/tools/race-time-predictor", phrases: ["race time predictor", "race equivalents", "Riegel formula"] },
  { href: "/resources/made-for-you/hyrox-world-championships-2027", phrases: ["HYROX World Championships", "World Championships"] },
  { href: "/resources/stations/the-8-hyrox-stations", phrases: ["8 HYROX stations", "the 8 stations", "8 stations", "each station"] },
  { href: "/resources/side-by-side/hyrox-open-vs-pro", phrases: ["Open vs Pro", "Pro division", "Open and Pro", "Open or Pro"] },
  { href: "/resources/side-by-side/hyrox-vs-athx-vs-deka", phrases: ["HYROX vs ATHX vs DEKA", "HYROX, ATHX and DEKA", "HYROX, ATHX or DEKA", "DEKA STRONG", "DEKA FIT"] },
  { href: "/resources/made-for-you/hyrox-training-plan-for-beginners", phrases: ["your first HYROX", "first HYROX", "first-timers", "first race"] },
  { href: "/resources/made-for-you/how-to-sign-up-for-hyrox", phrases: ["sign up for HYROX", "HYROX ticket transfer", "Flex add-on", "ticket refund"] },
  { href: "/resources/made-for-you/how-much-does-hyrox-cost", phrases: ["HYROX costs", "entry price", "ticket price", "cost to enter"] },
  { href: "/resources/made-for-you/lifters-new-to-running", phrases: ["new to running", "from the gym", "live in the gym", "lift more than you run"] },
  { href: "/letters/lifting-and-running-same-week", phrases: ["hard legs and hard runs", "48 hours", "lift and run", "lifting and running", "easy runs"] },
  { href: "/letters/hyrox-shoes", phrases: ["HYROX shoes", "shoes for HYROX", "grippy shoes"] },
  { href: "/resources/side-by-side/hyrox-vs-crossfit", phrases: ["HYROX vs CrossFit", "HYROX or CrossFit", "CrossFit Open", "CrossFit"] },
  { href: "/letters/hyrox-athx-deka-which-race", phrases: ["pick your first race", "which race", "3 rules to pick"] },
  { href: "/letters/what-is-hyrox", phrases: ["what is HYROX", "HYROX explained", "HYROX race format", "how HYROX works"] },
  { href: "/letters/build-muscle-and-train-for-hyrox", phrases: ["build muscle and train for HYROX", "interference effect", "concurrent training", "cardio kills gains", "kill your gains", "what the research says"] },
  { href: "/letters/strength-training-for-runners", phrases: ["strength training for runners", "running economy", "faster runner", "lifting for runners", "half squats"] },
  { href: "/letters/protein-for-hybrid-athletes", phrases: ["how much protein", "protein per meal", "protein timing", "protein before bed"] },
  { href: "/letters/hybrid-race-calendar-2027", phrases: ["World Championships", "championships", "2027 season", "Hong Kong"] },
  { href: "/letters/zone-2-vs-intervals", phrases: ["Zone 2 or intervals", "polarized training", "4 x 4 intervals"] },
  { href: "/letters/training-twice-a-day", phrases: ["training twice a day", "train twice a day", "sleep and recovery", "hours of sleep"] },
  { href: "/letters/hyrox-vs-marathon-vs-ironman", phrases: ["HYROX vs a marathon", "HYROX vs marathon", "HYROX vs Ironman", "harder than a marathon"] },
  { href: "/letters/what-is-hybrid-training", phrases: ["what is hybrid training", "hybrid training means", "hybrid athlete means"] },
  { href: "/letters/lift-or-run-first", phrases: ["lift or run first", "run or lift first", "cardio before or after weights", "exercise order"] },
  ];

const MAX_LINKS = 8;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function autoLink(html: string, selfPath: string): string {
  const used = new Set<string>([selfPath]);
  // Targets already linked by hand count as used.
  for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) used.add(m[1].replace(/\/$/, ""));
  let out = html;
  let added = 0;
  for (const t of TERMS) {
    if (added >= MAX_LINKS) break;
    if (used.has(t.href)) continue;
    const parts = out.split(/(<[^>]+>)/);
    let blocked = 0; // inside <a>, a heading, code, a table header or a FAQ question
    let done = false;
    for (let i = 0; i < parts.length && !done; i++) {
      const p = parts[i];
      if (p.startsWith("<")) {
        if (/^<(a|h[1-6]|code|pre|th|summary)[\s>]/i.test(p)) blocked++;
        else if (/^<\/(a|h[1-6]|code|pre|th|summary)>/i.test(p)) blocked = Math.max(0, blocked - 1);
        continue;
      }
      if (blocked || !p.trim()) continue;
      for (const ph of t.phrases) {
        const m = p.match(new RegExp(`(^|[^\\w])(${esc(ph)})(?![\\w])`, "i"));
        if (!m || m.index === undefined) continue;
        const at = m.index + m[1].length;
        parts[i] = p.slice(0, at) + `<a href="${t.href}" class="ilink">${m[2]}</a>` + p.slice(at + m[2].length);
        done = true;
        break;
      }
    }
    if (done) {
      out = parts.join("");
      used.add(t.href);
      added++;
    }
  }
  return out;
}

/** Pages ranked by shared topics, for the "Keep reading" blocks. */
export type Linkable = { path: string; title: string; description: string; kind: string; keywords: string[]; category: string };

export function related(self: Linkable, pool: Linkable[], n = 4): Linkable[] {
  const words = (l: Linkable) =>
    new Set(
      [l.title, l.description, l.keywords.join(" ")].join(" ").toLowerCase().match(/[a-z0-9]{4,}/g) ?? [],
    );
  const mine = words(self);
  return pool
    .filter((p) => p.path !== self.path)
    .map((p) => {
      let score = 0;
      for (const w of words(p)) if (mine.has(w)) score++;
      if (p.category === self.category) score += 1;
      if (p.kind !== self.kind) score += 0.5; // mix articles and guides
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.p);
}
