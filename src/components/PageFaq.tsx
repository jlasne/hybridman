import JsonLd from "./JsonLd";
import { faqLd } from "@/lib/seo";

export type QA = { q: string; a: string };

/** FAQ block for hub pages, with FAQPage structured data. */
export default function PageFaq({ items, title = "Questions athletes ask" }: { items: QA[]; title?: string }) {
  return (
    <section className="rsec faq" id="faq" aria-labelledby="faq-title">
      <JsonLd data={faqLd(items)} />
      <div className="rsec__head">
        <h2 className="rsec__title" id="faq-title" data-reveal>{title}</h2>
      </div>
      <div className="faq__list2">
        {items.map((f) => (
          <details key={f.q} className="qa2" data-reveal>
            <summary>
              {f.q}
              <span aria-hidden="true">+</span>
            </summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
