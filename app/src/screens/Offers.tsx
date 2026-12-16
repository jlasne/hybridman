import { useEffect, useState } from 'react'
import { Icon, haptic, Toast } from '../ui/kit'
import { cachedPartners, fetchPartners, partnerTag, type Partner } from '../data/partners'
import { track } from '../analytics'
import './fuelz.css'
import './offers.css'

/** Copy a code: the Clipboard API on iOS and Android webviews; false where it is blocked. */
async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

// Exclusive offers (founder Dec 16, 2026): Diogo's partner brands. One card per brand: the discount, the code (tap to
// copy), the claim button. The claim copies the code too, then opens the partner's link in the browser.
export function Offers() {
  const [list, setList] = useState<Partner[]>(cachedPartners)
  const [toast, setToast] = useState<string | null>(null)
  useEffect(() => { let on = true; void fetchPartners().then((p) => { if (on && p) setList(p) }); return () => { on = false } }, [])

  const copyCode = async (p: Partner) => { haptic.pick(); if (await copy(p.code)) setToast(`Code ${p.code} copied`) }
  const claim = (p: Partner) => {
    haptic.hit()
    track('offer_claimed', { partner: partnerTag(p.id) })
    void copy(p.code) // started inside the tap, before the browser takes over
    window.open(p.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="screen fz of">
      <div className="top"><h1 className="ttl">Exclusive <em>offers</em></h1></div>
      {list.map((p) => (
        <section key={p.id} className="card of-card">
          <div className="of-hd">
            <span className="of-name">{p.name}</span>
            <span className="of-off">{p.discount}</span>
          </div>
          {p.line && <p className="of-line">{p.line}</p>}
          <button className="of-code" onClick={() => void copyCode(p)} aria-label={`Copy code ${p.code}`}>
            <span className="lbl">Code</span><b>{p.code}</b><Icon n="copy" s={18} />
          </button>
          <button className="btn1 of-cta" onClick={() => claim(p)}>{p.cta}<Icon n="external" s={16} /></button>
        </section>
      ))}
      <p className="of-note">Diogo's partner brands. Hybridman may earn a commission when you buy with these codes.</p>
      {toast && <Toast icon="check" msg={toast} onDone={() => setToast(null)} />}
    </div>
  )
}
