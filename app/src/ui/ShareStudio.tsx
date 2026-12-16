import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { Icon, haptic } from './kit'
import { useBack } from '../back'
import { useScreen, track } from '../analytics'
import './share.css'

/** One stat on a frame: the number, its small unit, the label (2 short lines at most, split on "\n"). */
export type ShareStat = { v: string; u?: string; l: string }
/** One row of the "My numbers" frame: a tracked metric today, its change this block (good: it improved), and how far
 *  it went from the block's start to the goal (0 to 1). */
export type ScanRow = { label: string; v: string; u?: string; delta: string; good: boolean; progress: number }
/** One frame: what the image says. Built from the session summary and the tracked metrics; nothing about the body.
 *  scan (founder Dec 16, 2026, after an InBody story): up to 5 numbers on the photo, each with its change this block and
 *  a bar from the block's start to the goal, the date and time top right, how many went up bottom right. */
export type ShareFrame = { k: 'scan' | 'session' | 'best'; chip: string; eyebrow: string; title: string; accent?: string; context: string[]; stats: ShareStat[]; rows?: ScanRow[] }

type Bg = { k: 'photo'; src: string } | { k: 'color'; c: 'ink' | 'cyan' | 'blue' }
const W = 1080, H = 1920
const LIME = '#E0FBAC', CYAN = '#24C7D6', CYAN_INK = '#7FE3EC', BLUE = '#0099FF', GROUND = '#0C0D0E'
const DISPLAY = "'Archivo Variable', Archivo, system-ui, sans-serif"
const TEXT = "'Hanken Grotesk', system-ui, sans-serif"

const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src })

/** A font at the condensed width where the browser supports it, else at normal width (the size then shrinks to fit). */
function font(ctx: CanvasRenderingContext2D, weight: number, px: number, fam: string, condensed = false) {
  ctx.font = `${weight} ${px}px ${fam}`
  const c = ctx as CanvasRenderingContext2D & { fontStretch?: string }
  if ('fontStretch' in c) c.fontStretch = condensed ? 'condensed' : 'normal'
}
/** The biggest size, at most max, at which every line fits the width. */
function fit(ctx: CanvasRenderingContext2D, lines: string[], max: number, width: number, weight: number, fam: string, condensed: boolean): number {
  let px = max
  for (; px > 40; px -= 4) { font(ctx, weight, px, fam, condensed); if (lines.every((l) => ctx.measureText(l).width <= width)) break }
  return px
}

