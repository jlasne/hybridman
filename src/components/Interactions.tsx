"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/* Interactions ported from physiquebydiogo.com (js/main.js) with the same settings,
   so the two sites move the same way. Tune everything in ANIM. */
const ANIM = {
  lenis: { lerp: 0.09, wheelMultiplier: 1, touchMultiplier: 1.4 },
  reveal: { y: 24, duration: 0.9, ease: "power3.out", stagger: 0.08, start: "top 88%" },
  heroIntro: { y: 28, duration: 1.1, stagger: 0.12, delay: 0.15, ease: "power3.out" },
  heroParallax: { scaleFrom: 1.06, yPercent: 6 },
  parallax: { coach: 6 } as Record<string, number>,
  rules: { duration: 1.2, ease: "power2.inOut", stagger: 0.12 },
  pillars: { y: 20, duration: 0.8, stagger: 0.1, yMobile: 40, startMobile: "top 88%" },
  glowIn: { scrub: 0.6, start: "top 95%", end: "top 35%" },
  sheen: { start: "top 92%", end: "top 38%", scrub: 0.8 },
  wordmark: { y: 40, duration: 1, stagger: 0.05, ease: "power3.out" },
  heroClipMs: 8000, // fallback if a clip never fires "ended"
  heroFadeMs: 350, // keep in sync with .hero__clip transition
  heroLeaveMs: 900, // keep in sync with --hero-text-speed
};

const $ = <T extends Element = HTMLElement>(sel: string, ctx: ParentNode = document) => ctx.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, ctx: ParentNode = document) =>
  Array.from(ctx.querySelectorAll<T>(sel));

