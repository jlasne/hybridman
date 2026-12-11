"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { POSTHOG_KEY, isTrackedPath, track } from "@/lib/analytics";

let started = false;

/** Loads PostHog the first time a visitor is on a main page. Visitors who only read articles never load it. */
export default function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    if (started || !POSTHOG_KEY || !isTrackedPath(pathname)) return;
    if (!/(^|\.)hybridman\.app$/.test(window.location.hostname)) return; // keep local and preview visits out
    started = true;
    import("posthog-js").then(({ default: posthog }) => {
      posthog.init(POSTHOG_KEY, {
        api_host: "/ingest", // proxied through our own domain (vercel.json rewrites, served by worker/index.js)
        ui_host: "https://eu.posthog.com",
        persistence: "memory", // no cookies, no local storage: no consent banner needed
        capture_pageview: "history_change",
        capture_pageleave: true,
        autocapture: true,
        disable_session_recording: true,
        disable_surveys: true,
        person_profiles: "identified_only",
        // Drop anything sent while the visitor is on an article or a long guide
        before_send: (event) => (event && isTrackedPath(window.location.pathname) ? event : null),
      });
      (window as unknown as { __ph?: typeof posthog }).__ph = posthog;
    });
  }, [pathname]);

  // Tool use: 1 event per tool page view, on the first input or click inside the tool
  useEffect(() => {
    const m = pathname.match(/^\/resources\/tools\/([^/]+)/);
    if (!m) return;
    const tool = m[1];
    let sent = false;
    const onUse = (e: Event) => {
      if (sent || !(e.target instanceof Element) || !e.target.closest("[data-tool]")) return;
      sent = true;
      track("tool_used", { tool });
    };
    document.addEventListener("input", onUse, true);
    document.addEventListener("click", onUse, true);
    return () => {
      document.removeEventListener("input", onUse, true);
      document.removeEventListener("click", onUse, true);
    };
  }, [pathname]);

  return null;
}
