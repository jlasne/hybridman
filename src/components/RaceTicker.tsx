import { formatRange, upcoming } from "@/lib/races";
import styles from "./RaceTicker.module.css";

export default function RaceTicker() {
  const today = new Date();
  const t = today.toISOString().slice(0, 10);
  const races = upcoming(today).slice(0, 12);
  if (races.length === 0) return null;

  const items = races.map((r) => {
    const live = r.start <= t && r.end >= t;
    return (
      <li key={`${r.brand}-${r.city}-${r.start}`} className={styles.item}>
        {live ? <span className={styles.live}>Live</span> : null}
        <span className={styles.brand}>{r.brand}</span>
        <span className={styles.city}>{r.city}</span>
        {r.label ? <span className={`serif ${styles.label}`}>{r.label}</span> : null}
        <span className={styles.date}>{formatRange(r)}</span>
        <span className={styles.sep} aria-hidden>
          ✦
        </span>
      </li>
    );
  });

  return (
    <section id="races" className={styles.ticker} aria-label="Upcoming hybrid races">
      <div className={styles.head}>
        <p className="eyebrow">Next on the start line</p>
        <p className={styles.note}>HYROX · ATHX · DEKA · US &amp; Europe. Full race calendar coming soon.</p>
      </div>
      <div className={styles.track}>
        <ul className={styles.row}>{items}</ul>
        <ul className={styles.row} aria-hidden>
          {items}
        </ul>
      </div>
    </section>
  );
}
