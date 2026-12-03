import { COACHING_URL, CONTACT_EMAIL } from "@/lib/links";
import type { Extras } from "@/lib/extras";
import { formatDate } from "@/lib/journal";

/** "In short" box at the top: the direct answers search engines and AI tools quote. */
export function Takeaways({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <aside className="xbox xbox--short" aria-label="In short">
      <p className="xbox__h">In short</p>
      <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </aside>
  );
}

export function FaqBlock({ faq }: { faq: Extras["faq"] }) {
  if (!faq.length) return null;
  return (
    <section className="xfaq" aria-labelledby="faq-title">
      <h2 className="xfaq__title" id="faq-title">Questions athletes ask</h2>
      {faq.map((f, i) => (
        <details key={i} className="xfaq__item" open={i === 0}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </section>
  );
}

export function Sources({ sources, updated }: { sources: Extras["sources"]; updated: string | null }) {
  if (!sources.length) return null;
  return (
    <section className="xsrc" aria-labelledby="src-title">
      <h2 className="xsrc__title" id="src-title">Sources</h2>
      <ol>
        {sources.map((s, i) => (
          <li key={i}><a href={s.url} target="_blank" rel="noopener">{s.title}</a></li>
        ))}
      </ol>
      {updated && <p className="xsrc__note">Facts checked on {formatDate(updated)}.</p>}
    </section>
  );
}

export function AuthorBox({ reviewedBy }: { reviewedBy: string | null }) {
  return (
    <aside className="xauthor" aria-label="About this page">
      <p>
        <b>Written by the Hybridman editorial team.</b>{" "}
        {reviewedBy === "Diogo" ? (
          <>Reviewed by <a href={COACHING_URL} target="_blank" rel="noopener">Diogo</a>, hybrid coach and creator of the PHYSIQUE Hybrid Method®.</>
        ) : (
          <>Training guidance follows the method of <a href={COACHING_URL} target="_blank" rel="noopener">Diogo</a>, hybrid coach.</>
        )}{" "}
        Spotted an error? <a href={`mailto:${CONTACT_EMAIL}`}>Tell us</a>.
      </p>
    </aside>
  );
}

export function LevelTag({ level }: { level: Extras["level"] }) {
  if (!level) return null;
  return <span className="xlevel">{level}</span>;
}
