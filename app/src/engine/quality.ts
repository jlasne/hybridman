// Quality runs by race goal (founder request, Dec 16, 2026). One quality run a week (letters: zone-2-vs-intervals, 4 x 4
// minutes), rotated by goal so the hard minutes train what the race needs, and never more than 20% of the week's run
// time above the first threshold (80/20 counted in time, Seiler 2010, Sylta 2014).
// Paces are factors of 5K pace (Daniels VDOT equations, Riegel's formula up to the half marathon). Without a 5K time
// the copy runs by effort and heart-rate zone.
// Sources: Helgerud 2007 (4 x 4 min), Barnes 2013 (hill reps), Daniels' Running Formula 2014 (cruise intervals,
// 1000 m reps), sub-threshold "Norwegian singles" (coach practice), Pfitzinger 2020 (marathon pace work),
// Brandt 2025 (HYROX: running is 59% of race time). Session menus are coach practice, not trials.
import type { Profile, RaceKind } from './types'

export type QKind = 'vo2' | 'k5' | 'thr' | 'sub' | 'sub10' | 'steady' | 'hills' | 'fartlek' | 'k10' | 'hm' | 'hyrox'
export type QGoal = '5k' | '10k' | 'half' | 'marathon' | 'hyrox' | 'general'

/** One quality session. reps: block 1 count (intermediate); grow: +1 a block, up to max; min: fewer is not worth it.
 *  Each rep is repSec seconds or repM meters, at pace factor k of 5K pace (null: by effort, hills). zone: 1 to 5. */
export interface QSpec {
  name: string; reps: number; min: number; max: number; repSec?: number; repM?: number; rest: number
  k: number | null; zone: number; effort: string; goal: string; why: string
}

/** Threshold pace factor: slower runners sit closer to their 10K pace (Daniels: 1.07 at a 20 min 5K, 1.04 at 35 min). */
export const thrK = (fiveK: number | null): number => (fiveK ? Math.min(1.07, Math.max(1.04, 1.07 - ((fiveK - 1200) / 900) * 0.03)) : 1.06)

export function qSpec(kind: QKind, fiveK: number | null): QSpec {
  const t = thrK(fiveK)
  const S: Record<QKind, QSpec> = {
    vo2: { name: '4 × 4 min intervals', reps: 4, min: 3, max: 5, repSec: 240, rest: 180, k: 0.98, zone: 5,
      effort: 'Hard: you can say 2 or 3 words', goal: 'Grow your engine with hard 4-minute reps: the session that raised VO2max 7% in 8 weeks.',
      why: '4 × 4 min raised VO2max 7.2% in 8 weeks (Helgerud 2007).' },
    k5: { name: '1 km reps', reps: 5, min: 3, max: 6, repM: 1000, rest: 150, k: 1, zone: 5,
      effort: 'Hard, 5K race effort', goal: 'Raise your speed at 5K pace. Hit the target on every rep, the last one included.',
      why: '1 km reps at 5K pace train the speed your race needs (Daniels).' },
    thr: { name: 'Threshold run', reps: 5, min: 3, max: 6, repSec: 180, rest: 60, k: t, zone: 4,
      effort: 'Comfortably hard: short sentences', goal: 'Push your threshold up: the fastest pace you hold for about an hour.',
      why: 'Short threshold reps with 1 min jogs: a lot of work near your threshold, little fatigue (Daniels cruise intervals).' },
    sub: { name: 'Sub-threshold run', reps: 6, min: 3, max: 7, repSec: 300, rest: 60, k: t * 1.03, zone: 3,
      effort: 'Steady and controlled, just under hard', goal: 'Build your threshold with a big dose of controlled work. It should feel like you could do 2 more reps.',
      why: 'Just under threshold: high aerobic work you recover from in 1 day.' },
    sub10: { name: 'Sub-threshold run', reps: 3, min: 2, max: 4, repSec: 600, rest: 60, k: t * 1.045, zone: 3,
      effort: 'Steady and controlled, just under hard', goal: 'Long steady reps just under your threshold: the engine of long races.',
      why: 'Long reps just under threshold build race endurance without the cost of hard intervals.' },
    steady: { name: 'Marathon pace run', reps: 2, min: 2, max: 3, repSec: 900, rest: 120, k: 1.15, zone: 3,
      effort: 'Steady: you can still speak in sentences', goal: 'Rehearse marathon pace on fresh legs. Smooth and even, never a race.',
      why: 'Marathon pace blocks teach your body the exact effort of race day (Pfitzinger).' },
    hills: { name: 'Hill reps', reps: 8, min: 5, max: 10, repSec: 60, rest: 90, k: null, zone: 4,
      effort: 'Hard uphill, tall and quick steps. Jog back down', goal: 'Strength and speed in one: uphill reps load your legs less than flat sprints.',
      why: 'Uphill reps improved 5K time about 2% in trained runners (Barnes 2013). No hill: a treadmill at 5 to 6%.' },
    fartlek: { name: 'Fartlek', reps: 8, min: 5, max: 10, repSec: 60, rest: 60, k: 1, zone: 4,
      effort: 'Fast, about 5K effort', goal: 'Play with speed: 1 minute fast, 1 minute easy, no stopping.',
      why: 'Fast minutes inside an easy run: speed with little stress.' },
    k10: { name: '10K pace reps', reps: 3, min: 2, max: 4, repM: 2000, rest: 120, k: 1.04, zone: 4,
      effort: 'Hard but even: your 10K effort', goal: 'Lock in your 10K pace. Even reps, no fast start.',
      why: 'Reps at race pace teach the exact effort of your 10K.' },
    hm: { name: 'Half marathon pace reps', reps: 3, min: 2, max: 4, repM: 2000, rest: 120, k: 1.09, zone: 3,
      effort: 'Steady and strong: your half marathon effort', goal: 'Lock in your half marathon pace. Even reps, relaxed shoulders.',
      why: 'Reps at race pace teach the exact effort of your half marathon.' },
    hyrox: { name: 'HYROX pace km', reps: 5, min: 3, max: 7, repM: 1000, rest: 120, k: 1.15, zone: 3,
      effort: 'HYROX race pace: controlled, the same every km', goal: 'Own your HYROX pace: 8 runs of 1 km decide most of your race time.',
      why: 'Running is about 59% of a HYROX race (Brandt 2025): your race pace, rep after rep.' },
  }
  return S[kind]
}

