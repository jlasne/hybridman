"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./Coaching.module.css";

const COACHING_URL = "https://www.physiquebydiogo.com/";

const STATS = [
  { value: 63, prefix: "−", suffix: " lbs", label: "Lost in 6 months" },
  { value: 9.5, suffix: "%", label: "Body fat, down from 30%", decimals: 1 },
  { value: 14, suffix: " days", label: "Between plan reviews" },
  { value: 24, suffix: " h", label: "Max reply time on weekdays" },
];

const INCLUDED = [
  "Training and nutrition built around your week",
  "Plan review and check-in every 2 weeks",
  "Direct WhatsApp line to Diogo",
  "Fully online, from anywhere",
];

export default function Coaching() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-photo]",
        { clipPath: "inset(18% 12% 18% 12% round 24px)", scale: 1.15 },
        {
          clipPath: "inset(0% 0% 0% 0% round 24px)",
          scale: 1,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 85%", end: "top 20%", scrub: true },
        },
      );
      gsap.from("[data-up]", {
        y: 40,
        opacity: 0,
        duration: 1.1,
        ease: "expo.out",
        stagger: 0.07,
        scrollTrigger: { trigger: el, start: "top 60%" },
      });
      el.querySelectorAll<HTMLElement>("[data-count]").forEach((n) => {
        const target = Number(n.dataset.count);
        const decimals = Number(n.dataset.decimals ?? 0);
        const obj = { v: 0 };
        gsap.to(obj, {
          v: target,
          duration: 1.8,
          ease: "power3.out",
          scrollTrigger: { trigger: n, start: "top 90%" },
          onUpdate: () => {
            n.textContent = obj.v.toFixed(decimals);
          },
        });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <section id="coaching" ref={root} className={styles.section}>
      <div className={styles.photoWrap}>
        <div className={styles.photo} data-photo>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/diogo.jpg" alt="Diogo, founder of PHYSIQUE by Diogo" loading="lazy" />
          <div className={styles.photoTag}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/physique-logo.svg" alt="PHYSIQUE by Diogo" width={150} height={28} />
          </div>
        </div>
      </div>

      <div className={styles.body}>
        <p className="eyebrow" data-up>
          1:1 coaching <span className={styles.dot} /> available now
        </p>
        <h2 className={styles.h2} data-up>
          Want the app <span className="serif gradient-text">and</span> the coach?
        </h2>
        <p className={styles.lede} data-up>
          Hybridman is Diogo&rsquo;s method in your pocket. His 1:1 coaching is the method with Diogo in your corner:
          for driven men 35+ who train hard and have hit a plateau.
        </p>

        <ul className={styles.stats}>
          {STATS.map((s) => (
            <li key={s.label} data-up>
              <span className={styles.num}>
                {s.prefix}
                <span data-count={s.value} data-decimals={s.decimals ?? 0}>
                  {s.decimals ? s.value.toFixed(s.decimals) : s.value}
                </span>
                <small>{s.suffix}</small>
              </span>
              <span className={styles.statLabel}>{s.label}</span>
            </li>
          ))}
        </ul>

        <ul className={styles.included}>
          {INCLUDED.map((t) => (
            <li key={t} data-up>
              <span aria-hidden>✦</span>
              {t}
            </li>
          ))}
        </ul>

        <div className={styles.ctas} data-up>
          <a href={COACHING_URL} target="_blank" rel="noopener" className="btn btn-primary">
            Apply for coaching
            <span className="arrow" aria-hidden>
              ↗
            </span>
          </a>
          <a href="https://www.instagram.com/physiquebydiogo" target="_blank" rel="noopener" className="btn btn-ghost">
            Follow @physiquebydiogo
          </a>
        </div>
        <p className={styles.fine} data-up>
          Client result shown: 220 lbs to 157 lbs, body fat 30% to 9.5%, in 6 months. Results vary.
        </p>
      </div>
    </section>
  );
}
