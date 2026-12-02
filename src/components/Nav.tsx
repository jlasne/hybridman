"use client";

import { useEffect, useState } from "react";
import styles from "./Nav.module.css";

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`${styles.nav} ${scrolled ? styles.scrolled : ""}`}>
      <a href="#top" className={styles.brand} aria-label="Hybridman home">
        <span className={styles.word}>Hybridman</span>
        <span className={styles.by}>
          <span>by</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/physique-logo.svg" alt="PHYSIQUE by Diogo" width={103} height={19} />
        </span>
      </a>

      <nav className={styles.links} aria-label="Main">
        <a href="#races">Races</a>
        <a href="#early-access">The app</a>
        <a href="#coaching">Coaching</a>
      </nav>

      <a href="#early-access" className={`btn btn-primary ${styles.cta}`}>
        <span className={styles.ctaLong}>Get early access</span>
        <span className={styles.ctaShort}>Early access</span>
      </a>
    </header>
  );
}
