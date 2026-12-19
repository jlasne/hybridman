// The coach explains the block (Today, info button on the program row). Founder 2026-12-12: "faire un peu de pédagogie,
// expliquer à quoi sert le bloc", every case covered: lifting only, hybrid by priority, race block, taper, deload, ramp.
// Every number comes from the plan itself (weekPlan), so the story always matches the sessions the member sees.
import { byId } from '../data/exercises'
import { dateOf, fmtDur, fmtShort } from './dates'
import { raceLabelOf, WALK_STAGES, walkStage, weeksToRace } from './coach'
import { blockKind, blockPos, deloadKind, isDeload, maintenance, maintPhase, planFor, program, racePhase, rampNow, weekPlan } from './plan'
import type { Log, PlannedSession, Profile } from './types'

export interface StoryWeek {
  w: number
  n: number // 1-based week in the block
  tag: 'Build' | 'Deload' | 'Taper' | 'Race week' | 'Week after' | 'Ramp'
  line: string // what this week asks, in one sentence
  lift: string | null // main lifts, e.g. "4 × 6–8"
  run: string | null // e.g. "Long run 60 min" or "75 min running"
  now: boolean
  easy: boolean
}
export interface BlockStory {
  kicker: string // "Block 2 · week 2 of 4"
  title: string // program name
  goal: string // what the block is for
  how: string // why it works
  grow: string[] // what should go up by the end of the block
  hold: string | null // what is kept in maintenance, and why
  weeks: StoryWeek[]
  next: string | null
}

type Lead = 'lift' | 'run' | 'both'
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

interface WeekNums { sets: number; lo: number; hi: number; mains: string[]; long: number; runMin: number; runs: number }
function nums(p: Profile, w: number, logs: Log[]): WeekNums {
  const plan: PlannedSession[] = weekPlan(p, w, undefined, logs).filter((s) => s.day != null)
  const mains = plan.flatMap((s) => s.exercises.filter((e) => e.main))
  const runs = plan.filter((s) => s.kind === 'run' && s.run)
  return {
    sets: mains.length ? Math.max(...mains.map((e) => e.sets)) : 0,
    lo: mains.length ? Math.min(...mains.map((e) => e.repMin)) : 0,
    hi: mains.length ? Math.max(...mains.map((e) => e.repMax)) : 0,
    mains: [...new Set(mains.map((e) => byId(e.exId)?.name).filter(Boolean) as string[])],
    long: runs.find((s) => s.run!.type === 'long')?.run!.totalMin ?? 0,
    runMin: runs.reduce((a, s) => a + s.run!.totalMin, 0),
    runs: runs.length,
  }
}

