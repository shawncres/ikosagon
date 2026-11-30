# The Infinite End: QA log

Shawn's QA findings, logged one by one. Round 1 (v1.19) went to Grok as the brief for v1.20–v1.24; v1.23 was kept, v1.24 rolled back. Round 2 is against v1.23/v1.24.

## QA round 1 (2026-11-19, test build 1795118420-ff01, mislabelled v1.18; should have been v1.19)

### 0. Version label not incremented
The build under test still shows v1.18. Claude should have bumped `BUILD` to v1.19 when it handed over this round. Fix: the next build is labelled v1.20 (covering this round plus the QA fixes), and every hand-off from now on gets a new number.

### 1. Planets: spacing, scale and look
Seen at Erebus Wreck Field, Outer Marrakesh (yellow star).
- **Too close together:** planets are generated bunched up, sometimes overlapping on screen (a ringed giant with two smaller planets nearby).
- **Size doesn't match distance:** two planets that look the same size on screen show very different distances in the HUD when targeted. Apparent size should follow real size ÷ distance, so similar-looking planets at very different ranges reads as wrong.
- **Too similar:** the planets share the same blotchy patterning and colour treatment.
- **Grainy, not vibrant:** surfaces look noisy and washed out ("grainy and crappy") rather than rich and striking.
- Also seen in the same screenshot (Claude's note, for Shawn to confirm): the ring system shows rainbow moiré/aliasing streaks, and large rocks drift across the HUD's target and distance readout.

### 2. Planet entry: the ship flips into level flight too abruptly
Seen entering Cloud Tops, Quetzal (Outer Marrakesh).
- After passing through the cloud layer into a planet's gravity well, the auto-levelling snaps and flip-flops in awkward directions.
- Wanted: a gentle, continuous ease into level flight, like a plane settling into its approach. It should never swing the long way round or reverse direction mid-turn. Matters most in VR (no manual roll, nausea risk).

### 3. Encounter pop-ups fire as soon as you arrive
- Encounter panels (e.g. "On arrival … a patrol offers to look you over · Accept the inspection / Wave them off") appear almost immediately on entering a place.
- Wanted: encounters should be triggered by approaching their subject (the patrol ship, an NPC, a station), not by arrival itself.
- Claude's note, for Shawn to confirm: the "On arrival" row shows a stray dot where its number should be (the choices start at 2), and the panel covers the middle of the view.

### 4. No spice in planet atmospheres
- Spice blooms only appear in space near living creatures; inside a planet's atmosphere there is none.
- Wanted: spice to gather in atmospheres too (e.g. in cloud layers or around atmospheric life), so planets are worth flying in beyond the oxygen refill.

### 5. Warp gates sit above planets
Seen at Cloud Tops, Quetzal: the warp gate hangs in the sky 3.2 km away at 3.3 km altitude, with the planet surface behind it.
- Wanted: warp gates belong in open space, never inside or just above a planet's atmosphere.
- Claude's note, for Shawn to confirm: an asteroid also floats inside the atmosphere in the same shot.

### 6. Planets are always in daylight
- Every planet looks like it's midday, all the time.
- Wanted: a day/night cycle, so planets show a lit side and a night side (terminator, darkened surface, maybe city lights) from space, and skies that shift between day, dusk and night when you're below the clouds.

### 7. Objects pop in and out at the cloud/fog layer
- Approaching a planet, stations and other bodies suddenly vanish or appear as you pass through the fog layer.
- You can also crash abruptly into an object that pops in during that transition.
- Wanted: consistency across the transition. Options to weigh: don't place objects in or near the fog layer at all; fade objects with the fog instead of switching them; keep anything solid near the transition on both sides of it, so nothing appears in your path.

### 8. Game feels slower: simplify the cabin
- Cabin sizing is good now (keep it).
- The game doesn't feel as snappy as it once did. The cabin is the prime suspect (it was the last big addition to the frame, alongside this round's variety and NPC work).
- Wanted: a simpler cabin, futuristic and minimalist rather than retro, with less clutter, mainly to win back performance.
- Claude's note: measure before and after (cabin on/off, the new NPC behaviour tick, the extended giant-rock range) so the fix targets the real cost, not just the likeliest one.

### 9. A named enemy came back too soon, and was too easy
- A raider Shawn destroyed showed up again under the same name almost immediately after he left a planet's atmosphere, acting as if he remembered. It was far too soon to be believable.
- The fight was too easy: the ship seemed to have no shield.
- Likely causes (Claude, to verify when fixing):
  - Leaving an atmosphere respawns the place's NPCs, which also resets the fly-in timer to 45–85 s, so a known pilot can call almost straight away.
  - Raider names come from a short list, so a *different* raider can reuse a name you just killed. And a rival who returns is a new ship, built with basic raider stats.
