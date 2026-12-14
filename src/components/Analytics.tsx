"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { POSTHOG_KEY, isTrackedPath } from "@/lib/analytics";

let started = false;

/** Loads PostHog the first time a visitor is on a main page. Visitors who only read letters or resources never load it. */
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
        // Drop anything sent once the visitor is on a letter or a resource page
        before_send: (event) => (event && isTrackedPath(window.location.pathname) ? event : null),
      });
      (window as unknown as { __ph?: typeof posthog }).__ph = posthog;
    });
  }, [pathname]);

  return null;
}