export function blockStory(p0: Profile, w: number, logs: Log[] = []): BlockStory {
  const p = planFor(p0, w)
  const pos = blockPos(p, w)
  const prog = program(p0, w, logs)
  const hybrid = p.mode === 'hybrid'
  const beg = p.experience === 'beginner'
  const heavy = blockKind(p, w) === 'strength'
  const pr = hybrid ? p.priority ?? 'balanced' : 'strength'
  const wtr = weeksToRace(p, w)
  const race = hybrid && p.race ? raceLabelOf(p.race) : null
  const raceBlock = race != null && pr !== 'strength' && wtr != null && wtr >= 2 && wtr <= 8
  const walk = walkStage(p, logs)
  const maint = maintenance(p, w)

  const weeksIdx = Array.from({ length: pos.len }, (_, k) => pos.start + k)
  const all = weeksIdx.map((x) => ({ x, n: nums(p0, x, logs) }))
  // The block's numbers read from its first build week: in the easy week, "2 sets" would misdescribe the block
  const firstBuild = all.find((a) => !deloadKind(planFor(p0, a.x), a.x) && !racePhase(p0, a.x)) ?? all.find((a) => a.x === w)!
  const cur = firstBuild.n
  const hasRuns = all.some((a) => a.n.runs > 0)
  const hasLifts = all.some((a) => a.n.sets > 0)
  const lead: Lead = !hybrid || !hasRuns ? 'lift' : !hasLifts ? 'run' : raceBlock || pr === 'run' ? 'run' : pr === 'strength' ? 'lift' : 'both'

  // ---------- What the block is for
  const liftGoal = beg ? 'Learn your main lifts and add weight week after week.'
    : heavy ? 'Get stronger on your main lifts.' : 'Build muscle on your main lifts.'
  const liftHow = beg ? `New lifters get stronger fastest from clean reps and small, steady jumps. The weight goes up once every set reaches ${cur.hi} reps with 2 left in the tank.`
    : heavy ? `Heavier loads, ${cur.lo} to ${cur.hi} reps, 3 min rest. Your body learns to put the muscle you built to work, so you move more weight.`
    : `${cur.sets} sets of ${cur.lo} to ${cur.hi} reps add up to more total work. More muscle now gives you more strength to show in the next strength block.`
  const runHow = walk != null ? `Your runs are run-walk until you run 30 min non-stop. Each stage adds running time.`
    : 'Most of your running stays easy, in zone 2. It builds your engine with little fatigue, so you recover for the next session.'
  let goal: string, how: string
  if (race && wtr === 0) { goal = `Race week: your ${race}.`; how = 'Short runs keep you sharp, legs rest in the 3 days before. The work is done: now you collect it.' }
  else if (race && wtr === 1) { goal = `Arrive fresh for your ${race}.`; how = 'Easy and long runs 30% shorter, loads stay the same. Your fitness stays, your fatigue goes.' }
  else if (raceBlock) { goal = `Get ready for your ${race} in ${wtr} weeks.`; how = `Your runs build toward race day, the long run first. ${runHow}` }
  else if (lead === 'lift' && !hybrid) { goal = liftGoal; how = liftHow }
  else if (lead === 'lift') { goal = `${liftGoal.replace(/\.$/, '')}, while your running holds.`; how = liftHow }
  else if (lead === 'run') { goal = hasLifts ? 'Run further and fitter while your strength holds.' : 'Run further and fitter.'; how = runHow }
  else { goal = 'Get stronger and fitter in the same weeks.'; how = `${liftHow} ${walk != null ? runHow : 'Your runs get longer at a pace your legs recover from.'}` }

  // ---------- What should go up by the end of the block
  const builds = all.filter((a) => !deloadKind(planFor(p0, a.x), a.x) && !racePhase(p0, a.x))
  const grow: string[] = []
  const lifts = list(cur.mains.slice(0, 3))
  if (hasLifts && !maint && lead !== 'run') grow.push(heavy ? `${lifts}: more weight for ${cur.lo} to ${cur.hi} reps.` : `${lifts}: more reps at the same weight, then more weight.`)
  if (hasRuns && lead !== 'lift' && !(race && wtr != null && wtr <= 1)) {
    if (walk != null) grow.push(`Running non-stop: stage ${walk + 1} of ${WALK_STAGES.length}, toward 30 min without walking.`)
    else {
      const longs = builds.map((a) => a.n.long).filter((m) => m > 0)
      if (longs.length > 1 && longs[longs.length - 1] > longs[0]) grow.push(`Long run: ${fmtDur(longs[0])} to ${fmtDur(longs[longs.length - 1])}.`)
      grow.push('Easy pace: faster at the same easy effort.')
    }
  }
  if (!grow.length && hasLifts) grow.push(`${lifts}: hold your loads.`)

  // ---------- What holds, and why
  const hold = hasRuns && lead === 'lift' && hybrid ? 'Running in maintenance: easy runs stay at 35 min or less, so your legs recover for heavy lifts.'
    : hasLifts && maintPhase(p, w) ? `Lifting in maintenance until race day: 1 full body a week keeps your strength for 4 weeks at most. Twice a week per muscle group again after the race.`
    : hybrid && hasLifts && !hasRuns && p.days.length === 2 && !p.custom?.sessions?.length ? '2 training days: 2 full bodies train every muscle group twice a week. A 3rd day adds your runs.'
    : hasLifts && maint ? `Lifting in maintenance: ${cur.sets} sets on main lifts, accessories out. About a third less work keeps the strength you have.`
    : null

  // ---------- Week by week
  let b = 0
  const weeks: StoryWeek[] = all.map(({ x, n }) => {
    const px = planFor(p0, x)
    const dk = deloadKind(px, x)
    const ph = racePhase(p0, x)
    const ramp = rampNow(p0, x, logs)
    const lift = n.sets ? `${n.sets} × ${n.lo === n.hi ? n.lo : `${n.lo}–${n.hi}`}` : null
    const run = n.runs ? (n.long ? `Long run ${fmtDur(n.long)}` : `${fmtDur(n.runMin)} running`) : null
    const base = { w: x, n: x - pos.start + 1, lift, run, now: x === w }
    if (ph === 'race') return { ...base, tag: 'Race week', line: 'Race day. Legs rest in the 3 days before.', easy: true }
    if (ph === 'taper') return { ...base, tag: 'Taper', line: 'Easy and long runs 30% shorter, loads stay. You arrive fresh.', easy: true }
    if (ph === 'after') return { ...base, tag: 'Week after', line: 'Back to training after your race, runs a little shorter.', easy: true }
    if (dk) return {
      ...base, tag: 'Deload', easy: true,
      // Founder, Dec 18, 2026: a planned deload keeps the same weights; an early one runs at 80%
      line: `${dk === 'early' ? 'Brought forward: your recovery asked for it. Half the sets at 80% loads' : 'Half the sets, same weights'}${n.runs ? ', shorter runs' : ''}. Your body absorbs the work: this is where the gains show.`,
    }
    // Dec 19, 2026: the last week of a block turns into a deload only when her recovery asks for it (plan.ts deloadNeedDue)
    if (isDeload(px, x)) return { ...base, tag: 'Build', line: 'One more build week, or a deload if your recovery asks for it.', easy: false }
    const i = b++
    if (ramp) return { ...base, tag: 'Ramp', line: `Ramping in, step ${ramp.k + 1} of ${ramp.weeks}: the load builds up gently after your goal change.`, easy: false }
    const liftLines = heavy
      ? [`Find your working weight for ${n.lo} to ${n.hi} reps.`, `Add weight once every set reaches ${n.hi} reps with 2 left in the tank.`, 'Your heaviest sets of the block.']
      : [`Start in the ${n.lo} to ${n.hi} rep range with clean form.`, 'Add reps first, then weight.', 'Your most total work of the block.']
    const runLines = walk != null ? ['Run-walk: settle into the stage.', 'Run-walk: a bit more running each time.', 'Run-walk: the longest running stretches yet.']
      : ['Easy runs set the base.', 'Runs get longer.', 'Your longest runs of the block.']
    const line = lead === 'run' ? runLines[Math.min(i, 2)] : maint ? 'Hold your loads, keep every rep clean.' : liftLines[Math.min(i, 2)]
    return { ...base, tag: 'Build', line, easy: false }
  })

  // ---------- What comes next
  const nb = pos.start + pos.len
  const nd = fmtShort(dateOf(p.startDate, nb, 0))
  const nph = racePhase(p0, nb)
  const nk = blockKind(planFor(p0, nb), nb)
  const next = nph === 'taper' || nph === 'race' ? `${cap(nph === 'taper' ? 'your taper' : 'race week')} starts ${nd}.`
    : race && wtr != null && wtr <= 1 ? null
    : hasLifts && !beg && nk !== blockKind(p, w) && lead !== 'run' ? `Next block, from ${nd}: ${nk === 'strength' ? 'heavier sets of fewer reps to turn this muscle into strength' : 'more reps to build muscle for your next strength block'}.`
    : `Next block, from ${nd}: it starts from where you end this one.`

  return { kicker: `Block ${pos.n + 1} · week ${pos.k + 1} of ${pos.len}`, title: prog.name, goal, how, grow, hold, weeks, next }
}