/** The goal the quality runs train for: the race kind, HYROX-like races as HYROX, else general fitness. */
export function qGoal(p: Profile): QGoal {
  const k: RaceKind | undefined = p.race?.kind
  if (k === '5k' || k === '10k' || k === 'half' || k === 'marathon' || k === 'hyrox') return k
  if (k === 'athx' || k === 'deka-fit' || k === 'deka-mile') return 'hyrox'
  return 'general'
}

/** 2 blocks of 3 build weeks per goal: the session of each build week (block parity, then build step). */
export const ROTATION: Record<QGoal, QKind[]> = {
  // Founder, Dec 18, 2026: 5K pace sits above threshold (about 95% of VO2max), 10K pace just above it. With 1 quality
  // run a week, each one trains what the race needs: block 1 builds the engine (threshold, 4 x 4, hills), block 2 is
  // race-specific. No sub-threshold run for these 2 goals: it runs at about half marathon pace.
  '5k': ['thr', 'vo2', 'hills', 'k5', 'vo2', 'k5'],
  '10k': ['thr', 'vo2', 'hills', 'thr', 'vo2', 'k10'],
  half: ['sub10', 'thr', 'hm', 'sub', 'vo2', 'hm'],
  marathon: ['steady', 'sub10', 'steady', 'sub10', 'thr', 'steady'],
  hyrox: ['vo2', 'hyrox', 'sub', 'thr', 'hyrox', 'vo2'],
  general: ['vo2', 'thr', 'hills', 'fartlek', 'sub', 'vo2'],
}
/** The race-specific session: the taper week's quality run. */
export const RACE_Q: Record<QGoal, QKind> = { '5k': 'k5', '10k': 'k10', half: 'hm', marathon: 'steady', hyrox: 'hyrox', general: 'vo2' }
/** Race pace as a factor of 5K pace: the race week's short openers. */
export const RACE_K: Record<QGoal, number> = { '5k': 1, '10k': 1.04, half: 1.09, marathon: 1.15, hyrox: 1.15, general: 1 }

/** 80/20 in time: quality work at most 20% of the week's run time. Work w, everything else e: w <= 0.2 (w + e). */
export const HARD_SHARE = 0.2
export const hardRoom = (easyMin: number) => (easyMin * HARD_SHARE) / (1 - HARD_SHARE)

/** Work seconds of one rep: its time, or its distance at its pace (fallback pace when no 5K time). */
export const repWorkSec = (s: QSpec, p5: number | null, fallback: number) => s.repSec ?? ((s.repM ?? 0) / 1000) * (p5 && s.k ? p5 * s.k : fallback)
