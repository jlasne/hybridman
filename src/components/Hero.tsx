"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import WaitlistInline from "./WaitlistInline";
import styles from "./Hero.module.css";

type Clip = {
  src: string;
  poster: string;
  tag: "Muscles" | "Miles";
  label: string;
};

const CLIPS: Clip[] = [
  { src: "/media/lunge.mp4", poster: "/media/lunge.jpg", tag: "Muscles", label: "Sandbag lunge" },
  { src: "/media/run.mp4", poster: "/media/run.jpg", tag: "Miles", label: "Treadmill tempo" },
  { src: "/media/row.mp4", poster: "/media/row.jpg", tag: "Miles", label: "Row 1,000 m" },
];

const CYCLE_MS = 3600;

export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  // Cycle the spotlight across the three clips
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setActive((i) => (i + 1) % CLIPS.length), CYCLE_MS);
    return () => clearInterval(id);
  }, []);

  // Intro, scroll parallax and pointer tilt
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const mm = gsap.matchMedia(el);
    if (!reduce) {
      mm.add("(min-width: 961px)", () => {
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.from("[data-line] > span", { yPercent: 110, duration: 1.3, stagger: 0.09 }, 0.15)
          .from("[data-fade]", { y: 24, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.55)
          .from(
            "[data-card]",
            { clipPath: "inset(100% 0% 0% 0% round 20px)", y: 60, duration: 1.5, stagger: 0.12 },
            0.3,
          )
          .from("[data-glow]", { opacity: 0, scale: 0.8, duration: 2.2 }, 0);

        // Cards drift at different speeds while the hero scrolls away
        gsap.utils.toArray<HTMLElement>("[data-card]").forEach((card, i) => {
          gsap.to(card, {
            yPercent: [-14, -26, -8][i] ?? -12,
            ease: "none",
            scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true },
          });
        });
        gsap.to("[data-headline]", {
          yPercent: -18,
          opacity: 0.25,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top top", end: "bottom top", scrub: true },
        });
      });

      mm.add("(max-width: 960px)", () => {
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.from("[data-stackwrap]", { opacity: 0, scale: 1.08, duration: 2 }, 0)
          .from("[data-line] > span", { yPercent: 110, duration: 1.3, stagger: 0.09 }, 0.2)
          .from("[data-fade]", { y: 24, opacity: 0, duration: 1.1, stagger: 0.08 }, 0.6);
      });
    }
    const ctx = { revert: () => mm.revert() };

    // Pointer-driven tilt on the video stack (desktop only)
    const stack = el.querySelector<HTMLElement>("[data-stack]");
    const glow = el.querySelector<HTMLElement>("[data-glow]");
    const onMove = (e: PointerEvent) => {
      if (reduce || e.pointerType !== "mouse" || !stack) return;
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      gsap.to(stack, { rotateY: x * 8, rotateX: -y * 6, duration: 1.2, ease: "power3.out" });
      if (glow) gsap.to(glow, { x: x * 120, y: y * 60, duration: 1.6, ease: "power3.out" });
    };
    window.addEventListener("pointermove", onMove);

    return () => {
      window.removeEventListener("pointermove", onMove);
      ctx.revert();
    };
  }, []);

  const tag = CLIPS[active].tag;

  return (
    <section ref={root} className={styles.hero} aria-label="Hybridman: Muscles & Miles">
      <div className={styles.glow} data-glow aria-hidden />
      <div className={styles.grain} aria-hidden />

      <div className={styles.inner}>
        <div className={styles.copy} data-headline>
          <p className="eyebrow" data-fade>
            The hybrid training app <span className={styles.dot} /> by PHYSIQUE by Diogo
          </p>

          <h1 className={styles.title}>
            <span className={styles.line} data-line>
              <span className={tag === "Muscles" ? styles.on : styles.off}>Muscles</span>
            </span>
            <span className={styles.line} data-line>
              <span>
                <em className={`serif gradient-text ${styles.amp}`}>&amp;</em>{" "}
                <span className={tag === "Miles" ? styles.on : styles.off}>Miles.</span>
              </span>
            </span>
          </h1>

          <p className={styles.lede} data-fade>
            Lift heavy. Run far. One plan for both, built for men 35+ on the PHYSIQUE Hybrid
            Method<sup>®</sup>. Every session tells you why it&rsquo;s there.
          </p>

          <div data-fade>
            <WaitlistInline />
          </div>

          <p className={styles.coach} data-fade>
            Want a coach right now?{" "}
            <a href="https://www.physiquebydiogo.com/" target="_blank" rel="noopener">
              Train 1:1 with Diogo <span aria-hidden>↗</span>
            </a>
          </p>
        </div>

        <div className={styles.stackWrap} data-stackwrap>
          <div className={styles.stack} data-stack>
            {CLIPS.map((c, i) => (
              <div key={c.src} data-card className={styles.cardSlot}>
              <figure
                className={`${styles.card} ${i === active ? styles.cardActive : ""}`}
                onMouseEnter={() => setActive(i)}
              >
                <video
                  src={c.src}
                  poster={c.poster}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-hidden
                />
                <figcaption>
                  <span className={styles.cardTag}>{c.tag}</span>
                  <span className={styles.cardLabel}>{c.label}</span>
                </figcaption>
              </figure>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