/** Draw the frame on a 1080 x 1920 canvas: the background, the shade, the mark, the title, the stats. */
async function draw(cv: HTMLCanvasElement, f: ShareFrame, bg: Bg) {
  const ctx = cv.getContext('2d')!
  await Promise.all([document.fonts.load(`800 100px ${DISPLAY}`), document.fonts.load(`700 30px ${TEXT}`), document.fonts.load(`400 30px ${TEXT}`)]).catch(() => {})
  ctx.fillStyle = GROUND; ctx.fillRect(0, 0, W, H)
  if (bg.k === 'photo') {
    try {
      const im = await loadImg(bg.src)
      const s = Math.max(W / im.naturalWidth, H / im.naturalHeight)
      const w = im.naturalWidth * s, h = im.naturalHeight * s
      ctx.drawImage(im, (W - w) / 2, (H - h) / 2.6, w, h)
    } catch { /* the ground stays */ }
  } else if (bg.c !== 'ink') {
    const g = ctx.createRadialGradient(W * .85, H * .1, 0, W * .85, H * .1, W * 1.1)
    g.addColorStop(0, bg.c === 'cyan' ? CYAN : BLUE); g.addColorStop(1, 'rgba(12,13,14,0)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  if (f.k === 'scan') { drawScan(ctx, f); return }
  // Shade: the top for the mark, the bottom for the numbers
  const sh = ctx.createLinearGradient(0, 0, 0, H)
  sh.addColorStop(0, 'rgba(12,13,14,.55)'); sh.addColorStop(.16, 'rgba(12,13,14,0)'); sh.addColorStop(.46, 'rgba(12,13,14,0)')
  sh.addColorStop(.78, 'rgba(12,13,14,.92)'); sh.addColorStop(1, GROUND)
  ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H)
  const L = 72
  // The mark: the 3 lanes and the name
  ;[LIME, CYAN, BLUE].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(L, 90 + i * 15, 54, 8, 4); ctx.fill() })
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic'; font(ctx, 800, 46, DISPLAY, true); ctx.fillText('HYBRIDMAN', L + 72, 128)
  ctx.textAlign = 'right'; font(ctx, 700, 30, TEXT); ctx.globalAlpha = .9
  f.context.forEach((t, i) => ctx.fillText(t, W - L, 112 + i * 40))
  ctx.globalAlpha = 1; ctx.textAlign = 'left'
  // From the bottom up: the credit, the stats, the title, the eyebrow
  font(ctx, 400, 26, TEXT); ctx.globalAlpha = .55; ctx.fillText('Programmed by Coach Diogo · hybridman.app', L, H - 44); ctx.globalAlpha = 1
  const n = Math.max(1, f.stats.length), gap = 28, cw = (W - 2 * L - gap * (n - 1)) / n
  const sy = H - 330
  f.stats.forEach((s, i) => {
    const x = L + i * (cw + gap)
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x, sy, cw, 3)
    const up = s.v.startsWith('+')
    const vpx = fit(ctx, [s.v + (s.u ? ' ' + s.u : '')], 92, cw, 800, DISPLAY, true)
    font(ctx, 800, vpx, DISPLAY, true); ctx.fillStyle = up ? LIME : '#fff'; ctx.fillText(s.v, x, sy + 22 + vpx * .9)
    if (s.u) { const vw = ctx.measureText(s.v).width; font(ctx, 700, Math.round(vpx * .37), TEXT); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(s.u, x + vw + 6, sy + 22 + vpx * .9) }
    font(ctx, 400, 30, TEXT); ctx.fillStyle = 'rgba(255,255,255,.75)'
    s.l.split('\n').slice(0, 2).forEach((t, j) => ctx.fillText(t, x, sy + 160 + j * 38))
  })
  // One line when it fits at 120 px or more, else 2 lines split near the middle
  const words = f.title.toUpperCase().split(' ')
  const one = fit(ctx, [words.join(' ')], 150, W - 2 * L, 800, DISPLAY, true)
  const half = Math.ceil(words.length / 2)
  const lines = one >= 120 || words.length < 2 ? [words.join(' ')] : [words.slice(0, half).join(' '), words.slice(half).join(' ')]
  const tpx = lines.length === 1 ? one : fit(ctx, lines, 150, W - 2 * L, 800, DISPLAY, true)
  font(ctx, 800, tpx, DISPLAY, true)
  const ty = sy - 50 - (lines.length - 1) * tpx * .92
  lines.forEach((t, i) => {
    const y = ty + i * tpx * .92
    if (f.accent && i === lines.length - 1 && t.endsWith(f.accent.toUpperCase())) {
      const head = t.slice(0, t.length - f.accent.length)
      ctx.fillStyle = '#fff'; ctx.fillText(head, L, y)
      ctx.fillStyle = LIME; ctx.fillText(f.accent.toUpperCase(), L + ctx.measureText(head).width, y)
    } else { ctx.fillStyle = '#fff'; ctx.fillText(t, L, y) }
  })
  font(ctx, 700, 30, TEXT); ctx.fillStyle = CYAN_INK
  const eb = f.eyebrow.toUpperCase(); let ex = L
  for (const ch of eb) { ctx.fillText(ch, ex, ty - tpx * .92 - 4); ex += ctx.measureText(ch).width + 4 }
}

/** "My numbers": the rows down the left on a side shade, the mark, the date and the time top right, the count of
 *  numbers up this block bottom right. */
