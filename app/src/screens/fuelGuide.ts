// The Fuel guide (prototype "Fuel today", Dec 9): one short, visual, sourced card per topic. Static content only.
export type Prog = 'hybrid' | 'strength'
interface Info { t: string; v: (pr: Prog) => string; b: [string, string][]; you: Record<Prog, string>; src: string }
const SHARE: Record<Prog, [number, number, number]> = { hybrid: [50, 25, 25], strength: [45, 30, 25] }
function donut([c, p, f]: [number, number, number]): string {
  const R = 52, L = 2 * Math.PI * R, seg: [number, string][] = [[c, 'var(--amber)'], [p, 'var(--cyan)'], [f, '#C9A7FF']]
  let off = 0
  const arcs = seg.map(([v, col]) => { const a = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${col}" stroke-width="20" stroke-dasharray="${L * v / 100 - 3} ${L}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += L * v / 100; return a }).join('')
  return `<div class="iv-donut"><svg viewBox="0 0 140 140" width="132" height="132">${arcs}<text x="70" y="66" text-anchor="middle" class="sv-a">1 plate</text><text x="70" y="84" text-anchor="middle" class="sv-b">a mix</text></svg>
    <div class="lg"><span><i style="background:var(--amber)"></i>Carbs <b>${c}%</b></span><span><i style="background:var(--cyan)"></i>Protein <b>${p}%</b></span><span><i style="background:#C9A7FF"></i>Fat <b>${f}%</b></span><span><i style="background:var(--blue)"></i>Fiber <b>30–40 g</b></span></div></div>`
}
export const INFO: Record<string, Info> = {
  mix: {
    t: 'Why a <em>mix</em>', v: (pr) => donut(SHARE[pr]),
    b: [['🍚', 'Carbs fuel the effort.'], ['🥩', 'Protein rebuilds your muscle.'], ['🥑', 'Fat runs your hormones.'], ['🥦', 'Fiber keeps your gut working.']],
    you: { hybrid: 'You train for strength and endurance: you need all four, every day. Cutting one out costs you performance.', strength: 'Strength leans on protein: it takes a bigger share than for a runner.' },
    src: 'Thomas, Erdman & Burke, ACSM joint position, 2016',
  },
  pace: {
    t: 'Why this <em>pace</em>', v: () => `<div class="iv-pace"><div class="pace-tr"><span></span><span></span><span></span></div><div class="pace-l"><span>Under 0.5%</span><span>0.5 to 1% a week</span><span>Over 1%</span></div></div>`,
    b: [['⚖️', 'One weigh-in swings 1 to 2 kg with water. The trend line tells the truth.'], ['🐢', 'Lose 0.5 to 1% of your weight a week: you keep your muscle.'], ['🚀', 'Faster: part of the loss is muscle, and sessions suffer.']],
    you: { hybrid: 'Building muscle? Aim for 0.25 to 0.5% a week. More than that is mostly fat.', strength: 'Building muscle? Aim for 0.25 to 0.5% a week. More than that is mostly fat.' },
    src: 'Helms et al., J Int Soc Sports Nutr, 2014 · Garthe et al., 2011',
  },
  energy: {
    t: 'Why <em>energy</em>', v: () => `<div class="iv-bal"><div><span>You eat</span><i style="width:78%;background:var(--lime)"></i></div><div><span>You burn</span><i style="width:90%;background:var(--card3)"></i></div><p>Eat less than you burn: you lose weight. More: you gain.</p></div>`,
    b: [['🔥', 'Your body burns energy all day: breathing, walking, training.'], ['📈', 'Run days burn 400 to 800 kcal more: your target moves with your training.'], ['⚠️', 'Too little for too long: slower recovery, weaker sessions, more injuries.']],
    you: { hybrid: 'Two kinds of training means a bigger burn. Under-eating is the most common mistake in hybrid athletes.', strength: 'Lifting burns less than running, so your target moves less from day to day.' },
    src: 'IOC consensus on RED-S, Br J Sports Med, 2023',
  },
  p: {
    t: 'Why <em>protein</em>', v: () => `<div class="iv-pro"><div><span>Better</span><p>${'<i style="height:18px"></i>'.repeat(4)}</p><b>4 × 30 g</b></div><div><span>Less useful</span><p><i style="height:72px"></i></p><b>1 × 120 g</b></div></div>`,
    b: [['🔧', 'Builds and repairs muscle after each session.'], ['🍽️', 'Spread it: 25 to 40 g per meal works better than one big serving.'], ['🛡️', 'On a diet, more protein protects your muscle.']],
    you: { hybrid: '1.6 to 2.2 g per kg a day, over 3 to 5 meals.', strength: '1.6 to 2.2 g per kg a day. Above that, no extra muscle gain.' },
    src: 'Morton et al., Br J Sports Med, 2018 · ISSN position stand, 2017',
  },
  c: {
    t: 'Why <em>carbs</em>', v: () => `<div class="iv-tank"><span>Muscle fuel tank</span><div class="tank"><i></i></div><p><b>Full</b> ≈ 90 min of hard effort. <b>Empty</b>: legs heavy, pace drops.</p></div>`,
    b: [['⚡', 'Your muscles’ main fuel for hard efforts: intervals, heavy sets, races.'], ['🪫', 'Too few: runs feel heavy, sets fall short, recovery slows.'], ['🎯', 'Not the enemy: the amount follows your training.']],
    you: { hybrid: '4 to 6 g per kg on training days. More on long-run days.', strength: '3 to 5 g per kg: enough to fuel heavy sets and recover.' },
    src: 'Thomas, Erdman & Burke, ACSM joint position, 2016',
  },
  f: {
    t: 'Why <em>fat</em>', v: () => `<div class="iv-grid"><span>🧬<b>Hormones</b>incl. testosterone</span><span>💊<b>Vitamins</b>A, D, E, K</span><span>🏃<b>Long efforts</b>easy pace fuel</span><span>🫒<b>Best sources</b>olive oil, nuts, fish</span></div>`,
    b: [['🧬', 'Needed to make hormones and absorb vitamins A, D, E and K.'], ['📉', 'Under 20% of your energy for weeks: hormones and recovery suffer.'], ['🥑', 'Favor olive oil, nuts, oily fish and avocado.']],
    you: { hybrid: '0.8 to 1.2 g per kg a day, 20 to 35% of your energy.', strength: '0.8 to 1.2 g per kg a day, 20 to 35% of your energy.' },
    src: 'Thomas, Erdman & Burke, ACSM joint position, 2016',
  },
  fib: {
    t: 'Why <em>fiber</em>', v: () => `<div class="iv-fib"><div><span>Every day</span><i style="width:80%"></i><b>30–40 g</b></div><div><span>2 days before a race</span><i style="width:28%;background:var(--amber)"></i><b>under 15 g</b></div></div>`,
    b: [['🦠', 'Feeds your gut bacteria and keeps digestion regular.'], ['❤️', '25 g or more a day lowers heart disease and diabetes risk by 15 to 30%.'], ['🏁', 'Before a race, less fiber for 1 to 2 days avoids bloating and cramps.']],
    you: { hybrid: 'Fruit, vegetables, oats and beans every day. Cut back only before races.', strength: 'Fiber helps you feel full on a diet: a big help when cutting.' },
    src: 'Reynolds et al., The Lancet, 2019 · ACSM, 2016',
  },
}

export const GUIDE: [string, string, string, string][] = [['mix', '🍽️', 'Why a mix', 'You need all four, every day'], ['energy', '🔥', 'Energy', 'What you eat against what you burn'], ['p', '🥩', 'Protein', 'Builds and repairs muscle'], ['c', '🍚', 'Carbs', 'Fuel for hard efforts'], ['f', '🥑', 'Fat', 'Hormones and vitamins'], ['fib', '🥦', 'Fiber', 'Gut, health and race days'], ['pace', '⚖️', 'Weight pace', 'How fast to lose or gain']]
