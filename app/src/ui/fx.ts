// Motion helpers: springs sampled at 60 fps (same math as Health Class fx.js), played with the
// Web Animations API on transform and opacity only. Under reduced motion every helper lands at once.
import { useEffect, useRef, useState } from 'react'

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export interface SpringOpts { stiffness?: number; damping?: number; mass?: number; velocity?: number }

/** A damped spring from `from` to `to`, sampled at 60 fps, ending exactly on `to`. */
export function springFrames(from: number, to: number, o: SpringOpts = {}): number[] {
  const k = o.stiffness ?? 300, c = o.damping ?? 18, m = o.mass ?? 1, dt = 1 / 60
  let v = o.velocity ?? 0, x = from
  const out = [from]
  for (let i = 0; i < 180; i++) {
    const a = (-k * (x - to) - c * v) / m
    v += a * dt; x += v * dt
    out.push(x)
    if (Math.abs(x - to) < 0.0015 * (Math.abs(to - from) || 1) && Math.abs(v) < 0.01) break
  }
  out[out.length - 1] = to
  return out
}

/** The same spring as a CSS easing: `linear(...)` plus its duration in ms, for transitions. */
export function springEasing(o: SpringOpts = {}): { easing: string; ms: number } {
  const f = springFrames(0, 1, o), n = f.length - 1
  const keep = f.filter((_, i) => i % 2 === 0 || i === n)
  return { easing: `linear(${keep.map((v) => +v.toFixed(3)).join(', ')})`, ms: Math.round((n * 1000) / 60) }
}

function play(el: Element | null, kf: Keyframe[], o: KeyframeAnimationOptions): Animation | null {
  if (!el || typeof (el as HTMLElement).animate !== 'function' || reducedMotion()) return null
  try { return (el as HTMLElement).animate(kf, o) } catch { return null }
}

/** Animate fn(value) -> transform along a spring. opts.fade fades in over the first 40%. */
export function spring(el: Element | null, fn: (x: number) => string, from: number, to: number, o: SpringOpts & { delay?: number; fade?: boolean } = {}) {
  const vals = springFrames(from, to, o), n = vals.length
  const kf: Keyframe[] = vals.map((x, i) => {
    const k = n > 1 ? i / (n - 1) : 1
    return { transform: fn(i === n - 1 ? to : x), offset: k, ...(o.fade ? { opacity: k < 0.4 ? k / 0.4 : 1 } : {}) }
  })
  return play(el, kf, { duration: Math.round((n * 1000) / 60), delay: o.delay ?? 0, easing: 'linear', fill: 'backwards' })
}

/** Grow from a smaller scale with one overshoot: a check, a badge, a calendar circle. */
export const pop = (el: Element | null, o: SpringOpts & { delay?: number; from?: number } = {}) =>
  spring(el, (s) => `scale(${s.toFixed(4)})`, o.from ?? 0.6, 1, { stiffness: o.stiffness ?? 420, damping: o.damping ?? 16, delay: o.delay, fade: true })

/** Rise 22 px and settle: rows, cards. */
export const rise = (el: Element | null, o: SpringOpts & { delay?: number; y?: number } = {}) =>
  spring(el, (p) => `translate3d(0, ${((o.y ?? 22) * (1 - p)).toFixed(2)}px, 0)`, 0, 1, { stiffness: o.stiffness ?? 260, damping: o.damping ?? 22, delay: o.delay, fade: true })

/** A small sideways shake for a blocked tap. */
export const nudge = (el: Element | null) =>
  play(el, [{ transform: 'none' }, { transform: 'translate3d(-6px,0,0)', offset: 0.2 }, { transform: 'translate3d(5px,0,0)', offset: 0.45 }, { transform: 'translate3d(-3px,0,0)', offset: 0.7 }, { transform: 'none' }], { duration: 360, easing: 'ease-out' })

/** Count from `from` to `to` in `ms` (ease-out cubic), after `delay`. Reduced motion: the end at once. */
export function useCountUp(to: number, o: { from?: number; ms?: number; delay?: number; run?: boolean } = {}): number {
  const { from = 0, ms = 900, delay = 0, run = true } = o
  const [v, setV] = useState(() => (reducedMotion() ? to : from))
  const raf = useRef(0)
  useEffect(() => {
    if (!run) return
    if (reducedMotion() || to === from) { setV(to); return }
    let t0 = 0
    const step = (now: number) => {
      if (!t0) t0 = now
      const k = Math.min(1, (now - t0) / ms)
      setV(from + (to - from) * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    const t = setTimeout(() => { raf.current = requestAnimationFrame(step) }, delay)
    return () => { clearTimeout(t); cancelAnimationFrame(raf.current) }
  }, [to, from, ms, delay, run])
  return v
}
