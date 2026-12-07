// Food journal (v1.8, samples 02, 02b, 02c, 02d, 03, 03b, 03c). Opened from the Dashboard's daily fuel card.
// One screen, no scroll: protein first (the daily number), then today's calories against the day's target ("880 of 2,700 kcal"),
// "Usual now" (one tap adds a usual food with its last portion), the last entries, and the lime "Add food".
// Add food: offline search over the USDA list (public/data/foods.json, fetched on the first search), Quick add, Recent and
// Favorites, a portion sheet with household portions and half steps. Barcode scan: built, hidden behind BARCODE_SCAN until
// a camera plugin release for Capacitor 9 is old enough to ship (docs/nutrition.md "Food journal").
// Safety: never shown when engine/food.ts foodGate is closed. No red, no streaks, no "left", "over" or "remaining".
// Data: AppState.nutrition through d({ t: 'fuel', patch }); stays on the phone, never in support metadata.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon, Sheet, Toast, haptic } from '../ui/kit'
import { useBack } from '../back'
import { devMode, useStore } from '../store'
import { addDays, fmtDay, iso, parseIso, todayLocal } from '../engine/dates'
import { fuelTarget } from '../engine/fuel'
import {
  OFF_CREDIT, about10, addFoodPatch, dayTotals, deleteFoodPatch, entriesOn, entryFrom, favoritePatch, favoriteFoods, fmtN, fmtTime,
  foodGate, foodKey, foodMode, isFavorite, journalPatch, journalPaused, loadFoods, loggedDays, offCachePatch, offFood, offPage,
  offPortions, offUrl, parseOff, pausePatch, portionChip, portionsOf, qtyLabel, recentFoods, scanOkPatch, searchFoods, stamp, usualNow,
  validBarcode, weekLine, withQty, type FoodEntry, type FoodItem, type FoodMode, type FoodTemplate, type OffProduct, type Portion, type UsualRow,
} from '../engine/food'
import type { NutritionTarget } from '../engine/nutrition'
import { LB_PER_KG, unitsOf } from '../engine/units'
import './food.css'
import { useScreen } from '../analytics'

/** The camera scan ships when a barcode plugin release for Capacitor 9 is at least 14 days old and tested on phones.
 *  On 2026-12-05 the only Capacitor 9 builds of @capacitor/barcode-scanner were published on 2026-11-30, so the Scan button
 *  stays hidden. The notice, the Open Food Facts lookup and its cache are built; dev mode shows Scan with a typed barcode. */
export const BARCODE_SCAN = false
const BASE = import.meta.env.BASE_URL

