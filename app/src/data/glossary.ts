// Words of the training world, explained in one sentence. Tapping an underlined word opens its line.
export interface Term { k: string; word: string; match: RegExp; def: string }

export const GLOSSARY: Term[] = [
  // Founder 2026-12-12: every word a member meets in a session, a summary or a block explained here, in the app's own words
  { k: 'rir', word: 'Reps left (RIR)', match: /\breps left\b|\bRIR\b/i, def: 'How many more reps you could have done at the end of a set, from 0 to 5+. The app asks it on the last set of each move. Hit the top of your rep range with 2 or more left and the weight goes up next time.' },
  { k: 'rpe', word: 'RPE', match: /\bRPE\b/, def: 'The same effort as reps left, on a scale of 1 to 10: RPE 8 means 2 reps left, RPE 10 means 0 left.' },
  { k: 'setrep', word: 'Sets and reps', match: /(?!)/, def: '4 × 6–8 means 4 sets of 6 to 8 reps. A rep is one lift, a set is a group of reps done without a break.' },
  { k: 'hold', word: 'Hold', match: /(?!)/, def: 'A move done for time, like a plank. You log seconds held, never reps. Start runs the timer in the app.' },
  { k: 'volume', word: 'Volume block', match: /\bvolume block\b/i, def: '4 weeks of more total work, 6 to 8 reps on main lifts (5 to 7 on deadlifts). It builds the muscle a strength block turns into strength.' },
  { k: 'strengthblock', word: 'Strength block', match: /\bstrength block\b/i, def: '4 weeks of heavier sets, 4 to 6 reps on main lifts (3 to 5 on deadlifts), 3 min rest. Lifters who are not new to training alternate it with a volume block.' },
  { k: 'tags', word: 'Load up, Add reps, Add time, Step back', match: /(?!)/, def: 'The coach’s call for each move next time: more weight, more reps at the same weight, more seconds on a hold, or a little lighter to get every rep.' },
  { k: 'deload', word: 'Deload', match: /\bdeload\b/i, def: 'A lighter week when you need it, every 8th week at most: half the sets, same weights, shorter runs. Fatigue clears and your progress shows.' },
  { k: 'block', word: 'Block', match: /\bblock\b/i, def: '4 weeks of training: 3 weeks that build, then a deload week when you need one. Each new block changes some moves and rep ranges.' },
  { k: 'e1rm', word: 'Estimated max', match: /\bestimated max\b/i, def: 'The heaviest single rep you could lift, worked out from a set of several reps. It shows strength gains without testing a max.' },
  { k: 'z2', word: 'Zone 2', match: /\bzone 2\b/i, def: 'The easy heart-rate zone: you can speak in full sentences. Most of your running happens here and builds your endurance base.' },
  { k: 'zones', word: 'Heart-rate zones', match: /\bheart-rate zones\b/i, def: '5 effort levels set from your heart rate. Zone 1 is very easy, zone 5 is all-out.' },
  { k: 'easy', word: 'Easy run', match: /\beasy runs?\b/i, def: 'A run in zone 2, slow enough to talk. Most of your weekly running is easy.' },
  { k: 'long', word: 'Long run', match: /\blong runs?\b/i, def: 'Your longest easy run of the week. It grows each build week of a block, then gets shorter in the deload.' },
  { k: 'intervals', word: 'Intervals', match: /\bintervals\b/i, def: 'Your weekly quality run: faster reps with easy jogging between them. The type rotates: 4 × 4 min, threshold reps, hills, or longer reps at race pace.' },
  { k: 'walk', word: 'Run-walk', match: /\brun-walk\b/i, def: 'Running in short bouts with walking breaks. It builds up to 30 minutes of running without stopping.' },
  { k: 'raceblock', word: 'Race block', match: /\brace block\b/i, def: 'The 2 to 8 weeks before a race, in Balanced and Running first: lifting holds with fewer sets. Your longest run of the week grows from 10 weeks out.' },
  { k: 'ramp', word: 'Ramp', match: /\bramping in\b/i, def: 'The first weeks after a goal change: the new plan’s load comes in step by step, not all at once.' },
  { k: 'taper', word: 'Taper', match: /\btaper\b/i, def: 'The last 2 weeks before a race: less volume, same intensity. You arrive fresh.' },
  { k: 'comeback', word: 'Comeback', match: /\bcomeback\b/i, def: 'The weeks after a break of 12 days or more: loads restart lower and climb back about 10% a week, run time 15 to 20% a week.' },
  { k: 'warmup', word: 'Warm-up sets', match: /\bwarm-up sets?\b/i, def: 'Lighter sets before your first working set: a full ramp on the first main lift of each body area, one lighter set on the other moves. Not logged, they prepare joints and muscles.' },
  { k: 'maintenance', word: 'Maintenance', match: /\bmaintenance\b/i, def: 'About a third less lifting volume. Enough to keep your strength while running takes the lead.' },
  { k: 'focus', word: 'Focus', match: /\byour focus\b/i, def: 'A metric you starred in Progress. Your sessions give it a little more work, capped at 10% of your week.' },
]
