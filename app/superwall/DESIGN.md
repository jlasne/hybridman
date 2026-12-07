# Hybridman paywall design

Read before changing a paywall here. The source of truth is the app: `app/src/styles.css` (tokens) and
`app/src/screens/paywall.css` (the in-app paywall). `design/tokens.css` copies the values this project needs, because a
Superwall project must build on its own. Change both together.

- Ground `--bg` near-black, grey cards, white ink. Dark only.
- Lime (`--lime`) is the one button. Cyan (`--cyan`) is the chosen plan, the "Save" badge, eyebrows and the goal line.
- Titles: Archivo condensed, uppercase. The date or length in the italic serif. Body: Hanken Grotesk.
- Store rules: the billed amount is the big price; the monthly equivalent is small and white; the fine print follows the
  chosen plan; Restore, Terms and Privacy are always on screen.
- Copy: short sentences, numbers over adjectives, no em dashes, no fake reviews, timers, scarcity or trial.
- Privacy: the paywall only reads the placement params listed in `components/goal.ts`. No name, no date, no body,
  lift or run numbers: those never leave the phone.
