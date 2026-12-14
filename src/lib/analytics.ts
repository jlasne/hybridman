// PostHog web analytics, main pages only (EU cloud, no cookies).
// Every page under /letters/ and /resources/ sends nothing: Search Console measures those.

// Public project key: PostHog keys starting with "phc_" are meant to ship in the browser.
export const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "phc_A7xTX49GCzMjox2ciB4TCkbDQinncJZr2scz8miYAi4H";

/** True for the 3 main pages we measure: /letters, /resources and /races. */
export function isTrackedPath(path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  return p === "/letters" || p === "/resources" || p === "/races";
}

type PH = { capture: (event: string, props?: Record<string, unknown>) => void };

/** Send a custom event. Does nothing on untracked pages or before PostHog has loaded. */
export function track(event: string, props?: Record<string, unknown>) {
  if (typeof window === "undefined" || !isTrackedPath(window.location.pathname)) return;
  const ph = (window as unknown as { __ph?: PH }).__ph;
  ph?.capture(event, props);
}
