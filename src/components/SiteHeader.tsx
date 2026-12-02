import Link from "next/link";
import { BtnLink } from "./Btn";
import { COACHING_URL } from "@/lib/links";

/** `base` is "" on the home page (in-page anchors) and "/" on other pages. */
export default function SiteHeader({ base = "" }: { base?: string }) {
  return (
    <header className="header" data-header>
      <a className="logo" href={base ? "/" : "#top"} aria-label="Hybridman, home">
        <span className="logo__word">Hybridman</span>
      </a>
      <nav className="nav" aria-label="Main">
        <button className="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list" data-nav-toggle>
          <span className="sr-only">Menu</span>
          <span className="nav__bars" aria-hidden="true" />
        </button>
        <ul className="nav__list" id="nav-list">
          <li><a className="link" href={`${base}#app`}>The App</a></li>
          <li><a className="link" href={`${base}#races`}>Race Calendar</a></li>
          <li><Link className="link" href="/journal">Journal</Link></li>
          <li><a className="link" href={COACHING_URL} target="_blank" rel="noopener">1:1 Coaching ↗</a></li>
          <li className="nav__cta">
            <BtnLink href={`${base}#newsletter`}>Get Early Access</BtnLink>
          </li>
        </ul>
      </nav>
      <BtnLink href={`${base}#newsletter`} className="header__cta">Get Early Access</BtnLink>
    </header>
  );
}