const r0 = (x: number) => Math.round(x)
/** "39 g protein · 284 kcal", by what the journal counts. */
function nums(t: Pick<FoodTemplate, 'proteinG' | 'kcal'>, mode: FoodMode): string {
  return mode === 'both' ? `${r0(t.proteinG)} g protein · ${fmtN(t.kcal)} kcal` : mode === 'protein' ? `${r0(t.proteinG)} g protein` : `${fmtN(t.kcal)} kcal`
}
/** A title with its one serif word: "CHICKEN BREAST, baked". No comma: the plain title. */
function Title({ text, cls = 'fd-h' }: { text: string; cls?: string }) {
  const i = text.indexOf(',')
  return i < 0 ? <h3 className={cls}>{text}</h3> : <h3 className={cls}>{text.slice(0, i + 1)} <em>{text.slice(i + 1).trim()}</em></h3>
}
/** The window height decides how many rows fit (no scroll at 360 x 740 and 390 x 844). */
function useRows(): { usual: number; recent: number } {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => { const f = () => setH(window.innerHeight); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  return h >= 830 ? { usual: 3, recent: 2 } : h >= 760 ? { usual: 3, recent: 1 } : { usual: 2, recent: 1 }
}

export default function Food({ onClose }: { onClose: () => void }) {
  useScreen('food')
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  const [date, setDate] = useState(todayIso)
  const [add, setAdd] = useState(false)
  const [sheet, setSheet] = useState<null | 'all' | 'pause' | FoodEntry>(null)
  const [toast, setToast] = useState<string | null>(null)
  const rows = useRows()
  useBack(!add, onClose)
  const fuel = useMemo(() => fuelTarget(s, todayIso), [s.profile, s.logs, s.nutrition, todayIso]) // eslint-disable-line
  const gate = foodGate(s, todayIso)
  // The gate can close while the screen is open (a new health answer): leave at once
  useEffect(() => { if (gate !== 'ok') onClose() }, [gate]) // eslint-disable-line
  if (gate !== 'ok' || !fuel) return null
  const t = fuel.target
  const mode = foodMode(t)!
  const n = s.nutrition
  const paused = journalPaused(n, todayIso)
  const isToday = date === todayIso
  const entries = entriesOn(n, date)
  const tot = dayTotals(entries)
  const now = isToday ? stamp(new Date()) : `${date}T23:59`
  const usual = isToday ? usualNow(n, now, rows.usual) : null
  const shown = [...entries].reverse().slice(0, isToday ? rows.recent : rows.recent + rows.usual + 1)
  const quick = (items: FoodTemplate[], what: string) => { haptic.win(); d({ t: 'fuel', patch: addFoodPatch(s, items, isToday ? stamp(new Date()) : `${date}T12:00`) }); setToast(`Added ${what}`) }
  const word = isToday ? 'today' : date === iso(addDays(parseIso(todayIso), -1)) ? 'yesterday' : 'logged'
  const minDate = iso(addDays(parseIso(todayIso), -30))
  const step = (k: number) => { haptic.pick(); setDate(iso(addDays(parseIso(date), k))) }

  return (
    <div className="player push fd ph-no-capture">
      <div className="fd-bar">
        <button className="icon-btn" onClick={() => { haptic.tap(); onClose() }} aria-label="Back"><Icon n="back" s={18} /></button>
        <div className="fd-daynav">
          <button onClick={() => step(-1)} disabled={date <= minDate} aria-label="Previous day"><Icon n="back" s={16} /></button>
          <span className="d">{fmtDay(date)}</span>
          <button onClick={() => step(1)} disabled={isToday} aria-label="Next day"><Icon n="chevron" s={16} /></button>
        </div>
        {paused ? <span className="fd-bar-end" /> : <button className="fd-link fd-bar-end" onClick={() => { haptic.tap(); setSheet('pause') }}>Pause</button>}
      </div>
      {paused ? <Paused t={t} mode={mode} /> : <>
        <div className="fd-body">
          <h1 className="fd-title">Food <em>{word}</em></h1>
          {mode !== 'kcal' && <ProteinTile t={t} g={tot.protein} isToday={isToday} hidden={mode === 'protein'} />}
          {mode !== 'protein' && <KcalTile t={t} kcal={tot.kcal} n={tot.kcalN} date={date} kidney={mode === 'kcal'} />}
          {usual && (
            <section className="tile fd-list">
              <div className="fd-head"><span className="tile-title">Usual now</span><span className="fd-sub">{usual.label}</span></div>
              {usual.repeat && (
                <Row icon="repeat" t={usual.repeat.label} s={`${usual.repeat.items.length} foods · ${nums({ proteinG: usual.repeat.items.reduce((a, x) => a + x.proteinG, 0), kcal: usual.repeat.items.reduce((a, x) => a + x.kcal, 0) }, mode)}`}
                  onAdd={() => quick(usual.repeat!.items, `${usual.repeat!.items.length} foods`)} />
              )}
              {usual.foods.slice(0, rows.usual - (usual.repeat ? 1 : 0)).map((f) => (
                <Row key={f.key} icon="food" t={f.t.name} s={`${qtyLabel(f.t)} · ${nums(f.t, mode)}`} onAdd={() => quick([f.t], f.t.name)} />
              ))}
              {!usual.repeat && !usual.foods.length && <p className="fd-empty">Foods you log show here at the time you usually eat them. Next time, one tap adds them.</p>}
            </section>
          )}
          <section className="tile fd-list">
            <div className="fd-head">
              <span className="tile-title">{isToday ? 'Today' : 'Entries'}</span>
              {entries.length > shown.length && <button className="fd-link" onClick={() => { haptic.tap(); setSheet('all') }}>All {entries.length} entries</button>}
            </div>
            {shown.map((e) => <EntryRow key={e.id} e={e} mode={mode} onOpen={() => { haptic.tap(); setSheet(e) }} />)}
            {!entries.length && <p className="fd-empty">{isToday ? 'Nothing logged yet today.' : 'Nothing logged this day.'}</p>}
          </section>
        </div>
        <div className="fd-foot">
          <button className="btn lime" onClick={() => { haptic.hit(); setAdd(true) }}><Icon n="plus" s={18} />Add food</button>
        </div>
      </>}

      {add && <AddFood date={date} onClose={() => setAdd(false)} onAdded={(w) => { setAdd(false); setToast(`Added ${w}`) }} />}
      <Sheet open={sheet === 'all'} onClose={() => setSheet(null)}>
        {sheet === 'all' && (
          <div className="stack gap-12">
            <h3 className="display d-m">{fmtDay(date)}</h3>
            <p className="fd-sub">{entries.length} entries · {nums({ proteinG: tot.protein, kcal: tot.kcal }, mode)}</p>
            <div className="fd-all">{[...entries].reverse().map((e) => <EntryRow key={e.id} e={e} mode={mode} onOpen={() => { haptic.tap(); setSheet(e) }} />)}</div>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet != null && typeof sheet === 'object'} onClose={() => setSheet(null)}>
        {sheet != null && typeof sheet === 'object' && <EntrySheet e={sheet} mode={mode} onDelete={() => { haptic.tap(); d({ t: 'fuel', patch: deleteFoodPatch(s, sheet.id) }); setSheet(null); setToast('Entry deleted') }} />}
      </Sheet>
      <Sheet open={sheet === 'pause'} onClose={() => setSheet(null)}>
        {sheet === 'pause' && (
          <div className="stack gap-16">
            <div className="stack gap-8">
              <h3 className="display d-m">Pause the journal</h3>
              <p className="fd-sub">Nothing is lost: entries, favorites and usual foods stay. Your target and your plan do not change.</p>
            </div>
            <div className="answer-list">
              {[1, 2, 4].map((w) => (
                <button key={w} className="answer-card" onClick={() => { haptic.pick(); d({ t: 'fuel', patch: pausePatch(s, w, todayIso) }); setSheet(null) }}>
                  <span className="t">{w} {w === 1 ? 'week' : 'weeks'}<span className="s">Until {fmtDay(addDays(parseIso(todayIso), w * 7))}</span></span>
                </button>
              ))}
            </div>
            <button className="btn ghost" onClick={() => { haptic.tap(); d({ t: 'fuel', patch: journalPatch(s, false, todayIso) }); setSheet(null); onClose() }}>Turn the journal off</button>
          </div>
        )}
      </Sheet>
      {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
    </div>
  )
}

function ProteinTile({ t, g, isToday, hidden }: { t: NutritionTarget; g: number; isToday: boolean; hidden: boolean }) {
  const target = t.proteinG ?? 0
  const pct = target ? Math.min(1, g / target) : 0
  const ref = t.raw?.refKg ?? 0
  // The rate follows her body weight unit: 2.2 g per kg is 1 g per lb (as the fuel card and the why sheet say it)
  const lb = unitsOf(useStore().s.profile).weight === 'lb'
  const rate = t.raw && ref ? Math.round((target / ref / (lb ? LB_PER_KG : 1)) * 10) / 10 : null
  const h = new Date().getHours()
  const meal = h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h < 21 ? 'Dinner' : null
  // A meal with 0.4 to 0.55 g per kg of reference weight (Schoenfeld and Aragon 2018): a tip, never a countdown
  const tip = isToday && meal && g < target && ref ? ` ${meal} is a good place for ${Math.round((0.4 * ref) / 5) * 5} to ${Math.round((0.55 * ref) / 5) * 5} g.` : ''
  return (
    <section className="tile fd-prot">
      <span className="fd-label">Protein, your daily number</span>
      <div className="fd-prot-n"><span className="qty"><span className="num">{r0(g)}</span></span><span className="fd-of">of {target} g</span></div>
      <div className="fd-track"><i style={{ width: `${pct * 100}%` }} /></div>
      <p className="fd-sub">{rate ? `${rate} g per ${lb ? 'lb' : 'kg'}.` : ''}{hidden ? ' Calorie number off: change it in Profile.' : tip}</p>
    </section>
  )
}

function KcalTile({ t, kcal, n, date, kidney }: { t: NutritionTarget; kcal: number; n: number; date: string; kidney: boolean }) {
  const { s } = useStore()
  const target = kidney ? t.maintenance || t.kcal : t.kcal
  // The day's own target: the one saved that day (past days), else today's (founder 2026-12-05: next to protein, "of")
  const saved = s.nutrition?.foodDays?.find((x) => x.date === date)
  const dayT = (kidney ? saved?.maint : saved?.kcal) ?? target
  const wk = weekLine(s.nutrition, date, target)
  // The weekly line names its own target only when it differs from the day's (an average of other days' targets)
  const wkT = wk?.target != null && (dayT == null || Math.abs(wk.target - dayT) >= 50) ? wk.target : null
  return (
    <section className="tile fd-kc">
      <div className="fd-kc-top">
        <span className="fd-sub">{date === iso(todayLocal()) ? 'Calories today' : 'Calories'}</span>
        <span className="fd-kc-n"><span className="fd-sub">about</span> <span className="qty"><span className="num">{n ? about10(kcal) : '0'}</span></span> <span className="fd-of">{dayT != null ? `of ${fmtN(Math.round(dayT / 10) * 10)} kcal` : 'kcal'}</span></span>
      </div>
      <p className="fd-sub fd-wk">
        {wk ? <>{wk.label}{wk.days < wk.span ? `, ${wk.days} days logged` : ''}: about <b>{about10(wk.avg)} kcal</b> a day.{wkT != null && <> Target those days: about <b>{fmtN(wkT)}</b>.</>}{kidney ? ' Your target is your maintenance.' : ''}</>
          : <>Your weekly average shows after 2 logged days.{kidney ? ' Your target is your maintenance.' : ''}</>}
        {kidney && <> With kidney disease, no cut. Your doctor or dietitian sets your protein.</>}
      </p>
    </section>
  )
}

function Row({ icon, t, s, onAdd, onOpen }: { icon: 'food' | 'repeat'; t: string; s: string; onAdd: () => void; onOpen?: () => void }) {
  return (
    <div className="fd-r">
      <span className="ico-circle fd-ico"><Icon n={icon} s={15} /></span>
      <button type="button" className="grow fd-r-main" onClick={onOpen} disabled={!onOpen} tabIndex={onOpen ? 0 : -1}>
        <span className="t">{t}</span><span className="s">{s}</span>
      </button>
      <button type="button" className="fd-add" onClick={onAdd} aria-label={`Add ${t}`}><Icon n="plus" s={16} /></button>
    </div>
  )
}

function EntryRow({ e, mode, onOpen }: { e: FoodEntry; mode: FoodMode; onOpen: () => void }) {
  return (
    <button type="button" className="fd-r fd-entry" onClick={onOpen}>
      <span className="fd-time">{fmtTime(e.at)}</span>
      <span className="grow fd-r-main"><span className="t">{e.name}</span><span className="s">{qtyLabel(e)}{e.source === 'off' ? ' · scanned' : e.source === 'quick' ? ' · quick add' : ''}</span></span>
      <span className="fd-end">
        {mode !== 'kcal' && <span className="v">{r0(e.proteinG)} g protein</span>}
        {mode !== 'protein' && <span className={mode === 'kcal' ? 'v' : 'u2'}>{fmtN(e.kcal)} kcal</span>}
      </span>
    </button>
  )
}

function EntrySheet({ e, mode, onDelete }: { e: FoodEntry; mode: FoodMode; onDelete: () => void }) {
  return (
    <div className="stack gap-16">
      <div className="stack gap-8">
        <Title text={e.name} />
        <p className="fd-sub">{fmtDay(e.at.slice(0, 10))}, {fmtTime(e.at)} · {qtyLabel(e)}{e.grams ? `, ${fmtN(e.grams * e.qty)} g` : ''}</p>
      </div>
      <div className="fd-big">
        {mode !== 'kcal' && <span className="qty"><span className="num">{r0(e.proteinG)}</span><span className="u">g protein</span></span>}
        {mode !== 'protein' && <span className="qty"><span className="num">{fmtN(e.kcal)}</span><span className="u">kcal</span></span>}
      </div>
      {mode === 'both' && e.carbsG != null && <p className="fd-sub">{r0(e.carbsG)} g carbs · {r0(e.fatG ?? 0)} g fat</p>}
      {e.source === 'off' && e.ref && <a className="fd-credit" href={offPage(e.ref)} target="_blank" rel="noopener noreferrer">{OFF_CREDIT}</a>}
      {e.source === 'fndds' && <p className="fd-credit">USDA FoodData Central, survey foods</p>}
      <button className="btn soft" onClick={onDelete}><Icon n="trash" s={16} />Delete this entry</button>
    </div>
  )
}

/** 02d: the journal paused. No lime: nothing to do here. Weekly averages, then the target, which stays on Today. */
function Paused({ t, mode }: { t: NutritionTarget; mode: FoodMode }) {
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  const until = s.nutrition?.journal?.pausedUntil ?? todayIso
  const mon = (k: number) => { const x = parseIso(todayIso); const m = addDays(x, -((x.getDay() + 6) % 7) - 7 * k); return iso(m) }
  const weeks = [2, 1, 0].map((k) => {
    const from = mon(k), to = iso(addDays(parseIso(from), 6))
    const days = loggedDays(s.nutrition, from, to < todayIso ? to : todayIso, mode === 'protein' ? 'protein' : 'kcal')
    const v = days.length ? days.reduce((a, x) => a + (mode === 'protein' ? x.protein : x.kcal), 0) / days.length : null
    return { from, days: days.length, v }
  })
  const max = Math.max(1, ...weeks.map((w) => w.v ?? 0))
  return (
    <div className="fd-body">
      <h1 className="fd-title">Food <em>paused</em></h1>
      <section className="tile">
        <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
          <span className="ico-circle sm"><Icon n="pause" s={18} /></span>
          <div className="stack gap-4 grow"><span className="tile-title">Paused until {fmtDay(until)}</span><span className="fd-sub">Nothing is lost. Your entries, favorites and usual foods are kept.</span></div>
        </div>
        <div className="fd-foot-row"><span className="fd-sub">Ready before then?</span><button className="fd-link" onClick={() => { haptic.tap(); d({ t: 'fuel', patch: pausePatch(s, null, todayIso) }) }}>Resume now</button></div>
      </section>
      <section className="tile">
        <div className="fd-head"><span className="tile-title">Daily average by week</span><span className="fd-sub">{mode === 'protein' ? 'g protein' : 'kcal'} a day</span></div>
        <div className="fd-weeks">
          {weeks.map((w) => (
            <div key={w.from} className="fd-wkcol">
              <div className="fd-wkbar">{w.v != null ? <i style={{ height: `${Math.max(8, (w.v / max) * 100)}%` }} /> : <i className="off" />}</div>
              {w.v != null ? <><b>{fmtN(mode === 'protein' ? w.v : Math.round(w.v / 10) * 10)}</b><span>{fmtDay(w.from).replace(/^\w+, /, '')}, {w.days} {w.days === 1 ? 'day' : 'days'}</span></>
                : <><b>{w.from <= todayIso && until > w.from ? 'Paused' : 'No logs'}</b><span>{fmtDay(w.from).replace(/^\w+, /, '')}</span></>}
            </div>
          ))}
        </div>
      </section>
      <section className="tile">
        <span className="tile-title">Your daily target stays on Today</span>
        <p className="fd-sub">{t.kcal != null && mode !== 'protein' ? <>About <b>{fmtN(t.kcal)} kcal</b>{t.proteinG != null ? <> and <b>{t.proteinG} g protein</b></> : null}.</> : t.proteinG != null ? <>About <b>{t.proteinG} g protein</b>.</> : null} Your training plan does not change.</p>
      </section>
      <p className="fd-sub fd-center">No food reminders while paused, or ever.</p>
    </div>
  )
}

// ---------- Add food ----------
type Chosen = { food: { code?: number | string; name: string; kcal: number; protein: number; carbs: number; fat: number }; source: FoodTemplate['source']; portions: Portion[]; start?: FoodTemplate; product?: OffProduct }

function AddFood({ date, onClose, onAdded }: { date: string; onClose: () => void; onAdded: (what: string) => void }) {
  const { s, d } = useStore()
  const todayIso = iso(todayLocal())
  const isToday = date === todayIso
  const [time, setTime] = useState(() => (isToday ? stamp(new Date()).slice(11) : '12:00'))
  const at = `${date}T${time}`
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<'usual' | 'recent' | 'fav'>('usual')
  const [foods, setFoods] = useState<FoodItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [pick, setPick] = useState<Chosen | null>(null)
  const [sheet, setSheet] = useState<null | 'quick' | 'notice' | 'code'>(null)
  const [quickName, setQuickName] = useState('')
  useBack(true, onClose)
  const fuel = fuelTarget(s, todayIso)
  const mode = fuel ? foodMode(fuel.target) ?? 'both' : 'both'
  const n = s.nutrition
  const scan = BARCODE_SCAN || devMode()

  const load = () => { if (!foods) loadFoods(BASE).then(setFoods).catch(() => setFailed(true)) }
  useEffect(load, []) // eslint-disable-line react-hooks/exhaustive-deps
  const results = useMemo(() => (foods && q.trim() ? searchFoods(foods, q, 40) : []), [foods, q])
  const list: UsualRow[] = tab === 'usual' ? usualNow(n, isToday ? stamp(new Date()) : at, 12).foods : tab === 'recent' ? recentFoods(n) : favoriteFoods(n)
  const add = (t: FoodTemplate) => { haptic.win(); d({ t: 'fuel', patch: addFoodPatch(s, [t], at) }); onAdded(t.name) }
  /** A remembered food opens its portion sheet with the USDA portions (or the scanned product's), starting at the last one. */
  const openRow = (r: UsualRow) => {
    haptic.tap()
    const t = r.t
    if (t.source === 'fndds' && foods) {
      const f = foods.find((x) => String(x.code) === t.ref)
      if (f) { setPick({ food: f, source: 'fndds', portions: portionsOf(f), start: t }); return }
    }
    if (t.source === 'off' && t.ref && n?.offCache?.[t.ref]) { const p = n.offCache[t.ref]; setPick({ food: offFood(p), source: 'off', portions: offPortions(p), start: t, product: p }); return }
    // A quick add (or a food whose list entry is gone): its own portion, numbers scaled back to 100 g
    const one = withQty(t, 1), g = t.grams ?? 100, k = 100 / g
    setPick({ food: { ...(t.ref ? { code: t.ref } : {}), name: t.name, kcal: one.kcal * k, protein: one.proteinG * k, carbs: (one.carbsG ?? 0) * k, fat: (one.fatG ?? 0) * k }, source: t.source, portions: [{ label: t.portion, grams: g }], start: t })
  }
  const openFood = (f: FoodItem) => {
    haptic.tap()
    const mem = n?.foodMem?.[foodKey({ source: 'fndds', ref: String(f.code), name: f.name })]
    setPick({ food: f, source: 'fndds', portions: portionsOf(f), start: mem?.t })
  }
  const startScan = () => { haptic.tap(); setSheet(n?.scanOk ? 'code' : 'notice') }
  const onProduct = (p: OffProduct) => { d({ t: 'fuel', patch: offCachePatch(s, p) }); setSheet(null); setPick({ food: offFood(p), source: 'off', portions: offPortions(p), product: p }) }

  return (
    <div className="player up fd fd-add-screen">
      <div className="fd-bar">
        <button className="icon-btn" onClick={() => { haptic.tap(); onClose() }} aria-label="Close"><Icon n="close" s={18} /></button>
        <span className="fd-bar-t">Add food</span>
        <label className="fd-timechip" aria-label="Time of this entry"><Icon n="clock" s={14} />{fmtTime(at)}<input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} /></label>
      </div>
      <div className="fd-body fd-addbody">
        <label className="fd-search">
          <Icon n="search" s={20} />
          <input type="search" inputMode="search" enterKeyHint="search" placeholder={foods ? `Search ${fmtN(foods.length)} foods` : 'Search foods'} value={q} onFocus={load} onChange={(e) => setQ(e.target.value)} aria-label="Search foods" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear the search"><Icon n="close" s={14} /></button>}
        </label>
        <div className={`fd-acts ${scan ? '' : 'one'}`}>
          {scan && <button className="btn soft" onClick={startScan}><Icon n="barcode" s={18} />Scan</button>}
          <button className="btn soft" onClick={() => { haptic.tap(); setQuickName(''); setSheet('quick') }}><Icon n="bolt" s={18} />Quick add</button>
        </div>
        {q.trim() ? (
          <div className="fd-results">
            {failed && <p className="fd-empty">The food list did not load. Quick add works without it.</p>}
            {foods && !results.length && <p className="fd-empty">No food found for "{q.trim()}". Try one word, or use Quick add.</p>}
            {results.map((f) => {
              const p = portionsOf(f)[0]
              const t = entryFrom(f, 'fndds', p, 1)
              return <Row key={f.code} icon="food" t={f.name} s={`${p.label} · ${nums(t, mode)}`} onOpen={() => openFood(f)} onAdd={() => openFood(f)} />
            })}
          </div>
        ) : <>
          <div className="seg">
            {([['usual', 'Usual now'], ['recent', 'Recent'], ['fav', 'Favorites']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { haptic.pick(); setTab(k) }}>{l}</button>)}
          </div>
          <div className="fd-results">
            {list.map((r) => <Row key={r.key} icon="food" t={r.t.name} s={`${qtyLabel(r.t)} · ${nums(r.t, mode)}`} onOpen={() => openRow(r)} onAdd={() => add(r.t)} />)}
            {!list.length && <p className="fd-empty">{tab === 'fav' ? 'Tap the star on a food to keep it here.' : 'Foods you log show here. Search above to start.'}</p>}
          </div>
        </>}
      </div>

      <Sheet open={!!pick} onClose={() => setPick(null)}>
        {pick && <PortionSheet pick={pick} mode={mode} at={at} onAdd={(t) => { setPick(null); add(t) }} />}
      </Sheet>
      <Sheet open={sheet === 'quick'} onClose={() => setSheet(null)}>
        {sheet === 'quick' && <QuickAdd mode={mode} name={quickName} scan={scan} onAdd={(t) => { setSheet(null); add(t) }} />}
      </Sheet>
      <Sheet open={sheet === 'notice'} onClose={() => setSheet(null)}>
        {sheet === 'notice' && <ScanNotice onScan={() => { haptic.hit(); d({ t: 'fuel', patch: scanOkPatch(todayIso) }); setSheet('code') }} onSearch={() => setSheet(null)} />}
      </Sheet>
      <Sheet open={sheet === 'code'} onClose={() => setSheet(null)}>
        {sheet === 'code' && <BarcodeEntry cache={n?.offCache ?? {}} onProduct={onProduct} onMissing={(name) => { setQuickName(name ?? ''); setSheet('quick') }} />}
      </Sheet>
    </div>
  )
}

/** 03: the portion sheet. Household portions, half steps, protein and kcal for that portion, the star, lime "Add". */
function PortionSheet({ pick, mode, at, onAdd }: { pick: Chosen; mode: FoodMode; at: string; onAdd: (t: FoodTemplate) => void }) {
  const { s, d } = useStore()
  const startIdx = Math.max(0, pick.start ? pick.portions.findIndex((x) => x.label === pick.start!.portion) : 0)
  const [pi, setPi] = useState(startIdx)
  const [qty, setQty] = useState(pick.start?.qty ?? 1)
  const portion = pick.portions[pi] ?? pick.portions[0]
  const t = entryFrom(pick.food, pick.source, portion, qty)
  const key = foodKey(t)
  const fav = isFavorite(s.nutrition, key)
  const src = pick.source === 'fndds' ? 'USDA survey foods' : pick.source === 'off' ? `${pick.product?.brand ? `${pick.product.brand} · ` : ''}scanned` : 'Quick add'
  return (
    <div className="stack gap-16 fd-portion">
      <div className="row between gap-12" style={{ alignItems: 'flex-start' }}>
        <div className="stack gap-4" style={{ minWidth: 0 }}>
          <Title text={pick.food.name} />
          <span className="fd-sub">{src} · per portion</span>
        </div>
        <button className={`fd-star ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? 'Remove from favorites' : 'Add to favorites'} onClick={() => { haptic.pick(); d({ t: 'fuel', patch: favoritePatch(s, t, !fav, at) }) }}><Icon n="star" s={20} weight={fav ? 'fill' : 'bold'} /></button>
      </div>
      {pick.portions.length > 1 && (
        <div className="stack gap-8">
          <span className="fd-label">Portion</span>
          <div className="hscroll fd-chips">{pick.portions.map((x, i) => <button key={x.label} className={`chip ${i === pi ? 'on' : ''}`} aria-pressed={i === pi} onClick={() => { haptic.pick(); setPi(i) }}>{portionChip(x)}</button>)}</div>
        </div>
      )}
      <div className="fd-qtyrow">
        <div className="fd-stepper">
          <button onClick={() => { haptic.pick(); setQty((x) => Math.max(0.5, x - 0.5)) }} aria-label="Half a portion less"><Icon n="minus" s={18} /></button>
          <span className="v" aria-live="polite">{qty}</span>
          <button onClick={() => { haptic.pick(); setQty((x) => Math.min(20, x + 0.5)) }} aria-label="Half a portion more"><Icon n="plus" s={18} /></button>
        </div>
        <div className="fd-big">
          {mode !== 'kcal' && <span className="qty"><span className="num">{r0(t.proteinG)}</span><span className="u">g protein</span></span>}
          {mode !== 'protein' && <span className="qty"><span className="num">{fmtN(t.kcal)}</span><span className="u">kcal</span></span>}
        </div>
      </div>
      <p className="fd-sub">Steps of half a portion. Last portion remembered.</p>
      {pick.source === 'off' && pick.product && <a className="fd-credit" href={offPage(pick.product.code)} target="_blank" rel="noopener noreferrer">{OFF_CREDIT}</a>}
      <button className="btn lime" onClick={() => onAdd(t)}>Add</button>
    </div>
  )
}

/** 03b: Quick add. Protein and kcal (protein only with the calorie number off, kcal only with kidney disease), a name. */
function QuickAdd({ mode, name: name0, scan, onAdd }: { mode: FoodMode; name: string; scan: boolean; onAdd: (t: FoodTemplate) => void }) {
  const [p, setP] = useState('')
  const [k, setK] = useState('')
  const [name, setName] = useState(name0)
  const pv = parseFloat(p.replace(',', '.')), kv = parseFloat(k.replace(',', '.'))
  const okP = Number.isFinite(pv) && pv >= 0 && pv <= 300, okK = Number.isFinite(kv) && kv >= 0 && kv <= 5000
  // Calories are needed whenever they count (review L5). A protein-only entry from protein mode stores kcal 0, and its day
  // then never counts as a logged calorie day (food.ts countsKcal, loggedDays)
  const ready = mode === 'protein' ? okP && pv > 0 : okK
  const go = () => {
    const nm = name.trim() || 'Quick add'
    onAdd({ source: 'quick', ref: nm.toLowerCase(), name: nm, portion: '1 serving', qty: 1, kcal: okK ? Math.round(kv) : 0, proteinG: okP ? Math.round(pv * 10) / 10 : 0 })
  }
  return (
    <div className="stack gap-16 fd-quick">
      <div className="stack gap-4">
        <h3 className="fd-h">Quick <em>add</em></h3>
        <span className="fd-sub">{scan ? "For a food you can't find, or when the scan fails." : "For a food you can't find."}</span>
      </div>
      <div className={`fd-fields ${mode === 'both' ? '' : 'one'}`}>
        {mode !== 'kcal' && <label className="fd-field"><span className="fd-label">Protein</span><span className="fd-in"><input inputMode="decimal" value={p} onChange={(e) => setP(e.target.value)} placeholder="0" aria-label="Protein in grams" /><span className="u">g</span></span></label>}
        {mode !== 'protein' && <label className="fd-field"><span className="fd-label">Calories</span><span className="fd-in"><input inputMode="numeric" value={k} onChange={(e) => setK(e.target.value)} placeholder="0" aria-label="Calories" /><span className="u">kcal</span></span></label>}
      </div>
      <label className="fd-field"><span className="fd-label">Name, optional</span><span className="fd-in txt"><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Protein bar" aria-label="Name" /></span></label>
      <span className="fd-sub">Saved to Recent, so next time it is one tap.</span>
      <button className="btn lime" disabled={!ready} onClick={() => { haptic.hit(); go() }}>Add</button>
    </div>
  )
}

/** 03c: shown once, before the first scan. It says what leaves the phone. */
function ScanNotice({ onScan, onSearch }: { onScan: () => void; onSearch: () => void }) {
  return (
    <div className="stack gap-12 fd-notice">
      <span className="ico-circle"><Icon n="barcode" s={24} /></span>
      <h3 className="fd-h">Before your <em>first scan</em></h3>
      <p className="fd-body-t">Scanning sends the barcode to <b>Open Food Facts</b> to find the product. Like any web request, it also shows your IP address. Nothing else leaves your phone.</p>
      <p className="fd-body-t">Each product is saved on your phone, so scanning it again sends nothing.</p>
      <p className="fd-fine">{OFF_CREDIT}, linked under each scanned product.</p>
      <button className="btn lime" onClick={onScan}><Icon n="barcode" s={18} />Scan</button>
      <button className="btn ghost" onClick={() => { haptic.tap(); onSearch() }}>Search instead</button>
    </div>
  )
}

/** Dev builds without the camera plugin: the barcode is typed. Cached products answer without a network call. */
function BarcodeEntry({ cache, onProduct, onMissing }: { cache: Record<string, OffProduct>; onProduct: (p: OffProduct) => void; onMissing: (name?: string) => void }) {
  const [code, setCode] = useState('')
  const [state, setState] = useState<null | 'busy' | 'none' | 'error'>(null)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])
  const look = async () => {
    const c = code.replace(/\D/g, '')
    if (cache[c]) { onProduct(cache[c]); return }
    setState('busy')
    try {
      const r = await fetch(offUrl(c))
      const res = parseOff(c, await r.json())
      if (!alive.current) return
      if (res.ok) onProduct(res.p)
      else if (res.why === 'missing') onMissing(res.name)
      else setState('none')
    } catch { if (alive.current) setState('error') }
  }
  const msg: Record<string, ReactNode> = { busy: 'Looking it up...', none: 'Not in Open Food Facts. Use Quick add.', error: 'No connection. Search or Quick add work offline.' }
  return (
    <div className="stack gap-12">
      <h3 className="display d-m">Barcode</h3>
      <span className="fd-sub">Dev build: type the digits under the barcode.</span>
      <span className="fd-in txt"><input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="3017620422003" aria-label="Barcode" /></span>
      {state && <span className="fd-sub">{msg[state]}</span>}
      <button className="btn lime" disabled={!validBarcode(code.replace(/\D/g, '')) || state === 'busy'} onClick={() => { haptic.hit(); look() }}>Find the product</button>
    </div>
  )
}
