// Settings every Hybridman paywall shares (spread into each paywalls/*/config.ts).
export const shared = {
  platforms: ["ios", "android"],
  background: "#0C0D0E", // Superwall needs a hex literal here (the build warns; keep it equal to --bg in design/tokens.css)
  presentation: { style: "fullscreen" },
  insets: { top: "none", bottom: "none" }, // full-bleed photo; the sheet pads itself with --sw-safe-area-inset-bottom
  postPurchase: "dismiss",
  featureGating: "nonGated", // nobody is blocked: "Continue free for now" always closes it
} as const;
