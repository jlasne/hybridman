import Link from "next/link";
import { BtnLink } from "./Btn";
import Logo from "./Logo";

/** `base` is "" on the home page (in-page anchors) and "/" on other pages. */
export default function SiteHeader({ base = "" }: { base?: string }) {
  void base;
  return (
    <header className="header" data-header>
      <Link className="logo" href="/" aria-label="Hybridman, home">
        <Logo />
      </Link>
      <nav className="nav" aria-label="Main">
        <button className="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list" data-nav-toggle>
          <span className="sr-only">Menu</span>
          <span className="nav__bars" aria-hidden="true" />
        </button>
        <ul className="nav__list" id="nav-list">
          <li><Link className="link" href="/articles">Articles</Link></li>
          <li><Link className="link" href="/resources">Guides &amp; tools</Link></li>
          <li><Link className="link" href="/races">Race calendar</Link></li>
          <li><Link className="link" href="/diogo">About</Link></li>
          <li className="nav__cta">
            <BtnLink href="/newsletter">Get the newsletter</BtnLink>
          </li>
        </ul>
      </nav>
      <BtnLink href="/newsletter" className="header__cta">Get the newsletter</BtnLink>
    </header>
  );
}
