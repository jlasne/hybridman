import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <p className={styles.mark} aria-hidden>
        Muscles <span className="serif gradient-text">&amp;</span> Miles
      </p>
      <div className={styles.row}>
        <p>
          Hybridman is an app by{" "}
          <a href="https://www.physiquebydiogo.com/" target="_blank" rel="noopener">
            PHYSIQUE by Diogo
          </a>
          .
        </p>
        <nav className={styles.links} aria-label="Footer">
          <a href="#early-access">Early access</a>
          <a href="https://www.physiquebydiogo.com/" target="_blank" rel="noopener">
            1:1 coaching
          </a>
          <a href="https://www.instagram.com/physiquebydiogo" target="_blank" rel="noopener">
            Instagram
          </a>
          <a href="mailto:team@physiquebydiogo.com">Contact</a>
        </nav>
        <p className={styles.copy}>© 2026 PHYSIQUE by Diogo</p>
      </div>
    </footer>
  );
}
