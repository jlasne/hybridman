/* App mockup rebuilt in the PHYSIQUE design system (black, #1e1e1e cards, #2d2d2d strokes,
   Archivo 600 caps, Instrument Serif accents, blue/lime gradient). Example data only. */

function StatusBar() {
  return (
    <div className="ph__status" aria-hidden="true">
      <span>7:12</span>
      <span className="ph__island" />
      <span className="ph__icons">
        <i />
        <i />
      </span>
    </div>
  );
}

function TabBar({ active }: { active: "Today" | "Week" | "Progress" | "Coach" }) {
  return (
    <div className="ph__tabs" aria-hidden="true">
      {(["Today", "Week", "Progress", "Coach"] as const).map((t) => (
        <span key={t} className={t === active ? "is-on" : ""}>
          {t}
        </span>
      ))}
    </div>
  );
}

function TodayScreen() {
  return (
    <>
      <div className="ph__head">
        <div>
          <p className="ph__eyebrow">Monday · Week 6</p>
          <p className="ph__h">Morning, Mark</p>
        </div>
        <span className="ph__ring">
          <b>0</b>
          <small>of 3</small>
        </span>
      </div>
      <p className="ph__chip">Balanced · block 2 · lighter week in 2 weeks</p>
      <div className="ph__card ph__card--hero">
        <p className="ph__eyebrow">Today</p>
        <p className="ph__h ph__h--sm">Full body strength</p>
        <p className="ph__muted">5 exercises · 50 min</p>
        <p className="ph__why">
          <span className="ph__dot" /> Lat pulldown 3 × 12 at 50 kg earns +2.5 kg.
        </p>
      </div>
      <span className="ph__cta">Start session</span>
      <div className="ph__card ph__note">
        <span className="ph__avatar" />
        <p>
          <span className="ph__serif">From Diogo</span>
          One session from +2.5 kg on lat pulldown. 12 reps on every set.
        </p>
      </div>
      <div className="ph__week" aria-hidden="true">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className={i === 0 ? "is-today" : i === 2 ? "is-run" : i === 4 ? "is-lift" : ""}>
            {d}
          </span>
        ))}
      </div>
      <div className="ph__card ph__row">
        <p>
          Check-in in 2 days
          <span className="ph__muted">3 questions, waist, weight</span>
        </p>
      </div>
      <TabBar active="Today" />
    </>
  );
}

function WorkoutScreen() {
  return (
    <>
      <p className="ph__eyebrow">Full body strength · exercise 1 of 5</p>
      <p className="ph__h">Lat pulldown</p>
      <p className="ph__muted">3 sets · 8–12 reps · rest 90 s</p>
      <span className="ph__ask">Why this weight?</span>
      <div className="ph__card ph__set">
        <div className="ph__set-top">
          <span>Set 1 of 3</span>
          <span className="ph__muted">Last time: 50 kg × 12</span>
        </div>
        <div className="ph__steppers">
          <div>
            <span>−</span>
            <b>50<small>kg</small></b>
            <span>+</span>
          </div>
          <div>
            <span>−</span>
            <b>12<small>reps</small></b>
            <span>+</span>
          </div>
        </div>
        <p className="ph__rule">12+ on every set = +2.5 kg next time</p>
        <div className="ph__effort">
          <span>Easy</span>
          <span className="is-on">Solid</span>
          <span>Max</span>
        </div>
      </div>
      <div className="ph__card ph__row ph__row--line">
        <span>Set 2</span>
        <span>50 kg × 12</span>
      </div>
      <div className="ph__card ph__row ph__row--line">
        <span>Set 3</span>
        <span>50 kg × 12</span>
      </div>
      <div className="ph__card ph__note">
        <p>
          <span className="ph__serif">Why 50 kg?</span>
          You hit 3 × 12 twice. One more clean session and the weight goes up.
        </p>
      </div>
    </>
  );
}

function ProgressScreen() {
  return (
    <>
      <p className="ph__eyebrow">Mark · week 6</p>
      <p className="ph__h">Progress</p>
      <p className="ph__muted">Goal: build muscle and run a faster 1 km.</p>
      <div className="ph__card">
        <div className="ph__set-top">
          <span className="ph__serif ph__serif--blue">Squat strength</span>
          <span className="ph__pill">In your range</span>
        </div>
        <p className="ph__big">
          122.5<small>kg</small>
        </p>
        <p className="ph__gain">+10 kg in 6 weeks</p>
        <svg className="ph__chart" viewBox="0 0 220 64" aria-hidden="true">
          <defs>
            <linearGradient id="phLine" x1="0" x2="1">
              <stop offset="0" stopColor="#107bcc" />
              <stop offset=".5" stopColor="#24c7d6" />
              <stop offset="1" stopColor="#e0fbac" />
            </linearGradient>
            <linearGradient id="phFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#24c7d6" stopOpacity=".28" />
              <stop offset="1" stopColor="#24c7d6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 56 L40 50 L80 46 L110 38 L150 34 L185 22 L220 10 L220 64 L0 64 Z" fill="url(#phFill)" />
          <path d="M0 56 L40 50 L80 46 L110 38 L150 34 L185 22 L220 10" fill="none" stroke="url(#phLine)" strokeWidth="2" />
          <circle cx="220" cy="10" r="3.5" fill="#e0fbac" />
        </svg>
      </div>
      <div className="ph__duo">
        <div className="ph__card">
          <span className="ph__eyebrow">Body weight</span>
          <p className="ph__big ph__big--sm">
            83.6<small>kg</small>
          </p>
          <p className="ph__gain">+0.8 kg, slow gain</p>
        </div>
        <div className="ph__card">
          <span className="ph__eyebrow">1 km time</span>
          <p className="ph__big ph__big--sm">4:50</p>
          <p className="ph__gain">−15 s</p>
        </div>
      </div>
      <TabBar active="Progress" />
    </>
  );
}

export default function Phone() {
  const screens = [TodayScreen, WorkoutScreen, ProgressScreen];
  return (
    <div className="phone-wrap" data-phone aria-hidden="true">
      <div className="ph">
        <div className="ph__screen">
          <StatusBar />
          {screens.map((S, i) => (
            <div key={i} className={`ph__view ${i === 0 ? "is-on" : ""}`} data-phone-screen>
              <S />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
