import Link from "next/link";
import { BtnLink } from "./Btn";
import { COACHING_URL, INSTAGRAM_URL } from "@/lib/links";

const WORDMARK = "HYBRIDMAN".split("");

export default function SiteFooter({ base = "" }: { base?: string }) {
  return (
    <footer className="footer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="footer__glow" src="/img/glow.webp" alt="" aria-hidden="true" />
      <div className="footer__top">
        <h2 className="footer__title" data-reveal>
          Build muscle.<br />Run further.<br />Or both.
        </h2>
        <div className="footer__right">
          <div className="footer__cta" data-reveal>
            <p>One plan that adapts after every session, with the reason behind every change. Be first when the app opens.</p>
            <BtnLink href={`${base}#newsletter`}>Get Early Access</BtnLink>
          </div>
          <div className="footer__links" data-reveal>
            <a className="insta" href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label="PHYSIQUE by Diogo on Instagram">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/instagram.svg" alt="" width={32} height={32} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="insta__hover" src="/icons/instagram-hover.svg" alt="" width={32} height={32} />
            </a>
            <ul>
              <li><a className="link" href={`${base}#app`}>The App</a></li>
              <li><a className="link" href={`${base}#races`}>Race Calendar</a></li>
              <li><Link className="link" href="/journal">Journal</Link></li>
              <li><a className="link" href={COACHING_URL} target="_blank" rel="noopener">1:1 Coaching ↗</a></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="footer__bottom">
        <div className="footer__rule" aria-hidden="true" />
        <div className="footer__legal">
          <p className="footer__by">
            <span>An app by</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/logo-physique.svg" alt="PHYSIQUE" width={110} height={14} />
            <span className="serif">by Diogo</span>
          </p>
          <p>© 2026 PHYSIQUE by Diogo. All Rights Reserved.</p>
        </div>
        <div className="wordmark" aria-hidden="true" data-wordmark>
          {WORDMARK.map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
      </div>
    </footer>
  );
}
