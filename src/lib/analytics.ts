// PostHog web analytics, main pages only (EU cloud, no cookies).
// Articles (/letters/<slug>) and long guides (/resources/<category>/<slug>, except tools) send nothing.

// Public project key: PostHog keys starting with "phc_" are meant to ship in the browser.
export const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "phc_A7xTX49GCzMjox2ciB4TCkbDQinncJZr2scz8miYAi4H";

/** True for the main pages we measure: home, resources hub and categories, the 3 tools, the race calendar. */
export function isTrackedPath(path: string): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/letters" || p === "/races" || p === "/resources") return true;
  if (/^\/resources\/[^/]+$/.test(p)) return true; // category pages
  if (/^\/resources\/tools\/[^/]+$/.test(p)) return true; // the 3 tools
  return false;
}

type PH = { capture: (event: string, props?: Record<string, unknown>) => void };

/** Send a custom event. Does nothing on untracked pages or before PostHog has loaded. */
export function track(event: string, props?: Record<string, unknown>) {
  if (typeof window === "undefined" || !isTrackedPath(window.location.pathname)) return;
  const ph = (window as unknown as { __ph?: PH }).__ph;
  ph?.capture(event, props);
}