- Wanted: rules for persistent characters, e.g.
  - Destroyed means dead: a pilot you kill never returns (or, if they survive, it's for a stated reason, such as ejecting, and it costs them).
  - A long cooldown before any known pilot reappears: a minimum real time *and* travel (other places or systems visited), longer still for enemies.
  - Names are unique while their owner is alive or recently dead.
  - A returning rival is stronger and better equipped each time (shields, more hull, wingmen), and says why they're back.
  - No hostile fly-ins right after an atmosphere exit, a jump or a fight.

### 10. Enemy destruction sounds like a bubble pop
- Destroying an enemy plays a weird pop rather than an explosion.
- Wanted: a weighty kill sound: a low boom with debris crackle and a short tail, scaled by ship size and distance, sitting under the music.

### 11. No feedback when you take damage
- There's no HUD indication when the ship is hit.
- Wanted: clear hit feedback: the hull and shield bars flash, a direction cue shows where the fire is coming from, and the dashboard elements flicker or flash when damaged (Shawn likes this idea), getting worse as hull drops.

### 12. Aux console screen: possible slowdown, and a better full-screen mode
- The small dash console screen may be adding to the slowdown (it's redrawn while you fly).
- Wanted: the small screen stays cheap while idle (rarely updated, or a static flicker), and the full display only loads when activated. When opened, it takes the place of the HUD, like a widescreen TV, instead of drawing on top of everything.

### 13. Is every player's universe new? (question answered, two gaps logged)
- Answer: yes. Each new save gets its own random universe seed (about 4.3 billion possibilities), so names, systems, places, fields, skies and NPCs differ for every player. Since this round, each place's field layout, rocks, nebula and sky are also seeded from it.
- Gap 1: there is no "New game" option. A player keeps one universe until the build number changes; they can't start a fresh one themselves.
- Gap 2 (Claude, important before more store releases): bumping the build number wipes every player's save and gives them a new universe. That's fine while testing, but on the Quest store every update would erase paying players' progress. Wanted: separate "new universe" from "new version": keep saves across updates (migrating them), and give players a New game / new universe button instead.
- **Decision (Shawn, 2026-11-19): a new version must no longer destroy a player's progress.** Saves carry across updates (migrated as needed); a fresh universe only when the player chooses to start fresh (a New game / new universe option, with a confirmation). Applies from the next build, v1.20: it reads existing v1.18/v1.19 saves rather than wiping them.
- Finite parts to deepen later: the name lists and encounter text are fixed tables, so on a long playthrough repeats will show (see finding 9 on names).

## QA round 2 (2026-11-22, Shawn's notes on Grok's v1.24; rolled back to v1.23)

Fixed in v1.25 (built from v1.23 + v1.24's cabin and planet shaders, written into the source rather than patched at runtime):
- **R2-1 Planet entry still abrupt** (repeat of round 1 #2): flying straight at a planet ends up facing a different way after the fog. Shawn: smooth it, maybe show thrusters slowing you, keep physics continuous. → v1.25 enters the sky at the dive angle and bank you had toward the planet (hidden by the cloud veil), then eases level over ~9 s with an "Atmospheric entry · thrusters easing you level" note.
- **R2-2 Target box missing** when the target is in view (the arrow works). Make it thinner and more subtle. → v1.25 always draws the HUD box (the world-space bracket from v1.23 was dropped), lines half as thick, smaller centre mark.
- **R2-3 Weapon name cut off** ("MINING LASER" sits on the HUD frame line). → moved beside the weapons bar, inside the frame.
- **R2-4 Invert pitch feels reversed.** → for gamepad and Quest sticks, "off" now means pull back to climb (flight-stick convention). Mouse and keyboard unchanged. Shawn to confirm on his devices.
- **R2-5 Close stars: the glow looks like a solid bubble** (hard edge). → the corona now fades to zero smoothly over a wider radius.
- **R2-6 Hold full: ore keeps being pulled in but never taken.** → refused ore is pushed off and left alone for 10 s; the pull stops.
- **R2-7 The Silence encounter keeps appearing.** → events are weighted and never repeat back to back; the Silence at most once per 40 min of flying and 4 jumps.

Backlog / larger work (not in v1.25):
- **R2-8 Creatures look rudimentary** (v1.24): purple colouring that shouldn't be there, fins not attached, shapes unreadable ("can't even tell what this is"). Wanted: many more creative body plans (Shawn: "millions of types of jellyfish yet we only have this"), aberrations in the spirit of his references (a writhing, tendrilled cosmic horror; organic, smoky, fiery), with real attachment of parts.
- **R2-9 Star surfaces up close:** wanted granular, fiery surfaces like his reference images when you approach a star.
- **R2-10 Clipping into freighters:** you can fly into big ships, see their insides, and the outer texture looks odd. Wanted: collision with large ships/stations, and better hull texturing.
- **R2-11 PS5 / general controller mapping:** complete it ("fun as heck, we almost have perfect gameplay").
- **R2-12 Distant titan battle (backlog idea):** "unicrons" (planet-sized titans) fighting slowly in the background. A future card-game's characters rendered as a stereoscopic dynamic "video feed" of a huge distant battle that you can fly toward like a planet; as you close in, the fight drifts off to another corner of the sky. Characters split into two fields at range and merge during close clashes.
- **R2-13 Variety still feels low** ("I thought we had variety??"): the same things keep appearing. Ties into R2-7 and R2-8, and into the round 1 variety finding.

## QA round 3 (2026-11-22, v1.25 test build) — clean-up bugs

### R3-1 Panel number keys are off by one
- Observation panel at Istanbul Hub ("Ship's log" text row, then 1 · Follow it up, 2 · Carry on): pressing **2** chose **Follow it up** (shown as 1).
- Likely cause (to verify): the unnumbered text row at the top ("Ship's log", "On arrival") still counts as item 0 for the keys, while the on-screen numbers skip it. Same root as round 1's stray dot on "On arrival" (#3).
- Fix: number keys and labels must come from the same list of choosable rows; info rows get no number and no key.

### R3-2 Flying toward a planet no longer targets it, so you can't start planetary entry
- Shawn: pointing at a planet and flying toward it doesn't make it the target, so light drift / entry never starts. His own read: "maybe it's just the targeting".
- Checked (Claude): planets are still in the target list (2–3 per place, identical in v1.23 and v1.25), and the auto-target code is unchanged: hold a target within ~10° of the nose for 3 s while moving (speed ≥ 15 or boosting), unless the current target is nearer the centre. Drift then needs that planet targeted, the nose within ~8°, full boost, and the planet within 12 radii.
- Likely causes to check: since v1.21 most planets are tiny realistic dots (see R3-3), so they're hard to hold in a 10° cone and they start ~1000 radii away (a long boost before drift engages); the warp gate can keep priority while it's also roughly ahead; and gas giants or airless worlds may have no sky to enter ("no air to fly in").
- Wanted: pointing at a planet reliably targets it (show a "TARGETING…" cue while it locks), and it's clear how to begin entry from there.

### R3-3 Almost no planets or close stars appear
- Shawn: very few planets and close stars now. Glad they're no longer unrealistically crowded, "but none is not the answer".
- Checked (Claude): this is not a v1.25 change. The same 12 places give identical results in v1.23 and v1.25. Since Grok's v1.21, planet sizes are physically scaled: of ~3 planets per place, typically only the place's own planet is large (0.3–0.6 rad); the rest render as dots of 0.001–0.02 rad. Close stars showed in 1 of 12 places (the old rate was ~32%; it now also excludes places with a headline feature).
- Wanted: a middle ground: most places should show at least one planet of real presence, others visible as discs rather than dots, spacing still realistic; and close stars back to roughly one place in three or four.

### R3-4 Feature: real star systems, day/night, and seamless descent to the surface (design request)
Shawn, 2026-11-22:
- Planets orbit at least one star, sit in one general "side" of it, and their day/night follows that star (lit side faces it).
- Getting close to a planet should make its fidelity build up gradually: from space, to the atmosphere layer, to canyons and relief, then vegetation, with a real sense of scale and speed. The aim is to eventually land.
- From afar, planets and atmospheres need a colour language that makes sense physically without losing generation variety. References: No Man's Sky, Elite Dangerous, Star Citizen. Must stay performant (Quest).
- First step: a first pass to prove it can be done, then add detail over time.
- Claude's plan for this is in the backlog ("Planets: physics, colour language, seamless descent").

### Round 3 status in v1.26 (2026-11-22)
- R3-1 fixed: number keys pick the n-th choosable row (text rows have no number).
- R3-2 fixed (to confirm in play): planets lock on within ~17° of the nose after 1.5 s, with a "Locking on …" cue.
- R3-3 fixed: planets lie on one arc beside the star; each place has one planet with presence (0.11–0.25 rad) and the others as small discs (≥0.026 rad), well apart; close stars in ~36% of places (a headline feature yields to the star).
- R3-4 first pass: planets lit from the star's real position (true phases); atmosphere colour from air type × star colour, carried from limb to planet-side haze; planet-side day/night from where you came down; below the cloud deck: real terrain (rings of decreasing detail, ~21k vertices), ridges, canyons, beaches, snow, seas on ocean worlds, lava in canyon floors on lava worlds, trees near the ground, a cloud ceiling overhead, ground collision and true altitude. Gas giants keep the cloud-tops flight. Not yet: landing, seamless orbit-to-ground (the swap at the deck is still hidden by the veil), biome variety beyond the world type.

## QA round 4 (2026-11-22, v1.26) — fixed in v1.27
- R4-1 Glow around stars and planets looked like a perfect sphere: big-star halos ended at a hard cut-off (now fade to zero first); planet air glow ran all the way round the night side (now only where the star lights it, plus a forward glow when backlit); planet halo tail fades out.
- R4-2 Space-to-orbit transition janky: the planet now fills the view before the air closes in (veil from 0.2 radii, handoff at 0.05), and the veil takes the planet's air colour, not white.
- R4-3 No huge ships or space creatures in a planet's sky: capital ships, leviathans, fauna layers, space creatures, dust lanes all held back in atmospheres.
- R4-4 Taller atmosphere, bigger cloud layer: arrival in upper orbit at 28 km above the ground (sky near-black, the blue limb below), a thick patchy cloud deck from 9 to 12.5 km, below it the ground. Leaving needs a climb back above the cloud tops (a "km to go" note shows the way).
- R4-5 Terrain: grand mountain ranges (ridged multifractal gathered into long belts, peaks ~4 km), canyons kept to the lowlands; ground colours use the same formulas as the planet seen from orbit; a real day sky below the deck (pale horizon, deeper overhead), dusk toward the sun, stars at night.
- R4-6 Colour and time consistency: the star's colour from space is carried down into the planet's sky; the local time comes from where you came down relative to the star.

## QA round 5 (2026-11-22, v1.27) — fixed in v1.28
- R5-1 Close star HUGE (a blue giant filled the view): close stars now 2–6° across (giants 6–10°, was 15–22°) and in ~26% of places (was 36%).
- R5-2 Planet couldn't be approached (target read 0.0 Mm): airless worlds now say so ("· NO AIR" on the target, "NO ATMOSPHERE · ORBIT ONLY" near them) and light drift holds orbit at ~1.2 radii instead of stopping at the surface. Only worlds with air can be flown down into.
- R5-3 Too many huge starships: capital ships at the gate in ~30% of places (was every place) and ~10× rarer in the field; alien hulls and leviathans likewise ~6–8× rarer, and only sometimes at the arrival point.

## QA round 6 (2026-11-22, v1.28) — fixed in v1.29
- R6-1 Couldn't go back into an atmosphere after leaving: re-entry only worked through light drift (boost held ~6 s with the planet targeted), and leaving switched the target to the gate. Now the planet stays targeted after you climb out, and throttling toward a world with air within ~8 radii starts the approach by itself (boost still faster).
- R6-2 Orbit transitions still abrupt: cloud wisps in the air's colour stream past whenever you pass through the veil (both ways), and the entry veil thins over longer.
- R6-3 Weather, not space dust, in planet skies: space dust motes, dust lanes and ion storms are gone from skies with ground; each sky has weather from its seed and world type (rain on temperate/jungle worlds, snow on ice worlds, dust storms on deserts, ash on lava worlds).
- R6-4 Hull damage "always": ion storms were spawning in most planet skies, centred near where you arrive, at 9% per strike. Storms are now space-only and further from the arrival point; every hull hit names its cause (impact, ion storm strike, weapons fire, ground contact).
- Still open (backlog): Shawn asked to study how other games time the planet approach (Elite's glide, No Man's Sky's seamless descent, Star Citizen's continuous planets) to make it fully seamless. v1.29 is a step; a true single continuous world remains the next big piece.

## v1.30 (2026-11-22): continuous planet MVP (Shawn: "lets do it… a solid MVP")
- The planet below you planet-side is drawn with the same function as the planet seen from space, at its true radius, in the same orientation (an entry-frame matrix maps the planet-side frame to the space frame) and lit by the same star. Other planets keep their places in the sky.
- Hand-off at the altitude you arrive at (28 km above the ground): no veil, no haze, no palette fade. Leaving: above 30 km and climbing you are back in space over the same point, at the same altitude, facing the same way, the planet still targeted.
- Planet distances show in km when close; "Throttle toward it to descend" / "Descending · throttle sets the pace" prompts.
- Known MVP limits: the surface seen from space is continent-scale, so the view right after hand-off is soft until the terrain fades in below the cloud deck; just after leaving, the space place's local objects (rocks, stations) still surround you; gas giants keep the old cloud-tops flight; the day turns slowly (one day ≈ 70 min).

## QA round 7 (2026-11-22, v1.30 "totally broken") — fixed in v1.31
Causes found and fixed:
- A white veil was still forced to full right after the hand-off (an old line after the entry code), washing out the whole frame, cockpit included.
- The planet-side place's own palette and nebula (made for the old painted sky) replaced the space sky: everything turned beige. Continuous hops now keep the space palette and nebula.
- The planet shader's limb haze, meant for seeing a planet from afar, covered the whole surface up close and from inside. It now fades out as you get close.
- No layer between orbit and the ground: the cloud deck is now drawn from above (the same pattern as its underside), coverage by world type, fading in over the first few km of descent; ground detail at three scales sharpens as you come down; the sky brightens with the air below ~25 km.
- Lighting differed between space and inside (space lit each planet from the viewer's direction). Each planet now has one fixed light from its star, used from far, near and inside.
- Approach too fast: close in (within 3 radii) light drift eases to half speed.
- Gas giants were still on the old veil-and-swap path: now continuous too, flying over the cloud tops with a pressure floor; altitude reads true.
- Target context: a line under the target names the world type and what you can do (air · can descend / fly the cloud tops / no air · orbit only).

## v1.32 (2026-11-22): No Man's Sky–like ratios and layers (Shawn: "get closer to these ratios… nail a better flow of transitions and add layers as necessary")
- Scale: planets are small enough to read as worlds (rocky ≈ 55–200 km radius, gas giants larger), so the curve and the limb show as you close in, as in NMS.
- Orbital approach: inside one radius, drift is capped at 3 km/s (6 with boost), with a tip and a HUD line ("ORBITAL APPROACH x KM/S"); the planet no longer rushes at you.
- Hand-off at 20 km true altitude (out at about 22 km and climbing). A re-entry burn plays: a few seconds of orange heat on the canopy, shake, and soft plasma glows streaming past.
- Layers from the top: black space with the curved limb (20 km) → blue creeping into the upper air (about 17 km) → full day sky (about 10 km) → cloud deck → under the deck: ranges, vegetation, weather, cloud ceiling.
- The terrain curves with the planet (it drops away toward the horizon), and the altitude HUD reads true height over the ground.
- Exit puts you over the point you are actually above now, at your true altitude.
- Fixed during testing: plasma sprites drew as hard orange squares; the upper air stayed space-black down to the deck; leaving reused the position from before the place switch; a stray comment broke the exit heading.
- To check in real play: the feel of the 3 km/s approach cap, the burn length (6 s), the star's coloured halo ring seen from inside the air (pre-existing, looks odd), and the soft surface right after hand-off.

## QA round 8 (2026-11-22, v1.32) — logging only, nothing changed yet

### R8-1 Loading screen sticks at 62% "Growing crystal…"
- Shawn: the loader often hangs at 62% and looks frozen. Wanted: it should visibly keep moving while the game loads, with finer-grained progress.
- Cause (Claude, from the code): right after the 62% step, every main shader is compiled in one block with no pause in between (rocks, crystals, life, sprites, sky, blur, light rays, composite, dash, cabin, ships). The sky shader has grown a lot with the planet work, and compiling on the main thread freezes the page, so neither the number nor any animation can update until it's all done.
- Fix ideas: a progress step per shader (62 → 64 → … → 80, each with its own line of text); yield a frame between compiles; use the browser's background shader compile (`KHR_parallel_shader_compile`) where available and poll it, so the bar moves while the GPU works; keep a small animation that doesn't depend on the main thread (a CSS animation on the loader) so it never looks dead; compile planet-only shaders (terrain, weather) lazily on first approach rather than at load.

### R8-2 Error flood: "getGamepads … disallowed by permissions policy"
- Seen in the artifact preview in Claude (confirmed by Shawn), at Terror Wreck Field (Tasmania Shrine): the on-screen error panel fills with the same uncaught SecurityError, over and over.
- Cause (Claude): the page is running inside a frame (the artifact preview / embed) whose permissions policy blocks gamepads. `readPad` checks only that `navigator.getGamepads` exists, then calls it every frame; in a blocked frame the call throws, so it throws ~60 times a second. Every throw also aborts the rest of that frame's pad code and spams the error panel (possibly costing frame time).
- Fix ideas: wrap the call in try/catch; on the first SecurityError, turn gamepad polling off for the session (one quiet console note, no on-screen error); keep keyboard/mouse/touch unaffected. On the site itself (ikosagon.com) this shouldn't happen unless it is embedded in an iframe without `allow="gamepad"`; the builder's test page should be checked for that too.

### R8-3 Closing the aux display (Tab, then Tab or Escape) drops you into the pause menu
- Shawn: opening the full-screen aux display with Tab and closing it again lands on the pause menu, which breaks immersion. Wanted: close straight back to flight.
- Cause (Claude, from the code): opening the aux display releases the mouse capture (`exitPointerLock`). The game treats any loss of mouse capture in flight as "the player pressed Escape" and opens the pause menu. Closing doesn't recapture the mouse, and with Escape the same key press can also fall through to the flight handler, which opens the menu when the mouse isn't captured.
- Fix ideas: mark the release as the aux display's own, so the pause menu doesn't open; on close, recapture the mouse (browsers allow it from that key press or click) and resume flight; stop Tab/Escape from reaching the flight handler once the aux display has handled them. Note: browsers may require a short gap before recapturing after Escape; if so, resume flight with a "click to take the stick" hint, not the pause menu.

### R8-4 Big ships and stations: blotchy splatter texture
- Seen at Pele Works (MC Brittany, yellow giant binary), the warp-gate station up close: every hull panel is covered in cream and pale-blue blotches like spilled paint, the flat faces read as untextured slabs, and some ring segments look see-through (stars and the ring behind show through).
- Likely cause (Claude, from the shader): the "lit windows" detail for big hulls is shaped by a noise texture, so instead of rows of small windows it lights irregular blobs, in warm and blue tones; it grows brighter and denser up close, which is exactly when it looks worst. The panel seams and plating are too faint at this scale to give the hull structure. The see-through look still needs checking (likely the bright window blobs plus bloom washing over the edges, or faces drawn without depth).
- Wanted (Claude's suggestion, for Shawn to confirm): real hull structure up close (panel lines, greebles, recessed bays), windows as small regular lit rows, a restrained paint scheme per faction, solid faces. Ties into R2-10 (clipping into freighters, odd outer texture) and the backlog's real ship generator.

### R8-5 New system: all three planets crowded into one view
- Seen at Volga Run (MC Brittany, yellow giant binary), v1.32: on arrival the ringed orange gas giant, the targeted ocean world MC-Anansi (2.7 Mm, small disc) and a big half-lit yellow world all sit in one view, bunched together, with space creatures and spice drifting in front of the big one. Repeat of round 1 #1 (planets too close together).
- Likely cause (Claude, to verify): v1.26 placed a system's planets on one arc beside the star (Shawn's "one general side" request), and that arc is too tight, so from many places all of them land inside one field of view. v1.32 then made planets much smaller without spreading their positions to match, so sizes vs distances read oddly again (the targeted world is a small dot while another fills a big part of the screen).
- Wanted: planets share the star's side of the sky but spread well apart (rarely more than one or two in a single view); apparent size consistent with real size and distance; re-check spacing at the v1.32 planet scale. Also check: "HOLD BOOST TO APPROACH" still shows, although throttling toward a world now starts the approach (v1.29).

### R8-6 A farther planet draws in front of a nearer one; planet night sides are see-through
- Seen at Volga Run (MC Brittany), approaching MC-Hypatia (desert world, 0.7 Mm): the small blue ocean world (MC-Anansi, 2.7 Mm in the previous shot, so further away) is drawn on top of Hypatia's disc instead of hidden behind it.
- Also in the same shot (Claude): Hypatia's night side is transparent: stars and the blue world show through it, so only the lit crescent looks solid, with a faint ring where the dark limb should be. Same "see-through" family as the hull issue in R8-4.
- Likely cause (Claude, to verify): the sky shader composites each planet by its own opacity, and the dark side comes out with near-zero opacity; planets are layered in list order rather than by distance, so a far one can land over a near one.
- Wanted: every planet disc fully opaque (night side dark, not clear), stars hidden behind it, and nearer planets always covering farther ones. Spreading planets apart (R8-5) makes overlaps rarer but doesn't fix the order.
- Also visible: a jellyfish swarm very close on the left, large enough to cover the speed and credits readouts; light drift reads 0.000 c while "Approaching MC-Hypatia".

### R8-7 The approached planet balloons too fast; other planets still draw over it
- Seen at Volga Run, approaching MC-Hypatia (desert, 0.1 Mm, "ORBITAL APPROACH 0.6 KM/S"): within moments of the previous shot (0.7 Mm) the planet goes from a mid-size disc to filling the whole view. Shawn: "got way too big too fast, unrealistically". Both the ringed gas giant and the small blue ocean world are drawn on top of it (confirms R8-6's ordering bug, this time with a planet right in front of you).
- Likely cause (Claude): the approach speed only steps down in tiers (full drift → slower within 3 radii → 3 km/s cap within 1 radius), but a planet's apparent size grows with 1/distance, so the last stretch explodes on screen. No Man's Sky avoids this by slowing the drive continuously in proportion to the remaining distance and dropping out at a margin, so the planet grows at a steady, readable rate.
- Wanted (Claude's suggestion, for Shawn to confirm): approach speed proportional to distance from the surface (a steady "time to arrive"), starting further out, so the planet swells evenly over ~20–30 s; drop out to manual flight at a margin above the air.
- Also in this shot: the planet surface is blurry and smeared this close (the continent-scale texture, a known v1.30 limit, now very visible); a large dark ship silhouette at the top right sits over the planet unlit.

### R8-8 Heading for one planet, you're pulled into another without warning
- Seen at Volga Run: targeting MC-Anansi (ocean world, 2.1 Mm) and flying toward it, past the huge desert world MC-Hypatia right beside you. Suddenly you're in "Skies of MC-Hypatia" at 19.2 km, the target flips to Ice Station and the distance jumps from 2.1 Mm to 15 km. Shawn: abrupt turn and abrupt jump in distance.
- Cause (Claude, from the code): atmosphere entry is checked against whichever planet's surface is nearest, not the one you're targeting or flying toward. Skimming Hypatia's upper air on the way to Anansi crosses Hypatia's hand-off altitude and drops you into its sky. Made likely by the crowding (R8-5) and by the approach path passing through another planet's air.
- Wanted: you only enter a sky you're descending into; brushing the edge of another planet's air while passing shouldn't swallow you (or, if it must, it warns first, e.g. "Entering MC-Hypatia's air · pull up to pass"). Keep your chosen target unless you actually enter. Light drift should route around a planet in the way, or stop short of its air.
- Also in the second shot: the HUD is washed out over the bright cloud deck (pale yellow on pale yellow, bars hard to read; the HUD needs a contrast backing or darkening over bright scenes), the deck from above is blurry and blotchy, and the earlier shot still says "HOLD BOOST TO APPROACH" (see R8-5).

### R8-9 Coming down feels stuck in the cloud, then the ground appears all at once
- Seen in the Skies of MC-Hypatia (desert): at 9.56 km you're inside a tan whiteout with nothing to read (61 u/s, HUD washed out), and it seems to go on and on; then by 9.16 km the ground snaps in right below you, canyon rims and ridges filling the view and looking a few hundred metres away rather than ~9 km. Shawn: "so hard to fly down… seems like we are stuck, then suddenly".
- Likely causes (Claude, to verify):
  - Too slow and too long: the cloud deck is ~3.5 km thick (12.5 → 9 km), and atmosphere speed is ~45–60 u/s, so at a normal descent angle you sit in featureless fog for a minute or more. NMS keeps atmospheric speed around 150–190 and the cloud pass to a few seconds.
  - Hard switch at the deck's underside: the terrain is drawn only once you're below the deck, so it appears in one step instead of emerging as the fog thins.
  - No sense of scale on the ground: little haze between you and the terrain, and the surface texture is grainy noise without small features (rocks, scrub, dunes), so 9 km reads like 300 m. The altitude readout may also be measured from the base sphere rather than the terrain under you; check it against the ground height.
- Wanted: a short, readable cloud pass (thinner deck, breaks and holes you can see through, speed that carries you through in a few seconds); terrain fading up gradually through the lower deck; aerial haze and fine ground detail that make height obvious; faster atmospheric flight (boost in air), nose-down descent that feels like a dive, not a crawl.

## v1.33 (2026-11-22): QA round 8 fixes
- R8-1 Loader: one step per graphics program (62% → 79% in small steps with their own lines), background compiling where the browser supports it, and a spinner that keeps turning even while the page is busy.
- R8-2 Gamepads: if the page isn't allowed to use them, polling stops after the first error (no error flood).
- R8-3 Aux display: releasing the mouse for it no longer opens the pause menu; closing it takes the mouse back and returns you to flight ("Click to take the stick" if the browser refuses).
- R8-4 Big hulls: windows are small lit rows in runs instead of noise blobs; the brown grime is lighter.
- R8-5 Planets spread along a wider arc, at least ~46° apart; "THROTTLE TOWARD IT TO APPROACH" replaces "HOLD BOOST" for worlds with air, and throttle starts the approach from any distance.
- R8-6 Sky planets draw farthest first, so a nearer world always covers a farther one.
- R8-7 Approach pace: within six radii the drive speed follows the distance left (~25 s from six radii to the air), boost to close faster.
- R8-8 You only drop into a sky you are diving into, or the world you targeted; skimming another planet's air holds you at its top with a "Skimming … air" note.
- R8-9 Descent: cloud deck 1.7 km thick (was 3.5) with breaks and holes; thin upper air lets you fly up to ~2.3× faster above the deck; the ground fades in through the deck and its far edge melts into the planet; denser aerial haze.
- HUD dims what's behind its lines, so it reads over bright skies and cloud.
- Planet skies hold only the planet: no drone swarms, space life, fleets or rock fields.
- Known after testing: in low sun the mountains on the horizon render dark against the brighter planet limb drawn by the sky (two ground renderings lit differently); next on the list. The star's halo ring inside the air is still open.

## QA round 9 (2026-11-22, v1.33)

### R9-1 Below the clouds there's no sky; ground looks ghostly; can't tell attitude
- Seen in the Skies of MC-Anansi (ocean world) at 0.40 km, 201 u/s, hull 60%: the sky is black space with stars and the sun on the horizon, only an orange band low down; the mountains look pale, lilac and half see-through; the horizon is tilted and there's no way to read pitch or bank. Shawn: "planets no longer have skies… the clouds suck… maybe we do need that pitch meter".
- Causes (Claude):
  - v1.33 made the ground fade out with distance (so its far edge would melt into the planet seen from above). That also applies down low, so distant mountains go semi-transparent and the dark sky shows through them. Regression from v1.33.
  - The day turns while you fly, and you can arrive at dusk or night: the sky then goes near-black, with no twilight floor, so it reads as "no sky".
  - The aerial haze added in v1.33 takes the dusk colour, which washes the near ground lilac.
  - No attitude reference on the HUD (no horizon line or pitch ladder).
- Wanted: always a readable sky below the deck (deep blue twilight at worst, stars only at true night); solid ground at every distance down low (the edge fade only while high up); haze that matches the time of day without washing the ground out; a pitch ladder and horizon line on the HUD, at least in planet skies; clouds that look like clouds (the deck from above, the ceiling from below and the pass through it all need a proper rework).

### R9-2 Confirmed: planets now cover each other correctly in space (R8-6 fixed)
- Seen at Sakurajima Works (Haul Sapporo), Old Nansen (ocean world, 0.2 Mm) in front, two other worlds partly behind it: the order is right.
- Still three worlds in one view here, because the targeted one is close and fills a big part of the screen; the 46° spacing doesn't stop neighbours showing beside a large disc. Watch whether it bothers in play.

### R9-3 Regular boost should set you on course for the targeted planet
- Shawn: with a planet targeted, pressing boost should put you on a course for it, not just make you go faster in whatever direction you face.
- Wanted (Claude's reading, for Shawn to confirm): with a planet targeted and boost held, the ship eases its nose onto the planet (gentle auto-align, cancelled by stick input) and the approach engages once aligned; the HUD shows "COURSE SET · <planet>".

### R9-4 The reticle dims when flying through fog or cloud
- Shawn: the centre reticle fades while passing through fog.
- Likely cause (Claude, to verify): the cloud veil is composited after the HUD's reticle and target box, so it covers them like it covers the scene; v1.33's change to how the HUD blends may add to it. Wanted: the reticle and target box stay at full strength over fog, cloud and bright skies.

### R9-5 Design: a third speed tier for space ("hyperlight"), separate from throttle and boost
- Shawn: zooming to a planet feels disproportionately faster than flying down to its ground. Proposal: three clear tiers.
  1. Throttle: regular flight. Its own control, unaffected by boost.
  2. Boost: an instant jump to a top speed past maximum throttle, available even at zero throttle; it doesn't change the throttle setting (Shawn, 2026-11-22).
  1b. Throttle detent at zero: pulling the throttle down stops at 0 first; going into reverse needs a separate push (release and pull again, or hold) so you don't slide into reverse by accident (Shawn, 2026-11-22).
  3. Hyperlight (space only, can't be engaged in an atmosphere): you commit to one direction and cross the big distances; very little turning allowed while in it, so it's for reorienting around the system in a meaningful way, not for dogfighting. Visual elements sell the illusion of faster-than-light travel.
- Claude's notes for the build:
  - Today's "light drift" is a half-version of this, triggered by throttle or long boost toward a target; hyperlight replaces it with a deliberate mode (its own key, a short spool-up, then locked heading), so throttle and boost go back to being plain speed.
  - With a target selected, engaging aligns you to it first (covers R9-3 "course set"); without one, you go where you point.
  - Drops out by itself at a margin before a planet's air or a station (the NMS pulse-drive rule), and on taking damage or entering a field; the planet approach (R8-7) then takes over at sub-light pace.
  - Visuals must avoid what Shawn rejected before (star streaks, long screen-crossing lines): candidates are a subtle warp of the starfield toward the nose, a faint tunnel/wake at the edges, the nebula sliding past with parallax, a spool-up/drop-out sound and shake, and a cockpit light change.
  - Turning limited to a slow drift (a few degrees per second).
- Open questions for Shawn: which key/button (G is free since v1.6); whether hyperlight costs fuel or spice; whether it should also work toward stations and gates, not only planets.

### R9-5 (update, 2026-11-23) What hyperlight is for
- Shawn: hyperlight gets you between places around the system and galaxy: planet → point of interest → another planet, and so on. Straight line, only slight movement, and it must feel blazing fast. It's enabled by holding a lock on a point of interest for a while (not a free toggle), and engaging it needs effects on the space around the ship.

### R9-6 Gate warp: slow down properly, longer and more visceral warp
- Approaching a gate you don't slow enough: you fly past it, then the destination menu fires and the jump throws you wherever you picked, jarringly.
- Wanted: a much stronger slowdown on the gate approach (you come to rest in front of it), then the warp animation through the gate longer and more visceral, so the destination pick flows into the jump instead of cutting to it.

### R9-7 Planet entry still reorients you a little; textures don't match
- The hand-off into a planet's sky still turns the ship somewhat, and the surface textures seen from space, from the upper air and on the ground aren't consistent with each other.

### R9-8 The atmosphere as one continuous shell
- Wanted: clouds in the air, and room above them that is still atmosphere. Climbing in any direction (not only the steep climb the exit currently needs) should fade the sky into the inky black of space. Looking down from any height, at any point, should show the same planet you saw from orbit, with the same relief at lower resolution.
- Claude's notes: today the exit checks height in the planet-side frame and needs a steep climb; flying level over a curved planet should also carry you up and out, so the exit should use true altitude. The orbit view (painted by the sky shader), the cloud deck and the ground mesh are three separate renderings with their own noise and lighting, which is why textures and relief don't match. The lasting fix is one planet model: one height and colour function used from orbit to ground, with lower-detail versions far away (the cube-sphere/streaming plan in the backlog).

### R9-9 Leaving a planet: the view breaks apart, then space doesn't match where you were (root cause found)
- Seen climbing out of Old Nansen (ocean world) at 28.5 km: the ground mesh stands up as a dark wall with mountains above the planet's curved edge, the sea below is blocky blue squares, the other half of the planet is black. Then in space at Sakurajima Works you're stopped (0 u/s), 0.2 Mm from Old Nansen and facing it, with the system's other planets in new places around it. Shawn: "do you not understand how planets in a system work… orientations from different points in space… the ratios of distance?"
- Root cause (Claude): the game has no single model of a star system. Each place (gate, station, field, a planet's sky) paints its own sky: every planet is a direction plus an apparent size chosen for that place, and your position in space is local to that place. So moving between places, the planets jump to new directions and sizes, and distances don't add up. On top of that, the planet itself is three separate renderings (orbit picture, cloud pattern, ground mesh) that disagree on shape, colour and lighting, which is what tears apart on the climb out.
- Fix (foundation, replaces patching): one system model with the star at the centre and every planet, moon, station, field and gate at a fixed position in the same space; every view, distance and direction computed from where you actually are; leaving a planet puts you just above it, moving away from it, with the rest of the system exactly where it should be. Then one planet model (one height and colour recipe from orbit to the ground, clouds as one shell). Everything else in rounds 8–9 sits on these two.

## v1.34 (2026-11-23): one map per star system (foundation 1 of 2)
- Each system now has one map: planets at fixed positions (from the gate's view, spread 1.5× wider), the star far off at a fixed point, and every place (gate, stations, fields) at its own fixed point in that same space: places tied to a planet sit in orbit of it (3–6 radii out, mostly on the sunlit side), the rest out between the worlds. Planet directions, sizes, phases, draw order and the sun's direction are all computed from where you actually are, so the system looks like the same system from every place.
- The close star belongs to the system (same in all its places) and its size follows your real distance to it.
- Leaving a planet: climbing past ~22.5 km true altitude in any direction (flying level over the curve counts) puts you just above the planet you left, nose pointing away, at the right point on the system map (tested: 22.5 km up, heading outward).
- R9-1: ground stays solid down low (the far-edge fade only applies up near the deck); twilight floor so dusk skies stay blue-grey instead of black; aerial haze back to a lighter level; attitude ball (horizon, bank, ±10°/20° marks, pitch in degrees) under the altitude in planet skies.
- R9-4: the reticle strengthens in fog and cloud.
- The cyan/red ring seen in planet skies was a "showpiece" big star rolled fresh for each planet sky; planet skies no longer add them.
- Not in this build (next): one planet model (orbit view, clouds and ground from one recipe; R9-7, R9-8, the clouds); hyperlight, boost and the throttle stop (R9-5); gate slowdown and longer warp (R9-6).

## v1.35 (2026-11-23): one planet model (foundation 2 of 2, first pass)
- One recipe on the unit sphere drives the planet everywhere: an integer-hashed noise that gives identical values in the shaders and in JS. The orbit view's surface and clouds now use it (looks shift a little from v1.34 since the noise changed).
- The ground's big shapes come from that recipe: on ocean worlds the sea is where orbit shows sea (sea floor down to ~2 km, land up to ~2 km before local relief); on other worlds broad highlands and lowlands follow the same pattern. Local mountains, canyons and dunes ride on top. Collision, trees and the altitude readout use the same function (JS mirror), so you hit what you see.
- The ground's colour is 60% the colour seen from orbit at that spot, with close-up detail on top.
- Clouds: the deck seen from above, the ceiling seen from below and the white-out when flying through all use the same cloud cover as the orbit view (plus small-scale detail), so the clouds you aimed at from space are the ones you fly through. The deck from above no longer fades in on the way down: it's there from the top of the air, as from orbit.
- Backup of the v1.34 source kept before this change.
- Still to do on planets: higher-resolution relief seen from orbit (normals from the recipe), true volume to the clouds, and smoothing the remaining entry nudge (R9-7).

## v1.36 (2026-11-23): speed tiers, hyperlight, gates, faster climb
- Throttle: stops at zero on the way down; reverse needs a fresh pull (let go a moment, pull again), with a one-time note.
- Boost: its own tier. Straight to top speed (~630, more with long holds) whatever the throttle says, including at zero; it bites at once and doesn't move the throttle. Boost no longer creeps you across the system.
- Hyperlight (space only): target a planet or one of the system's places (places are now targets in the nav list, where they really are on the system map), hold it in your sights until the HUD reads HYPERLIGHT READY, press G (pad: Y / triangle). ~1.4 s spool with shake, then the nose locks on (a few degrees of play) and you cross the system in seconds with the warp effect and wider view. Drops out about two radii above a planet (the approach takes over with throttle), arrives at a place by switching to it, or stops if another world's mass is in the way. G again cancels. Throttle-approach toward a planet now only engages within 8 radii, so long distances belong to hyperlight. Tested: spool → lit → closing on Lovelace from 2.1 Mm.
- Gates: braking on the approach brings you to rest in front of the ring; the jump is longer and heavier (wind-up 2.8 s, full tunnel, arrival at 4.4 s, out at 7.2 s).
- Climb out / dive: the thinner the air, the faster you fly (up to ~6× near the top of the sky), so the top of the atmosphere is crossed in seconds either way.
- Not in this build: cloud volume, the entry nudge (R9-7), sharper relief from orbit.

## QA round 10 (2026-11-23, v1.36) — fixed in v1.37
- R10-1 The cargo list (ores, cargo value, credits) at the top right isn't wanted on screen: removed; it lives in the hold (I).
- R10-2 HUD brightness needs a 0% option: added; 0% hides the HUD entirely.
- R10-3 Gas giant (Cloud Tops, Earhart): seen from inside the air it looked like a different model from the planet seen from space. Causes: inside, a flat cloud deck was drawn over gas giants (since v1.35 using the rocky worlds' cloud cover), hiding their bands; and the band count and storm position were seeded from the direction you looked at the planet from, so they changed between places and inside. Fixed: no flat deck over gas giants (their bands are their clouds), band pattern seeded by the planet itself, and fine band streaks that only show up close.
- R10-4 Console error "setValueAtTime … non-finite" in the explosion sound when hitting an NPC (boom ← npcHit): a hit with no ship size gave a NaN volume. Guarded.
- Open: the air haze still tints a gas giant bluer from inside than from space; worth watching.

## QA round 11 (2026-11-23, v1.37) — fixed in v1.38
- R11-1 The planet seen from space and the same planet from inside the air (MC-Huygens, 22.9 km, looking down) looked like different models: inside was a soft pastel green-and-white blur. Cause: inside, the planet's continent-scale pattern is magnified and nothing finer exists. Fixed: finer layers of the same pattern (coastlines, colour and clouds) fade in with closeness, in the orbit view, the ground mesh, collision and the cloud white-out alike; from far they add nothing, so the look from space is unchanged. The cloud deck from above is shaded by the sun (lit tops, darker flanks) so it reads as volume.
- R11-2 In the air at minimum throttle the ship should glide: throttle off (not reverse) in a planet's air keeps your speed, gaining it nose-down and bleeding it nose-up.
- R11-3 The throttle's zoom-out still changed the view while boost was held: boost is the maximum, so the throttle no longer affects the view while boosting.
- R11-4 Entry heading nudge: entering a continuous planet no longer clamps your dive angle or auto-levels the wings (VR still levels, since it has no roll).
- Watch: the sky shader does more work up close now; check frame rate on the Quest (H shows stats).

## QA round 12 (2026-11-23, v1.38 video of a desert-world descent, 23–31 s) — fixed in v1.39
Frame-by-frame findings and fixes:
- R12-1 Janky reorientation entering (and leaving) the air: in space "level" means level with space, in the air level with the ground; the view snapped from one to the other in a single frame (the planet was off to the side in the video). Fixed: the view keeps the up it had across the switch and rolls to the new level over a few seconds, both ways (not in VR, which has no roll). Tested: planet on the right before and right after entry, then easing level.
- R12-2 Around 12 km the smooth planet was swapped for the ground mesh, which looked like something else (huge dark relief, little haze). Fixed: the ground now fades in over a longer band (about 13 → 9 km), its broad highs and lows are gentler (±0.7 km, was ±1.2), and the planet seen from inside gets sun-lit relief so the mesh fades into something that already has shape.
- R12-3 "Zero clouds from the surface": the cloud undersides were drawn as dark as a night sky, so they vanished; they now keep a visible floor of light.
- Noted, not changed: the speed readout jumps at the switch because thin-air speed takes over (the real approach speed in space was similar).
- Still to do: true 3D cloud volume; matching the mesh's colours exactly to the planet seen from inside.

## v1.40 (2026-11-23): no snapping, real clouds (Shawn: "remove the auto snapping and reorienting… make the clouds… make it look good")
- No more auto snapping or levelling:
  - The 9 s auto-level that ran on every planet entry (pulling nose and wings level) is gone for continuous planets (VR keeps a gentle level: no roll there).
  - "Level" is now measured in a frame that turns slowly toward a planet's up as you close on it (inside ~5–12 radii, a few degrees a second at most) and back toward the system's up as you leave, with the nose held where it is. By the time you reach the air, your level and the planet's are the same, so the hand-off moves nothing; climbing out, the planet-side frame is carried into space as it was.
  - The planet-side frame is built from that level frame, so the switch keeps your heading and pitch exactly; any small leftover roll eases out over ~10 s instead of 3.
  - Hyperlight and the other automatic aims go through the same frame; jumping to a new system resets it.
- Real clouds: a cloud layer wrapped round the planet (10.8–12.6 km up), marched along the view ray (10 steps, jittered). Where clouds form is the cloud cover seen from orbit; billows are 3D noise; each step is lit by sampling toward the sun (bright tops, grey bases, warm at dusk), and far clouds melt into the haze. Seen from above, from inside (closing in around you) and from below. Replaces the flat painted deck and ceiling (gas giants keep their own). The ground now appears under the clouds, hidden by them, and the old white-out is reduced since the clouds do it themselves.
- Watch: cost on the Quest (the cloud march runs on every sky pixel that looks through the layer).

## QA round 13 (2026-11-23, v1.40 on ikosagon.com/infiniteenddev) — fixed in v1.41
- R13-1 Console: "Cannot access 'AC' before initialization" at radioFx ← radioTick, 64 times. The radio's 4-a-second timer started as soon as the script loaded and ran into the sound system while the loader was still compiling (since v1.33 the loader waits between steps, so timers run in between). Fixed: the radio waits until the game has booted.
- R13-2 Loading froze for a while at 69% ("Painting the sky"), with a browser pop-up flashing (likely "page unresponsive"), then loaded fine. Cause: the sky shader grew a lot with the planet recipe and the clouds; on Windows Chrome translates it for DirectX and unrolls fixed-count loops, copying the planet code (4 planets' worth), the 8 big stars and the 10 cloud steps out in full. Fixed: those loop counts now come in as uniforms, so the compiler keeps one copy of each loop body. Couldn't time it here (no Windows GPU); check the stall at 69% is gone or much shorter.
- Note: the builder is deploying test builds to /infiniteenddev.

## v1.42 (2026-11-23): clouds in their own pass, bigger clouds, lighter loading screen
- R13-2 (still freezing at 69% in v1.41): the clouds moved out of the sky shader into their own program, built in the background once a world with air is within ~14 radii (or you're in its sky) instead of at load; until it's ready, no clouds are drawn. The sky shader the loader builds is much smaller again.
- Clouds bigger and fuller: the layer is now 8.5–15.5 km up (was 10.8–12.6), with big rolling masses, billows and fine edges; flat bases and towering, uneven tops; more cover; 12 steps; light sampled farther toward the sun.
- Loading screen: while loading, a light sky of its own (CSS only: nebula glow and two slowly drifting star layers on the compositor, so it keeps moving even while the browser is busy) instead of a black backdrop; the progress bar eases between steps.
- A session always starts in space: a save made inside a planet's sky resumes at that system's gate.

## v1.43 (2026-11-23): hiding the seams (Shawn's idea: use the clouds and re-entry to hide the pop)
- Space → planet switch (20 km): the re-entry heat now builds while you're still in space, from ~50 km above a world with air you're approaching (orange tint, glow, shake), and peaks in a plasma flare at the exact moment the planet-side view takes over; the flare burns off over about half a second and the heat over the next few seconds. Tested: heat 0.77 at 30 km, full at 21.5 km, the flare washes the frame at the switch.
- Ground switch-on: moved inside the cloud layer (about 11 → 9 km up, was just below the clouds). Where the cloud is thin at that moment, a haze closes in for those seconds, so you always pass through white and come out with the ground already there.

## QA round 14 (2026-11-23, v1.43) — fixed in v1.44
- R14-1 The freeze at 69% was still there. v1.42 moved the clouds out, but the planet-side half of the sky (the planet seen from inside, ground, haze, day sky) was still in the sky program the loader builds, and that's most of it. Fixed: the planet-side sky is its own program now. The loader only builds the space sky; the planet-side sky and the clouds are built after the menu is up in the background (where the browser supports background compiling), or else on the way into a planet; if you somehow reach a planet's air first, it's built then.
- R14-2 "Weird stabilizing and control issues". Caused by v1.40: near a planet the level frame kept turning (rolling your view by itself), and to hold the nose still while it turned, the ship's smoothed, shaking view direction was fed back into your heading every frame, fighting your inputs. Fixed: the frame no longer turns in space at all (your view never moves by itself); the one change of level, entering a planet's air, happens in a single frame under the re-entry flare; leaving carries your orientation out unchanged.

## QA round 15 (2026-11-23, v1.44) — logging only
- R15-1 Below the clouds on an ocean world (Skies of Selene, 2.8 km): a dark, almost black band of sky sits between the sea horizon and the clouds, and the clouds end in a hard straight edge above it, as if cut off. Notes (Claude): the sky reads night-dark while the sea and the near clouds are lit as daytime, so the sky and the clouds disagree. The far clouds are faded toward the horizon-haze colour, which here is near-black, and that forms the band. The harness showed the same dark sky over Lovelace in v1.44. To reproduce and fix: day sky below the clouds, far clouds fading into a sky-coloured haze, no hard cut-off line.
- R15-2 The water looks horrible: flat, uniform bright blue with no detail, no reflection of the sky or sun, no waves or shoreline.
- R15-3 The planet should swell larger and grander on the approach. Shawn suggests that could also buy time to load the planet. Claude: bigger planets (e.g. 2–3× the radius) give a longer, grander approach in which the planet-side programs and clouds can finish building.
- R15-4 The re-entry heat looks like snow: the plasma particles read as white flakes and streaks. Wanted: a lightweight radial plasma vignette in the colours of Shawn's reference (a capsule in re-entry: an orange-gold glowing sheath, bright at the leading edge and fading to dark red and brown at the sides, with soft streaks flowing back). It should be strong enough at the peak to hide the switch, which it barely does now.

## v1.45 — QA round 15 fixes + tuning console
- R15-1 dark band / cut-off clouds: the horizon colour was darker than the zenith, and the cloud film was lit by that navy colour. The horizon now goes to pale haze by day, the day sky is brighter, and the cloud ambient was raised. The sky over Lovelace reads blue-white with full clouds.
- R15-2 water: rewritten. Shallow-to-deep colour, slow moving waves, sky reflection by viewing angle (Fresnel), a sun glint and foam at the shore. All of it is tunable under Water.
- R15-3 bigger planets: planet scale defaults to 2.2. Tunable under Planets (applies on the next arrival).
- R15-4 heat: the snow-like particles are gone. A radial plasma sheath vignette (gold → orange → deep red, with streaks) peaks at the space↔planet switch. Tunable under Re-entry.
- Tuning console (F9, test build and ?tune only): about 70 sliders in groups (Flight, Hyperlight, Planets, Approach, Re-entry, Sky, Clouds, Ground, Water, Gameplay). Values save as you go; Copy settings gives only the changed values to paste back so they can be hardcoded as defaults; reset per group or all. Opening it releases the mouse without bringing up the pause menu.
- Event log (in the console): tips, comms calls, random events, panels, explosions and hull hits, newest first, with how many seconds ago.

## QA round 16 (2026-11-23, v1.45) — fixed in v1.46
- R16-1 The re-entry burn played after leaving a planet and never went away (Terror Wreck Field, 25 km from Selene, full orange vignette in open space). Cause: the pre-heat built whenever the targeted world with air was close, whichever way you were flying; after the climb-out you're right above it with it still targeted. Fixed: heat only builds while you're actually closing on the world (≥ ~120 m/s); moving away it burns off in ~1.5 s; leaving the air clears it and blocks it for 8 s; in the air it burns off 3× faster while climbing.
- R16-2 The space → planet switch still showed. Cause: the flare covering it faded in about a third of a second and the centre of the view was never covered. Fixed: at peak heat the sheath closes over the whole view, and the flare holds full cover for ~0.7 s (length 1.4 s, tunable) while the view changes underneath, then clears.
- Also fixed: the hyperlight line in the space flight code had been swallowed by a comment since v1.43, so hyperlight's own handling (no drift, its view effects) never ran. Restored.
- Seen in testing, still open: just before the switch (~20 km over Lovelace) the planet's edge shows as a hard vertical line, as if cut off. Hidden by the sheath now, but it should be found.

## QA round 17 (2026-11-23, v1.46) — fixed in v1.47
- R17-1 During the approach the nearby objects (rocks, stations, ships) moved with you instead of rushing past. Cause: light drift and hyperlight moved your position on the system map but not your position in the local scene. Fixed: both drives now also carry you through the local scene at the true speed, capped at 3.2 km/s (drift) and 9 km/s (hyperlight), since faster only makes the field flicker. The field wraps, so it streams past; stations and ships fall behind.
- R17-2 Still a loading hiccup with a browser pop-up. Found: the ground's terrain and vegetation programs (large, with the planet recipe) were compiled synchronously during boot, blocking the page. Now built in the background after the menu, or on approach; weather too. Load steps over 120 ms and any frame over 350 ms are logged ("Load ·" / "Hitch ·"), and Copy settings in the F9 console includes them, so Windows timings can be sent back.
- R17-3 Re-entry, per Shawn's brief: a bow-shock plasma pass replaces the radial vignette: layered noise stretched along the radius and driven outward at speed, white-yellow core → orange → violet wisps at the edges, closing in as the heat rises; incandescent sparks shooting outward; drawn just behind the cockpit's depth, so the canopy frame and dash mask it; the cockpit picks up an orange rim light and glow from the nose (flickering, brighter at the flare); a subtle heat shimmer distorts the view. At the switch the whole view outside the glass whites out while the cockpit stays solid. Burn-off after the switch is 9 s (was 6), tunable. The old vignette remains as a fallback until the plasma program is ready.

## QA round 18 (2026-11-23, v1.47) — fixed in v1.48
- R18-1 The F9 console flashed up and vanished. Cause: releasing the mouse resets the page's classes to the flight state, which removed the class that showed the console. The console now controls its own visibility.
- R18-2 Every system and new universe looked samey (Shawn: "what happened chromatically… huge ranges of orange, red, violet, teal, golden, dreary and dark, rainbows, iridescence"). Checked by rendering the same six systems in v5, v13, v26, v1.25 and v1.47: the Endless Space builds had a strongly coloured sky per system (teal, royal blue, violet, magenta); v1.25 onward all came out a dim grey-purple. Cause: v1.21's physical star model blended every place's sky colours 50–60% toward a colour derived from the star's near-white temperature (dimmed), with four fixed emission colours, so all skies converged on one mauve. The original palettes were still generated underneath.
- Fixed: each system rolls a colour mood: a single hue family (teal, violet, orange, red, gold, magenta, emerald, blue, crimson…, ~50%), a complementary pair (~18%), dreary and dark (~12%), rainbow (~10%, the hue sweeps across the sky) or iridescent (~10%, thin-film colours following the nebula). Places in a system are variations on its mood (a small hue turn, a touch of the place's kind). The star's emission only tints (15%). Vivid moods are brighter. Rendered 12 systems to check the range.

## v1.49 (2026-11-23): continuous palettes (Shawn: "shouldn't colour combos be infinite instead of one theme colour?")
- v1.48's moods were still a fixed menu (12 hues × 5 moods). Now every part of a system's palette is continuous: base hue anywhere on the wheel; how far its colours spread (shades of one hue → complementary → three-way); each colour's saturation and brightness; gloom (mostly bright, sometimes very dark); and rainbow and iridescence as amounts (about 27% and 19% of systems carry some, sometimes both). The mood seed is hashed so neighbouring systems aren't correlated (an unhashed seed had bunched hues around green-cyan). Places in a system stay variations on it. Checked on 16 systems: no two alike.

## QA round 19 (2026-11-23, v1.49) — fixed in v1.50
- R19-1 The game freezes on the title screen, and the browser with it. Cause (Claude): since v1.44 the planet-side sky and clouds started compiling while the title screen was up, and v1.47 added the ground, trees, plasma and weather at the same moment, so about six big programs compiled at once. Chrome compiles every page's graphics in one shared GPU process, so this can stall the whole browser, not just the tab. Fixed: one build queue: nothing compiles on the title screen; from 3 s after launch the programs build one at a time with a 1.5 s pause between; when a world with air is within ~14 radii its programs jump the queue in the order needed (plasma, planet sky, ground, trees, clouds). Each build's time goes to the event log ("Load · … built"). Hitches are only logged when a frame is more than 3× slower than the recent average (the old 350 ms rule would spam slow machines). Needs confirming on Windows: the title screen should stay smooth; F9 → Copy settings gives the build and hitch times.

## QA round 20 (2026-11-23, v1.50) — v1.51
- R20-1 Hyperlight failed after leaving a planet ("…'s mass is in the way"). Cause: hyperlight dropped out whenever any other world was within two radii, and right after a climb-out you're always that close to the one you left. (Hidden before v1.46, when a comment had disabled part of hyperlight's code.) Fixed: a world only blocks when it's actually in the path ahead; if the target lies on the far side of a world, hyperlight curves out around it and then runs straight ("Hyperlight · curving around …"). Tested: after a climb-out, distance from the planet left rose 0.02 → 1.8 Mm while the target closed 3.3 → 1.2 Mm.
- Boost not closing distance on a far planet: by design since v1.36 (boost is local top speed; hyperlight crosses the system).
- R20-2 Skies: half the time the base hue is drawn from red → orange → gold → yellow → green; iridescence in ~1/3 of systems, with band spacing and colour phase taken from each system's own palette (holographic variety, e.g. marbled teal/orange).
- R20-3 Planet colours (first pass): each world gets its own hue turn, saturation and brightness (~1 in 6 exotic, any hue; own RNG, so the universe's layout is unchanged); every world type's fixed colours (seas, ice, jungle, lava, hot/cold, airless) now follow the world's own; air colour is half type, half the world's hue, with the same rule in the orbit view and inside the sky; clouds take a little of the air's colour; the haze over the surface is lighter. Result in renders: the air colour varies, but surfaces still read washed out, and the planets appear partly see-through (the nebula shows through the disc) even with the clouds off. Open: find why planets are drawn semi-transparent, then judge the colours again.

## v1.52 (2026-11-23): planets get their colour back
- Root cause of washed-out, samey planets: in v1.41 a comment was inserted mid-line in front of the code that uploads each planet's colours, so from v1.41 to v1.51 every planet in space was drawn with black surface colour (only its air glow and white cloud patches showed). The same line also carried the sky seed, each place's headline phenomenon (special sky features), the air colour and the phenomenon's direction: all off since v1.41. Restored. Scanned every source and shader for further code hidden in comments: none left.
- The nebula sheets (large additive sprites) were drawn over everything, planets included, veiling every world. They now fade out over planet discs (same disc test as the sky).
- Planet lighting had no falloff toward the terminator (lit = flat), so with colour restored worlds glowed like discs; added a falloff and lowered the level a little. v1.51's per-world colour boosts toned down to match.
- Checked on 16 planets across 12 systems: rose, mauve, violet, amber, gold-banded, lemon, pale green, cyan ice, an Earth-like blue, a ringed giant. Gas giants lean gold (from their band table).

## v1.53 (2026-11-23): full gamepad and VR controls (Shawn: "full ps5 controller with rumble, right analog can do roll too. On VR, holding the inner triggers activates motion control to match the dashboard joystick and throttle. Right trigger shoots, left for boost. Button for light speed on face buttons for both. Sections in settings for them to remap.")
- Gamepad (standard mapping: DualSense or Xbox in Chrome/Edge): left stick pitch/yaw; right stick up/down throttle, sideways roll (free rotation, like the space-sim stick model; Settings can switch it back to turning). Defaults: R2 fire, L2 boost, △ hyperlight, ✕ interact, ○ warp gate, □ journal, R1 next target, L1 next weapon, D-pad up map / down hold / left log / right radio next, touchpad aux display, Options pause, L3 throttle zero, R3 cockpit view. In panels: D-pad or stick to move, ✕ pick, ○ close.
- Rumble (dual-rumble; off/low/full): hits, nearby explosions (by size and distance), a light tick per shot, boost biting, hyperlight spool / engage / drop-out, the gate jump, and a rumble through re-entry that follows the heat. The same events buzz the Touch controllers in a headset.
- VR: hold the grip on the stick hand (left by default, like the dashboard stick) and the controller becomes the joystick: tilt forward/back to pitch, tilt sideways or twist to turn (roll with the space-sim model); a tick at full deflection; the cockpit stick moves with it. Hold the other grip and push/pull (~22 cm stop to full) to move the throttle lever. Right trigger fires, left trigger boosts. B hyperlight, A interact, X next target, Y next weapon, right stick click throttle zero; both Y+B or holding the left stick click still pause. Motion control can be turned off (grips boost again, both triggers fire).
- Settings → Controls: GAMEPAD (click an action, press the new button; works from the pause menu; Esc cancels; rumble strength; right stick roll/turn; defaults) and HEADSET (motion control on/off, sensitivity, invert pitch, a button for each action), also shown in a headset.
- Tested with a simulated pad: right stick rolls, throttle, R1 target, L2 boost rumble, rebinding from the pause menu; motion maths with simulated poses (forward tilt pitches down, right tilt turns right, 11 cm push = half throttle). Not testable here: a real DualSense (rumble strength, button labels), a real Quest (grip feel, axis signs).

## QA round 21 (2026-11-23, v1.53) — fixed in v1.54
- R21-1 "Garbage" spinning around a capital ship: the drone swarms (silver menders, yellow siphons, red sparks: pickups) were forced into the gate's own cell, which is where capital ships park, so they looped around the hull like debris. Swarms now stay out of the cells around the gate (they still appear out in the field).
- R21-2 The ring spins but its windows didn't seem to: the ring itself (and its windows) spun, while its spokes and the light on top were built as static parts, so the ring slid past fixed spokes and lights. Spokes and ring lights now turn with the ring.
- R21-3 Not much variety in capital ships: there were four fixed hull designs for the whole galaxy (one per faction). Each system now designs its own four from its seed, continuously: hull length and girth, 6- or 8-sided or rounded ark hulls, dorsal block and keel, 0–2 spinning rings (size, position, 3–6 spokes), carrier decks, command tower, 1–5 turrets, 1–3 shuttles, 0–4 fins, 2–6 engine bells, engine block size. Rebuilt on arrival in a new system (old meshes freed). Checked across 16 systems.
- R21-4 Spawning too close to planets: places in orbit of a planet sat 3.2–5.8 radii out, which with v1.45's 2.2× bigger planets looks right on top of the world. Now 6–11 radii (new slider Planets → "Places in orbit: nearest", next arrival), and free places keep at least ~10 radii from any planet.

## QA round 22 (2026-11-23, v1.54) — fixed in v1.55
- R22-1 Boost closed on planets far too fast. Cause: the old "light drift" (the zoom from before hyperlight): holding boost with a planet targeted tipped the drive into crossing the system at hundreds of km/s; climbing out of a sky while boosting did the same. Removed both. Your own flight speed now moves you across the system map (before, ordinary flight never moved you on it at all), so at boost speeds a planet is many minutes away (tested: 10 s of boost ≈ 1 km of 2,600). A tip points to hyperlight when the target is far. The throttle approach that eases you down into the air now only starts within 1.8 planet radii (was 8), which is where hyperlight leaves you.
- R22-2 Hyperlight now drops out closer: 1.4 radii from the centre (was 3.2), about 0.4 radii above the surface. Dropping out fires braking thrusters: a falling hiss with four hard puffs.
- R22-3 Re-entry flare: it now builds over the last ~4 km above the switch and meets the full flare at the moment of the hand-off, instead of jumping to it.
- Also: a comment I added mid-line swallowed the rest of the heat code during this build (caught by the syntax check); fixed, and the comment scan widened to catch hidden `else` and `}`.

## QA round 23 (2026-11-23, v1.55) — fixed in v1.56
- R23-1 Hyperlight jank after leaving a planet and hyperlighting to another: the nose was clamped to within a few degrees of the travel direction every frame; when the path curved round the world just left (the target is often on its far side), the direction jumped and the nose snapped. The travel direction now turns smoothly at a limited rate and the nose follows (tested: yaw 1.57 → 2.99 rad over ~6 s, no snaps).
- R23-2 Hyperlight as a trip: duration ≈ 4 s + 4 s × √(distance in Mm), smooth speed-up and slow-down (sliders under Hyperlight). Drops out at 1.12 radii (~0.12 radii above the surface; was 1.4).
- R23-3 Boost crosses the system at ~15 km/s, up to ~30 km/s with a long hold, easing off within ~250 km of a surface: enough to circle a planet in about a minute (slider Flight → "Boost across the system"). Throttle can't be changed while boost or hyperlight is carrying you.
- R23-4 Exit cloud-break: over the last ~3.5 km of the climb a cloud-break builds (white, tinted by the air), peaks at the switch to space and opens on the system's own haze colours before clearing (~1.5 s). Uses the same plasma pass with colours passed in.
- R23-5 Transitions are committed: entry, once the flare starts building (~2.5 km above the switch), carries the ship down through the switch; exit, past ~1.5 km below the top of the air, the climb carries on by itself until you're out.
- R23-6 Targeting: boosting toward something locks it ~twice as fast (and overrides a recent manual pick sooner); a shrinking bracket shows a lock in progress; a fresh lock pulses; the box frames the target's real size (a planet's disc, a ship's hull); a raider shooting at you becomes the target automatically, marked in red ("Under fire · … targeted"). New marker art: corner brackets with inner ticks and a ringed centre, a double chevron off-screen, red twins for hostiles.
- R23-7 Uninhabited worlds (gas giants, and worlds whose population is "none") are quiet in their skies: no settlement target, no radio chatter, no encounters or random events.
- R23-8 Trees off (Ground → Trees, 0 by default; not even built). In their place, close-range ground detail: colour breakup at three scales, strata on rock faces, patches of growth on temperate/jungle worlds, dune ripples, and small-scale relief in the lighting.
- Not yet: more planets and moons per system (everything assumes three planets: shader arrays, the system map, targeting, lighting, draw order). Planned as its own build.

## QA round 24 (2026-11-23, v1.56) — fixed in v1.57
- R24-1 Planetary entry broken: v1.56's exit cloud-break zone started 3.5 km below the top of the air (19 km), under the 20 km arrival altitude, so any slight climb right after entry committed the exit and threw you back to space. The exit zone now starts at 21 km, arms only 8 s after entry, needs a real climb (> ~40 m/s), and commits at 0.5. Tested: entry holds, descending.
- R24-2 "Random garbage" and a floating light block on capital ships: the per-system designs (v1.54) used the shuttle and turret parts, which the shader animates by flying them in circles around the ship. Turrets are now fixed on the spine and shuttles docked against the hull; lamps, greebles, the dorsal plate and the command tower are placed from the hull's actual width and height at that point (they floated off thin hulls).
- R24-3 The reticle spun: the lock-in-progress bracket rotated as it closed; no rotation now.
- R24-4 Boost too fast for spice collecting: across-the-system boost 15 → 5 km/s (up to ~10 with a long hold), and the local scene streams past at most ~700 m/s extra while boosting.
- R24-5 Few cool colours, iridescence rare: the warm hue bias drops from 50% to 30% of systems, and iridescence now shows in ~38% of systems at a strong amount (0.45–1; before, many got a faint amount that barely showed). 4 of 8 sampled systems iridescent.

## QA round 25 (2026-11-23, v1.57) — fixed in v1.58
- R25-1 Big creatures looked cheap, with magenta/purple bars. Causes: (1) the shared tube-body builder sprinkled material 5 (a strobing rainbow emissive meant for drone lights) onto every third vertex of every fourth ring; materials blend between vertices, so the shader cycled through unrelated materials across those faces: the magenta bars. (2) Leviathans used the neon creature-skin material, rainbow-strobe fins, and, being over 100 m, got ship hull plating (panel seams, window grids) drawn over them.
- Fixed: tube bodies use one material (fixes the worm and fish too). New leviathan: a longer, smoother body (rounded head, tapering tail), translucent veined pectoral and pelvic fins, a ridge of 11 dorsal spines with membrane, a tail fluke, six trailing tendrils, small glowing eyes. New materials: hide (dark back, pale belly, mottled, tinted by its own hue, rows of soft photophores along the flank) and membrane (translucent with glowing veins). No ship plating on creature materials. The body sways side to side as it swims, most at the tail; tendrils wave.

## QA round 26 (2026-11-23, v1.58) — fixed in v1.59
- R26-1 Stuck at the seam: couldn't get into a landable planet's air. Root cause: the entry check sat after an early return taken whenever the approach drive (drift) was off. Before v1.55 every approach used it (boost's light drift or the throttle drive); v1.55 removed boost's light drift, so diving on boost (or anything but the throttle drive) never reached the check: you sank past the hand-off altitude in space. Near a world (within 0.3 radii) or while the entry is locked, the check now always runs. Reproduced and fixed: boost-only dive with the warp gate targeted, boost released at 26 km → enters.
- Also: the "skim" rule held you at the top of a world's air unless that world was your target, and v1.56's faster boost lock could switch the target mid-dive. Skimming now only applies when grazing nearly level; any real descent goes in.
- R26-2 Transitions locked in (Shawn: velocity and thrust lock until the transition completes, so it can't be aborted or left stuck): from ~6 km above the switch, descending toward a world with air, the entry locks: throttle and boost freeze as they were, the target holds on the planet, and the ship is carried down at least 1.5 km/s through the switch ("Entering …'s air · committed"). On the way out, once the exit commits (~1.5 km below the top), throttle and boost freeze and the climb finishes by itself.

## v1.60 (2026-11-23)
- Hyperlight drop-out moved back out: 1.3 planet radii from the centre (was 1.12), ~0.3 radii (~70–120 km) above the surface, so you no longer drop straight into the entry burn. From there throttle or boost closes in over roughly 15–30 s, giving the planet time to swell and its programs time to finish building. Slider: Hyperlight → "Drops out at".

## QA round 27 (2026-11-23, v1.60) — fixed in v1.61
- R27-1 Hyperlight drop-out further out: 1.8 radii from the centre (~0.8 radii above the surface). The throttle approach drive now reaches out to 2.2 radii and runs a little slower (pace 0.08, was 0.11), so the run-in to the entry burn takes about half a minute at full throttle, less with boost.
- R27-2 Entry burn peak not lined up with the seam: the pre-flare only reached 0.9 and the flare started fading the instant of the switch. It now reaches full ~700 m above the switch and holds full for 0.8 s after it before fading, so the peak straddles the seam. The exit cloud-break holds 0.5 s past the switch the same way.
- R27-3 Nudging during hyperlight could send the ship into spins: hyperlight steers with yaw and pitch measured in the level frame, and after leaving a planet that frame is tilted to the planet, so the trip direction could sit near straight up or down in it, where yaw is undefined and flips. When hyperlight engages, the level frame now re-bases on the ship's current orientation, so the steering angles stay small. Tested after an exit with two hard nudges: smooth turn-in, nudges settle back, the up vector stays steady.

## v1.62 (2026-11-23): the entry commits when the burn starts (Shawn: once the burn activates it shouldn't be abortable; velocity continues until the process completes; some give like hyperlight)
- The lock now engages the moment the burn starts (inside the burn zone, 60 km by default, descending toward a landable world), not ~6 km above the switch: "Entry burn · … · committed".
- While locked: the ship keeps at least the closing speed it had when the burn started, and never less than enough to reach the switch within ~7 s; throttle and boost are frozen; the target holds on the planet; the path is a slanting dive (your heading at the burn bent toward the planet); the nose holds that dive with a few degrees of play like hyperlight (level frame re-based at the lock so nudges can't spin it). The heat builds steadily from the burn's start to full at the switch.
- Tested: boost released just before the burn zone; the burn committed at 60 km and carried the ship down on its own (60 → 50 km and continuing).

## QA round 28 (2026-11-23, v1.62) — fixed in v1.63
- R28-1 The burn didn't mask the seam elegantly: the committed entry now runs on a timeline (Re-entry → "Committed burn: seconds to the switch", 7 s default). From the commit, altitude falls steadily, the heat builds with it, the full flare comes in over the last ~20% of the time, and the switch lands at the end, so the flare peaks at the seam whatever speed you arrived at. Tested: commit at 60 km, heat 0.26 → 1.0, flare 0.19 → 0.58 → 0.91 over the last ~1 s into the switch at 20 km.
- R28-2 The lock reoriented the ship: removed. The path stays locked (no abort), but the nose is free; no frame re-base on the lock.
- R28-3 Exit white handled more gracefully: the committed climb out runs on a timeline too (Re-entry → "Committed climb out", 4 s); the cloud-break builds steadily (0.08 → 0.78), a dimmer, softer white comes in over the last part of the climb, and after the switch it fades from whatever strength it actually reached over ~2.6 s (it used to jump to full white at the switch when no build-up had happened). The exit zone arms 2 s after entry (was 8, which skipped the build-up on a quick climb-out).

## v1.64 (2026-11-23): the burn shifted later to cover the switch (Shawn: starts a little too soon, ends too soon, doesn't mask the transition)
- The burn commits at 40 km (was 60).
- The full flare now holds 1.6 s after the switch (was 0.8; new slider Re-entry → "Flare holds after the switch") and fades over 1.8 s (was 1.4), so it covers the planet-side sky, clouds and ground settling in just after the switch, not only the switch itself.
- Note: settings saved earlier in the F9 console override new defaults; Reset all (or the Re-entry group's reset) picks up these.

## v1.65 (2026-11-23): the burn tapers out (Shawn: the burn ends abruptly, not a realistic taper)
- After the hold, the flare eases off on a smooth curve (was a linear drop); the heat holds through the flare, then tapers smoothly over the burn-off time (Re-entry → "Heat burn-off", 9 s) instead of a separate linear decay; the plasma streaks and sparks slow down as the heat bleeds off instead of rushing at full speed until they vanish. Tested: flare holds 1.6 s after the switch, eases to 0 over ~1.5 s, heat 0.99 → 0.62 over the next 3 s and onward.
- Fixed: if the lock began low (a slow or shallow descent already well below 40 km when it engaged), the time-based flare hadn't built by the switch; the flare now also rises with remaining altitude over the last ~3 km, so it's full at the switch however the lock began.

## v1.66 (2026-11-23): console flood "v126 ReferenceError: h is not defined"
- v1.65 put a comment mid-line in the heat code, which swallowed `const h = …` after it, so every frame in a planet's sky threw (the heat tint, shake and taper after entry didn't run). Fixed. Same class of bug as v1.41/v1.43/v1.55/v1.56.
- Prevention: one check script now runs on every build (build + syntax check + scan for code hidden after `//`), and the in-sky test shows console errors. Verified: entry into a sky, no console errors.

## v1.67 (2026-11-23): the flip fires at peak flare (Shawn: nail the burn's max intensity to the transition flip)
- Before, two clocks only roughly agreed: the burn/flare followed the committed timeline, while the flip fired separately when altitude crossed the hand-off line. Now one clock: during a committed entry the descent holds just above the line until the timeline ends; the flare reaches exactly 1.0 at the end of the timeline, and the flip fires on that same tick. Altitude only triggers the flip for an entry that isn't committed. The hold and taper after the flip are unchanged.
- The event log (F9) records "Re-entry · switch at flare …" on every entry. Tested: "switch at flare 1.00", no console errors.

## v1.68 (2026-11-23): the reveal after the switch, and late locks (Shawn: burn early on another planet; ends too soon, and as it tapers the switch pops in)
- The pop during the taper: the plasma pass stayed nearly opaque until the flare was half gone, then cleared over the last fraction of a second, so the planet-side view appeared in a snap. The cover now follows the flare evenly, so the view thins out gradually. Hold after the switch 1.6 → 2.0 s; fade 1.8 → 3.0 s (slider max raised to 6 s).
- Starts later and tighter: commit at 34 km (was 40), burn 6 s (was 7).
- Late locks: a lock that began low (e.g. at 20.6 km) let other movement (the approach drive, boost, your own speed) carry the ship below the switch line in space while its timeline held the flip back, so the flare faded before the switch. While committed, the lock now owns the descent (nothing else moves you on the system map), and a late lock gets a shorter burn in proportion to the altitude left (min 25%). Tested: late lock at 20.9 km → "switch at flare 1.00".
- Saved Re-entry values from older builds are dropped once (other sliders kept), so the new defaults apply; differing saved values may explain the timing differing on another planet.

## v1.69 (2026-11-23): planet genome (Shawn: "why the repetition… massive elemental variety… we barely have the variety of a quarter of our own solar system")
- Every world rolls a sub-type within its type plus continuous features, applied by one shared shader function in both the orbit view and the ground shader (so the ground matches what you saw from orbit):
  - Gas giants: banded / storm giant (several vortices) / ice giant (smooth, faint bands, cyan or blue) / hot jupiter (night side glows).
  - Lava: cracked crust with glowing seams / magma ocean / sulfur world (Io: yellows and oranges, dark volcanic craters glowing) / obsidian (black glass with glints).
  - Desert: dunes / rift desert / salt flats (white, polygon cracks) / cratered.
  - Ocean: continents / archipelago / hycean (all deep water, heavy cloud) / capped.
  - Jungle: green / violet / crimson / glowing (bioluminescent at night).
  - Ice: snowball / cracked ice moon (Europa's red lineae) / methane world (orange) / cratered ice.
  - Hot/cold: terminator / eyeball (an ocean where the star stands overhead) / twilight / scorched.
  - Airless: cratered rock / carbon (black, diamond glints) / iron (rust) / crystal (iridescent with glints).
  - Continuous: crater density / feature strength, polar caps of any size (on ~45% of eligible worlds), city lights on the night side of inhabited worlds (by population).
- The target readout names the sub-type ("SULFUR WORLD", "EYEBALL WORLD"…). The genome uses its own random stream, so the universe's layout doesn't change.
- Fixed: in systems without a gas giant, the "gas" slot fell back to the largest world, often the rocky one already chosen, so one planet appeared in two places. Checked 32 planets across 16 systems.
- Next: more worlds per system (everything assumes three: shaders, the map, lighting, targeting, draw order), and moons.

## v1.70 (2026-11-24): more worlds per system, and moons (Shawn: "more planets to go to… of varying distances… moons for different size planets, to understand scale")
- A system now holds up to 8 bodies (was 3): the three main worlds are unchanged (same names, places, positions), plus up to 3 of the system's other worlds (the generator already rolled up to 7; only 3 were ever shown), plus moons.
- Outer worlds sit 2-6x farther out than the main three (e.g. 36-41 Mm vs 1.5-19 Mm), so hyperlight trips scale with them (about 29 s to the farthest).
- Moons: gas giants get 1-3, other worlds with moons get 1. Moon types: sulfur (Io), methane with a hazy sky (Titan), cracked ice (Europa) or cratered ice, and airless rock, carbon or iron. Moons are about 0.6x the size the formula gives a small world, and orbit 4.5-9 radii out from a giant (3-6 from a rocky world). Named after their world: "Persephone I", "Persephone II".
- Moons with air can be landed on (Titan-type always, sulfur and ice sometimes). Tested: committed entry into "Ice Skies of Earhart I", no errors.
- From inside a world's sky, the other worlds are placed where they really are from that world (before, they were as seen from the warp gate), so a moon's giant can loom large in its sky.
- Targeting lists moons ("… · MOON · NO AIR"); the system description lists them as "a moon of …".
- Sky shader: the planet loop takes 8 bodies, drawn far to near, and skips any body whose disc, glow and rings can't reach the pixel, so the extra worlds cost little except where they are on screen.
- Universe layout unchanged: extra worlds and moons use their own random stream.

## v1.71 (2026-11-24): the 69% loading stall got worse; Windows stutters (Shawn: "the game is freezing brutally", Windows PC browser, at loading/title and every few seconds)
- Not reproducible in the headless test browser (v1.69 and v1.70 frame times and build times identical there; the console on Shawn's PC shows only harmless 404s for favicon.ico and music/tracks.json, each requested once).
- Likely cause: on Windows, Chrome compiles every graphics program through Microsoft's DirectX compiler, which inlines every function call and unrolls fixed-length loops; while it compiles, Chrome's GPU process blocks all drawing, so the loader (and the browser) looks frozen. 69% ("Painting the sky") is the space sky program, which holds the planet code. v1.69's genome added 10 noise calls (3 recomputing noise the planet code already had), 4 copies of an 8-cell crater loop and a 5-step vortex loop to it and to the ground program; v1.70 grew the planet tables from 3 to 8.
- Genome slimmed, same look (compared side by side): it reuses the planet's own three noise values; one shared detail noise replaces five branch-specific ones; one crater call (scale picked per type) instead of four; the crater and vortex loops are bounded by a never-set uniform, so the compiler keeps them as loops instead of unrolling. Noise calls 10 → 2, crater copies 4 → 1, in both the space sky and the ground program.
- Loader: each step now waits for a real repaint before starting its compile (it waited 30 ms, so the frozen screen could still show the previous step's words), and 69% reads "Painting the sky, star by star… (the first launch takes longest)" (Chrome caches compiled programs on disk, so later launches are faster).
- To measure on Windows: F9 → Copy settings lists "Load · 69% … N ms" (the sky compile) and every "Hitch · a frame took N ms".

## v1.72 (2026-11-24): the white-screen freeze (Shawn: frozen in hyperlight toward a moon, music still playing; after the pause menu, a white screen; console: "planet sky Error", then "ground Error: null" repeated)
- Cause: the browser lost its graphics context. "Error: null" from the program checks is what WebGL returns once the context is gone. The background build of the planet sky program (the space sky plus the in-atmosphere sky, with the whole planet code in it twice) took so long to compile on Windows that Chrome's GPU watchdog killed the graphics process. The game kept running (music) but could draw nothing, and the build queue kept retrying the programs.
- Compile size: the noise function's three octaves are now a loop the compiler can't unroll (bounded by a never-set uniform), so every noise call compiles to one copy of the noise instead of three. The noise is most of the planet code, so the space sky, the planet sky and the ground program all shrink a lot. Same values, same look (compared side by side).
- Context loss: a "Graphics reset" screen with a Reload button (progress is saved first) instead of a white screen; the build queue stops; program checks report "graphics context lost" instead of a wall of shader source. Tested by forcing a context loss.

## v1.73 (2026-11-25): rollback to v1.68 + both score styles (Shawn: "give me the last version we didn't have these problems"; "I liked the older style music too… switch between both styles")
- Base: v1.68, the last build played without freezes. v1.69–v1.72 (planet genome, moons, compile diet) are set aside until the freeze is solved; their source stays in v125/src. v1.68's source was recovered byte-exact from its built file (v168src/), and v1.73 is built from it.
- Music: the classic score from v1.13 (arpeggio, 808s, trap hats with rolls, pentatonic lead, the groove) is back alongside the night set (the soft Weeknd-style score from v1.18). All of the classic engine's parts were still in the code; only its sequencer had been replaced. Each star system picks a style (classic in about two systems of three); Settings → Audio (and the old settings page) → "Score style" cycles both / classic / night. Switching fades one score out and the other in; the radio still silences both.
- Tested: style per system (12 systems: 7 classic, 5 night), both sequencers schedule with no errors.
- Boost toned down (Shawn: "too crazy": too fast overall, everything rushes past, kicks in too hard):
  - Kick-in: boost builds over ~2 s instead of jumping to full (bite 7 → 2, velocity response while boosting 3 → 1.6).
  - Speed: top 630 → 480 u/s; the long-hold surge +35% → +20%, overdrive +55% → +25%. Measured holding boost: 0.5 s 463 → 112, 2 s 663 → 438, 8 s 879 → 583 u/s.
  - Rushing past: crossing the system on boost 5 → 3 km/s (long-hold doubling now ×1.5), and the local scene streams at most 180 m/s extra (was 700).
  - Saved Flight sliders from older builds are dropped once so these defaults apply (all in F9 → Flight).

## v1.74 (2026-11-25): the freeze is older than v1.69 (Shawn: v1.73, built on v1.68, still freezes)
- So the cause predates the planet genome and moons: the large planet programs (planet sky, ground, clouds) that compile in the background since ~v1.42–v1.50, on Shawn's Windows GPU.
- Ported v1.72's compile fix to the v1.68 base: the noise function's three octaves are a loop the compiler can't unroll, so every noise call compiles to one copy instead of three (space sky, planet sky, ground, clouds). Same look (compared with v1.73 at the same spot).
- Graphics reset: a "Graphics reset" screen with Reload (progress saved first) instead of a white screen; the build queue stops. The screen names the program that was being built when the reset happened (or says none was), and the note is saved: on the next launch it goes into the log as "Graphics · last reset …", which F9 → Copy settings now includes.
- Seen in the headless test: a program's "built" time can be short while the first frame that draws it stalls (a 5.6 s hitch after the plasma build in software rendering), so the freeze may come at a program's first use rather than while it builds. If the reset note says "no program was being built", that's where to look next.

## v1.75 (2026-11-25): test tools for the freeze (Shawn: "a version with more robust testing that allows me to play it, and if it freezes you catch what system caused it… and offer options to turn that off")
- v1.74 + a flight recorder, in the browser test build only (the store build carries the code but never runs it):
  - Every 4 s one frame is timed stage by stage (cockpit, solids, ground, sky, clouds, life, weather, sprites, plasma, glass, bloom, rays, composite, HUD), each stage waited on with a 1-pixel read so the time is the GPU's.
  - Programs built by the background queue are tagged with its name; it notes which program is being built and which are drawn for the first time (a driver may compile at first use), every frame gap over 1.5 s, and frames stopping while the code still runs.
  - A heartbeat goes to local storage every second, so a freeze that kills the tab is still on record.
  - After a graphics reset, or at the next launch after a session that didn't end cleanly, a Test tools panel names the likely culprits (most likely first: building at the time, first drawn at the time, slowest stages) and offers switches; F10 opens it any time. Copy report gives everything as text, GPU model included.
  - Switches (kept until changed, applied on reload): clouds, ground, background builds, re-entry plasma, weather, bloom and light shafts, creatures and swarms, nebula sheets and particles, lower resolution (60%).
- Tested in the headless browser: stage times recorded; a hitch on entering a sky named "clouds" as being built and first drawn; a forced reset opened the panel with clouds as the top suspect; a relaunch after an unclean session opened the report; with Clouds off the clouds stage was gone.
- In software rendering the clouds stage is the slowest (about 200 ms vs 130–150 for the sky), which fits the clouds theory; Shawn's GPU will tell.

## v1.76 (2026-11-25, not handed over on its own): planet gravity (Shawn: "planets to have a gravity effect… glide on the surface easily, only if the user tilts up over 35% do they escape… slightly less than 1 atmos")
- In a planet's sky (not during the committed entry or exit): below the break-free nose-up angle (35°) the world pulls you down at 0.9 g; forward speed gives lift, so you settle into a glide (sink about 6 m/s level at ~184 u/s, faster when slow); a cushion within 350 m of the ground lets you skim the surface instead of hitting it. Above 35° nose-up the pull lets go and you climb. Sliders: F9 → Gravity (gravity, break-free angle, lift, cushion height).
- Tested: level at 184 u/s sink 5.9 m/s; nose up 40° sink 0, climbing.

## v1.77 (2026-11-25): the freeze found and fixed (Shawn's v1.75 report)
- The recorder's report on Shawn's PC (RTX 3050 Ti Laptop, Chrome, ANGLE Direct3D11): "planet sky built (59682 ms)", a 44.5 s stall in space while it compiled (the whole browser froze: Chrome's GPU process was busy). Everything else is fine: clouds 1.1 s, ground 1.65 s, every drawing stage under 25 ms.
- Cause: the planet sky program's atmosphere section calls the value noise 28 times and the cloud function 3 times; each noise call unrolled to 3 layers × 8 hashed corners, so the DirectX compiler wrote out roughly a thousand copies of the hash function, plus a second full copy of the planet function.
- Fix: in the planet sky program only (#ifdef ATM), the noise functions (vn, tn, sv3; sn was already a loop) are small loops over corners and layers bounded by a never-set uniform, so the compiler can't unroll them. Same values (renders match v1.75). The space sky, clouds and ground keep their unrolled forms: they compile quickly, and in testing the loop forms made the clouds about 4x slower to draw in software rendering.
- Includes v1.76's gravity. To confirm on Shawn's PC: the F9 log's "planet sky built (… ms)" should drop from ~60 s to a few seconds.

## v1.78 — Windows freeze: derivative inside the planet loop
- Cause found: `fwidth()` (ring edge softening) inside `planet()`, which runs inside the sky's uniform-bounded loop. On ANGLE/D3D11 (FXC) a gradient op inside a dynamic loop forces an unroll attempt — matches the 9.6 s (space sky) and 60 s (planet sky) compiles in the v1.75/v1.77 reports. v1.25's loop was constant, so it never hit this.
- Fix: pixel angular size computed once in sky main() (`gPxA=length(fwidth(d))`), ring softness derived from it; no derivatives left inside any dynamic loop in the sky shaders.
- Check: ringed giant (Persephone, system 15) renders identically to v1.77 in SwiftShader; no errors. Test artifact republished as v1.78.

## v1.79 — start gate for diagnosing loading freezes
- v1.78 still froze completely in Edge before reaching a planet; F10 did nothing. Cause of the missing report: the heartbeat and launch check only ran after boot, so a freeze during loading left no trace, and the panel only opened once loading finished.
- Test builds now open TEST TOOLS before any graphics program is built: last session's report (now including the loading step it died on), switches, Start. TEST button top-left and the ` key also open it.
- New switches that split the space sky: Planets in the sky (NOPL), Sky extras (NOFX: galaxy, ribbon, ringworld, black hole, phenomena), Big stars (NOBS).
- Gate skipped under automation (navigator.webdriver). Verified: gate renders, Start boots normally, all three sky switches off compiles and runs with no errors.

## v1.80 — planet sky is the remaining freeze
- v1.79 report (Edge, RTX 3050 Ti, D3D11): froze in space while the background queue was building "planet sky" (15.9 s in, still going). The space sky now loads without a slow-load line, so the v1.78 fwidth fix worked for it; the planet-side variant (#define ATM) is still too heavy for FXC.
- Added switch "World below (from the sky)" (NOGND): drops the detailed ground pattern seen from high in a planet sky (≈25 noise calls). All define combinations compile in SwiftShader.
- Bisect plan sent: Background builds off to fly freely; then planet-sky switches to find the heavy part.

## v1.81 — the actual freeze mechanism
- v1.80 report: planet sky still took 26 s with the ground detail off; space sky 7.2 s at 69%. Frames kept running for the first ~15 s of the background build, then stopped.
- Cause: progA polled KHR_parallel_shader_compile for at most 900 × 16 ms (~15 s), then called getProgramParameter(LINK_STATUS) anyway. On Chrome/Edge that call blocks the shared GPU process until the compile finishes, which freezes every tab. The 15.9 s "being built" in the v1.79 report matches the cap.
- Fix: progA waits indefinitely (up to 10 min, 16 ms polls then 100 ms), bails on context loss. The draw path no longer builds the planet sky synchronously when entering a sky; the space sky stands in until the background build finishes (queued to the front).
- Still to do: the compiles themselves are slow on FXC (space sky ~7 s at load, planet sky ~26 s). No longer a freeze, but a long load and late planet sky. Shrink them next.
- Confirmed by Shawn on Windows Edge (v1.81 report, World below and Background builds still switched off): no hang. Planet sky built in 74 ms, clouds 40 ms, ground 53 ms (likely the browser's shader cache from the earlier runs); one 4.2 s hitch in space; 73% "Bending the light" 1656 ms at load. Shawn: "it's not hanging anymore", ok to push to the test environment.
- Still to look at: "frame start" stage 36–100 ms on some measured frames; first-time (uncached) compile times for new players.

## v1.82 (2026-11-29): pilot controls (Shawn: roll by default, mouse wheel weapons, right click boost, Shift full throttle, Ctrl zero / hold reverse, Q hyperlight, E target, R radio, C view, middle mouse look behind, mining laser first)
- New control scheme "pilot", default for mouse and keyboard (one-time switch; Settings → Controls cycles standard / space sim / pilot):
  - Mouse steers (pitch and turn), A D roll, W S throttle up and down, Z X sink and rise.
  - Shift on its own: throttle to full (on release, so Shift E doesn't). Ctrl: throttle to zero; held past 0.35 s, eases into reverse; letting go returns to zero.
  - Left click or Space fire, right click (hold) boost, wheel next/previous weapon, middle click (hold) rear view: the camera snaps to face straight back and the cockpit is hidden, snaps forward on release.
  - Q hyperlight, E next target (Shift E previous), F interact, R radio, C cockpit, Tab console. Old keys (G, T, J, N, I, B, L) still work.
- Weapon order on the keys and wheel: 1 mining laser, 2 Gatling, 3 scatter, 4 lance, 5 seekers; the mining laser is equipped at start.
- Known: the browser reserves some Ctrl shortcuts (Ctrl W closes the tab, Ctrl T, Ctrl N) unless the game is full screen, where the keyboard is locked; others (Ctrl D, Ctrl S) are blocked in flight.
- Tested headless: Shift → full, Ctrl tap → 0, Ctrl hold → reverse, wheel and 1 pick weapons, Shift E leaves throttle, right click boost flag, middle click rear view and back.
- Next: fold journal, cargo management, missions, gate and star map into the console.

## v1.83 (2026-11-29): Shift boost again, screen HUD, HUD key, console holds every screen
- Shawn: Shift should still boost (right click too); Ctrl zeroes; "hold Esc to exit" wasn't wanted (Esc leaves full screen as before); Q again cancels hyperlight; brighter target marker; a traditional HUD around the screen when the cockpit is off; a key to toggle the HUD; the console changes.
- Shift boosts (and right click in pilot controls); Shift no longer sets full throttle. Ctrl: tap zero, hold reverse.
- Removed v1.82's keyboard lock in full screen (it caused Chrome's "press and hold Esc"). Ctrl W / T / N stay with the browser.
- H hides and shows the HUD; stats moved to F3.
- Cockpit off: the HUD is flat (no visor curve) and fills the view, so speed/credits sit at the left edge, target/distance at the right edge, bars at the top, the system map at the bottom; full brightness.
- Target marker: heavier strokes with a dark outline, brighter (0.7 + 0.5 × HUD brightness); the lock-in bracket and gun-point marker brighter.
- Console tabs: STATUS, CARGO, MISSIONS, GATE, MAP, LOG, COMMS. Missions, gate and log reuse the old panels' rows (captured instead of opened); cargo lists the hold (Enter use one, Del jettison one, full hold view row); map draws the system and lists every target with distance (Enter targets it) plus the galaxy star map. Q/E or arrows switch tabs, W/S pick rows, Enter/F/click runs, 1–7 jump to tabs, Esc backs out of a sub-list. I, B, J, N, L open the console straight on cargo, missions, gate, map, log. Dropping a contract asks for a second press.
- Contextual panels (trader, hail, outfitter, the gate when you fly up to it) still open as before.
- Tested headless: Shift boost, H toggle, every console tab, picking a target from MAP, Esc closes.

## v1.84 (2026-11-29): 3D scanner, key hints, cinematic bars, HUD at wide view, pickup sounds
- Gyro → 3D scanner (Shawn: "make sense in this 3d world, for spatial awareness of targeted objects relative to us"): the disc is the ship's own horizontal plane, ahead up the screen, rings at 1/3 and 2/3 of an 8 km log range, field-of-view wedge. Every contact sits at its bearing and range with a stalk up or down to its height (square above, triangle below); planets and far places ride the rim as diamonds. The target is amber with its name and elevation (and BEHIND when it is). Hostiles red.
- Key hints follow the current scheme and remaps (KY helper): HYPERLIGHT READY · Q in pilot controls (G otherwise), F · HAIL/OPEN, hyperlight tip, target/answer tips, seekers tip, hold-full tip, radio line; mining laser shown as weapon 1; help card weapon order fixed.
- Cinematic bars: the HUD fits between them (flat screen HUD and cockpit HUD).
- At wide view (boost, hyperlight) the cockpit HUD keeps its size on screen instead of shrinking with the wider field of view.
- Sounds: the special pickups (water ice, volatiles, nickel-iron, relics) had no sound at all (their handler returned before the chime). They now play the pickup chime. Other pickups were already chiming.

## v1.85 (2026-11-29): the console as the hub
- Map: one click on a row targets it (picking rows run on the first click; contract rows still select first).
- Missions: active contracts listed with pay and faction; Enter (or click) makes one the tracked contract, which the HUD objective follows; Del twice drops it (costs standing); rank, objective and standing rows below.
- Comms (new list): radio on/off, next song, score style (mixed/classic/night), radio volume, comms chatter volume, mute all, recent channel messages.
- Options (new tab): controls scheme, invert pitch, mouse sensitivity, cockpit/screen HUD, HUD colour, brightness, size, cinematic bars, engine volume, all settings.
- Tabs: STATUS · CARGO · MISSIONS · GATE · MAP · COMMS · LOG · OPTIONS (1–8).
- Test builds no longer open the test panel at every launch: only after a session that ended badly. The TEST button and F10 still open it; if any test switch is off, a tip says so.

## Spec feature 1 (2026-11-29): swept bullet hits + lookahead rock loading — no change needed
- Swept hits: already in place. Each bullet is tested as the segment it travelled this frame (closest approach to each rock's bounding sphere, rock positions computed from its cell every frame). Unit test: a 2600 u/s round (43 m per frame) through a 3 m rock hits; a 300 m step through a 2 m rock hits; a path 5 m to the side misses.
- Lookahead: every time the camera enters a new cell, the whole sphere of cells around it is generated in one pass, never running out of budget (measured while boosting through a field: 16 rebuilds, 0 saturated, at most 170 of 1728 slots used, 0.71 ms each in SwiftShader). Reordering which cells load first therefore changes nothing; rocks ahead already exist out to each layer's full radius (4.5 km big rocks, 920 m mid, 288 m small). Loading cells beyond that radius would mean changing ranges, which the rules forbid.
- Noted: rocks between ~2.4 km and 4.5 km are drawn but bullets aren't tested against them (hit range 2.4 km + radius); only the lance (2.6 km) and seekers reach that far.
- Regression suite written (reg.sh + reg168.js + relo.mjs): boot, frame time, field flight, shooting, hyperlight, planet entry and exit, settings save + reload. Baseline v1.85: all pass, no errors; settings survive a reload. Headless frame time (SwiftShader, 480×270) 226 ms: CPU rendering, not comparable to real hardware; real numbers need F3 stats on the PC / Quest.

## v1.86 (2026-11-29): spec feature 2, spice replaces fuel
- One flag (SPX): on by default; the TEST panel switch "Spice economy" or ?fuel in the address turns it off and the old fuel game is back unchanged (verified: fuel drains on boost, FUEL gauge, G hyperlight, no spice pickups).
- Fuel pinned at 100 and its use skipped; HUD FUEL bar replaced by HYPER: four purple pips.
- Red spice (the existing spice meter, now shown as four B-TIME segments): broken rocks drop red spice pickups (55% of rocks over 2 m, 1–2 each, from the existing pickup pool, magnet pull, +6 each, no hold space). Hold G (pilot controls; Y in the other schemes) for bullet time: time runs at 0.3, one segment drains per 2.5 s. The automatic crash slow-time still uses it too. Blooms and planet cloud layers still give red.
- Purple spice: hyperlight charges (ST.hyp, 4 × 25). Lingering near living things in space (creatures, faunas, leviathans, wisps) fills them; a jump spends one when the drive lights; at under one charge hyperlight won't engage ("No hyperlight charge…"). Starts full.
- Yellow spice: when flying under 1.2 km over planet ground, up to ten pickups sit on the ground ahead; each +1 yellow spice and +10 credits. Shown in the console (status, cargo).
- No new draw calls: all pickups are the existing gem instances (red = Cinnabar tint, yellow = Pyrite tint).
- Save data: new fields ST.hyp and ST.ysp are added to the save (old saves load; nothing removed or renamed). Settings untouched.
- Perf (SwiftShader 320×180, 20 s boosting, two runs each): v1.85 frame 117.8 / 115.4 ms, simulate 0.776 / 0.768 ms; v1.86 frame 110.6 / 113.9 ms, simulate 0.631 / 0.708 ms. No measurable cost.
- Regression, flag on and flag off: boot, field flight, shooting, hyperlight, planet entry, exit, settings reload: all pass, no errors. Feature checks: fuel stays 100 on boost; 4 red pickups from 6 broken rocks, collected 60 → 84; bullet time slow 0.30, 64 → 56 drained; hyperlight 100 → 76 (one charge spent, a little refilled); blocked at 10; 2 yellow pickups on the ground at 300 m altitude.

## v1.87 (2026-11-29): free-direction hyperlight (Shawn: "hyperlight in any direction")
- Flag FHX (TEST panel "Free-direction hyperlight"), default on; off = the old target-only hyperlight (verified: Q without READY just shows the tip).
- Q without a READY target spools and jumps where the nose points, up to 60 Mm, with the same spool, effects, curve-around and mass drop-out as a targeted jump. A READY target still takes priority. It spends a purple charge like any jump.
- A free jump ends at half throttle (cancelled with Q, dropped out for a world in the way, or at the end of its run).
- Tested: no target, nose at yaw 1.1: moved 0.57 Mm in 20 s of headless time exactly along the nose (dot 1.000), charge 100 → 78, Q cancel → throttle 0.5.
- Perf (320×180, 20 s boost, two runs): frame 126.7 / 115.7 ms, simulate 0.845 / 0.819 ms (v1.86: 110.6 / 113.9 and 0.63 / 0.71). The new code only runs when the drive is engaged, which this test never does, so the spread is run-to-run noise in the software renderer; worth confirming with F3 on real hardware.
- Regression: boot, field flight, shooting, hyperlight, planet entry, exit, settings reload: all pass, no errors.

## v1.88 (2026-11-29): spec feature 3, ground vehicle
- Flag GVX (TEST panel "Ground vehicle"), default on; off = flight only (the landing check never runs).
- Touch down: in a planet sky with ground, under 30 m above it and slower than 260 u/s, the ship becomes a ground vehicle (tip lists the keys). Not during the committed entry or exit.
- Driving: W accelerates (70 u/s², 95 boosting), S brakes (150) then reverses (to −84), coasting drag; top 189, Shift (or right click) 275; A/D steer, reversed in reverse, sharper with speed; mouse still turns and looks (pitch clamped). The ship stays level.
- Hover 4 m above the terrain on a spring (120) and damper (22) under 74 m/s² gravity; the suspension only acts on the way down, so Space hops fly free (86 m/s up, ≈50 m peak on flat ground). Space hops instead of firing while landed; mouse fire still works.
- Q (hyperlight) on the ground launches: up at 260 m/s, nose up, full throttle; no re-landing for 4 s. No hyperlight charge used.
- Ground collision damage is skipped while driving.
- Tested: landed at 20 m; W → 189; Shift → 274; S → −84; hop peak 40 m over the ground below (moving over uneven terrain, low frame rate); Q → flight, climbed 302 m. Found and fixed during testing: unpressed steering keys gave NaN (heading broke), the boost cap let speed creep past 275, the damper killed hops.
- Perf (320×180, 20 s boost, two runs): frame 109.5 / 110.1 ms, simulate 0.696 / 0.703 ms (v1.87: 126.7 / 115.7, 0.85 / 0.82). The vehicle code only runs on planet ground; no measurable cost in space.
- Regression: boot, field flight, shooting, hyperlight, planet entry, exit, settings reload: all pass, no errors.

## v1.89 (2026-11-29): re-entry burn driven by altitude, swap at the peak (Shawn's brief)
- Flag BRX (TEST panel "Burn by altitude"), default on; off = the timed burn exactly as before. Worlds with ground only; gas giants keep the timed burn (their cloud-top floor sits above the new swap altitude).
- One progress value from altitude above the ground base: 0 at 20 km, smoothstep up to 1 at the middle of the cloud deck ((8.5 + 15.5) / 2 = 12 km), smoothstep down to 0 at the deck base (8.5 km). Heat glow, plasma, flare/blackout (smoothstep 0.55–1 of progress), shake, canopy tint, flash and the heat sound all read it; the only smoothing is a 0.2 s ease of the altitude value. No timers: the flare holds, the timed burn-off and the committed timed climb are bypassed.
- The swap happens at the peak: in at 12 km (space→sky, you arrive in the sky at that altitude, no longer at 20 km), out at 12.25 km (250 m of hysteresis so the two never bounce). Exit reads the same curve in reverse.
- The entry still commits (at 20 km, descending): it carries you down at your own closing speed, at least 1.5 km/s, and can't stall in the band; no timeline.
- Terrain: highest ground in 4,000 samples over ±200 km on two passes 0.74 and 1.40 km; peaks never reach the 7.3 km limit, so no cap was added.
- Tested at cruise and at full boost, recording altitude and progress every frame: same curve at both speeds (e.g. 17 km p 0.30/0.31, 15 km 0.67/0.66, 13 km 0.95/0.95), swap 12.03 → 12.00 km at progress 1.0 on both sides (boost 12.12 → 12.00), max lag of the eased value 0.05–0.07. Exit: swap 12.26 → 12.27 km at progress 1.0, mirroring entry (13 km 0.96, 11.5 km 0.94, 10 km 0.42).
- Perf (320×180, 20 s boost, two runs): frame 112.6 / 109.9 ms, simulate 0.706 / 0.685 ms (v1.88: 109.5 / 110.1, 0.70 / 0.70). No measurable cost.
- Regression, flag on and off: boot, field flight, shooting, hyperlight, planet entry, exit, settings reload: all pass, no errors. (The regression dive now starts at 21 km: with the burn starting at 20 km instead of 34, a cruise dive from 26 km takes longer to commit.)

## v1.90 (2026-11-29): hyperlight went the wrong way near a planet
- Shawn: after hyperlighting close to a planet, then elsewhere, then back toward the planet, the jump went in a strange direction.
- Cause (since v1.87): READY needs the target more than five radii away, so close to a planet it never comes; Q then started a free jump. A free jump has no destination world, so the planet straight ahead counted as an obstacle and the curve-around steering bent the trip away from it. Reproduced on v1.89 from 1.1 Mm up, planet targeted and dead ahead: the jump turned fully around (heading · planet −1.00) and flew out to 2.85 Mm.
- Fix: (1) a target within ~10° of the nose counts as the destination even before READY; (2) a free jump that meets a world ahead becomes a jump to that world (targeted, drops out before it) instead of curving round it.
- Tested on v1.90: targeted and close: heading · planet 1.00, 1.1 → 0.56 Mm; free jump at the planet: switches to it, 1.1 → 0.58 Mm, heading 1.00. Regression: all pass, no errors.

## v1.91 (2026-11-29): exit is a blackout, and you fly yourself out
- Shawn: the exit made the ship accelerate unstoppably, even reverse couldn't slow it; and leaving should be a blackout: gradual dimming, then boom, outer space.
- Cause of the runaway: the old committed exit (v1.56/v1.63): once committed it lifted the ship up a timeline every frame and froze throttle and boost. Still active on gas giants and with the altitude-burn switch off.
- With the altitude burn on (default), the committed exit is gone everywhere, gas giants included: the climb is yours, reverse works. The old cloud-break white after leaving is off.
- Exit visual: a black overlay dims with altitude while climbing (8.5 km 0 → 12 km 1, the same curve as the burn; gas giants: the last 3 km below their top), full black at the swap, and space comes in clear within ~0.2 s. No burn plasma on the way out (in space moving away it bleeds off).
- The burn shows only on the way in: in space while closing on the world, and in the sky only on a descent that came from space (a climb that turns back down inside the sky shows nothing). Fixed during testing: on arrival a stale climb rate flagged the descent as a climb.
- Tested: exit at boost: dim 0.18 at 9.5 km, 0.58 at 10.5, 0.85 at 11.2, 0.98 at 11.8, 1.00 at the 12.27 km swap, then 0.75 / 0.42 / 0.13 / 0 over the next frames in space; no heat; reverse in space: 684 → 57 u/s. Entry at cruise and boost unchanged (swap at 12 km at progress 1, lag ≤ 0.07). Regression: all pass, no errors.

## v1.92 (2026-11-29): colours, iridescence, approach speed, pilot blackout, oxygen/weapons regression, wheel
- Big one found: v1.86 put the fuel block behind the spice flag, and the same block also ran oxygen, the weapons-energy recharge and hull patching. With spice on (the default) none of them ran: weapons never recharged ("ran out of weapons fuel"), oxygen never ticked. Fixed: only the fuel lines sit behind the flag. Weapons now recharge in ~20 s once you stop firing (was 45 s); the "spent" tip says so and points to energy cells.
- Skies: rendered the same 8 systems before and after. Before: all eight green/teal/blue, five with harsh oil-slick iridescence. Now: ~40% of systems in reds/oranges/golds (brighter), ~15% greens/teals, the rest anywhere; richer saturation, fewer gloomy skies; places stay closer to their system's hue; iridescence in ~12% and gentler, rainbow ~14%. First generator draws discarded (nearby systems drew similar hues). Existing universes change colour. Oranges still render toward rose/red in the sky shader; more tuning needs screenshots.
- Asteroids no longer pick up the sky's iridescence/rainbow in their ambient light and reflections (the shared nebula lookup now skips the effect for rocks); far fog still matches the sky. Crystal rocks keep their own sheen.
- Throttle near a planet: the approach drive streamed the asteroid field past at up to 3.2 km/s; now capped at 450 m/s.
- Blackout: a pilot's blackout instead of flat black: colour drains (greyscale), the view darkens and tunnels in from the edges with a dark red tint, the centre goes last (fully dark from ~80%). After the swap it lifts like smoke: dark, then grey haze and blur thinning over the first 2 km of altitude in space. Tested: 10.8 km 0.72, 11.2 0.84, 11.6 0.94, 12.0 1.00; space 12.4 smoke 0.99, 12.9 0.73, 13.5 0.34, 14.0 0.05, then clear.
- "Projectiles hit something in front at start": nothing is hit (checked every bullet test at spawn). The game now starts on the mining laser, whose rounds stop at ~780 m, which read as hitting a wall. Rounds now fade out over the last 40% of their range.
- Mouse wheel: scroll up = next weapon, down = previous.
- Perf (320×180, 20 s boost, two runs): frame 112.5 / 113.7 ms, simulate 0.724 / 0.682 ms. Regression: all pass, no errors.

## v1.93 (2026-11-29): shader timing lab
- First-launch build times on Windows (space sky ~7 s at 69%, planet sky 20–30 s) can't be measured here (no DirectX compiler; the shader-size estimate says the sky is less than half v1.25's, so size isn't the cause). The TEST panel now has "Shader timing lab": it compiles the space sky, the planet sky, clouds and ground, plus versions with one piece taken out (planets, close star, big stars, extras, ground detail, loop-form noise), one at a time in the background, each salted so the shader cache can't answer, and logs the driver's time for each into the report. Headless check: all twelve compile, no errors.

## v1.94 (2026-11-29): planet genome, more worlds and moons brought back (v1.69–v1.72 onto the current line)
- Three-way merge per source file: base v1.68, theirs v1.72 (split from the built files at each source file's opening lines), ours v1.93. 11 conflicts, resolved by hand: kept our test tools, bq queue, noise forms and pixel-size fix; added the genome functions; the 8-body planet loop now sits inside our "no planets" switch; hyperlight's obstacle loop covers all bodies and keeps the v1.90 free-jump fix; the sky draw keeps v1.81's never-build-on-the-spot rule with v1.70's 8-body uniforms. One merge slip (our test-tools block dropped where a comment line of = signs fooled the conflict parser) caught by the syntax check and restored from a backup (v193src_backup).
- In: world sub-types and features (sulfur, eyeball, storm giant, hycean, glowing jungle, cracked ice moon, crystal…) in the orbit view and on the ground; up to 8 bodies per system (outer worlds, moons named "Persephone I"), moons with air can be landed on; target readout names the sub-type, moons marked MOON; other worlds placed where they really are from inside a sky. Not taken from that line: its own freeze-hunt test tools (ours are newer).
- Checked: 10 systems roll 4–8 bodies each with sub-types and moons (e.g. "ice giant, archipelago, snowball, dune world, cratered desert, archipelago, methane world (moon), methane world (moon)"); planets and a moon render; no planet loops left at 3.
- Perf (320×180, 20 s boost): 115.1 / 113.4 ms frame, 0.71 / 0.72 ms simulate. Regression: all pass, no errors.

## v1.95 (2026-11-29): the racing line (Shawn's design)
- "Total crash on new universe generation" (worked the second time): could not reproduce: 150 fresh universes generated and every place in each home system visited, no errors. The first launch of a new universe reloads the page and builds the graphics again, which on Windows can be the slow first build; worth a Copy report from the TEST panel if it happens again.
- Racing line (TEST switch "Racing line", default on; H hides it with the HUD):
  - Select a target: a dashed GPS line draws out along the path within 0.5 s. Hold the target 1.1 s and the track builds from the ship, rib by rib over 1.6 s (new ribs flash): two rails, two inner rails, a curved trough across each rib, posts every third rib, in the HUD colour, as additive laser lines (one instanced draw, ≤ 640 segments, thickness grows with distance so far lines stay visible).
  - Generation: a bezier from the ship (along the nose) toward the target, a weave seeded by target and system (1–3 waves, up to 280 m), every point pushed out of the no-hit sphere of each big and huge rock (radius × 1.25–1.35 + track width + 25 m), smoothed, then banked into its turns (parallel-transported frame, bank up to ~34°). Point spacing and width follow speed (110 m or speed × 0.45; width 18–46 m), so turns stay flyable at full throttle or boost. Length up to 7 km; near the end it lays the next stretch from where the track points; far targets (planets, places) keep extending.
  - Gravity: once you're on it (within the width, flying along it), a pull draws you back to the centre line and damps sideways drift (weaker while boosting). Steer off hard (more than ~2× width out, or flying across it) and you break free; a dashed laser connector then curves from the ship back onto the track ahead. More than 1.8 km off, the track rebuilds from you.
- Tested: gate targeted at 760 m: track of 10 segments, 18 m wide, 99 laser segments when fully drawn; placed on it: held (lateral 3 m); steered hard away: broke free. Perf (320×180, 20 s boost toward the gate, two runs each): on 118.0 / 117.8 ms, simulate 0.80 / 0.82 ms (125 lasers, 27 segments); off 118.5 / 124.5 ms, 0.83 / 0.83 ms. No measurable cost. Regression: all pass, no errors.

## v1.96 (2026-11-29): station play counter (site PR #234)
- Game: one navigator.sendBeacon('/api/ie-plays', {song, build:'test', ts}) when a station track starts playing (flag set when a new track is loaded, consumed on 'playing', so resumes after pauses/stalls don't count; same song within 5 s ignored); test build only; try/catch. Song id = file name without extension.
- Site (shawncres/ikosagon PR #234, not merged): /api/ie-plays on the existing Neon Postgres (table ie_plays), origin-checked, song ids validated against the IkoArtist tracks in /projects/ai-recording-artist, no PII; GET ?summary=1 and ?song=<id> (s-maxage=60); IkoArtist playlist shows "N plays" (hidden on failure or zero); /infiniteendtest updated to v1.96.
- Reported but not reproduced: switching weapons also switches the radio song (no code path links them; mouse wheel and number keys traced; asked Shawn for details).

## v1.97 (2026-11-29): racing line polish, middle-button pull, click clears messages
- Middle button with a track up: pulls the ship onto the road a little ahead and turns it to run along it (no break-free while held); without a track it's still rear view. Tested: 150 m off the line → on it, 1.9 m lateral.
- Look: rails drawn as smooth Catmull-Rom curves (three steps per stretch) in the HUD's main colour; cross ribs every other point, triangulated surface between ribs (alternating diagonals across the four lanes), posts every fourth point, all in the HUD accent colour, thinner lines; GPS dashes finer.
- A click clears any message: an open panel closes unless the click is on one of its rows or buttons; the HUD tip and radio lines clear.
- Regression: all pass, no errors.

## v1.98 (2026-11-29): wider road, gravity, ride reward
- Road twice as wide (36–95 m, by speed).
- Gravity: the pull toward the centre grows with distance out (2.2 → 5.7 per s²), sideways drift damped harder, a slipstream along the road (up to +25% speed); about half strength while boosting.
- Reward for staying on: purple spice (hyperlight charge) flows in while riding (~one charge per 15 s), and every 6 s on the line pays 4–20 credits ("ON THE LINE 18s · +7 CR · SPICE"); the streak runs down quickly once you leave. Shimmer: a bright wave runs down the rails toward you and purple motes stream off the rails into the ship while you ride.
- Tested: placed 30 m off a 36 m road: held on (10–16 m lateral), hyperlight charge 10 → 28 in 5 s of headless time. Regression: all pass, no errors.

## v1.99 — ram rich rocks; menu mouse rule; middle-click wheel selector
- RAMX (TEST "Ram rich rocks", default on): flying into a rich rock (geode) at 60 u/s or faster cracks it and spills 2 gems (lasering one gives 3-6, plus the mining-laser bonus). The ship bounces off and takes a knock (shield first). Below 60 u/s it just bumps. Off = the old pass-through.
- MCX (TEST "Menu mouse", default on): in the list panel, the hold and the console, a left click closes and a right click accepts (the row, tab or button under the pointer, else the highlighted row). A quick middle click in flight cycles what the wheel adjusts (WEAPON / MUSIC / TARGET). Holding middle for 0.26 s still pulls onto the racing line, or gives rear view. Off = the old clicks.
- Tested (headless): rammed at 250: rock broken +1, ore collected; right click ran the panel row; left click closed the panel and the console; middle tap set MUSIC, then TARGET (gate), then back to WEAPON; middle hold gave rear view.
- Perf (320×180, 20 s boost) v1.98 vs v1.99: 119.0 / 122.4 vs 118.7 / 121.8 ms frame, sim ~0.8 ms both. Regression: all pass, no errors.

## v2.00 — no rear view on middle mouse
- MCX on: middle hold only pulls onto the racing line; rear view removed (flag off restores it). Deployed to /infiniteendtest (PR #236).

## v2.01 — smart auto target (NIX, TEST "Smart target", default on)
- The auto target picks, in order: whoever is shooting you; a low-supply swarm or the job's own target; a bounty raider within 4 km; a station within 5 km once the hold is 60% full; an unscanned swarm, life form or ion storm within 2.5 km; the gate when the course or trail runs through it; with nothing to do, the rich rock. The current pick keeps 1.3x range so it doesn't flick. A lost manual target hands back to the auto target. Off = old (falls back to the gate).
- Ships and the rich rock aren't in the "unscanned" step: both are always near, so the target would never settle.
- Tested: at the hub with the trail pointing to the gate, it picked an unscanned spark swarm nearby. Regression: all pass, no errors.

## v2.02 — road see-through up close (RFX, TEST "Road see-through", default on)
- Within max(140 m, 3 road widths) of the ship, racing-line segments fade smoothly down to 40% strength. Off = full strength everywhere.
- Checked with on/off screenshots riding the line: near rails visibly softer, far road unchanged. Regression: all pass, no errors.

## v2.03 — wheel: road / target / music; wheel moves throttle
- MCX: middle click cycles the wheel mode ROAD -> TARGET -> MUSIC (weapons on 1-5 only). ROAD: scroll up pulls onto the line (auto-release when on, or after 3 s); scroll down breaks free (no re-grab for 3 s). Every scroll also moves the throttle.
- Tested: pull from 40 m lateral to on-line in 3 s; break free stayed off at 0 m lateral; throttle 0.30 -> 0.51 (3 up) -> 0.09 (6 down). Regression: all pass.

## v2.04 — game radio instrumental only
- RADIO -> /api/radio?vocals=0 (only After the chaos, retitled). Live /infiniteend got the same URL change. PR #240 merged; /api/radio default unchanged.

## v2.05 — back to v2.02 + instrumental radio (user: "it was beautiful")
- /infiniteendtest = v2.02 code (smart target, road see-through) with RADIO ?vocals=0. The v2.03 wheel changes (road/target/music, wheel throttle) are removed from source too; backup of the v2.04 source in v204src_backup. PR #241.

## GOLD STANDARD: v2.05 (user, 2026-11-30)
- Snapshot: gold_v205/ (src + index.html). Site branch gold/ie-test-v2.05 on the main commit that deployed it (PR #241). Compare new builds against this one and roll back to it if something feels off.

## v2.06 — Shawn's settings as new-player defaults
- From his Chrome (ikosagon.com storage): HUD colour 0, cinematic bars on, host 2, effects 2, engine volume 75%, grain/scanlines/vignette off, VR vignette 45%, pad fire 7 / boost 6, hyper button 3, rumble full. Applied only when no settings are saved (cfgFresh), so existing players keep theirs. Tuning defaults: throttle top 320, boost top 390, glide 80, hyperlight lock 2 s, drop-out 1.35 radii, slow zone 2.5 radii, air thickness 17500.
- Not taken: TEST switch "Lower resolution" (on in his browser). Perf vs gold v2.05: 110.9/116.5 vs 113.5/117.2 ms. Regression: all pass; saved settings survive reload.

## v2.07 — cockpit off by default in the test build
- Test build (DGT) keeps its own key esCockT, default off; the live build keeps esCock (default on). Regression: all pass.

## v2.08 — public facing
- Browser build without ?test/?tune: no TEST button or start gate, no F10/` test panel, no flight recorder or heartbeat, no F9 tuning console (DGX). With ?test the tools are back. Saved test switches still apply.
- Title and pause menu: "Support the artist · shawn@ikosagon.com" (mailto), browser build only.
- Checked: without ?test F9/F10 open nothing, the line shows on the title screen; with ?test the tools open. Regression: all pass.

## v2.09 — Ancient Clash tab (coming soon), support line, bug report email
- Console: ANCIENT CLASH tab with a "Coming soon" row (ACX, TEST "Ancient Clash tab"); tabs shrink to fit the width.
- Menu: "Support the project and the artist · shawn@ikosagon.com · Report a bug". Report a bug (also last row in the console OPTIONS tab) opens an email to shawn@ikosagon.com, subject "The Infinite End bug (v2.09)", with What happened / expected / steps, then build, place, browser and GPU filled in.
- Regression: v2.08 and v2.09 identical (machine slower this session: hyperlight and planet entry not reached in the timed window for either). No errors.

## v2.10 — cockpit lights in HUD colour; gentler road merge
- CKX (TEST "Cockpit lights in HUD colour"): the cockpit trim glow (was amber) and the light strips (were cyan) take the HUD colour at full strength; the red damage flash stays.
- SPL (TEST "Gentle road merge"): the middle-button pull eases in over 0.9 s, aims further down the road (lead max(120, speed x1.1), one point further), pulls at about half the rate and turns the nose at half the rate, with no view snap. Measured from 40 m off the line: max turn 35-39 deg/s (was 109), on the line after about 2.5 s (was about 1 s).
- Regression: same as gold v2.08 on this slower machine; no errors.

## v2.11 — all songs back on the game radio
- RADIO back to /api/radio (all 17 songs) on /infiniteendtest and the live /infiniteend. /api/radio?vocals=0 still exists but nothing asks for it.

## v2.12 — the road stays while you ride it (RKX, TEST "Road stays while riding")
- While on the racing line, pulling onto it, or within 8 s of being on it: the auto target, the smart target, ship greetings and comms call-ins leave the target alone, so the road is not torn down and rebuilt (under fire still retargets). Near-ship fade only down to 75% while riding (was 40%); about three dense points of road stay visible behind you.
- Tested: riding toward the gate at the hub, before: after ~6 s the target flipped to a nearby swarm or a greeting ship and the road was rebuilt; after: target held, same road, still on it 7 s later. Regression: same as gold on the slow machine; no errors.

## v2.13 — road merge back to quick + setting; Advanced graphics lab (demo 1.07 filter stack); NOT deployed (awaiting Shawn's yes)
- Road merge: default is the quick pull again; Settings > Flight > "Road merge (middle button)" quick / gentle 25-100% (key ieMerge). Measured: quick 86 deg/s, on the line ~1.5 s; 100% 40 deg/s, ~2.5 s.
- Settings > Advanced graphics (desktop only): master (off), Plain composite / Restore my settings / Reset lab, Look (K: Realism / Cel / Off), Governor (off), 12 rows cheapest first, each off with demo 1.07 default sliders. Live readout: smoothed ms/frame, fps, render scale, frame-to-frame ms, effects on. Saved in ieAdvFx only.
- COMP_F: demo 1.07 blocks merged into this file's composite, each behind a uniform guard; off values reproduce the old maths exactly (exposure 1, filmic .55, scales 1, amounts 0). This file's tunnel, burn, shimmer, visor, hypoxia, vignette unchanged (tunnel only multiplied by the AI tint when that row is on). No exit blackout added.
- Depth texture and half-res AO target created on first use (attached to T.hdr; MSAA blits depth when needed); AO_F compiled in the load chain (P_AO). Grade net (demo GR with inlined /*GRM*/ weights, 20-24-24-17) ported unchanged except: its 3D table is created on first use, and it is driven by the lab instead of ieGrade.
- Glow off now skips the bloom chain and the shaft pass: 16 -> 4 fullscreen draws per frame. Glow full unchanged.
- Tests: lab off vs v2.12 frames within run-to-run variation (low-res mean diff 0.37-0.88 vs 0.15-0.74 same-build); no depth/AO/LUT allocated with the lab off. Each row alone at 480x270 software rendering ~320 ms baseline: all within noise except far DoF / SSAO / cel at about +8%. MSAA (high detail) depth path OK. Settings tab, sliders, plain/restore, K cycle, persistence across reload all OK; ibCfg untouched. Perf lab off: 160/161 vs v2.12 163/171 ms. Regression: same as gold on this slow machine; no errors.

## v2.14 — futuristic road; presets switch on their effects; three new effects; NOT deployed (awaiting Shawn's yes)
- Road (RFX2, TEST "Futuristic road"): light pulses run up the rails toward the target (about every 30 points, ~16 points/s), chevrons on the surface every 9 points lit one after another toward the target, a faint wide glowing lane down the middle. About 4-10 extra laser sprites (34 -> 38 in the test view; budget 640).
- Lab presets (K cycles; buttons in the tab): Realism, Cinematic, Holo, Cel / Anime, Off. Choosing one turns exactly its rows on (sliders keep their values) and the master on. Realism: tone, glare, edge fringing, haze, sharpen, bloom, rays, far focus, SSAO. Cinematic: tone, learned grade, glare, halation, anamorphic, bloom, rays, motion blur, far focus. Holo: tone, holographic visor, anamorphic, edge fringing, sharpen, bloom. Cel: tone, sharpen, bloom plus the cel shade. Off: none.
- New rows: Holographic visor (cool tint, fine lines, slow scan band, cyan edges), Halation (warm halo from the glow texture, 1 tap), Anamorphic streaks (6 taps on the glow texture, horizontal and blue; strength and length). Halation/anamorphic keep the glow chain running even when Display glow is off.
- Tests: presets screenshot set; road before/after crop; regression same as gold on this slow machine; no errors; lab-off speed 158/163 vs v2.13 162/163 ms.

## v2.12.1 (hotfix of the deployed v2.12) and v2.15 — fly-to-target lock fixed; truer and more reds/oranges
- Bug (from v2.12, on /infiniteendtest): while on the road, or within 8 s of it, autoTarget returned early, so pointing at something never locked it (the road's gravity keeps you on it, so this was most of the time). Fix: the lock works while riding and takes 1.5x as long (3 s -> ~4.5 s); greetings, call-ins and the smart target still leave the target alone. Tested directly: v2.12 never locked while riding; fixed builds lock at 4.55 s riding, 3.05 s otherwise. v2.12.1 = deployed v2.12 + only this change.
- Colour (v2.15 only, WRM, TEST "True reds and oranges"): 24-system sample showed warm systems kept their hue but rendered much greyer (colour strength 0.03-0.14 vs 0.1-0.16 for cool ones), some drifting rose/magenta. Cause: warm moods blended 15% with the kind's (cool) palette at system level, 18% per place, plus a 15% star tint. Warm systems now take 5% / 6% / 5%. Re-sample: e.g. 0.20->0.32, 0.12->0.17, 0.15->0.20, 0.28->0.40; cool systems unchanged. Warm share 40% -> 50%, range crimson to gold (h -7..49 deg, was 9..49): over 4000 systems red 10% -> 23%, red+orange 33% -> 44%, greens 26 -> 23%, blues 13 -> 11%. Note: existing universes change which systems are warm.
- Remaining greyish warm cases: iridescent systems, very dark (gloom) ones, and systems round a blue giant (its light dominates).
- Regression: same as gold on this machine; no errors.

- v2.15 deployed to /infiniteendtest (Shawn: "Everything: v2.15").

## v2.16 — the whole game on a mouse (keys still work); centre text no longer overlaps
- MSX (TEST "Play with the mouse"): a middle click does what F (use) does whenever there is something to act on (accept a pilot's offer, hail a ship in range, open the gate, trade); otherwise it keeps its v1.99 job (picks what the wheel adjusts). Works in every control scheme. Prompts name both: "MIDDLE CLICK / F · ACCEPT", "... · HAIL", "... · OPEN".
- Panels: the wheel walks the choosable rows with a highlight; a middle click picks the highlighted row, a right click the row under the pointer, a left click closes; number keys and F still work. Panel footers say so.
- Centre text stacks bottom-up (offer prompt, tip, radio) instead of the prompt (y 634) sitting inside the tip (y 640).
- Tested in flight: offer + tip + radio at once stack cleanly; middle click accepted the offer (contract added); panel wheel 0 -> 1 highlighted, middle click picked it. Regression: no errors.

## Nov 30 2026 15:30 — test page back to v1.95 (Shawn: "this really was the gold version")
- /infiniteendtest = v1.95 exactly (his upload index_107.html, identical to our out195). PR #250. Branch gold/ie-test-v1.95.
- Everything after it (v1.96-v2.18) listed in after_v195.md / project doc claude/infinite-end-after-v1.95.md. v2.17 (middle button by speed) and v2.18 (comfortable ride) were never deployed; their source is in v168src (BUILD v2.18).
