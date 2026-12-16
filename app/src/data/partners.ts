// Exclusive offers: Diogo's partner brands (founder Dec 16, 2026). The list ships in the app and can be replaced without
// an app update: PARTNERS_URL serves the same shape as JSON (the website, docs/partners.md). The app keeps the last good
// copy on the phone and falls back to the bundled list. No member data goes out: the request carries nothing about her,
// and a claim opens the partner's own link in the browser.

export type Partner = {
  /** Stable id: lowercase words and underscores. Known ids are counted by name in analytics, new ones as "other". */
  id: string
  name: string
  /** "30% OFF", shown big. */
  discount: string
  code: string
  cta: string
  url: string
  /** Optional one line on what the brand sells (from each brand's own site). */
  line?: string
}

export const PARTNERS_URL = 'https://www.hybridman.app/partners.json' // the apex redirects to www
const CACHE = 'hybridman.partners.v1'

export const BUNDLED: Partner[] = [
  { id: 'liquid_energy', name: 'Liquid Energy', discount: '30% OFF', code: 'PHYSIQUE', cta: 'Claim my 30% off', url: 'https://getliquidtheory.com/diogo',
    line: 'Liposomal NAD+ and NMN pouches by Liquid Theory.' },
  { id: 'equip', name: 'Equip', discount: '17% OFF', code: 'PHYSIQUE', cta: 'Claim my 17% off', url: 'https://www.equipfoods.com/PHYSIQUE',
    line: 'Protein powder and bars made from grass-fed beef.' },
  { id: 'wolaco', name: 'Wolaco', discount: '20% OFF', code: 'PHYSIQUEBYDIOGO20', cta: 'Claim my 20% off',
    url: 'https://www.wolaco.com/?ref=physiquebydiogo&utm_source=saral&utm_medium=instagram&utm_campaign=physiquebydiogo',
    line: 'New York training apparel: compression shorts and tights with phone pockets.' },
]

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max
/** A partner list from outside, or null when anything is off: one bad entry rejects the whole list. */
export function parsePartners(raw: unknown): Partner[] | null {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as { partners?: unknown }).partners) ? (raw as { partners: unknown[] }).partners : null
  if (!list || list.length > 30) return null
  const out: Partner[] = []
  for (const x of list) {
    if (!x || typeof x !== 'object') return null
    const o = x as Record<string, unknown>
    if (!str(o.id, 40) || !/^[a-z_]+$/.test(o.id) || !str(o.name, 40) || !str(o.discount, 20) || !str(o.code, 40) || !str(o.cta, 40) || !str(o.url, 500)) return null
    if (!/^https:\/\//.test(o.url)) return null
    if (o.line !== undefined && !str(o.line, 120)) return null
    out.push({ id: o.id, name: o.name, discount: o.discount, code: o.code, cta: o.cta, url: o.url, ...(o.line ? { line: o.line as string } : {}) })
  }
  return out
}

/** The last good list kept on the phone, else the bundled one. */
export function cachedPartners(): Partner[] {
  try { const c = localStorage.getItem(CACHE); const p = c ? parsePartners(JSON.parse(c)) : null; if (p) return p } catch { /* no storage */ }
  return BUNDLED
}

/** Fetch the live list (4 s at most). Keeps it on the phone when valid. null on any failure: the screen keeps what it has. */
export async function fetchPartners(): Promise<Partner[] | null> {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000)
    const r = await fetch(PARTNERS_URL, { signal: ctl.signal, cache: 'no-cache', credentials: 'omit' }).finally(() => clearTimeout(t))
    if (!r.ok) return null
    const j: unknown = await r.json()
    const p = parsePartners(j)
    if (p) { try { localStorage.setItem(CACHE, JSON.stringify({ partners: p })) } catch { /* no storage */ } }
    return p
  } catch { return null }
}

/** Analytics: a known partner by its id, any other as "other" (the allowlist never takes a new word from outside). */
export const KNOWN_PARTNERS = ['liquid_energy', 'equip', 'wolaco', 'other'] as const
export const partnerTag = (id: string): string => ((KNOWN_PARTNERS as readonly string[]).includes(id) ? id : 'other')
