// Builds the reading page of the coaching rules from docs/coaching/*.md (the single source).
// Run: node scripts/coaching-page.mjs [out.html]   (default: .docs-out/regles-coach.html)
// The page is static HTML: one view per domain, the journeys, and a search across every rule.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'

const DIR = join(process.cwd(), 'docs/coaching')
const OUT = process.argv[2] ?? join(process.cwd(), '.docs-out/regles-coach.html')

// ---------- markdown, the subset these files use ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const inline = (s) => esc(s)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, u) => (/^https?:/.test(u) ? `<a href="${u}">${t}</a>` : t))
  .replace(/\b([A-Z]{3})-(\d{2})\b/g, '<a class="ref" href="#$1-$2">$1-$2</a>')
const plain = (s) => s.replace(/`|\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
const isSep = (line) => /^\|?\s*:?-{3,}/.test(line.trim())

function blocks(lines) {
  // paragraphs, lists (with one level of nesting) and tables, as plain objects
  const out = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    if (l.trim().startsWith('|')) {
      const head = cells(l); i++
      if (i < lines.length && isSep(lines[i])) i++
      const rows = []
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      out.push({ t: 'table', head, rows })
    } else if (/^\s*([-*]|\d+\.)\s/.test(l)) {
      const items = []
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s/.test(lines[i]) || (lines[i].trim() && /^\s{2,}/.test(lines[i])))) {
        const m = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/.exec(lines[i])
        if (m && m[1].length < 2) items.push({ text: m[2], sub: [] })
        else if (m && items.length) items[items.length - 1].sub.push(m[2])
        else if (items.length) items[items.length - 1].text += ' ' + lines[i].trim()
        i++
      }
      out.push({ t: 'list', items })
    } else {
      const p = []
      while (i < lines.length && lines[i].trim() && !lines[i].trim().startsWith('|') && !/^\s*([-*]|\d+\.)\s/.test(lines[i]) && !/^#/.test(lines[i])) p.push(lines[i++].trim())
      if (p.length) out.push({ t: 'p', text: p.join(' ') })
      else i++
    }
  }
  return out
}
const renderBlocks = (bs) => bs.map((b) => b.t === 'p' ? `<p>${inline(b.text)}</p>`
  : b.t === 'list' ? `<ul class="md">${b.items.map((it) => `<li>${inline(it.text)}${it.sub.length ? `<ul>${it.sub.map((s) => `<li>${inline(s)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`
  : table(b.head, b.rows)).join('')
const table = (head, rows) => `<div class="tbl"><table class="stack"><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, j) => `<td${j === 0 ? ' class="first"' : ''}>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`

function sections(lines, level) {
  const mark = '#'.repeat(level) + ' '
  const out = [], pre = []
  let cur = null
  for (const l of lines) {
    if (l.startsWith(mark)) { cur = { title: l.slice(mark.length).trim(), lines: [] }; out.push(cur) }
    else (cur ? cur.lines : pre).push(l)
  }
  return { pre, out }
}

// ---------- one domain file ----------
function parseRule(sec) {
  const [id, ...t] = sec.title.split(' · ')
  const fields = []
  for (const b of blocks(sec.lines)) {
    if (b.t === 'list') for (const it of b.items) {
      const m = /^\*\*([^*]+)\*\*\s*:\s*(.*)$/.exec(it.text)
      if (m) fields.push({ k: m[1].trim(), v: m[2], sub: it.sub })
      else fields.push({ k: '', v: it.text, sub: it.sub })
    } else if (b.t === 'p') fields.push({ k: '', v: b.text, sub: [] })
    else fields.push({ k: '', table: b, sub: [] })
  }
  return { id: id.trim(), title: t.join(' · ').trim(), fields }
}
function parseDomain(file) {
  const src = readFileSync(join(DIR, file), 'utf8').split('\n')
  const h1 = src.findIndex((l) => l.startsWith('# '))
  const [code, ...name] = src[h1].slice(2).split(' · ')
  const { pre, out } = sections(src.slice(h1 + 1), 2)
  const d = { file, code: code.trim(), name: name.join(' · ').trim(), intro: blocks(pre), rules: [], cases: null, gaps: [], extra: [] }
  for (const s of out) {
    if (/^Règles/.test(s.title)) d.rules = sections(s.lines, 3).out.map(parseRule)
    else if (/^Cas particuliers/.test(s.title)) d.cases = blocks(s.lines).find((b) => b.t === 'table') ?? null
    else if (/^Écarts/.test(s.title)) {
      const t = blocks(s.lines).find((b) => b.t === 'table')
      d.gaps = (t?.rows ?? []).map((r) => ({ n: r[0], text: r[1], state: r[2] ?? '' }))
    } else d.extra.push({ title: s.title, html: renderBlocks(blocks(s.lines)) })
  }
  return d
}

// ---------- the journeys file (09-parcours.md) ----------
function parseJourneys(file) {
  const src = readFileSync(join(DIR, file), 'utf8').split('\n')
  const { pre, out } = sections(src.slice(1), 2)
  return { intro: blocks(pre), people: out.map((s) => {
    const [name, tag] = s.title.split(' · ')
    const sub = sections(s.lines, 3)
    const bs = blocks(sub.pre)
    const facts = (bs.find((b) => b.t === 'list')?.items ?? []).map((it) => /^\*\*([^*]+)\*\*\s*:\s*(.*)$/.exec(it.text)).filter(Boolean).map((m) => ({ k: m[1], v: m[2] }))
    const weeks = (bs.find((b) => b.t === 'table')?.rows ?? []).map((r, i) => ({ n: r[0], phase: r[1], sessions: r[2], run: r[3], food: r[4], did: r[5], detail: blocks(sub.out[i]?.lines ?? []) }))
    return { k: name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), name, tag, facts, weeks }
  }) }
}

const files = readdirSync(DIR).filter((f) => /^\d\d-.*\.md$/.test(f)).sort()
const domains = files.filter((f) => !f.startsWith('09-')).map(parseDomain)
const journeys = files.includes('09-parcours.md') ? parseJourneys('09-parcours.md') : null
const gapKind = (s) => (/corrig|clos/i.test(s) ? 'ok' : /nettoy/i.test(s) ? 'clean' : 'open')
const gapLabel = (s) => (/corrig/i.test(s) ? 'Corrigé' : /nettoy/i.test(s) ? 'À nettoyer' : 'À décider')
const openGaps = (d) => d.gaps.filter((g) => gapKind(g.state) !== 'ok')
const total = domains.reduce((a, d) => a + d.rules.length, 0)

// ---------- the blind spots file (angles-morts.md): what the coach misses, fixed or to decide ----------
function parseBlind(file) {
  const src = readFileSync(join(DIR, file), 'utf8').split('\n')
  const { pre, out } = sections(src.slice(1), 2)
  const t = blocks(out[0]?.lines ?? []).find((b) => b.t === 'table')
  const items = (t?.rows ?? []).map((r) => ({ n: r[0], dom: r[1], title: r[2], miss: r[3], fix: r[4], prio: Number(r[5]) || 3, state: r[6] ?? '' }))
  return { intro: blocks(pre), items }
}
const blind = readdirSync(DIR).includes('angles-morts.md') ? parseBlind('angles-morts.md') : null
const blindOpen = blind ? blind.items.filter((b) => gapKind(b.state) !== 'ok').sort((a, b) => a.prio - b.prio || a.n - b.n) : []
const blindDone = blind ? blind.items.filter((b) => gapKind(b.state) === 'ok') : []
const blindCard = (b) => `<article class="card blind"><div class="id"><span>#${esc(b.n)}</span><a class="ref" href="#${esc(b.dom)}">${esc(b.dom)}</a>${gapKind(b.state) === 'ok' ? '' : `<span class="prio p${b.prio}">Priorité ${b.prio}</span>`}<span class="badge ${gapKind(b.state)}">${esc(gapKind(b.state) === 'ok' ? b.state : 'À décider')}</span></div>
<h3>${inline(b.title)}</h3><dl><dt>Ce qu'on rate</dt><dd>${inline(b.miss)}</dd><dt>${/clos/i.test(b.state) ? 'Décision' : gapKind(b.state) === 'ok' ? 'Corrigé par' : 'Proposition'}</dt><dd>${inline(b.fix)}</dd></dl></article>`

// ---------- views ----------
const MAIN = ['Quand', 'Le coach fait']
const ruleCard = (d, r) => {
  const text = plain([r.id, r.title, ...r.fields.flatMap((f) => [f.k, f.v ?? '', ...f.sub])].join(' ')).toLowerCase()
  const main = r.fields.filter((f) => MAIN.includes(f.k) || !f.k)
  const meta = r.fields.filter((f) => f.k && !MAIN.includes(f.k))
  const val = (f) => f.table ? table(f.table.head, f.table.rows) : `${inline(f.v)}${f.sub.length ? `<ul>${f.sub.map((s) => `<li>${inline(s)}</li>`).join('')}</ul>` : ''}`
  return `<article class="card rule" id="${r.id}" data-s="${esc(text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))}">
<div class="id">${r.id}<span class="dom">${esc(d.name)}</span></div><h3>${inline(r.title)}</h3>
<dl>${main.map((f) => `<dt>${esc(f.k || 'Note')}</dt><dd>${val(f)}</dd>`).join('')}</dl>
${meta.length ? `<dl class="meta">${meta.map((f) => `<dt>${esc(f.k)}</dt><dd>${val(f)}</dd>`).join('')}</dl>` : ''}</article>`
}
const gapList = (d, gs, withDom) => gs.map((g) => `<div class="card gap"><span class="num">${esc(withDom ? d.code : g.n)}</span><p>${inline(g.text)}</p><span class="badge ${gapKind(g.state)}">${gapLabel(g.state)}</span></div>`).join('')

const domainView = (d) => `<section class="view" data-v="${d.code}" hidden>
<div class="band"><div class="wrap">
  <p class="mut eyebrow">Domaine ${d.code} · ${files.indexOf(d.file) + 1} sur ${domains.length}</p>
  <h1>${esc(d.name)}</h1>
  <div class="lead">${renderBlocks(d.intro)}</div>
  <div class="stats"><div><b>${d.rules.length}</b>règles</div><div><b>${d.cases?.rows.length ?? 0}</b>cas particuliers</div><div><b>${openGaps(d).length}</b>écarts ouverts</div></div>
  <nav class="secs" aria-label="Sections"><a href="#${d.code}/regles">Règles</a>${d.cases ? `<a href="#${d.code}/cas">Cas particuliers</a>` : ''}${d.extra.map((x, i) => `<a href="#${d.code}/x${i}">${esc(x.title.replace(/\s*\(.*\)$/, ''))}</a>`).join('')}${d.gaps.length ? `<a href="#${d.code}/ecarts">Écarts</a>` : ''}</nav>
</div></div>
<div class="band alt" id="${d.code}/regles"><div class="wrap">
  <h2>Les règles</h2>
  <div class="search"><input type="search" class="q" placeholder="Filtrer les règles de ce domaine" aria-label="Filtrer les règles de ce domaine"><span class="mut cnt"></span></div>
  <div class="rules">${d.rules.map((r) => ruleCard(d, r)).join('')}</div>
</div></div>
${d.cases ? `<div class="band" id="${d.code}/cas"><div class="wrap"><h2>Cas particuliers</h2>${table(d.cases.head, d.cases.rows)}</div></div>` : ''}
${d.extra.map((x, i) => `<div class="band${i % 2 ? '' : ' alt'}" id="${d.code}/x${i}"><div class="wrap prose"><h2>${esc(x.title)}</h2>${x.html}</div></div>`).join('')}
${d.gaps.length ? `<div class="band" id="${d.code}/ecarts"><div class="wrap"><h2>Écarts entre le code et la doc</h2><p class="mut">Ce que la relecture du code a trouvé. Rien n'a été changé dans l'app.</p><div class="gaps">${gapList(d, d.gaps)}</div></div></div>` : ''}
</section>`

const journeyView = (j) => `<section class="view" data-v="PAR" hidden>
<div class="band"><div class="wrap">
  <p class="mut eyebrow">Parcours · 12 semaines</p><h1>Les règles en situation</h1>
  <div class="lead">${renderBlocks(j.intro)}</div>
  <div class="tabs" role="tablist">${j.people.map((p) => `<button class="chip" role="tab" data-p="${p.k}">${esc(p.name)} · ${esc(p.tag)}</button>`).join('')}</div>
  ${j.people.map((p) => `<div class="person" data-p="${p.k}" hidden>
    <div class="card who"><h3>${esc(p.name)}<span class="tag">${esc(p.tag)}</span></h3>
      ${p.facts.filter((f) => f.k === 'Profil').map((f) => `<p class="mut">${inline(f.v)}</p>`).join('')}
      <ul class="md">${p.facts.filter((f) => f.k !== 'Profil').map((f) => `<li>${inline(f.v)}</li>`).join('')}</ul></div>
    <p class="mut hint">Touchez une semaine pour voir chaque séance.</p>
    <div class="weeks">${p.weeks.map((w) => `<details class="wk${/Décharge/.test(w.phase) ? ' dl' : ''}${/course|Affûtage|après/i.test(w.phase) && /Semaine de course|Affûtage/.test(w.phase) ? ' race' : ''}">
      <summary><span class="wn">S${esc(w.n)}</span><span class="wp">${inline(w.phase)}</span><span class="wr">${w.run !== '0 min' ? `Course ${esc(w.run)}` : ''}</span><span class="wf">${inline(w.food)}</span>
      <span class="wd">${w.did === 'Semaine normale' ? '<span class="none">Semaine normale</span>' : w.did.split(' ; ').map((x) => `<span>${inline(x)}</span>`).join('')}</span></summary>
      <div class="wbody"><p class="mut wsess">${inline(w.sessions)}</p>${renderBlocks(w.detail)}</div></details>`).join('')}</div>
  </div>`).join('')}
</div></div></section>`

const blindView = (bl) => `<section class="view" data-v="AMO" hidden>
<div class="band"><div class="wrap">
  <p class="mut eyebrow">Angles morts · progression, course, musculation</p><h1>Ce que le coach rate encore</h1>
  <div class="lead">${renderBlocks(bl.intro)}</div>
  <div class="stats"><div><b>${bl.items.length}</b>angles morts</div><div><b>${blindDone.length}</b>corrigés ou clos</div><div><b>${blindOpen.length}</b>à décider</div></div>
  <nav class="secs" aria-label="Sections"><a href="#AMO/ouverts">À décider</a><a href="#AMO/corriges">Corrigés ou clos</a></nav>
</div></div>
<div class="band alt" id="AMO/ouverts"><div class="wrap"><h2>À décider</h2><div class="rules">${blindOpen.map(blindCard).join('')}</div></div></div>
<div class="band" id="AMO/corriges"><div class="wrap"><h2>Corrigés ou clos</h2><div class="rules">${blindDone.map(blindCard).join('')}</div></div></div>
</section>`

const overview = `<section class="view" data-v="home">
<div class="band"><div class="wrap hero">
  <div>
    <p class="mut eyebrow">Hybridman · version du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
    <h1>Règles du coach</h1>
    <p class="lead">Toutes les règles que le coach applique, domaine par domaine, relues contre le code de l'app. Chaque règle garde son numéro, même quand elle évolue.</p>
    <div class="stats"><div><b>${total}</b>règles</div><div><b>${domains.length}</b>domaines</div><div><b>${journeys?.people.length ?? 0}</b>parcours</div><div><b>${domains.reduce((a, d) => a + openGaps(d).length, 0)}</b>écarts ouverts</div>${blind ? `<div><b>${blindOpen.length}</b>angles morts à décider</div>` : ''}</div>
  </div>
  <div class="search big"><input type="search" id="gq" placeholder="Chercher une règle : décharge, douleur…" aria-label="Chercher dans toutes les règles"><span class="mut" id="gcnt"></span></div>
</div></div>
<div class="band alt" id="results" hidden><div class="wrap"><h2>Résultats</h2><div class="rules" id="gres"></div></div></div>
<div class="band alt" id="domaines"><div class="wrap">
  <h2>Les domaines</h2>
  <div class="dgrid">${domains.map((d) => `<a class="card dcard" href="#${d.code}"><span class="id">${d.code}</span><h3>${esc(d.name)}</h3><p class="mut">${esc(plain(d.intro.find((b) => b.t === 'p')?.text ?? '').split(/(?<=\.)\s/)[0])}</p><span class="dstats"><b>${d.rules.length}</b> règles${openGaps(d).length ? ` · <span class="red">${openGaps(d).length} à revoir</span>` : ''}</span></a>`).join('')}
  ${journeys ? `<a class="card dcard par" href="#PAR"><span class="id">PAR</span><h3>Parcours</h3><p class="mut">${journeys.people.map((p) => `${esc(p.name)} (${esc(p.tag.toLowerCase())})`).join(', ')} suivis 12 semaines avec le moteur.</p><span class="dstats"><b>${journeys.people.length}</b> membres types</span></a>` : ''}</div>
</div></div>
${blind ? `<div class="band" id="angles"><div class="wrap">
  <h2>Angles morts</h2><p class="mut">${blindDone.length} corrigés ou clos, ${blindOpen.length} à décider. Les priorités 1 :</p>
  <div class="rules">${blindOpen.filter((b) => b.prio === 1).map(blindCard).join('')}</div>
  <p style="margin-top:14px"><a href="#AMO">Voir les ${blind.items.length} angles morts</a></p>
</div></div>` : ''}
${domains.some((d) => openGaps(d).length) ? `<div class="band alt" id="decider"><div class="wrap">
  <h2>Écarts ouverts</h2><p class="mut">Les points où le code, la doc ou les textes de l'app ne disent pas la même chose. Classés par domaine.</p>
  ${domains.filter((d) => openGaps(d).length).map((d) => `<h3 class="gh"><a href="#${d.code}/ecarts">${d.code} · ${esc(d.name)}</a></h3><div class="gaps">${gapList(d, openGaps(d))}</div>`).join('')}
</div></div>` : ''}
<div class="band${blind && domains.some((d) => openGaps(d).length) ? '' : ' alt'}"><div class="wrap">
  <h2>Comment lire une fiche</h2>
  ${table(['Champ', "Ce qu'il dit"], [['Quand', 'La situation qui déclenche la règle'], ['Le coach fait', 'Ce qui se passe, avec les chiffres'], ['Source', 'Lettre Hybridman, étude, ou décision du fondateur avec la date'], ['Écran', 'Où la membre le voit dans l\'app'], ['Code', 'Le fichier où la règle vit, pour l\'équipe technique']])}
  <p class="mut" style="margin-top:14px">Source unique : le dossier docs/coaching de l'app. Cette page en est la version de lecture, générée par scripts/coaching-page.mjs.</p>
</div></div></section>`

const CSS = `:root{color-scheme:dark;--bg:#0c0d0e;--bg2:#15171a;--bg3:#1d2024;--ink:#f2f4f5;--mut:#9aa1a8;--line:#2a2e33;--lime:#dffaa5;--cyan:#23c8dc;--red:#ff6f59;--amber:#ffc46b}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
h1,h2,h3{font-family:"Barlow Condensed",Impact,sans-serif;text-transform:uppercase;line-height:1.05;margin:0}
h1{font-size:clamp(40px,7vw,64px);font-weight:800}
h2{font-size:clamp(28px,4.5vw,40px);font-weight:800;margin-bottom:12px}
h3{font-size:22px;font-weight:700}
p{margin:0 0 10px;max-width:72ch}
a{color:var(--cyan)}
a.ref{text-decoration:none;border-bottom:1px dotted var(--cyan);white-space:nowrap}
.band{padding-block:clamp(26px,4vw,52px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
.wrap{max-width:1240px;margin:0 auto}
.mut{color:var(--mut)}.red{color:var(--red)}
.eyebrow{margin-bottom:6px;font-size:14px}
.lead{font-size:17px;color:#d5dade;margin-top:14px}.lead p{max-width:75ch}
header.top{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:rgba(12,13,14,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-bottom:1px solid var(--line);padding-block:10px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
body::before{content:"";position:fixed;top:0;left:0;right:0;height:env(safe-area-inset-top,0px);background:var(--bg);z-index:6}
.scroll{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;max-width:1240px;margin:0 auto}
.scroll::-webkit-scrollbar{display:none}
.chip{flex:none;display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:6px 14px;border-radius:999px;border:1px solid var(--line);background:var(--bg2);color:var(--ink);font:600 14px Inter,sans-serif;text-decoration:none;cursor:pointer}
.chip small{color:var(--mut);font-weight:600}
.chip.on{background:var(--lime);color:#10130a;border-color:var(--lime)}.chip.on small{color:#3d4a20}
.secs{display:flex;gap:18px;flex-wrap:wrap;margin-top:22px}
.secs a{color:var(--mut);font-size:15px;text-decoration:none;padding:4px 0;border-bottom:2px solid transparent}
.secs a:hover,.secs a:focus-visible{color:var(--ink);border-color:var(--cyan)}
.hero{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:clamp(20px,4vw,56px);align-items:end}
@media(max-width:860px){.hero{grid-template-columns:minmax(0,1fr)}}
.stats{display:flex;flex-wrap:wrap;gap:28px;margin-top:22px}
.stats div{font-size:14px;color:var(--mut)}
.stats b{display:block;font:800 40px/1 "Barlow Condensed",sans-serif;color:var(--lime)}
.alt{background:var(--bg2)}
.alt .card{background:var(--bg)}
.search{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:4px 0 20px}
.search input{flex:1 1 260px;min-height:46px;padding:10px 14px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:16px Inter,sans-serif}
.alt .search input{background:var(--bg2)}
.search.big input{min-height:54px;font-size:17px;border-color:#3a4047}
input:focus-visible,.chip:focus-visible,summary:focus-visible,a:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}
.rules{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,520px),1fr));gap:14px;align-items:start}
.card{border:1px solid var(--line);border-radius:18px;padding:18px;background:var(--bg2)}
.card .id{font:700 13px Inter,sans-serif;color:var(--cyan);letter-spacing:.02em;display:flex;gap:10px;align-items:baseline}
.card .id .dom{color:var(--mut);font-weight:500;display:none}
#gres .card .id .dom{display:inline}
.card h3{margin:2px 0 12px}
.rule:target{border-color:var(--lime);box-shadow:0 0 0 1px var(--lime)}
dl{display:grid;grid-template-columns:7.5em minmax(0,1fr);gap:8px 12px;margin:0;font-size:15px}
dl.meta{margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:14px;color:#c4c9ce}
dt{color:var(--mut)}dd{margin:0}
dd ul,ul.md ul{margin:4px 0 0;padding-left:18px}
ul.md{margin:0 0 10px;padding-left:20px}ul.md li{margin:3px 0}
li{margin:2px 0}
code{font-size:13px;color:#c9ced3;background:var(--bg3);padding:1px 5px;border-radius:6px;overflow-wrap:anywhere}
@media(max-width:480px){dl{grid-template-columns:minmax(0,1fr)}dt{margin-top:6px}}
.tbl{overflow-x:auto;border:1px solid var(--line);border-radius:16px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--mut);font-weight:600;font-size:13px;background:var(--bg3)}
td.first{font-weight:600}
tr:last-child td{border-bottom:0}
.none{color:#6b737a}
.gaps{display:grid;gap:10px;margin-bottom:22px}
.gap{display:grid;grid-template-columns:3.2em minmax(0,1fr) auto;gap:14px;align-items:start;padding:14px 18px}
.gap p{margin:0}
.gh{font-size:20px;margin:18px 0 10px}.gh a{color:var(--ink);text-decoration:none}
.badge{font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;white-space:nowrap}
.badge.ok{background:#1a1f12;color:var(--lime)}.badge.open{background:#2a1714;color:var(--red)}.badge.clean{background:#2a2213;color:var(--amber)}
.blind .id{flex-wrap:wrap;gap:10px;align-items:center}.blind .badge{margin-left:auto}
.prio{font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;background:var(--bg3);color:var(--mut)}.prio.p1{color:var(--red);background:#2a1714}.prio.p2{color:var(--amber);background:#2a2213}
.num{font:800 22px/1.1 "Barlow Condensed",sans-serif;color:var(--mut)}
@media(max-width:560px){.gap{grid-template-columns:minmax(0,1fr)}.gap .num{display:none}}
.dgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr));gap:14px}
.dcard{display:flex;flex-direction:column;gap:8px;text-decoration:none;color:var(--ink);transition:border-color .15s}
.dcard:hover{border-color:var(--cyan)}
.dcard p{font-size:14px;margin:0;flex:1}
.dcard.par{border-color:#3d4a20}
.dstats{font-size:14px;color:var(--mut)}.dstats b{color:var(--lime);font-size:18px}
.prose p,.prose ul{max-width:80ch}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:22px 0 18px}
.who{margin-bottom:14px}.who h3{margin-bottom:8px}
.tag{display:inline-block;font:600 12px Inter,sans-serif;padding:2px 8px;border-radius:999px;background:var(--bg3);color:var(--mut);margin-left:8px;vertical-align:middle;text-transform:none}
.hint{font-size:14px}
.weeks{display:grid;gap:8px}
.wk{border:1px solid var(--line);border-radius:14px;background:var(--bg2)}
.wk.dl{border-color:#2f4a52;background:#121c1f}
.wk.race{border-color:#4a3a1c}
.wk summary{list-style:none;cursor:pointer;display:grid;grid-template-columns:3em minmax(0,1.4fr) 8.5em 10em minmax(0,2.2fr);gap:12px;align-items:start;padding:12px 16px;font-size:14px}
.wk summary::-webkit-details-marker{display:none}
.wn{font:800 22px/1 "Barlow Condensed",sans-serif;color:var(--lime)}
.wp{font-weight:600}
.wr,.wf{color:#c4c9ce}
.wd{display:grid;gap:3px;color:#d5dade}
.wd span::before{content:"→ ";color:var(--cyan)}
.wd .none::before{content:""}
.wbody{padding:2px 16px 14px;border-top:1px solid var(--line);font-size:14px}
.wbody ul{margin:6px 0 0;padding-left:18px}
.wsess{margin:10px 0 0;font-size:13px}
@media(max-width:820px){.wk summary{grid-template-columns:3em minmax(0,1fr)}.wr,.wf,.wd{grid-column:2}}
footer{border-top:1px solid var(--line);color:var(--mut);font-size:14px}
@media(max-width:600px){table{font-size:14px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px;border-bottom:1px solid var(--line)}.stack tr:last-child{border-bottom:0}.stack td{display:block;border:0;padding:3px 14px}.stack td[data-l]::before{content:attr(data-l);display:block;color:var(--mut);font-size:12px;font-weight:600}}
html{scroll-padding-top:110px}`

const JS = `
const views=[...document.querySelectorAll('.view')], chips=[...document.querySelectorAll('#nav .chip')]
const norm=(s)=>s.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'')
function route(){
  const h=decodeURIComponent(location.hash.slice(1)); const m=/^([A-Z]{3})(?:[-/](.*))?$/.exec(h)
  const v=m&&views.some(x=>x.dataset.v===m[1])?m[1]:'home'
  for(const x of views) x.hidden=x.dataset.v!==v
  for(const c of chips){const on=c.dataset.v===v;c.classList.toggle('on',on);c.setAttribute('aria-current',on?'page':'false');if(on)c.scrollIntoView({block:'nearest',inline:'nearest'})}
  const el=h&&document.getElementById(h); if(el){requestAnimationFrame(()=>el.scrollIntoView())} else window.scrollTo(0,0)
}
addEventListener('hashchange',route)
for(const v of views){const q=v.querySelector('.q');if(!q)continue;const cards=[...v.querySelectorAll('.rule')],cnt=v.querySelector('.cnt')
  const f=()=>{const s=norm(q.value.trim());let n=0;for(const c of cards){const hit=!s||c.dataset.s.includes(s);c.hidden=!hit;if(hit)n++}cnt.textContent=n+' sur '+cards.length};q.addEventListener('input',f);f()}
const all=[...document.querySelectorAll('.view:not([data-v=home]) .rule')], gq=document.getElementById('gq'), res=document.getElementById('results'), gres=document.getElementById('gres'), gcnt=document.getElementById('gcnt')
gq.addEventListener('input',()=>{const s=norm(gq.value.trim());if(s.length<2){res.hidden=true;gcnt.textContent='';return}
  const hits=all.filter(c=>c.dataset.s.includes(s));gres.innerHTML=hits.slice(0,60).map(c=>c.outerHTML.replace(/ id="[^"]+"/,'').replace('<h3>','<h3><a href="#'+c.id+'" style="color:inherit;text-decoration:none">').replace('</h3>','</a></h3>')).join('');res.hidden=false;gcnt.textContent=hits.length+' règle'+(hits.length>1?'s':'')})
for(const t of document.querySelectorAll('.tabs')){const box=t.closest('.view');const show=(k)=>{for(const b of t.children){const on=b.dataset.p===k;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)}for(const p of box.querySelectorAll('.person'))p.hidden=p.dataset.p!==k}
  t.addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.p)});show(t.children[0]?.dataset.p)}
new MutationObserver(()=>0)
for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i++;c.dataset.l=c.closest('table').tHead?.rows[0].cells[i]?.textContent||''}
route()`

const nav = `<a class="chip" data-v="home" href="#">Vue d'ensemble</a>${domains.map((d) => `<a class="chip" data-v="${d.code}" href="#${d.code}">${esc(d.name.split(',')[0])} <small>${d.rules.length}</small></a>`).join('')}${journeys ? '<a class="chip" data-v="PAR" href="#PAR">Parcours</a>' : ''}${blind ? `<a class="chip" data-v="AMO" href="#AMO">Angles morts <small>${blindOpen.length}</small></a>` : ''}`
const html = `<title>Règles du coach</title>
<meta name="claude:search" content="Carte des ${total} règles du coach de l'app Hybridman, domaine par domaine : échauffement, musculation, course, compétition, charge, sécurité, semaine, nutrition. Chaque règle a son numéro, ses chiffres, sa source et son écran. Quatre parcours de membres types sur 12 semaines montrent les règles en situation.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style>
<header class="top"><nav class="scroll" id="nav" aria-label="Domaines">${nav}</nav></header>
<main>${overview}${domains.map(domainView).join('')}${journeys ? journeyView(journeys) : ''}${blind ? blindView(blind) : ''}</main>
<footer class="band"><div class="wrap">Hybridman · Règles du coach · ${total} règles, ${domains.length} domaines. Source : docs/coaching dans le dépôt de l'app.</div></footer>
<script>${JS}</script>`

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, html)
console.log(`wrote ${OUT}: ${domains.length} domains, ${total} rules, ${journeys?.people.length ?? 0} journeys`)
