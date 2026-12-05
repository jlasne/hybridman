// Words of the training world, explained in one sentence. Tapping an underlined word opens its line.
export interface Term { k: string; word: string; match: RegExp; def: string }

export const GLOSSARY: Term[] = [
  { k: 'rpe', word: 'RPE', match: /\bRPE\b/, def: 'Effort on a scale of 1 to 10. RPE 8 means you could do 2 more reps. RPE 10 means nothing left.' },
  { k: 'deload', word: 'Deload', match: /\bdeload\b/i, def: 'A lighter week every 5th week: half the sets, loads at 80%, shorter runs. Fatigue clears and your progress shows.' },
  { k: 'block', word: 'Block', match: /\bblock\b/i, def: '5 weeks of training: 4 weeks that build, then 1 deload. Each new block changes some moves and rep ranges.' },
  { k: 'e1rm', word: 'Estimated max', match: /\bestimated max\b/i, def: 'The heaviest single rep you could lift, worked out from a set of several reps. It shows strength gains without testing a max.' },
  { k: 'z2', word: 'Zone 2', match: /\bzone 2\b/i, def: 'The easy heart-rate zone: you can speak in full sentences. Most of your running happens here and builds your endurance base.' },
  { k: 'zones', word: 'Heart-rate zones', match: /\bheart-rate zones\b/i, def: '5 effort levels set from your heart rate. Zone 1 is very easy, zone 5 is all-out.' },
  { k: 'intervals', word: 'Intervals', match: /\bintervals\b/i, def: 'Short fast reps with easy jogging between them. They raise your speed.' },
  { k: 'walk', word: 'Run-walk', match: /\brun-walk\b/i, def: 'Running in short bouts with walking breaks. It builds up to 30 minutes of running without stopping.' },
  { k: 'taper', word: 'Taper', match: /\btaper\b/i, def: 'The last 2 weeks before a race: less volume, same intensity. You arrive fresh.' },
  { k: 'comeback', word: 'Comeback', match: /\bcomeback\b/i, def: 'The weeks after a break of 12 days or more: loads and run time restart lower and climb back about 10% a week.' },
  { k: 'warmup', word: 'Warm-up sets', match: /\bwarm-up sets?\b/i, def: 'Lighter sets before your first working set on a main lift. Not logged, they prepare joints and muscles.' },
  { k: 'maintenance', word: 'Maintenance', match: /\bmaintenance\b/i, def: 'About a third less lifting volume. Enough to keep your strength while running takes the lead.' },
  { k: 'focus', word: 'Focus', match: /\byour focus\b/i, def: 'A metric you starred in Progress. Your sessions give it a little more work, capped at 10% of your week.' },
]
