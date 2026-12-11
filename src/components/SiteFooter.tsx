import Link from "next/link";
import Logo from "./Logo";
import { COACHING_URL, CONTACT_EMAIL, INSTAGRAM_URL } from "@/lib/links";

const WORDMARK = "HYBRIDMAN".split("");
const GOOGLE_SOURCE_URL = "https://www.google.com/preferences/source?q=www.hybridman.app";

const COLS = [
  {
    title: "Read",
    links: [
      { label: "HYROX vs ATHX vs DEKA", href: "/resources/side-by-side/hyrox-vs-athx-vs-deka" },
      { label: "The 8 HYROX stations", href: "/resources/stations/the-8-hyrox-stations" },
      { label: "HYROX weights", href: "/resources/tools/hyrox-weights" },
      { label: "Your first HYROX", href: "/resources/made-for-you/hyrox-training-plan-for-beginners" },
      { label: "All letters", href: "/letters" },
    ],
  },
  {
    title: "Guides & tools",
    links: [
      { label: "Free tools", href: "/resources/tools" },
      { label: "Comparisons", href: "/resources/side-by-side" },
      { label: "HYROX stations", href: "/resources/stations" },
      { label: "Beginner guides", href: "/resources/made-for-you" },
      { label: "Race calendar", href: "/races" },
    ],
  },
  {
    title: "Newsletter",
    links: [
      { label: "Get the newsletter", href: "/letters#newsletter" },
      { label: "All letters", href: "/letters" },
      { label: "Questions", href: "/letters#faq" },
    ],
  },
  {
    title: "About",
    links: [
      { label: "Coaching with Diogo", href: COACHING_URL },
      { label: "Contact", href: `mailto:${CONTACT_EMAIL}` },
    ],
  },
];

export default function SiteFooter({ base = "" }: { base?: string }) {
  void base;
  return (
    <footer className="footer footer--v2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="footer__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
      <div className="fgrid">
        <div className="fgrid__brand" data-reveal>
          <span className="fgrid__logo"><Logo tagline /></span>
          <p className="fgrid__tag">The home of hybrid racing and training. Guides, tools and race calendars for HYROX and every hybrid race.</p>
          <a className="gsource" href={GOOGLE_SOURCE_URL} target="_blank" rel="noopener">
            <span className="gsource__star" aria-hidden="true">★</span>
            <span>
              <b>Add us on Google</b>
              <small>See Hybridman more often in your results</small>
            </span>
          </a>
          <div className="fgrid__social">
            <a className="ficon" href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label="Instagram">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/instagram.svg" alt="" width={18} height={18} />
            </a>
            <a className="ficon" href={`mailto:${CONTACT_EMAIL}`} aria-label="Email">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m4 7 8 6 8-6" />
              </svg>
            </a>
          </div>
        </div>
        {COLS.map((c) => (
          <nav key={c.title} className="fgrid__col" aria-label={c.title} data-reveal>
            <p className="fgrid__h">{c.title}</p>
            <ul>
              {c.links.map((l) => (
                <li key={l.label}>
                  {l.href.startsWith("/") ? (
                    <Link className="link" href={l.href}>{l.label}</Link>
                  ) : (
                    <a className="link" href={l.href}>{l.label}</a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="footer__bottom">
        <div className="footer__rule" aria-hidden="true" />
        <div className="footer__legal">
          <p>Founded by Diogo, hybrid coach and creator of the PHYSIQUE Hybrid Method®</p>
          <p>© 2026 Hybridman. All Rights Reserved.</p>
          <p><Link className="link" href="/privacy">Privacy Policy</Link> · <Link className="link" href="/terms">Terms of Use</Link></p>
        </div>
        <div className="sig" aria-hidden="true" data-sig>
          <div className="wordmark" data-wordmark>
            {WORDMARK.map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </div>
          <span className="sig__rule" data-sig-rule />
          <span className="sig__tag" data-sig-tag>Muscles &amp; Miles</span>
        </div>
      </div>
    </footer>
  );
}