function drawScan(ctx: CanvasRenderingContext2D, f: ShareFrame) {
  const rows = (f.rows ?? []).slice(0, 5)
  const side = ctx.createLinearGradient(0, 0, W, 0)
  side.addColorStop(0, 'rgba(12,13,14,.7)'); side.addColorStop(.6, 'rgba(12,13,14,.28)'); side.addColorStop(1, 'rgba(12,13,14,.05)')
  ctx.fillStyle = side; ctx.fillRect(0, 0, W, H)
  const v = ctx.createLinearGradient(0, 0, 0, H)
  v.addColorStop(0, 'rgba(12,13,14,.45)'); v.addColorStop(.22, 'rgba(12,13,14,0)'); v.addColorStop(.72, 'rgba(12,13,14,0)'); v.addColorStop(1, 'rgba(12,13,14,.7)')
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H)
  const L = 72, R = W - 72
  ctx.textBaseline = 'alphabetic'
  // Top right: the mark, then the context lines (date, time, block week)
  font(ctx, 800, 58, DISPLAY, true); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText('HYBRIDMAN', R, 150)
  const mw = ctx.measureText('HYBRIDMAN').width
  ;[LIME, CYAN, BLUE].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(R - mw, 84 + i * 13, 48, 7, 3.5); ctx.fill() })
  f.context.forEach((t, i) => { font(ctx, i === 1 ? 800 : 600, 44, DISPLAY, true); ctx.fillStyle = '#fff'; ctx.globalAlpha = i === 1 ? 1 : .85; ctx.fillText(t.toUpperCase(), R, 222 + i * 58) })
  ctx.globalAlpha = 1; ctx.textAlign = 'left'
  // The rows: the label, the number with its unit, the change chip and the bar from the block's start to the goal
  const colW = 640, chipW = 132, barX = L + chipW + 22, barW = colW - chipW - 22
  const rowH = Math.min(320, (H - 420) / Math.max(1, rows.length))
  const top = 150
  rows.forEach((r, i) => {
    const y = top + i * rowH
    const lpx = fit(ctx, [r.label], 40, colW, 400, TEXT, false)
    font(ctx, 400, lpx, TEXT); ctx.fillStyle = '#fff'; ctx.fillText(r.label, L, y + 40)
    const vpx = fit(ctx, [r.v + (r.u ? '  ' + r.u : '')], 120, colW, 700, DISPLAY, true)
    font(ctx, 700, vpx, DISPLAY, true); ctx.fillText(r.v, L, y + 46 + vpx * .92)
    if (r.u) { const vw = ctx.measureText(r.v).width; font(ctx, 400, 38, TEXT); ctx.globalAlpha = .8; ctx.fillText(r.u, L + vw + 12, y + 46 + vpx * .92); ctx.globalAlpha = 1 }
    const cy = y + 46 + vpx * .92 + 26
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.roundRect(L, cy, chipW, 52, 10); ctx.fill()
    const cpx = fit(ctx, [r.delta], 34, chipW - 16, 700, TEXT, false)
    font(ctx, 700, cpx, TEXT); ctx.fillStyle = r.good ? LIME : '#fff'; ctx.textAlign = 'center'; ctx.fillText(r.delta, L + chipW / 2, cy + 38); ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.roundRect(barX, cy + 9, barW, 34, 17); ctx.fill()
    const pw = Math.max(34, barW * Math.max(0, Math.min(1, r.progress)))
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0); g.addColorStop(0, CYAN); g.addColorStop(1, LIME)
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(barX, cy + 9, pw, 34, 17); ctx.fill()
    if (i === rows.length - 1) {
      font(ctx, 400, 26, TEXT); ctx.fillStyle = 'rgba(255,255,255,.75)'
      ctx.fillText('Block start', barX, cy + 82); ctx.textAlign = 'right'; ctx.fillText('Your goal', barX + barW, cy + 82); ctx.textAlign = 'left'
    }
  })
  // Bottom right: how many numbers went up this block
  const up = rows.filter((r) => r.good).length
  ctx.textAlign = 'right'
  font(ctx, 400, 50, TEXT); const ofT = `/${rows.length}`; const ow = ctx.measureText(ofT).width
  ctx.fillStyle = '#fff'; ctx.fillText(ofT, R, H - 230)
  font(ctx, 800, 190, DISPLAY, true); ctx.fillStyle = up ? LIME : '#fff'; ctx.fillText(String(up), R - ow - 8, H - 230)
  font(ctx, 400, 44, TEXT); ctx.fillStyle = '#fff'; ctx.fillText(up === 1 ? 'number up this block' : 'numbers up this block', R, H - 160)
  font(ctx, 400, 26, TEXT); ctx.globalAlpha = .55; ctx.fillText('Programmed by Coach Diogo · hybridman.app', R, H - 60); ctx.globalAlpha = 1
  ctx.textAlign = 'left'
}