export default function Interactions() {
  useEffect(() => {
    const root = document.documentElement;
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) root.classList.remove("js-anim");
    const cleanups: (() => void)[] = [];

    /* ---------- Smooth scroll (Lenis) ---------- */
    let lenis: Lenis | null = null;
    gsap.registerPlugin(ScrollTrigger);
    if (!reduceMotion) {
      lenis = new Lenis({
        lerp: ANIM.lenis.lerp,
        wheelMultiplier: ANIM.lenis.wheelMultiplier,
        touchMultiplier: ANIM.lenis.touchMultiplier,
      });
      lenis.on("scroll", ScrollTrigger.update);
      const tick = (time: number) => lenis!.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
      cleanups.push(() => {
        gsap.ticker.remove(tick);
        lenis?.destroy();
      });
    }

    const header = $("[data-header]");
    const navToggle = $("[data-nav-toggle]");
    const navList = $("#nav-list");
    const headerOffset = () => (header?.offsetHeight || 0) + 16;

    function pageTop(el: HTMLElement) {
      const prev = el.previousElementSibling as HTMLElement | null;
      const box =
        getComputedStyle(el).position === "sticky" && prev ? prev.getBoundingClientRect().bottom : el.getBoundingClientRect().top;
      return box + window.scrollY;
    }
    function scrollToTarget(target: HTMLElement | 0) {
      if (lenis) lenis.scrollTo(target === 0 ? 0 : pageTop(target) - headerOffset(), { duration: 1.4 });
      else if (target === 0) window.scrollTo({ top: 0 });
      else target.scrollIntoView();
    }
    function closeNav() {
      if (!navToggle || !navList) return;
      navToggle.setAttribute("aria-expanded", "false");
      navList.classList.remove("is-open");
    }

    /* ---------- In-page anchors ---------- */
    const onAnchor = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href")!;
      if (id.length < 2) return;
      const el = id === "#top" ? 0 : $(id);
      if (el === null) return;
      e.preventDefault();
      closeNav();
      scrollToTarget(el);
      if (el !== 0) {
        el.setAttribute("tabindex", "-1");
        el.focus({ preventScroll: true });
        if (id === "#splits") setTimeout(() => $<HTMLInputElement>("#splits input[type=email]")?.focus({ preventScroll: true }), 1400);
      }
      history.replaceState(null, "", id);
    };
    document.addEventListener("click", onAnchor);
    cleanups.push(() => document.removeEventListener("click", onAnchor));

    /* ---------- Header: mobile menu + auto-hide ---------- */
    const onToggle = () => {
      if (!navToggle || !navList) return;
      const open = navToggle.getAttribute("aria-expanded") !== "true";
      navToggle.setAttribute("aria-expanded", String(open));
      navList.classList.toggle("is-open", open);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeNav();
    const onDocClick = (e: MouseEvent) => header && !header.contains(e.target as Node) && closeNav();
    navToggle?.addEventListener("click", onToggle);
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onDocClick);
    cleanups.push(() => {
      navToggle?.removeEventListener("click", onToggle);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onDocClick);
    });

    if (header) {
      // Shown at the top of the page and when the reader scrolls up, hidden while scrolling down.
      // Smooth scroll ends with tiny steps where the position barely moves: those must change nothing,
      // so the state only flips after a real move of THRESHOLD px in one direction.
      const THRESHOLD = 12;
      let lastY = window.scrollY;
      let turnY = lastY; // where the current scroll direction started
      let down = false;
      const onScroll = () => {
        const y = window.scrollY;
        if (Math.abs(y - lastY) < 1) return;
        const goingDown = y > lastY;
        if (goingDown !== down) { down = goingDown; turnY = lastY; }
        lastY = y;
        const active = document.activeElement;
        const keep = !!navList?.classList.contains("is-open") || (!!active && header.contains(active) && active.matches(":focus-visible"));
        if (y <= header.offsetHeight || keep) header.classList.remove("is-hidden");
        else if (down && y - turnY > THRESHOLD) header.classList.add("is-hidden");
        else if (!down && turnY - y > THRESHOLD) header.classList.remove("is-hidden");
      };
      if (lenis) lenis.on("scroll", onScroll);
      else window.addEventListener("scroll", onScroll, { passive: true });
      const onFocus = () => header.classList.remove("is-hidden");
      header.addEventListener("focusin", onFocus);
      cleanups.push(() => {
        window.removeEventListener("scroll", onScroll);
        header.removeEventListener("focusin", onFocus);
      });
    }

    /* ---------- Coach sticky height ---------- */
    const coach = $(".coach");
    if (coach) {
      const set = () => coach.style.setProperty("--coach-h", `${coach.offsetHeight}px`);
      set();
      const ro = new ResizeObserver(set);
      ro.observe(coach);
      cleanups.push(() => ro.disconnect());
    }

    /* ---------- Hero: one clip per part, title per clip ---------- */
    (function heroVideo() {
      const clips = $$<HTMLVideoElement>("[data-hero-clip]");
      const titles = $$(".hero__titles [data-hero-text]");
      const dotsWrap = $("[data-hero-dots]");
      if (!clips.length) return;
      const parts = titles.length || clips.length;
      let index = 0;
      let active = false;
      let timer = 0;

      clips.forEach((v) => {
        v.muted = true;
        v.defaultMuted = true;
        v.playsInline = true;
      });
      const layer = (v: HTMLVideoElement) => v.parentElement!;
      const load = (v: HTMLVideoElement) => {
        if (!v.getAttribute("src") && v.dataset.src) {
          v.preload = "auto";
          v.src = v.dataset.src;
        }
      };
      const play = (v: HTMLVideoElement) => v.play().catch(() => {});

      const dots = (dotsWrap ? Array.from({ length: parts }) : []).map((_, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "hero__dot";
        b.setAttribute("aria-label", `Show part ${i + 1} of ${parts}`);
        b.setAttribute("aria-current", i === 0 ? "true" : "false");
        b.addEventListener("click", () => go(i));
        dotsWrap?.appendChild(b);
        return b;
      });
      titles.forEach((el, n) => el.setAttribute("aria-hidden", n === 0 ? "false" : "true"));

      function show(i: number) {
        const prev = index;
        index = i;
        dots.forEach((d, n) => d.setAttribute("aria-current", n === i ? "true" : "false"));
        $$("[data-phone-screen]").forEach((sc, n) => sc.classList.toggle("is-on", n === i));
        titles.forEach((el, n) => {
          el.classList.toggle("is-active", n === i);
          el.setAttribute("aria-hidden", n === i ? "false" : "true");
          if (n === prev && n !== i) {
            el.classList.add("is-leaving");
            setTimeout(() => el.classList.remove("is-leaving"), ANIM.heroLeaveMs);
          }
        });
      }

      function schedule() {
        window.clearTimeout(timer);
        if (active && !reduceMotion) timer = window.setTimeout(() => go(index + 1), ANIM.heroClipMs);
      }

      function go(n: number) {
        const next = ((n % parts) + parts) % parts;
        if (next === index) return schedule();
        const prevV = clips[index];
        const v = clips[next];
        load(v);
        v.currentTime = 0;
        show(next);
        const inc = layer(v);
        const out = layer(prevV);
        inc.style.zIndex = "2";
        out.style.zIndex = "1";
        inc.classList.add("is-on");
        if (active) play(v);
        setTimeout(() => {
          out.classList.remove("is-on");
          prevV.pause();
          load(clips[(next + 1) % parts]);
        }, ANIM.heroFadeMs + 60);
        schedule();
      }

      clips.forEach((v, i) => {
        v.loop = false;
        v.addEventListener("ended", () => i === index && go(index + 1));
      });

      // Sideways swipe on touch screens changes the part
      const card = $("[data-hero]");
      let touch: { x: number; y: number } | null = null;
      const ts = (e: TouchEvent) => {
        touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      };
      const te = (e: TouchEvent) => {
        if (!touch) return;
        const dx = e.changedTouches[0].clientX - touch.x;
        const dy = e.changedTouches[0].clientY - touch.y;
        touch = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
      };
      card?.addEventListener("touchstart", ts, { passive: true });
      card?.addEventListener("touchend", te, { passive: true });

      if (reduceMotion) {
        clips[0].pause();
        return;
      }
      const setActive = (on: boolean) => {
        active = on;
        if (on) {
          play(clips[index]);
          load(clips[(index + 1) % parts]);
        } else clips[index].pause();
        schedule();
      };
      const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { threshold: 0.05 });
      const media = $("[data-hero-media]");
      if (media) io.observe(media);
      const onVis = () => !document.hidden && active && play(clips[index]);
      document.addEventListener("visibilitychange", onVis);
      cleanups.push(() => {
        io.disconnect();
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", onVis);
        card?.removeEventListener("touchstart", ts);
        card?.removeEventListener("touchend", te);
        dots.forEach((d) => d.remove());
      });
    })();

    /* ---------- Scroll animations (GSAP) ---------- */
    if (!reduceMotion) {
      const ctx = gsap.context(() => {
        if (header) gsap.from(header, { opacity: 0, duration: 0.9, ease: "power2.out" });
        gsap.fromTo(
          "[data-hero-intro]",
          { y: ANIM.heroIntro.y, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: ANIM.heroIntro.duration,
            ease: ANIM.heroIntro.ease,
            stagger: ANIM.heroIntro.stagger,
            delay: ANIM.heroIntro.delay,
          },
        );

        gsap.fromTo(
          "[data-hero-media]",
          { scale: ANIM.heroParallax.scaleFrom },
          {
            scale: 1,
            yPercent: ANIM.heroParallax.yPercent,
            ease: "none",
            scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
          },
        );

        ScrollTrigger.batch("[data-reveal]", {
          start: ANIM.reveal.start,
          once: true,
          onEnter: (els) =>
            gsap.fromTo(
              els,
              { y: ANIM.reveal.y, opacity: 0 },
              {
                y: 0,
                opacity: 1,
                duration: ANIM.reveal.duration,
                ease: ANIM.reveal.ease,
                stagger: ANIM.reveal.stagger,
                overwrite: "auto",
                clearProps: "transform",
              },
            ),
        });

        $$("[data-parallax]").forEach((el) => {
          const amount = ANIM.parallax[el.dataset.parallax ?? ""] ?? 6;
          const section = (el.closest("section") || el.parentElement) as HTMLElement;
          const range =
            section.classList.contains("coach") && section.nextElementSibling
              ? { trigger: section.previousElementSibling, start: "bottom bottom", endTrigger: section.nextElementSibling, end: "top top" }
              : { trigger: section, start: "top bottom", end: "bottom top" };
          gsap.fromTo(el, { yPercent: -amount }, { yPercent: amount, ease: "none", scrollTrigger: { ...range, scrub: true } });
        });

        gsap
          .matchMedia()
          .add("(min-width: 769px)", () => {
            if (!$(".app__panel")) return;
            gsap.from("[data-pillar]", {
              y: ANIM.pillars.y,
              opacity: 0,
              duration: ANIM.pillars.duration,
              ease: "power3.out",
              stagger: ANIM.pillars.stagger,
              clearProps: "transform,opacity",
              scrollTrigger: { trigger: ".app__panel", start: "top 75%", once: true },
            });
          })
          .add("(max-width: 768px)", () => {
            $$("[data-pillar]").forEach((card) => {
              gsap.from(card, {
                y: ANIM.pillars.yMobile,
                opacity: 0,
                duration: ANIM.pillars.duration,
                ease: "power3.out",
                clearProps: "transform,opacity",
                scrollTrigger: { trigger: card, start: ANIM.pillars.startMobile, once: true },
              });
            });
          });

        // Gradient glows light up with the scroll (and switch off when scrolling back up)
        [
          [".app__glow", ".app"],
          [".early__glow", ".nl"],
          [".footer__glow", ".footer"],
        ].forEach(([glow, section]) => {
          if (!$(glow)) return;
          const end = section === ".footer" ? "bottom bottom" : ANIM.glowIn.end;
          gsap.fromTo(
            glow,
            { "--reveal": 0, opacity: 0 },
            { "--reveal": 1, opacity: 1, ease: "none", scrollTrigger: { trigger: section, start: ANIM.glowIn.start, end, scrub: ANIM.glowIn.scrub } },
          );
        });

        // A blue/lime light band crosses each title as it scrolls into view
        root.classList.add("js-sheen");
        $$("[data-sheen]").forEach((title) => {
          const inCoach = title.closest(".coach");
          let range: ScrollTrigger.Vars = { trigger: title, start: ANIM.sheen.start, end: ANIM.sheen.end };
          if (inCoach && inCoach.previousElementSibling) {
            range = { trigger: inCoach.previousElementSibling, start: "bottom 45%", end: "bottom top" };
          }
          gsap.fromTo(
            title,
            { backgroundPosition: "100% 0" },
            { backgroundPosition: "0% 0", ease: "none", scrollTrigger: { ...range, scrub: ANIM.sheen.scrub } },
          );
        });

        if ($(".races__list")) gsap.from("[data-rule]", {
          scaleX: 0,
          duration: ANIM.rules.duration,
          ease: ANIM.rules.ease,
          stagger: ANIM.rules.stagger,
          scrollTrigger: { trigger: ".races__list", start: "top 80%", once: true },
        });

        if ($("[data-vline]")) gsap.from("[data-vline]", {
          scaleY: 0,
          duration: 1.1,
          ease: "power3.inOut",
          scrollTrigger: { trigger: ".coach__row", start: "top 80%", once: true },
        });

        gsap.from("[data-wordmark] span", {
          yPercent: ANIM.wordmark.y,
          opacity: 0,
          duration: ANIM.wordmark.duration,
          ease: ANIM.wordmark.ease,
          stagger: ANIM.wordmark.stagger,
          scrollTrigger: { trigger: "[data-wordmark]", start: "top 95%", once: true },
        });

        // Signature: the gradient line draws left to right, then the tagline fades in
        if ($("[data-sig]")) {
          const sig = gsap.timeline({ scrollTrigger: { trigger: "[data-sig]", start: "top 90%", once: true }, delay: 0.35 });
          sig.from("[data-sig-rule]", { scaleX: 0, duration: 1.2, ease: "power3.inOut" })
             .from("[data-sig-tag]", { opacity: 0, y: 12, duration: 0.8, ease: "power3.out" }, "-=0.5");
        }
      });

      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh);
      document.fonts?.ready.then(refresh);
      cleanups.push(() => {
        window.removeEventListener("load", refresh);
        root.classList.remove("js-sheen");
        ctx.revert();
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
