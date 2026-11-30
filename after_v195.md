# The Infinite End: what changed after v1.95

On Nov 30 2026 Shawn put v1.95 back on /infiniteendtest as the gold version. Everything below came after it. None of it is in the test page now; all of it is kept in the source (branch `src/ie-test-v2.15`, plus later work in progress), so any item can be brought back on top of v1.95 one at a time.

Most items had a TEST-panel switch (open the page with `?test`).

## Fixes (things that were wrong)
- **v1.97 · Click clears messages:** a click closes an open message panel and clears the HUD tip and radio lines.
- **v2.12.1 / v2.15 · Targeting while on the road:** pointing at something didn't lock it while you rode the road (a v2.12 bug). Fixed: it locks in about 4.5 s while riding, 3 s otherwise.
- **v2.15 · Reds and oranges:** warm systems were greyed and pulled toward rose. They now keep their colour, and half of all systems are warm, crimson through gold.
- **v2.16 · Overlapping text:** the offer prompt sat on top of the tip; the centre lines now stack.

## Road (racing line)
- **v1.97 · Look:** smooth rails, ribs, triangulated surface, posts; middle-button pull onto the road.
- **v1.98 · Width, gravity, reward:** road twice as wide; gravity toward the centre; purple spice and credits for staying on.
- **v2.02 · See-through up close:** the road fades slightly near the ship.
- **v2.12 · Road stays while you ride:** the target holds while you're on the road, so the road isn't rebuilt under you.
- **v2.13 · Road merge setting:** quick by default, gentle 25–100% in Settings → Flight.
- **v2.14 · Futuristic road:** light pulses up the rails, chasing chevrons, a glowing centre lane.
- **v2.18 (not deployed) · Comfortable ride:** the smoothest line inside the road, sideways g capped (0.8 g throttle, 1.5 g boost) and eased in; with a menu open the road redraws from you and keeps you on it.

## Mouse play
- **v1.99 · Menu mouse rule:** in menus, left click closes and right click accepts.
- **v2.00 · No rear view:** middle mouse no longer gives rear view.
- **v2.16 · Middle click does what F does:** accept offers, hail, open the gate, trade. In panels the wheel moves the highlight and middle or right click picks. Prompts say "MIDDLE CLICK / F".
- **v2.17 (not deployed) · Middle button by speed:** boosting, it's the guide onto the road; at throttle it opens a Tools menu.

## Gameplay
- **v1.99 · Ram rich rocks:** ramming a rich rock at speed cracks it for 2 gems, fewer than lasering.
- **v2.01 · Smart auto target:** targets the next important thing (attacker, job, bounty, station when the hold fills, unscanned things) instead of always the gate.

## Look
- **v2.10 · Cockpit lights:** the cockpit glow follows the HUD colour.
- **v2.13–v2.14 · Advanced graphics lab:** Settings tab with demo 1.07's filter stack and 15 effects, all off by default; five presets (Realism, Cinematic, Holo, Cel / Anime, Off). Glow off now skips its passes.

## Settings, site and radio
- **v1.96 · Play counter:** the station play counter (needs site PR #234, never merged).
- **v2.06 · Your settings as defaults:** Shawn's settings are the defaults for new players.
- **v2.07 · Cockpit off by default:** on the test page only.
- **v2.08 · Public facing:** no test tools without `?test`; "Support the project and the artist · shawn@ikosagon.com".
- **v2.09 · Ancient Clash tab and bug email:** an "Ancient Clash" console tab (coming soon) and a "Report a bug" email template.
- **v2.04 → v2.11 · Radio:**
  - The radio was briefly instrumental only, then all songs came back.
  - The /api/radio?vocals=0 option still exists on the site.
  - The live /infiniteend is on the full list.

## Rolled back along the way
- **v2.03:** wheel road/target/music and wheel throttle (Shawn went back to v2.02).