/** Hand the PNG to the system: the share sheet on the phone (Save Image is in it), else the browser's share or a download. */
async function send(cv: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/png'))
  if (!blob) return
  if (Capacitor.isNativePlatform()) {
    const data = cv.toDataURL('image/png').split(',')[1]
    const f = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })
    await Share.share({ files: [f.uri] })
    return
  }
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

// Share (founder Dec 16, 2026): the end of a session, in a story. Pick the frame, then the background: the session's
// photo, a new photo, one from the gallery, or a color. The image is made on the phone; nothing is uploaded.
export function ShareStudio({ frames, photo, onClose }: { frames: ShareFrame[]; photo: string; onClose: () => void }) {
  useScreen('share')
  useBack(true, onClose)
  const [fi, setFi] = useState(0)
  const [bg, setBg] = useState<Bg>({ k: 'photo', src: photo })
  const [own, setOwn] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cv = useRef<HTMLCanvasElement>(null)
  const f = frames[Math.min(fi, frames.length - 1)]
  useEffect(() => { if (cv.current) void draw(cv.current, f, bg) }, [f, bg])
  useEffect(() => () => { if (own) URL.revokeObjectURL(own) }, [own])

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    const url = URL.createObjectURL(file)
    setOwn(url); setBg({ k: 'photo', src: url }); haptic.pick()
  }
  const go = async () => {
    if (!cv.current || busy) return
    haptic.hit(); setBusy(true)
    try { await draw(cv.current, f, bg); await send(cv.current, `hybridman-${f.k}.png`); track('session_shared', { frame: f.k }) } catch { /* closed or refused */ }
    setBusy(false)
  }
  const sw = (b: Bg) => bg.k === b.k && (b.k === 'photo' ? bg.k === 'photo' && bg.src === b.src : bg.k === 'color' && bg.c === b.c)

  return (
    <div className="player push sh-studio ph-no-capture">
      <div className="player-top">
        <button className="icon-btn" onClick={() => { haptic.tap(); onClose() }} aria-label="Back"><Icon n="back" s={20} /></button>
        <span className="display">Share</span>
      </div>
      <div className="sh-body">
        <canvas ref={cv} width={W} height={H} className="sh-canvas" aria-label="Image to share" />
        {frames.length > 1 && (
          <div className="chip-row sh-frames">
            {frames.map((x, i) => <button key={x.k} className={`chip ${i === fi ? 'on' : ''}`} aria-pressed={i === fi} onClick={() => { haptic.pick(); setFi(i) }}>{x.chip}</button>)}
          </div>
        )}
        <div className="sh-bgs" role="group" aria-label="Background">
          <button className={`sh-bg ${sw({ k: 'photo', src: photo }) ? 'on' : ''}`} style={{ backgroundImage: `url(${photo})` }} onClick={() => { haptic.pick(); setBg({ k: 'photo', src: photo }) }} aria-label="Session photo" />
          {own && <button className={`sh-bg ${sw({ k: 'photo', src: own }) ? 'on' : ''}`} style={{ backgroundImage: `url(${own})` }} onClick={() => { haptic.pick(); setBg({ k: 'photo', src: own }) }} aria-label="Your photo" />}
          <label className="sh-bg sh-in" aria-label="Take a photo"><Icon n="camera" s={22} /><input type="file" accept="image/*" capture="environment" onChange={pick} /></label>
          <label className="sh-bg sh-in" aria-label="Choose from the gallery"><Icon n="upload" s={22} /><input type="file" accept="image/*" onChange={pick} /></label>
          {(['ink', 'cyan', 'blue'] as const).map((c) => <button key={c} className={`sh-bg sh-c-${c} ${sw({ k: 'color', c }) ? 'on' : ''}`} onClick={() => { haptic.pick(); setBg({ k: 'color', c }) }} aria-label={`${c} background`} />)}
        </div>
      </div>
      <div className="player-foot"><button className={`btn lime ${busy ? 'off' : ''}`} onClick={() => void go()}><Icon n="share" s={18} /> Share</button></div>
    </div>
  )
}
