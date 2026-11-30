// ============================================================================
const $ = (id) => document.getElementById(id), cv = $('c'), B = document.body;
const QS = new URLSearchParams(location.search), TEST = QS.has('test') || !!window.ES_TEST;
const mob = matchMedia('(pointer:coarse)').matches;
const keep = (k, v) => { try { localStorage[k] = v; } catch {} };
let LV = null;
try { LV = localStorage.esLevel; } catch {}
if (QS.has('lv')) LV = QS.get('lv');
if (window.ES_LV != null) LV = window.ES_LV;
LV = LV != null && LV !== '' ? +LV : mob ? 2 : navigator.deviceMemory <= 4 ? 1 : 0; // 0 High, 1 Medium, 2 Low
const Q = [
  { aa: 4, cube: 1024, k: 1, per: 1, rays: 28, dpr: 1.5 },
  { aa: 2, cube: 1024, k: .82, per: .7, rays: 20, dpr: 1.25 },
  { aa: 0, cube: 512, k: .64, per: .4, rays: 12, dpr: 1 },
][LV];

const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
if (!gl) throw Error('This scene needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari.', { cause: 1 });
// ============================================================================
// v1.75 test tools (browser test build only): a flight recorder for freezes.
// - Every few seconds one frame is timed stage by stage (cockpit, solids, ground, sky, clouds, life, weather, sprites, plasma,
//   glass, bloom, rays, composite, HUD), each stage waited on with a 1-pixel read so its GPU time is real.
// - It notes which graphics programs are being built and which are drawn for the first time (a driver may compile a program at
//   its first use), long frames, and when frames stop arriving while the game's code still runs (a GPU hang).
// - A heartbeat goes to local storage every second, so a freeze that kills the tab is still on record at the next launch.
// - After a graphics reset, a stall, or a session that didn't end cleanly, a report names the likely culprit and offers
//   switches to turn that system off. F10 opens the same panel any time.
// ============================================================================
const DGT = !document.querySelector('link[rel~="manifest"]');   // the browser test build has no app manifest link
// v2.08: the browser build is public facing: no test tools, tuning console or TEST button unless the address has ?test (or ?tune)
const DGX = DGT && /[?&](test|tune)\b/.test(location.search);
try { if (DGT) document.getElementById('sup').hidden = false; } catch {}
const DGOFF = new Set((() => { try { return (localStorage.ieDiagOff || '').split(',').filter(Boolean); } catch { return []; } })());
const dgOff = (k) => DGOFF.has(k);
// v1.86 (spec 2): spice replaces fuel. One flag: the TEST panel switch, or ?fuel in the address, turns it off and the old fuel game is back.
// v1.87: free-direction hyperlight: without a READY target, the jump goes where the nose points
const FHX = !DGOFF.has('hlfree');
// v1.88: ground vehicle on planet surfaces
const GVX = !DGOFF.has('ground');
// v1.89: the re-entry burn driven by altitude alone (worlds with ground; gas giants keep the timed burn)
const BRX = !DGOFF.has('burnalt');
// v1.95: the racing line
const TRX = !DGOFF.has('track');
const RAMX = !DGOFF.has('ram');
const MCX = !DGOFF.has('mouse3');
const NIX = !DGOFF.has('nextimp');
const RFX = !DGOFF.has('roadfade');
const ACX = !DGOFF.has('clash');
const CKX = !DGOFF.has('ckhud');
let MRG = 0; try { MRG = Math.max(0, Math.min(1, +(localStorage.ieMerge || 0) / 100 || 0)); } catch {}   // v2.13: road merge gentleness, 0 = the quick pull (default), 1 = the long gentle curve
const RKX = !DGOFF.has('roadkeep');
const RFX2 = !DGOFF.has('roadfx');
const WRM = !DGOFF.has('warm');
const MSX = !DGOFF.has('mouseplay');
const RCX = !DGOFF.has('ridecomfort');
// v2.13: the Advanced graphics lab (Settings). Demo 1.07's filter stack, one row per effect, cheapest first, every row off by default.
// Saved on its own under ieAdvFx; it never touches ibCfg. With the master off, nothing about the picture or its cost changes.
const LABROWS = [
  ['aces', 'Tone and colour', 'a few maths steps', [['exp', 'Exposure', .5, 1.8, .05, 1], ['film', 'Filmic curve', 0, 1, .05, .7], ['con', 'Contrast', .7, 1.5, .02, 1.06], ['sat', 'Saturation', 0, 2, .05, 1.1]]],
  ['grade', 'Learned colour grade', 'one table lookup, a tiny net on the CPU 5 times a second', [['str', 'Strength', 0, 1.5, .05, 1]]],
  ['ai', 'AI post drive', 'CPU only: the same net breathes glow, fringing and vignette', [['str', 'Strength', 0, 1.5, .05, 1]]],
  ['holo', 'Holographic visor', 'a few maths steps', [['str', 'Strength', 0, 1.5, .05, .7]]],
  ['glare', 'Sun glare', 'a few glow terms', [['str', 'Strength', 0, 2, .05, 1]]],
  ['hal', 'Halation', 'one tap on the glow (warm halo round bright light)', [['str', 'Strength', 0, 2, .05, .8]]],
  ['ana', 'Anamorphic streaks', '6 taps on the glow (blue lens streaks)', [['str', 'Strength', 0, 2, .05, 1], ['len', 'Length', .2, 3, .05, 1]]],
  ['eca', 'Edge colour fringing', 'same 3 taps', [['edge', 'Edge only', 0, 1, .05, .8], ['amt', 'Amount', 0, 3, .05, 1]]],
  ['haze', 'Aerial haze', 'needs depth', [['amt', 'Amount', 0, 1, .05, .6], ['den', 'Density', .0001, .004, .0001, .0007]]],
  ['cas', 'Contrast-adaptive sharpen', '4 extra taps', [['shp', 'Sharpen', 0, 1.5, .05, .4], ['ad', 'Adapt to contrast', 0, 1, .05, .75]]],
  ['bloom', 'Bloom', '11 blur passes', [['str', 'Strength', 0, 3, .05, 1], ['thr', 'Threshold', 0, 2, .05, 0]]],
  ['rays', 'God rays', 'quarter-res pass, ' + Q.rays + ' samples (needs bloom)', [['str', 'Strength', 0, 2, .05, 1]]],
  ['mb', 'Speed motion blur', '7 samples, full res', [['amt', 'Amount', 0, 2, .05, 1]]],
  ['dof', 'Far depth of field', '8 taps on far pixels, needs depth', [['amt', 'Amount', 0, 1.5, .05, .55], ['d', 'Starts at', 100, 3000, 50, 700]]],
  ['ao', 'Ambient occlusion (SSAO)', 'extra half-res pass, needs depth', [['str', 'Strength', 0, 1.5, .05, 1.1], ['rad', 'Radius', 1, 30, .5, 9]]]];
const LOOKN = ['Realism', 'Cinematic', 'Holo', 'Cel / Anime', 'Off'];
// v2.14: a preset is a look plus the rows it needs; choosing one turns exactly those rows on (sliders keep their values)
const LOOKR = [['aces', 'glare', 'eca', 'haze', 'cas', 'bloom', 'rays', 'dof', 'ao'], ['aces', 'grade', 'glare', 'hal', 'ana', 'bloom', 'rays', 'dof', 'mb'], ['aces', 'holo', 'eca', 'cas', 'bloom', 'ana'], ['aces', 'cas', 'bloom'], []];
function labLook(i) { LAB.look = i; for (const id in LAB.r) LAB.r[id].on = LOOKR[i].includes(id) ? 1 : 0; }
const LAB = { v: 1, on: 0, look: 0, gov: 0, r: {} }, labPlain = { on: 0 };
function labDefaults() { for (const [id, , , sl] of LABROWS) { LAB.r[id] = { on: 0 }; for (const [k, , , , , d] of sl) LAB.r[id][k] = d; } }
labDefaults();
try { const s = JSON.parse(localStorage.ieAdvFx || 'null'); if (s && s.v === 1) { LAB.on = s.on ? 1 : 0; LAB.look = (s.look | 0) % 5; LAB.gov = s.gov ? 1 : 0; for (const id in LAB.r) if (s.r && s.r[id]) for (const k in LAB.r[id]) if (typeof s.r[id][k] === 'number') LAB.r[id][k] = s.r[id][k]; } } catch {}
let labSaveT = 0;
function labSave() { clearTimeout(labSaveT); labSaveT = setTimeout(() => keep('ieAdvFx', JSON.stringify(LAB)), 250); }
const SPX = !DGOFF.has('spice') && !/[?&]fuel\b/.test(location.search);
// purple spice: hyperlight charges (ST.hyp, 25 per charge, 4 charges). With the flag off it is the old single spice meter.
const spP = (v) => { if (SPX) ST.hyp = Math.min(100, (ST.hyp == null ? 100 : ST.hyp) + v); else ST.spice = Math.min(100, (ST.spice || 0) + v); };
const DGSW = [
  ['clouds', 'Clouds', 'The cloud layer inside planet skies (not built at all when off)'],
  ['ground', 'Ground', 'The terrain and trees below the clouds (not built when off)'],
  ['bg', 'Background builds', 'Planet programs are built ahead of time after launch; off = only when you approach a world'],
  ['plasma', 'Re-entry plasma', 'The burn and cloud-break effect (not built when off)'],
  ['weather', 'Weather', 'Rain, snow, dust and ash in planet skies'],
  ['bloom', 'Bloom and light shafts', 'Glow and star rays (post effects)'],
  ['life', 'Creatures and swarms', 'Space life, jellyfish, drones'],
  ['sprites', 'Nebula sheets and particles', 'Large glowing sprites, dust and particles'],
  ['skyplanets', 'Planets in the sky', 'The planets drawn into the space sky (off = no planets visible from afar)'],
  ['skyfx', 'Sky extras', 'Galaxy, light ribbon, ringworld, black hole and sky phenomena'],
  ['skyground', 'World below (from the sky)', 'The detailed ground pattern seen from high in a planet sky (off = plain colour)'],
  ['skystars', 'Big stars', 'The few large bright stars in the sky'],
  ['ckhud', 'Cockpit lights in HUD colour', 'The cockpit glow and light strips take the HUD colour you picked (off = amber trim, cyan strips)'],
  ['ridecomfort', 'Comfortable ride', 'Riding the road follows the smoothest line inside its width, sideways g capped (0.8 g at throttle, 1.5 g boosting) and eased in, no jolts; with a menu open the road redraws from you and keeps you on it (off = the old spring pull)'],
  ['mouseplay', 'Play with the mouse', 'A middle click does what F does (accept an offer, hail, open the gate, trade) whenever there is something to act on; in panels the wheel moves the highlight and a middle or right click picks it; prompts name both (off = F only)'],
  ['warm', 'True reds and oranges', 'Red, orange and gold systems keep their colour instead of being blended toward their kind\'s cool colours and a blue star (off = the old greyer, rosier warm skies)'],
  ['roadfx', 'Futuristic road', 'Light pulses run along the rails toward the target, chevrons chase forward on the surface, a faint glowing lane down the middle (off = the plain laser road)'],
  ['roadkeep', 'Road stays while riding', 'While you ride the racing line the target holds (so the road is not rebuilt), the road near you stays stronger and a little of it stays behind you (off = as before)'],
  ['clash', 'Ancient Clash tab', 'An ANCIENT CLASH tab in the console, coming soon (off = no tab)'],
  ['roadfade', 'Road see-through', 'The racing line turns slightly see-through close to the ship, so it does not hide what is right in front of you (off = full strength everywhere)'],
  ['nextimp', 'Smart target', 'The auto target picks the next important thing (whoever is shooting you, the job, a bounty, a station when the hold is filling, something unscanned nearby, the course; the rich rock when idle) instead of always the gate (off = it falls back to the gate)'],
  ['mouse3', 'Menu mouse', 'In menus left click closes and right click accepts; in flight a middle click picks what the wheel adjusts (weapon, music, target), hold middle to pull onto the racing line; no rear view (off = old clicks and middle rear view)'],
  ['ram', 'Ram rich rocks', 'Fly into a rich rock fast and it cracks for 2 gems, fewer than lasering it (off = you just bounce off)'],
  ['track', 'Racing line', 'Hold a target and a laser racing track draws out to it, threading the gaps between big rocks; fly on it and it holds you (off = no track)'],
  ['burnalt', 'Burn by altitude', 'Re-entry and exit visuals follow altitude only; the space/sky swap happens at the peak inside the cloud deck (off = the timed burn)'],
  ['ground', 'Ground vehicle', 'Touch down slowly on a planet and the ship drives: W S, A D steer, Shift boost, Space hop, Q launches (off = flight only)'],
  ['hlfree', 'Free-direction hyperlight', 'Hyperlight without a READY target jumps straight ahead, up to 60 Mm (off = target only)'],
  ['spice', 'Spice economy', 'Spice replaces fuel: red spice for bullet time, purple for hyperlight charges, yellow on planets (off = the old fuel game; needs Reload)'],
  ['half', 'Lower resolution', 'Renders at 60% resolution (less GPU work per frame)'],
];
const DG = { load: '', booted: 0, cur: '', mark: 0, meas: 0, st: {}, last: {}, worst: {}, lastMeas: 0, lastFrameT: performance.now(), first: [], firstPrev: [], hitches: [], stalled: 0, rb: null };
// the stage → switch that turns it off (programs too)
const DGMAP = { clouds: 'clouds', ground: 'ground', trees: 'ground', 'planet sky': 'bg', plasma: 'plasma', weather: 'weather', bloom: 'bloom', rays: 'bloom', life: 'life', sprites: 'sprites', sky: 'half', 'space sky': 'half', solids: 'half', cockpit: 'half', glass: 'half', composite: 'half' };
function dgSync() {   // wait until the GPU has finished everything queued so far: read one pixel of a tiny target
  if (!DG.rb) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); DG.rb = { f: gl.createFramebuffer(), px: new Uint8Array(4) }; const o = gl.getParameter(gl.FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.FRAMEBUFFER, DG.rb.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, o); }
  const r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, DG.rb.f); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, DG.rb.px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r);
}
function dgStage(n) { if (DG.meas && DGX) { dgSync(); const t = performance.now(); if (DG.cur) DG.st[DG.cur] = (DG.st[DG.cur] || 0) + t - DG.mark; DG.mark = t; } DG.cur = n; }
function dgFrameStart(now) {
  const gap = now - DG.lastFrameT; DG.lastFrameT = now;
  if (DG.stalled) { DG.stalled = 0; dgNote('stall-end', `frames resumed after ${(gap / 1000).toFixed(1)} s`); }
  DG.booted = DG.booted || !!bootOK;
  if (gap > 1500 && DG.booted && !document.hidden) dgHitch(gap);
  DG.firstPrev = DG.first; DG.first = [];
  DG.meas = DGX && !glLost && now - DG.lastMeas > 4000 ? 1 : 0; if (DG.meas) { DG.lastMeas = now; DG.st = {}; DG.mark = performance.now(); DG.cur = 'frame start'; }
}
function dgFrameEnd() {
  if (!DG.meas) return; dgStage(''); DG.meas = 0; DG.last = DG.st;
  for (const k in DG.st) DG.worst[k] = Math.max(DG.st[k], (DG.worst[k] || 0) * .97);
  const slow = Object.entries(DG.st).filter(([, v]) => v > 80).sort((a, b) => b[1] - a[1]);
  if (slow.length) evLog('Slow · ' + slow.map(([k, v]) => `${k} ${Math.round(v)} ms`).join(', '));
}
function dgState() {
  try { return { where: SYS.atm ? `in the sky of ${(SYS.planets[SYS.atm - 1] || {}).name || 'a world'}` : `in space at ${SYS.locs[SYS.loc].name}`, hyper: typeof hl !== 'undefined' && hl ? 1 : 0, entry: typeof entLock !== 'undefined' && entLock ? 1 : 0, alt: typeof v126Alt === 'function' && v126Alt() != null ? +v126Alt().toFixed(1) : null, speed: Math.round(Math.hypot(vx, vy, vz)) }; } catch { return {}; }
}
function dgHitch(gap) {
  const h = { ms: Math.round(gap), at: Date.now(), state: dgState(), building: bqCur || '', firstUse: DG.firstPrev.concat(DG.first) };
  DG.hitches.unshift(h); DG.hitches.length = Math.min(DG.hitches.length, 6);
  evLog(`Hitch · ${(gap / 1000).toFixed(1)} s ${h.state.where || ''}` + (h.building ? ` · building ${h.building}` : '') + (h.firstUse.length ? ` · first use of ${h.firstUse.join(', ')}` : ''));
}
const DGN = [['P_SKY', 'space sky'], ['P_SKYA', 'planet sky'], ['P_CLD', 'clouds'], ['P_PLS', 'plasma'], ['TP', 'ground'], ['VP', 'trees'], ['WXP', 'weather'], ['P_COMP', 'composite'], ['P_BLUR', 'bloom'], ['P_RAY', 'rays'], ['P_LIFE', 'life'], ['P_SPR', 'sprites'], ['P_ROCK', 'rocks'], ['P_SHIP', 'ships'], ['P_CRY', 'crystals'], ['P_COCK', 'cockpit'], ['P_CAB', 'cabin']];
const DGPN = new WeakMap();
{ const cp = gl.createProgram.bind(gl); gl.createProgram = () => { const p = cp(); let n = ''; try { n = bqCur; } catch {} if (n) DGPN.set(p, n); return p; }; }   // programs built by the queue carry its name
function dgName(p) { if (DGPN.has(p)) return DGPN.get(p); for (const [v, l] of DGN) { try { const o = eval(v); if (o && (o === p || o.p === p)) return l; } catch {} } return 'a program'; }
{ const up = gl.useProgram.bind(gl), seen = new WeakSet(); gl.useProgram = (p) => { if (p && !seen.has(p)) { seen.add(p); if (DG.booted) DG.first.push(dgName(p)); } up(p); }; }
function dgNote(kind, text) { try { const r = JSON.parse(localStorage.ieDiagEv || '[]'); r.unshift({ kind, text, at: Date.now(), build: typeof BUILD === 'string' ? BUILD : '' }); localStorage.ieDiagEv = JSON.stringify(r.slice(0, 12)); } catch {} }
function dgSnap(clean) {
  return { t: Date.now(), clean: clean ? 1 : 0, build: typeof BUILD === 'string' ? BUILD : '', state: dgState(), building: (typeof bqCur === 'string' && bqCur) || '', buildingFor: bqCur && typeof bqT0 === 'number' ? +((performance.now() - bqT0) / 1000).toFixed(1) : 0,
    frameAge: +((performance.now() - DG.lastFrameT) / 1000).toFixed(1), firstUse: DG.firstPrev.concat(DG.first), last: DG.last, worst: DG.worst, hitches: DG.hitches, off: [...DGOFF], load: DG.booted ? '' : DG.load };
}
// the heartbeat: once a second, even while the picture is frozen (the game's code keeps running)
if (DGX) setInterval(() => {
  if (!DG.booted) { try { localStorage.ieDiagHB = JSON.stringify(dgSnap(0)); } catch {} return; }
  const age = performance.now() - DG.lastFrameT;
  if (age > 3000 && !document.hidden && !DG.stalled && !glLost) { DG.stalled = 1; const s = dgSnap(0); dgNote('stall', dgExplain(s, 'Frames stopped arriving for over 3 s while the game kept running')); evLog('Graphics · frames stopped (GPU busy or hung)'); }
  try { localStorage.ieDiagHB = JSON.stringify(dgSnap(0)); } catch {}
}, 1000);
addEventListener('pagehide', () => { try { localStorage.ieDiagHB = JSON.stringify(dgSnap(1)); } catch {} });
// suspects, most likely first: what was being built, what was drawn for the first time, then the slowest stages
function dgSuspects(s) {
  const out = [];
  const add = (name, why) => { const k = DGMAP[name]; if (!out.some((o) => o.name === name)) out.push({ name, why, sw: k || '' }); };
  if (s.load) add(/sky/i.test(s.load) ? 'space sky' : s.load, 'was being built while loading');
  if (s.building) add(s.building, `was being built (${s.buildingFor || '?'} s in)`);
  for (const n of s.firstUse || []) add(n, 'was drawn for the first time just then');
  for (const h of (s.hitches || []).slice(0, 2)) { if (h.building) add(h.building, `was being built during a ${(h.ms / 1000).toFixed(1)} s hitch`); for (const n of h.firstUse || []) add(n, `first drawn during a ${(h.ms / 1000).toFixed(1)} s hitch`); }
  const w = Object.entries(s.worst || {}).filter(([k]) => k !== 'frame start').sort((a, b) => b[1] - a[1]);
  for (const [k, v] of w.slice(0, 3)) if (v > 8) add(k, `slowest stage measured (${Math.round(v)} ms)`);
  return out;
}
function dgExplain(s, head) {
  const st = s.state || {}, sus = dgSuspects(s);
  if (s.load) return `${head} · ${s.build} · while loading: ${s.load}` + (sus.length ? ' · suspects: ' + sus.map((o) => `${o.name} (${o.why})`).join('; ') : '');
  return `${head} · ${s.build} · ${st.where || ''}${st.hyper ? ', in hyperlight' : ''}${st.entry ? ', during entry' : ''}${st.alt != null ? `, ${st.alt} km up` : ''}, ${st.speed || 0} u/s`
    + (sus.length ? ' · suspects: ' + sus.map((o) => `${o.name} (${o.why})`).join('; ') : ' · no suspect recorded');
}
function dgReport(head) {
  const s = dgSnap(0), ev = (() => { try { return JSON.parse(localStorage.ieDiagEv || '[]'); } catch { return []; } })();
  const L = [`The Infinite End · test report · ${s.build} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, head || '', 'Switched off: ' + (s.off.length ? s.off.join(', ') : 'nothing'), '', 'Recent events:', ...ev.map((e) => `- ${new Date(e.at).toISOString().slice(5, 16).replace('T', ' ')} [${e.kind}] ${e.text}`), '', 'Stage times, last measured frame (ms): ' + Object.entries(s.last).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '), 'Worst recently (ms): ' + Object.entries(s.worst).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')];
  try { L.push('', 'Log:', ...EVLOG.filter((e) => /^(Load|Hitch|Graphics|Slow)/.test(e[1])).slice(0, 20).map((e) => e[1])); } catch {}
  try { const d = gl.getExtension('WEBGL_debug_renderer_info'); if (d) L.push('', 'GPU: ' + gl.getParameter(d.UNMASKED_RENDERER_WEBGL)); } catch {}
  return L.join('\n');
}
function dgPanel(head, sus) {
  if (!DGX) return; let d = document.getElementById('dgp'); if (d) d.remove();
  d = document.createElement('div'); d.id = 'dgp';
  d.style.cssText = 'position:fixed;inset:0;z-index:100000;overflow:auto;background:#05070cf2;color:#cfe;font:14px/1.5 system-ui,sans-serif;padding:28px';
  const live = Object.entries(DG.last).filter(([k]) => k !== 'frame start').sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td style="padding:1px 14px 1px 0">${k}</td><td style="text-align:right">${v.toFixed(1)} ms</td></tr>`).join('');
  const susK = new Set((sus || []).map((o) => o.sw).filter(Boolean));
  const sw = DGSW.map(([k, n, desc]) => `<div style="display:flex;gap:12px;align-items:center;padding:6px 0;border-bottom:1px solid #ffffff14"><button data-k="${k}" style="min-width:64px;font:inherit;padding:4px 10px;background:${DGOFF.has(k) ? '#3a1414' : '#123'};color:#cfe;border:1px solid ${susK.has(k) ? '#fb4' : '#4ac'};cursor:pointer">${DGOFF.has(k) ? 'OFF' : 'on'}</button><div><b>${n}</b>${susK.has(k) ? ' <span style="color:#fb4">· suspect</span>' : ''}<div style="opacity:.6;font-size:12px">${desc}</div></div></div>`).join('');
  d.innerHTML = `<div style="max-width:760px;margin:auto"><div style="font-size:20px;letter-spacing:.12em">TEST TOOLS</div>
    ${head ? `<p style="background:#2a1a08;border:1px solid #fb4;padding:10px 12px">${head}</p>` : ''}
    ${sus && sus.length ? `<p><b>Likely culprits</b>, most likely first:</p><ol>${sus.map((o) => `<li>${o.name}: ${o.why}${o.sw ? '' : ' (no switch)'}</li>`).join('')}</ol>` : ''}
    <p><b>Switches</b> (take effect after Reload; kept until you change them). A switch outlined in amber is a suspect.</p>${sw}
    ${live ? `<p style="margin-top:18px"><b>Last measured frame</b> (GPU time per stage)</p><table>${live}</table>` : ''}
    <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap"><button id="dgr" style="font:inherit;padding:8px 20px;background:#123;color:#cfe;border:1px solid #4ac;cursor:pointer">Reload</button><button id="dgl" style="font:inherit;padding:8px 20px;background:#231;color:#fec;border:1px solid #ca4;cursor:pointer">Shader timing lab</button><button id="dgc" style="font:inherit;padding:8px 20px;background:#123;color:#cfe;border:1px solid #4ac;cursor:pointer">Copy report</button><button id="dgx" style="font:inherit;padding:8px 20px;background:none;color:#cfe;border:1px solid #ffffff33;cursor:pointer">Close</button></div>
    <p style="opacity:.55;font-size:12px;margin-top:14px">F10, the &#96; key or the TEST button (top left) opens this panel. The report goes to Shawn's builder; it holds no personal data.</p></div>`;
  d.querySelectorAll('button[data-k]').forEach((b) => b.onclick = () => { const k = b.dataset.k; if (DGOFF.has(k)) DGOFF.delete(k); else DGOFF.add(k); try { localStorage.ieDiagOff = [...DGOFF].join(','); } catch {} const keep = DG.gateGo; dgPanel(head, sus); DG.gateGo = keep; });
  if (DG.gateGo) { const st = document.createElement('button'); st.textContent = 'Start'; st.style.cssText = 'font:inherit;padding:8px 28px;background:#164;color:#dfe;border:1px solid #6c8;cursor:pointer'; st.onclick = () => { const g = DG.gateGo; DG.gateGo = null; d.remove(); g(); }; d.querySelector('#dgr').before(st); setTimeout(() => st.focus(), 50); }
  d.querySelector('#dgl').onclick = (e) => { e.target.disabled = true; e.target.textContent = 'Lab running… (keep playing)'; if (typeof shaderLab === 'function') shaderLab((t) => { e.target.textContent = t; }); };
  d.querySelector('#dgr').onclick = () => { try { localStorage.ieDiagHB = JSON.stringify(dgSnap(1)); } catch {} location.reload(); };
  d.querySelector('#dgc').onclick = (e) => { const t = dgReport(head); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { e.target.textContent = 'Copied'; }, () => { const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'width:100%;height:220px;margin-top:12px'; d.firstChild.appendChild(ta); ta.select(); }); };
  d.querySelector('#dgx').onclick = () => d.remove();
  document.body.appendChild(d); try { document.exitPointerLock && document.exitPointerLock(); } catch {}
}
addEventListener('keydown', (e) => { if ((e.code === 'F10' || e.code === 'Backquote') && DGX) { e.preventDefault(); e.stopImmediatePropagation(); const s = dgSnap(0); dgPanel('', dgSuspects(s)); } }, true);
// a graphics reset: the report, straight away
let glLost = 0;
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (glLost) return; glLost = 1;
  const s = dgSnap(0), head = dgExplain(s, 'The browser reset the graphics card');
  dgNote('reset', head); try { evLog('Graphics · ' + head); } catch {}
  try { if (typeof save === 'function') save(); } catch {}
  if (DGX) { dgPanel(head + '. Your progress is saved.', dgSuspects(s)); return; }
  const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#05070cee;color:#cfe;font:15px/1.5 system-ui,sans-serif;text-align:center;padding:24px';
  d.innerHTML = '<div style="font-size:20px;letter-spacing:.12em">GRAPHICS RESET</div><div style="max-width:540px;opacity:.85">The browser restarted the graphics card, so the view stopped. Your progress is saved. Reload to carry on.</div><button style="font:inherit;padding:10px 26px;background:#123;color:#cfe;border:1px solid #4ac;cursor:pointer">Reload</button>';
  d.querySelector('button').onclick = () => location.reload(); document.body.appendChild(d);
  try { document.exitPointerLock && document.exitPointerLock(); } catch {} }, false);
// v1.79: the start gate (test builds). Shown before any graphics program is built, so a freeze during loading can still be
// looked at and worked around: the last session's report, the switches, then Start.
function dgGate() {
  if (!DGX || navigator.webdriver) return Promise.resolve();
  DG.gated = 1;
  const b = document.createElement('button'); b.textContent = 'TEST'; b.title = 'Test tools (F10 or `)';
  b.style.cssText = 'position:fixed;left:6px;top:6px;z-index:100001;font:11px system-ui;padding:3px 8px;background:#123c;color:#cfe;border:1px solid #4ac;cursor:pointer;opacity:.7';
  b.onclick = () => dgPanel('', dgSuspects(dgSnap(0))); document.body.appendChild(b);
  let hb = null, ev = [];
  try { hb = JSON.parse(localStorage.ieDiagHB || 'null'); ev = JSON.parse(localStorage.ieDiagEv || '[]'); } catch {}
  let head = 'Pick what to switch off (if anything), then Start.';
  if (hb && !hb.clean) {
    const recent = ev.filter((e) => e.at >= hb.t - 120000 && (e.kind === 'reset' || e.kind === 'stall'));
    head = recent.length ? `Last session: ${recent[0].text}` : dgExplain(hb, `Last session didn't end cleanly${hb.load ? '' : ` (frames had stopped ${hb.frameAge} s before the last heartbeat)`}`);
    if (!recent.length) dgNote('unclean', head);
  }
  try { localStorage.ieDiagHB = JSON.stringify(Object.assign(hb || {}, { clean: 1 })); } catch {}
  DG.gateHead = head; DG.gateSus = hb && !hb.clean ? dgSuspects(hb) : [];
  // v1.85: only stop at the gate when the last session ended badly; otherwise straight in (the TEST button and F10 still open it)
  if (!(hb && !hb.clean)) { if (DGOFF.size) setTimeout(() => { try { tip('Test switches off: ' + [...DGOFF].join(', ') + ' · TEST button to change', 6000); } catch {} }, 9000); return Promise.resolve(); }
  return new Promise((res) => { DG.gateGo = res; dgPanel(head, DG.gateSus); });
}
// at launch: did the last session end badly?
// v1.79: when the start gate ran, it already showed the last session's report
function dgLaunchCheck() {
  if (!DGX || DG.gated || navigator.webdriver) return; let hb = null, ev = [];
  try { hb = JSON.parse(localStorage.ieDiagHB || 'null'); ev = JSON.parse(localStorage.ieDiagEv || '[]'); } catch {}
  const recent = ev.filter((e) => hb && e.at >= hb.t - 120000 && (e.kind === 'reset' || e.kind === 'stall'));
  if (hb && !hb.clean) {
    const head = recent.length ? `Last session: ${recent[0].text}` : dgExplain(hb, `Last session didn't end cleanly (the tab was closed or crashed; frames had stopped ${hb.frameAge} s before the last heartbeat)`);
    if (!recent.length) dgNote('unclean', head);
    try { localStorage.ieDiagHB = JSON.stringify(Object.assign(hb, { clean: 1 })); } catch {}
    setTimeout(() => dgPanel(head, dgSuspects(hb)), 600);
  }
}
const HF = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
const HDRI = HF ? gl.RGBA16F : gl.RGBA8, HDRT = HF ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

// ---- v1.45: the tuning console's numbers. Every slider in the console (F9, test builds) is one of these; the game reads them live.
// Shawn tunes by feel, copies the block out, and the values become the defaults here.
const TUNE_DEF = [
  ['thrSpd', 'Flight', 'Throttle top speed (u/s)', 80, 600, 5, 320], ['boostTop', 'Flight', 'Boost top speed (u/s)', 200, 2000, 10, 390], ['boostBite', 'Flight', 'Boost kick-in speed', .5, 15, .5, 2],
  ['airMax', 'Flight', 'Speed at the top of the air (×)', 1, 10, .1, 6], ['glideMin', 'Flight', 'Glide: minimum speed in air', 0, 300, 5, 70], ['glideDrag', 'Flight', 'Glide: drag', 0, .2, .005, .035],
  ['glideGrav', 'Flight', 'Glide: speed gained nose-down', 0, 200, 5, 80], ['gateBrake', 'Flight', 'Gate braking (0 = off)', 0, 1, .05, .5], ['turnK', 'Flight', 'Stick turn rate (pad, VR)', .3, 3, .05, 1],
  ['hlRate', 'Hyperlight', 'Speed (× distance left, per s)', .3, 5, .1, 1.5], ['hlMax', 'Hyperlight', 'Top speed (Mm/s)', 1, 40, .5, 7], ['hlSpool', 'Hyperlight', 'Spool time (s)', .2, 5, .1, 1.4],
  ['hlReady', 'Hyperlight', 'Lock time to READY (s)', .2, 5, .1, 2], ['hlDrop', 'Hyperlight', 'Drops out at (planet radii)', 1.05, 10, .1, 1.35], ['hlTime0', 'Hyperlight', 'Trip: base time (s)', 1, 15, .5, 4], ['hlTimeK', 'Hyperlight', 'Trip: extra time per √Mm', 0, 15, .5, 4], ['boostSys', 'Flight', 'Boost across the system (Mm/s)', .001, .08, .0005, .003], ['hlPlay', 'Hyperlight', 'Nose play while lit (rad)', 0, .5, .01, .07],
  ['plScale', 'Planets', 'Planet size (×, next arrival)', .5, 5, .1, 2.2], ['spread', 'Planets', 'Planet spacing (×, next arrival)', .5, 5, .1, 1.5], ['orbitMin', 'Planets', 'Places in orbit: nearest (radii, next arrival)', 2, 20, .5, 6], ['dayLen', 'Planets', 'Day length (×)', .1, 10, .1, 1],
  ['apNearR', 'Approach', 'Slow zone (planet radii)', 2, 20, .5, 2.5], ['apK', 'Approach', 'Pace in the slow zone', .02, .5, .01, .08], ['grav', 'Gravity', 'Planet gravity (g)', 0, 2, .05, .9], ['gravEsc', 'Gravity', 'Nose-up angle to break free (°)', 10, 70, 1, 35], ['gravLift', 'Gravity', 'Lift from speed', 0, 3, .05, 1], ['gravCush', 'Gravity', 'Ground cushion height (m)', 0, 2000, 25, 350], ['apFarK', 'Approach', 'Pace further out', .05, 1, .01, .42],
  ['apEng', 'Approach', 'Throttle starts approach within (radii)', 1.2, 30, .5, 2.2],
  ['heatStart', 'Re-entry', 'Heat starts (km above the ground)', 21, 150, 1, 34], ['heatPeak', 'Re-entry', 'Flare strength at the switch', 0, 1.5, .05, 1], ['heatFlareT', 'Re-entry', 'Flare length (s)', .1, 6, .05, 3],
  ['heatFade', 'Re-entry', 'Heat burn-off (s)', 1, 20, .5, 9], ['burnTime', 'Re-entry', 'Committed burn: seconds to the switch', 2, 20, .5, 6], ['heatHold', 'Re-entry', 'Flare holds after the switch (s)', 0, 5, .1, 2], ['exitTime', 'Re-entry', 'Committed climb out: seconds', 1, 12, .5, 4], ['vigStr', 'Re-entry', 'Plasma vignette strength', 0, 2, .05, 1], ['shake', 'Re-entry', 'Shake', 0, 1.5, .05, .4],
  ['skyPale', 'Sky', 'Horizon paleness', 0, 1, .02, .5], ['skyBright', 'Sky', 'Sky brightness', .3, 2, .05, 1], ['skyTwi', 'Sky', 'Twilight floor', 0, 1, .02, .3], ['skyHaze', 'Sky', 'Air thickness scale (m)', 3000, 30000, 500, 17500],
  ['cldBase', 'Clouds', 'Cloud base (km)', 2, 20, .25, 8.5], ['cldTop', 'Clouds', 'Cloud tops (km)', 4, 30, .25, 15.5], ['cldCover', 'Clouds', 'Coverage', .5, 3, .05, 1.6],
  ['cldThresh', 'Clouds', 'Clear-sky threshold', .5, 2, .02, 1.12], ['cldPuff', 'Clouds', 'Puffiness', .2, 2, .05, .95], ['cldBright', 'Clouds', 'Sunlit brightness', .3, 3, .05, 1.45],
  ['cldDense', 'Clouds', 'Density', .3, 5, .05, 1.6], ['cldFar', 'Clouds', 'Far fade (km)', 20, 400, 5, 160], ['cldMax', 'Clouds', 'Max view distance (km)', 20, 300, 5, 110],
  ['cldAmb', 'Clouds', 'Sky light on cloud', .2, 2, .05, 1], ['cldTower', 'Clouds', 'Tower height variation', 0, 1, .02, .6], ['cldLight', 'Clouds', 'Light probe distance (m)', 100, 2000, 25, 650],
  ['cldSteps', 'Clouds', 'Steps (quality vs speed)', 4, 24, 1, 12],
  ['grRelief', 'Ground', 'Broad hills and valleys (m)', 0, 4000, 50, 1400], ['trees', 'Ground', 'Trees (0 off, 1 on)', 0, 1, 1, 0], ['grFog', 'Ground', 'Ground haze distance (m)', 5000, 120000, 1000, 40000],
  ['waterShine', 'Water', 'Sun glint', 0, 3, .05, 1], ['waterSky', 'Water', 'Sky reflection', 0, 1, .02, .6], ['waterWave', 'Water', 'Wave detail', 0, 2, .05, 1],
  ['flyIn', 'Gameplay', 'Time between pilot calls (×)', .1, 5, .05, 1], ['events', 'Gameplay', 'Event frequency (×, 0 = off)', 0, 5, .05, 1], ['spice', 'Gameplay', 'Spice blooms (×)', 0, 5, .05, 1],
  ['fuelUse', 'Gameplay', 'Fuel use (×)', 0, 5, .05, 1], ['o2Use', 'Gameplay', 'Oxygen use (×)', 0, 5, .05, 1], ['dmg', 'Gameplay', 'Damage taken (×)', 0, 5, .05, 1], ['ore', 'Gameplay', 'Ore per rock (×)', 0, 5, .05, 1],
];
const TUNE = {}; for (const d of TUNE_DEF) TUNE[d[0]] = d[6];
try { const t = JSON.parse(localStorage.ieTune || '{}'), rv = +(localStorage.ieTuneV || 0); for (const k in t) if (k in TUNE && isFinite(t[k]) && !(rv < 2 && (TUNE_DEF.find((d) => d[0] === k) || [])[1] === 'Re-entry') && !(rv < 3 && (TUNE_DEF.find((d) => d[0] === k) || [])[1] === 'Flight')) TUNE[k] = +t[k]; localStorage.ieTuneV = 3; } catch {}   // v1.68: re-entry values saved before this build are dropped once, so the new timing applies
const TUNE_ON = DGX || /[?&]tune/.test(location.search);   // the console exists everywhere but production, unless ?tune
// v1.45: the event log: everything the game tells you (tips, comms, events, panels, hits, sounds), newest first, for the console
const EVLOG = []; let evLast0 = '', evLastT = 0, tuneOpen = false, tuneEl = null;
function evLog(t) { if (!t) return; t = String(t); const now = performance.now(); if (t === evLast0 && now - evLastT < 4000) return; evLast0 = t; evLastT = now; EVLOG.unshift([now, t]); if (EVLOG.length > 120) EVLOG.length = 120; if (typeof tuneLog === 'function') tuneLog(); }
// v1.50: one shader build at a time, with a pause between, and never on the title screen. Chrome compiles every page's graphics in one
// shared GPU process, so several big programs at once could stall the whole browser. A planet you're approaching jumps the queue.
const BQ = []; let bqCur = '', bqGo = 0, bqT0 = 0;
function bq(name, mk, front) { if (bqCur === name) return; const j = BQ.findIndex((b) => b[0] === name); if (j >= 0) { if (!front) return; BQ.splice(j, 1); }
  if (front) BQ.unshift([name, mk]); else BQ.push([name, mk]); bqRun(); }
function bqRun() { if (bqCur || !BQ.length || !bqGo || gl.isContextLost()) return; const [n, mk] = BQ.shift(), t0 = performance.now(); bqCur = n; bqT0 = t0;
  Promise.resolve().then(mk).catch((e) => console.error(n, e)).then(() => { evLog(`Load · ${n} built (${Math.round(performance.now() - t0)} ms)`); setTimeout(() => { bqCur = ''; bqRun(); }, 1500); }); }
const step = (p, t) => { $('bf').style.transform = `scaleX(${p})`; $('pc').textContent = Math.round(p * 100) + '%'; $('st').textContent = t; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 16)))); };   // v1.71: wait for a real repaint, so the step's words are on screen before a long compile blocks the GPU

// ---- integer hashing (the whole world is a pure function of these) ----
const U = 1 / 4294967296;
const hs = (x) => { x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16; return x >>> 0; };
const h3 = (x, y, z, s) => hs(Math.imul(x | 0, 0x9E3779B1) ^ hs(Math.imul(y | 0, 0x85EBCA77) ^ hs(Math.imul(z | 0, 0xC2B2AE3D) ^ s)));
let rs = 1;
const rnd = () => (rs = hs(rs + 0x9E3779B9)) * U;
const sm = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

// smooth value noise on an integer lattice, 0..1
function noise(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = h3(xi, yi, zi, s), b = h3(xi + 1, yi, zi, s), c = h3(xi, yi + 1, zi, s), d = h3(xi + 1, yi + 1, zi, s);
  const e = h3(xi, yi, zi + 1, s), f = h3(xi + 1, yi, zi + 1, s), g = h3(xi, yi + 1, zi + 1, s), h = h3(xi + 1, yi + 1, zi + 1, s);
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx;
  const lo = ab + (cd - ab) * fy, hi = ef + (gh - ef) * fy;
  return (lo + (hi - lo) * fz) * U;
}

// ---- world fields, in world units ----
// matter: asteroid belts are thick curved sheets (where a slow noise crosses its middle), broken up by a faster one
// open space: wide pockets of quiet, a few kilometres across, where the belts thin out and traffic keeps away
// Every place has its own field genome (SYS.fg, set in setLoc): where its fields sit (offsets), how big and how flat its
// structures are, and which kind of field it is: 0 curved sheets, 1 dense clusters in emptiness, 2 a flat disc of rings, 3 sparse.
const FG0 = { o: [0, 0, 0], oc: [0, 0, 0], s: 1, sy: 1, m: 0, n: [0, 1, 0], th: 500, rw: 260, h0: 0 };
const fgg = () => (SYS && SYS.fg) || FG0;
const fC = (x, y, z) => { const g = fgg(); return sm(.56, .7, noise((x + g.oc[0]) / 9000, (y + g.oc[1]) / 6000, (z + g.oc[2]) / 9000, 61)); };
const fM = (x, y, z) => {
  const g = fgg(), X = x + g.o[0], Y = y + g.o[1], Z = z + g.o[2], s = g.s; let v;
  if (g.m === 1) v = .42 + 1.05 * sm(.52, .84, noise(X / (1700 * s), Y / (1700 * s * g.sy), Z / (1700 * s), 13)) + (noise(X / 620, Y / 620, Z / 620, 12) - .5) * .5;
  else if (g.m === 2) { const h = x * g.n[0] + y * g.n[1] + z * g.n[2] - g.h0, r = Math.sqrt(Math.max(0, x * x + y * y + z * z - h * h)), band = Math.exp(-(h * h) / (g.th * g.th));
    const ring = .5 + .5 * Math.cos(r / g.rw + noise(X / 3000, 0, Z / 3000, 14) * 4); v = .3 + 1.15 * band * (.35 + .65 * ring) + (noise(X / 700, Y / 700, Z / 700, 12) - .5) * .4; }
  else if (g.m === 3) v = .6 + (noise(X / 900, Y / 900, Z / 900, 15) - .5) * .7 + (noise(X / 260, Y / 260, Z / 260, 16) - .5) * .25;
  else v = 1 - Math.abs(2 * noise(X / (2600 * s), Y / (1500 * s * g.sy), Z / (2600 * s), 11) - 1) + (noise(X / 800, Y / 560, Z / 800, 12) - .5) * .55;
  return v - .8 * fC(x, y, z);
};
const fL = (x, y, z) => { const g = fgg(); return noise((x - g.o[2]) / 2800, (y + g.o[0]) / 2800, (z + g.o[1]) / 2800, 21); };   // life: where swarms gather
const fG = (x, y, z) => { const g = fgg(); return noise((x + g.o[1]) / 2400, (y - g.o[2]) / 2000, (z + g.o[0]) / 2400, 31); };   // gas: fog thickness and nebula wisps
const fW = (x, y, z) => noise(x / 1700, y / 1700, z / 1700, 51);   // wreckage
// ---- star systems. Nothing blends: a system has one look, one cast and one sky, and you jump between them. ----
// Eight kinds of system; the seed varies colour, planets and layout within a kind.
const NAMES = ['Verdant Belt', 'Glacier Field', 'Ember Forge', 'The Void', 'Ringworld', 'Graveyard', 'Bloom Nursery', "Giant's Shadow"];
// base colours: nebula A, nebula B, emission / glow, star
const PAL = [
  [.02, .50, .40, .04, .18, .62, .50, 1., .78, 1., .92, .76],
  [.42, .58, .70, .20, .34, .62, .85, .95, 1., .95, .97, 1.],
  [.78, .25, .04, .46, .04, .14, 1., .74, .32, 1., .78, .58],
  [.03, .03, .13, .07, .02, .11, .50, .45, 1., .80, .85, 1.],
  [.03, .15, .78, .02, .42, .60, .48, .80, 1., .84, .92, 1.],
  [.30, .22, .12, .12, .14, .20, 1., .62, .30, 1., .84, .66],
  [.56, .06, .50, .15, .07, .68, 1., .48, .86, 1., .84, .90],
  [.55, .30, .10, .10, .16, .45, 1., .80, .50, 1., .90, .72],
];
// sky: black hole, ringworld, galaxy, lightning
const SKYW = [[0, 0, .2, .2], [0, 0, .5, 0], [0, 0, .1, 1], [1, 0, 1, 0], [0, 1, .3, 0], [0, 0, .3, .3], [0, 0, .1, .6], [0, 0, .2, 0]];
// asteroid materials found there (picked by hash): 0 rock, 1 iron, 2 ice, 3 molten, 4 overgrown, 5 obsidian
const REGT = [[0, 0, 0, 0, 4, 4, 4, 0], [2, 2, 2, 2, 2, 2, 5, 2], [3, 3, 3, 1, 1, 3, 0, 3], [5, 5, 5, 5, 5, 5, 5, 0], [0, 0, 0, 0, 1, 0, 0, 1], [1, 1, 1, 1, 0, 1, 0, 1], [4, 4, 4, 0, 4, 4, 0, 4], [0, 0, 0, 2, 0, 0, 2, 0]];
// what fills it: rock (belt threshold shift, lower = denser), crystals, tendrils, debris, stations, megastructures, geodes, titans, fog,
// life = jellyfish swarms, colossal jellyfish, minnows, void rays, leviathans, serpents
const ARC = [
  { rock: 0, cry: .2, ten: 0, deb: 0, st: .15, mega: 0, geo: .1, ti: .15, fog: 1, life: [.6, .15, .4, .5, 0, 0], tr: 'Overgrown asteroid belts · jellyfish swarms · void rays' },
  { rock: -.05, cry: .8, ten: 0, deb: 0, st: .1, mega: 0, geo: .2, ti: .2, fog: .6, life: [0, 0, .25, 0, .7, 0], tr: 'Ice fields thick with crystal · leviathan pods' },
  { rock: -.08, cry: .05, ten: 0, deb: 0, st: .1, mega: 0, geo: .2, ti: .25, fog: 1.3, life: [0, 0, 0, 0, 0, .45], tr: 'Molten rock and iron · storm lightning · serpents' },
  { rock: .14, cry: .45, ten: 0, deb: 0, st: 0, mega: .12, geo: .25, ti: .1, fog: .3, life: [0, .6, 0, .25, 0, 0], tr: 'A black hole · obsidian shards · colossal jellyfish · rich geodes' },
  { rock: .06, cry: .15, ten: 0, deb: 0, st: .6, mega: .6, geo: .1, ti: .1, fog: .55, life: [0, 0, .5, 0, 0, 0], tr: 'Inside a ringworld · stations and megastructures' },
  { rock: .03, cry: 0, ten: 0, deb: 1, st: .8, mega: .3, geo: .15, ti: .15, fog: .9, life: [0, 0, 0, .35, 0, .25], tr: 'Wreckage fields · derelict stations · iron asteroids' },
  { rock: .2, cry: .1, ten: 1, deb: 0, st: 0, mega: 0, geo: .08, ti: .1, fog: 1.7, life: [1, .5, .7, .25, .3, 0], tr: 'Dense glowing nebula · tendril forests · life everywhere' },
  { rock: -.03, cry: .25, ten: 0, deb: 0, st: .2, mega: .1, geo: .15, ti: .5, fog: .8, life: [.2, 0, .15, .4, .5, 0], tr: 'A gas giant fills the sky · titan asteroids · leviathans' },
];
// traffic: fighter patrols, frigates, drone swarms. Machines are now the common sight; living things are rare.
[[.4, .25, .25], [.3, .25, .3], [.45, .35, .25], [.1, .15, .6], [.9, .8, .5], [.3, .35, .9], [.1, .05, .1], [.6, .6, .25]].forEach((f, i) => {
  const a = ARC[i]; a.fl = f[0]; a.fr = f[1]; a.dr = f[2]; a.life = a.life.map((v) => v * (i === 6 ? .6 : .3));
  a.tr += (f[0] > .5 ? ' · patrol wings' : '') + (f[1] > .5 ? ' · frigates' : '') + (f[2] > .5 ? ' · drone swarms' : '');
});
// ---- names: Earth's places and people, carried out into the dark with a little future on them ----
const NM = {
  city: ['Halifax', 'Lagos', 'Kyoto', 'Valparaiso', 'Tromso', 'Odessa', 'Marrakesh', 'Cusco', 'Dakar', 'Hobart', 'Reykjavik', 'Galway', 'Nairobi', 'Quito', 'Tbilisi', 'Manila', 'Perth', 'Juneau', 'Darwin', 'Kingston',
    'Samarkand', 'Lisbon', 'Hanoi', 'Tangier', 'Bergen', 'Zanzibar', 'Santiago', 'Aberdeen', 'Accra', 'Kampala', 'Osaka', 'Seville', 'Napoli', 'Krakow', 'Tallinn', 'Montreal', 'Sudbury', 'Avalon', 'Calgary', 'Memphis',
    'Savannah', 'Petra', 'Timbuktu', 'Lhasa', 'Ushuaia', 'Tasmania', 'Caspian', 'Hudson', 'Labrador', 'Orkney', 'Cornwall', 'Brittany', 'Sicily', 'Crete', 'Malta', 'Bermuda', 'Havana', 'Manaus', 'Macau', 'Busan',
    'Sapporo', 'Okinawa', 'Fiji', 'Tonga', 'Samoa', 'Tahiti', 'Kodiak', 'Sitka', 'Nome', 'Yukon', 'Dublin', 'Oslo', 'Porto', 'Riga', 'Cork', 'Muscat', 'Agra', 'Goa', 'Medina', 'Antigua'],
  pre: ['New', 'Port', 'Far', 'Upper', 'Outer', 'Fort', 'Nova'], suf: ['Reach', 'Drift', 'Verge', 'Deep', 'Crossing', 'Expanse', 'Haven', 'Terminus', 'Sound', 'Marches'],
  world: ['Shackleton', 'Amundsen', 'Magellan', 'Kepler', 'Hypatia', 'Galileo', 'Tycho', 'Banneker', 'Lovelace', 'Curie', 'Zheng He', 'Battuta', 'Earhart', 'Gagarin', 'Tereshkova', 'Herschel', 'Halley', 'Cassini',
    'Huygens', 'Persephone', 'Freya', 'Anansi', 'Maui', 'Quetzal', 'Inti', 'Osiris', 'Brigid', 'Selene', 'Atlas', 'Tethys', 'Calypso', 'Nansen', 'Cook', 'Tasman', 'Bering', 'Hudson', 'Franklin', 'Peary', 'Henson', 'Sacagawea'],
  place: [
    [['Sargasso', 'Hebrides', 'Danube', 'Mekong', 'Okavango', 'Tasman', 'Coral', 'Baltic', 'Loire', 'Zambezi', 'Fraser', 'Severn', 'Shannon', 'Volga', 'Amazon', 'Thames'], ['Belt', 'Field', 'Shoals', 'Run']],
    null,
    [['Vesuvius', 'Etna', 'Krakatoa', 'Sheffield', 'Pittsburgh', 'Hekla', 'Erebus', 'Stromboli', 'Ruhr', 'Katla', 'Tambora', 'Pele', 'Sakurajima', 'Fuji'], ['Forge', 'Works', 'Foundry']],
    [['Atacama', 'Gobi', 'Namib', 'Sahel', 'Nullarbor', 'Taklamakan', 'Mojave', 'Kalahari', 'Empty Quarter', 'Badlands', 'Steppe', 'Barrens'], ['Rim', 'Dark', 'Quiet']],
    [['Rotterdam', 'Marrakesh', 'Shenzhen', 'Lagos', 'Valparaiso', 'Hamburg', 'Singapore', 'Istanbul', 'Mombasa', 'Halifax', 'Antwerp', 'Busan', 'Panama', 'Gibraltar', 'Suez', 'Malacca'], ['Hub', 'Exchange', 'Market', 'Freeport']],
    [['Roanoke', 'Mary Celeste', 'Erebus', 'Endurance', 'Bounty', 'Flannan', 'Atlantis', 'Lyonesse', 'Franklin', 'Baychimo', 'Octavius', 'Terror'], ['Wreck Field', 'Graveyard', 'Boneyard']],
    [['Kew', 'Eden', 'Daintree', 'Galapagos', 'Ningaloo', 'Borneo', 'Monteverde', 'Sundarbans', 'Everglades', 'Camargue', 'Serengeti', 'Kinabalu'], ['Nursery', 'Gardens', 'Bloom']], null],
  first: ['Amara', 'Mateo', 'Priya', 'Kofi', 'Ingrid', 'Hiroshi', 'Leila', 'Tomas', 'Nadia', 'Emeka', 'Sofia', 'Ravi', 'Aiyana', 'Lars', 'Mei', 'Diego', 'Fatima', 'Callum', 'Yusuf', 'Elena', 'Kwame', 'Saoirse', 'Arjun', 'Noor',
    'Bjorn', 'Thandiwe', 'Luca', 'Zara', 'Oren', 'Ines', 'Malik', 'Hana', 'Rafael', 'Grace', 'Tariq', 'Freya', 'Jun', 'Esme', 'Kenji', 'Adaeze', 'Mira', 'Rowan', 'Soren', 'Lucia', 'Dmitri', 'Wren', 'Ayo', 'Celeste'],
  last: ['Okafor', 'Lindqvist', 'Tanaka', 'Morales', 'Haddad', 'Novak', 'Mensah', 'Kowalski', 'Reyes', 'Abernathy', 'Singh', 'Castellanos', 'Murphy', 'Nakamura', 'Osei', 'Petrov', 'Silva', 'Fitzgerald', 'Rahman', 'Holloway',
    'Achebe', 'Varga', 'Delacroix', 'Moreau', 'Kaur', 'Brennan', 'Yilmaz', 'Takahashi', 'Lindgren', 'Mwangi', 'Quispe', 'Halvorsen', 'Ferreira', 'Sato', "O'Neil", 'Dubois', 'Kane', 'Ndlovu', 'Sorensen', 'Vasquez'],
  ship: ['Kingfisher', 'Southern Cross', 'Morning Star', 'Saint Brendan', 'Halcyon', 'Albatross', 'Tasman Rose', 'Lady Ada', 'Old Faithful', 'Maple Leaf', 'Northern Light', 'Bluebird', 'Wanderer', 'Good Hope',
    'Silver Birch', 'Mayflower', 'Calypso', 'Sea Otter', 'Heron', 'Skylark', 'Piper', 'Juniper', 'Marigold', 'Second Wind', 'Long Haul', 'Fair Winds', 'Iron Mule', 'Little Dipper', 'Cormorant', 'Petrel', 'Kittiwake', 'Lodestar'],
  raider: ['Black Dog', 'Jackal', 'Red Mary', 'Grim Harvest', 'Rattlesnake', 'Bad Penny', 'Barracuda', 'Coyote', 'Hellcat', 'Scrapjack', 'Vandal', 'Carrion Crow', 'Mongrel', 'Widowmaker', 'Copperhead', 'Stray Bullet'],
  navy: ['Resolute', 'Valiant', 'Intrepid', 'Magellan', 'Discovery', 'Vanguard', 'Orion', 'Concord', 'Sovereign', 'Tenacity', 'Meridian', 'Steadfast'],
};
const pickN = (R, list) => list[R() * list.length | 0];
const personName = (R) => pickN(R, NM.first) + ' ' + pickN(R, NM.last);
const nameRng = (id, k) => { const r = mulberry32(Math.imul((id ^ k) >>> 0, 2654435761) >>> 0); r(); r(); return r; };   // well stirred: neighbouring systems' seeds are related
// The seed hierarchy. MASTER + sector coordinates give a system's seed; the system seed and a place's index give
// that place's salt; the salt enters the hash of every cell, so rocks, ore, creatures and traffic all follow from it.
let MASTER = 0x5EEDE5, HOME = 12;                            // set per player once the save is read: every new game is its own universe
const mulberry32 = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sysIdAt = (x, y, z) => (x | y | z) === 0 ? HOME : h3(x, y, z, MASTER) >>> 0;            // the home sector is fixed; the rest is hashed
// gates link a sector to some of its six neighbours; a link is the same seen from either end
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function linked(a, b) { const f = a[0] < b[0] || a[0] === b[0] && (a[1] < b[1] || a[1] === b[1] && a[2] < b[2]), p = f ? a : b, q = f ? b : a; return a[1] === b[1] && a[2] === b[2] || h3(p[0], p[1], p[2], h3(q[0], q[1], q[2], MASTER)) % 100 < 14; }   // an east-west spine, and now and then a branch: two or three lanes a system
const reach = (s) => DIRS.map((d) => [s[0] + d[0], s[1] + d[1], s[2] + d[2]]).filter((n) => linked(s, n));
let SYS = null;
// Blackbody colour, 0..1, from a temperature in kelvin. Clamped so a cold dwarf still reads as light.
function bbCol(Tk) {
  let T = Tk / 100; if (T < 10) T = 10;
  let r, g, b;
  if (T <= 66) { r = 255; g = 99.4708025861 * Math.log(T) - 161.1195681661; }
  else { r = 329.698727446 * Math.pow(T - 60, -0.1332047592); g = 288.1221695283 * Math.pow(T - 60, -0.0755148492); }
  if (T >= 66) b = 255; else if (T <= 19) b = 0; else b = 138.5177312231 * Math.log(T - 10) - 305.0447927307;
  const c = (v) => Math.max(.02, Math.min(1, v / 255));
  return [c(r), c(g), c(b)];
}
const PKN = ['gas giant', 'lava world', 'desert world', 'ocean world', 'toxic world', 'ice world', 'tidally locked world', 'shattered world'];
const RAREN = ['common', 'uncommon', 'rare', 'legendary'];
// v1.69: sub-types per world type (gas giant, lava, desert, ocean, jungle, ice, hot/cold, airless)
const GSUB = [['banded giant', 'storm giant', 'ice giant', 'hot jupiter'], ['cracked lava world', 'magma ocean', 'sulfur world', 'obsidian world'], ['dune world', 'rift desert', 'salt flats', 'cratered desert'],
  ['ocean world', 'archipelago', 'hycean world', 'capped ocean world'], ['jungle world', 'violet jungle', 'crimson jungle', 'glowing jungle'], ['snowball', 'cracked ice moon', 'methane world', 'cratered ice'],
  ['terminator world', 'eyeball world', 'twilight world', 'scorched world'], ['cratered rock', 'carbon world', 'iron world', 'crystal world']];
// v1.70: a system holds up to NPL bodies: the three main worlds (slots 0-2, unchanged), the system's other worlds farther out, and moons
const NPL = 8, ROMAN = ['I', 'II', 'III', 'IV'];
const gRg = (rad, kind, moon) => (kind === 0 ? .2 + rad * .0012 : .055 + rad * .013) * TUNE.plScale * (moon ? .6 : 1);
const gxOf = (k) => { const p = SYS && SYS.planets && SYS.planets[k]; return new Float32Array(p && p.gx ? p.gx : [0, 0, 0, 0]); };
const GASBAND = [
  [[.62, .38, .18], [.95, .78, .42]],
  [[.18, .32, .62], [.55, .72, .9]],
  [[.72, .62, .16], [.95, .88, .45]],
  [[.78, .7, .58], [.45, .32, .22]],
  [[.62, .28, .38], [.92, .7, .62]],
];
// A star's class, age and metallicity decide how many worlds it keeps, where the ice line sits, and what colour the nebula burns.
function fillWorld(s, id, R) {
  s.fac = (hs(id ^ 0xFAC7) >>> 0) % 4;
  const u = R();
  const Z = Math.pow(R(), 1.35);
  const age = R();
  let letter = 'G', T = 5600, L = 1, dead = 0, rogue = 0, giant = 0, young = 0, binary = 0;
  if (u < .014) { rogue = 1; letter = 'M'; T = 1800 + R() * 900; L = .004 + R() * .02; }
  else if (u < .03) { dead = 1; letter = 'N'; T = 800000; L = .002; }
  else if (u < .055) { dead = 1; letter = 'D'; T = 7000 + R() * 16000; L = .004 + R() * .02; }
  else {
    const x = Math.pow(R(), .62);
    const row = [['M', 3200, .08], ['K', 4500, .28], ['G', 5700, 1], ['F', 6800, 3.4], ['A', 8600, 18], ['B', 15000, 900], ['O', 28000, 12000]][Math.min(6, x * 7 | 0)];
    letter = row[0]; T = row[1] * (.86 + R() * .28); L = row[2] * (.45 + R() * 1.3);
    if (age > .84 && x < .62) { giant = 1; L *= 30 + R() * 90; T *= .7; }
    else if (age < .1) young = 1;
    if (R() < .22) binary = 1;
  }
  const bb = bbCol(Math.min(T, 40000));
  const star = { letter, T, L, Z, age, dead, rogue, giant, young, binary, bb };
  s.starBody = star; s.dead = dead; s.rogue = rogue; s.Z = Z; s.age = age; s.temp = T;
  const map = { M: 'red dwarf', K: 'orange dwarf', G: 'yellow star', F: 'yellow-white star', A: 'white star', B: 'blue-white star', O: 'blue giant', N: 'neutron star', D: 'white dwarf' };
  let label = map[letter] || 'star';
  if (rogue) label = 'rogue dwarf';
  else if (giant && letter === 'M') label = 'red giant';
  else if (giant && letter === 'K') label = 'orange giant';
  else if (giant) label = label.replace('dwarf', 'giant').replace('star', 'giant');
  if (binary && !dead && !rogue) label += ' binary';
  if (young && !giant) label = 'young ' + label;
  s.star = label;
  s.sc = letter === 'D' ? 7 : binary ? 6 : T < 3800 ? 0 : T < 5000 ? 1 : T < 6000 ? 2 : T < 7500 ? 3 : T < 11000 ? 4 : 5;
  s.stc = bb;
  for (let i = 0; i < 3; i++) s.pal[9 + i] = s.pal[9 + i] * .25 + bb[i] * .75;
  const em = dead ? [.2, .62, .7] : rogue ? [.28, .16, .42] : young ? [.9, .28, .48] : Z > .62 ? [.78, .5, .2] : [bb[2] * .8, bb[0] * .45, bb[1] * .7];
  s.neb = [bb[0] * .55, bb[1] * .4, bb[2] * .45, em[0], em[1], em[2]];
  const nr = nameRng(id, 0x4E414D45), city = pickN(nr, NM.city);
  if (s.fac === 0) s.name = nr() < .45 ? 'MC ' + city : city + (nr() < .5 ? ' Charter' : ' Annex');
  else if (s.fac === 1) s.name = nr() < .5 ? 'Lantern of ' + pickN(nr, NM.world) : city + ' Shrine';
  else if (s.fac === 2) s.name = nr() < .5 ? pickN(nr, NM.ship) + ' Road' : 'Haul ' + city;
  else s.name = nr() < .4 ? 'DS-' + (1000 + (hs(id ^ 0xD5) % 9000)) : 'Survey ' + city;
  const iceLine = 2.4 * Math.sqrt(Math.max(L, .05));
  let n = rogue ? (R() < .42 ? 1 : 0) : letter === 'N' ? (R() < .5 ? 0 : 1 + (R() * 2 | 0)) : Math.round(.8 + Z * 5.2 + (age > .25 ? 1.1 : 0));
  n = Math.max(rogue || letter === 'N' ? 0 : 1, Math.min(7, n | 0));
  if (letter === 'D') n = Math.min(n, 1 + (R() * 3 | 0));
  if (id === HOME) n = Math.max(n, 3);
  const worlds = [];
  let a = (.1 + R() * .22) * Math.sqrt(Math.max(L, .15));
  const ratio = 1.42 + R() * .38;
  for (let i = 0; i < n; i++) {
    a *= ratio * (.84 + R() * .32);
    const beyond = a > iceLine;
    let mass = beyond ? (R() < .5 + Z * .28 ? 22 + R() * 260 : .2 + R() * 3.5) : (R() < .1 ? 12 + R() * 30 : .06 + Math.pow(R(), 1.55) * 7);
    const Teq = 255 * Math.pow(Math.max(L, .01), .25) / Math.sqrt(Math.max(a, .05));
    let kind = 5;
    if (dead && R() < .4) kind = 7;
    else if (mass > 16) kind = 0;
    else if (a < .14 * Math.sqrt(Math.max(L, .2)) && R() < .6) kind = 6;
    else if (Teq > 850) kind = 1;
    else if (Teq > 430) kind = mass > 2.2 && R() < .38 ? 4 : 2;
    else if (Teq > 210) kind = Z > .32 && R() < .58 ? 3 : (R() < .28 ? 4 : 2);
    else if (Teq > 140) kind = R() < .22 ? 3 : 5;
    if (id === HOME && i === 1) kind = 3;
    const rad = kind === 0 ? 32 + Math.pow(mass, .32) * 7.5 : kind === 7 ? 1.1 + mass * .35 : kind === 5 ? 1.5 + Math.pow(mass, .38) * 2.4 : 2.4 + Math.pow(Math.max(mass, .2), .4) * 3.2;
    const band = GASBAND[R() * GASBAND.length | 0];
    let base = kind === 0 ? band : [
      [[.15, .05, .03], [.95, .32, .06]],
      [[.55, .36, .18], [.9, .7, .38]],
      [[.05, .16, .32], [.28, .48, .28]],
      [[.32, .48, .1], [.7, .78, .22]],
      [[.55, .72, .86], [.9, .95, .98]],
      [[.85, .32, .1], [.4, .58, .75]],
      [[.22, .18, .16], [.5, .46, .42]],
    ][kind - 1];
    let rare = kind === 7 || kind === 6 ? 2 : kind === 4 || kind === 1 ? 1 : 0;
    let anomaly = '';
    if (R() < .07) { anomaly = ['a standing storm', 'a crystal continent', 'a living sheen', 'night cities', 'a split ring'][R() * 5 | 0]; rare = Math.min(3, rare + 1); }
    if (dead) rare = Math.min(3, rare + 1);
    const rings = kind === 7 || (kind === 0 && a > iceLine * .75 && R() < .62) || (kind === 5 && R() < .3);
    const moons = kind === 0 ? 2 + (R() * 10 | 0) : kind === 7 ? 0 : R() * (1 + mass) | 0;
    const air = kind !== 7 && !(rogue && kind === 1);
    const pop = (kind === 3 || kind === 2) && Teq > 200 && Teq < 360 && !dead ? ['outposts', 'a mining colony', 'domed cities', 'no one'][R() * 4 | 0] : 'none';
    { const wr = mulberry32(hs(Math.imul(id, 31) + i * 977 ^ 0x504C4E54)), ex = wr() < .17, hr = ex ? wr() * 6.2832 : (wr() - .5) * 1.1, sa = .85 + wr() * .55, va = .62 + wr() * .3;   // v1.51: every world its own colours (exotic ones any hue); own RNG so the universe's layout is unchanged
      const co = Math.cos(hr), k = (1 - co) / 3, q = Math.sin(hr) * .57735, turn = (c) => { const r = co * c[0] + k * (c[0] + c[1] + c[2]) + q * (c[2] - c[1]), g = co * c[1] + k * (c[0] + c[1] + c[2]) + q * (c[0] - c[2]), b = co * c[2] + k * (c[0] + c[1] + c[2]) + q * (c[1] - c[0]), m = (r + g + b) / 3; return [r, g, b].map((v) => Math.max(.015, Math.min(1.2, (m + (v - m) * sa) * va))); };
      base = base.map(turn); }
    let gx = [0, 0, 0, 0], sub = '';   // v1.69: the genome: a sub-type within the type, and continuous features (crater density/feature strength, polar caps, city lights)
    { const gr = mulberry32(hs(Math.imul(id, 131) + i * 7919 ^ 0x47454E4F)), sb = gr() * 4 | 0, fa = gr(), cap = gr() < .45 ? gr() * .9 : 0, city = pop === 'domed cities' ? .9 : pop === 'a mining colony' ? .45 : pop === 'outposts' ? .25 : 0;
      gx = [sb, fa, kind === 0 || kind === 1 ? 0 : cap, city];
      sub = (GSUB[kind] || [])[sb] || '';
      const set = (a, b) => { base = [a, b]; };
      if (kind === 1 && sb === 2) set([.9, .78, .28], [.82, .42, .14]);
      if (kind === 5 && sb === 2) set([.86, .6, .32], [.72, .45, .25]);
      if (kind === 7 && sb === 2) set([.5, .3, .18], [.38, .36, .34]);
      if (kind === 0 && sb === 2) { const h = gr(); set(h < .5 ? [.42, .7, .86] : [.36, .52, .9], h < .5 ? [.6, .85, .92] : [.55, .7, .95]); }
      if (kind === 3 && sb === 2) set([.08, .22, .5], [.12, .3, .55]); }
    worlds.push({ au: a, mass, Teq, kind, rad, base, rare, anomaly, rings, moons, air, pop, gx, sub });
  }
  const slot = [null, null, null];
  let gas = null, rock = null, ice = null, rockScore = 1e9;
  for (const w of worlds) {
    if (w.kind === 0 && (!gas || w.mass > gas.mass)) gas = w;
    if (w.kind === 5 && (!ice || w.au > ice.au)) ice = w;
    if (w.kind !== 0 && w.kind !== 5) { const sc = Math.abs(w.Teq - 280) + (w.kind === 3 ? -40 : 0); if (sc < rockScore) { rockScore = sc; rock = w; } }
  }
  if (!gas && worlds.length) gas = worlds.filter((w) => w !== rock && w !== ice).sort((p, q) => q.rad - p.rad)[0] || null;   // v1.69: never the world already in another slot (that put one planet in two places)
  if (!rock) rock = worlds.find((w) => w !== gas && w !== ice) || null;
  if (!ice) ice = worlds.find((w) => w !== gas && w !== rock) || null;
  slot[0] = gas; slot[1] = rock; slot[2] = ice;
  if (id === HOME && (!slot[1] || !slot[1].air)) {
    slot[1] = { au: 1, mass: 1, Teq: 280, kind: 3, rad: 6.4, base: [[.05, .16, .32], [.28, .48, .28]], rare: 0, anomaly: '', rings: 0, moons: 1, air: 1, pop: 'outposts' };
  }
  { const xr = mulberry32(hs(Math.imul(id, 197) + 0x4D4F4F4E));   // v1.70: own RNG, so the main three worlds and every place stay where they were
    const extra = worlds.filter((w) => !slot.includes(w)).sort((p, q) => p.au - q.au).slice(0, 3);
    for (const w of extra) slot.push(w);
    const mkMoon = (p, mi, gas) => { const r = xr();
      let kind, sb, base, air = 0;
      if (gas && r < .22) { kind = 1; sb = 2; base = [[.9, .78, .28], [.82, .42, .14]]; air = xr() < .4; }
      else if (gas && r < .42) { kind = 5; sb = 2; base = [[.86, .6, .32], [.72, .45, .25]]; air = 1; }
      else if (r < (gas ? .66 : .35)) { kind = 5; sb = xr() < .6 ? 1 : 3; base = [[.62, .7, .78], [.92, .9, .86]]; air = xr() < .25; }
      else { kind = 7; sb = xr() * 4 | 0; base = sb === 2 ? [[.5, .3, .18], [.38, .36, .34]] : sb === 1 ? [[.08, .08, .09], [.28, .27, .3]] : [[.22, .18, .16], [.5, .46, .42]]; }
      const tw = .82 + xr() * .36; base = base.map((c) => c.map((v) => Math.min(1.1, v * tw * (.92 + xr() * .16))));
      const rad = gas ? .9 + xr() * 1.9 : .5 + xr() * .9;
      return { au: p.au, mass: .02 + xr() * .1, Teq: p.Teq, kind, rad, base, rare: kind === 1 || (kind === 5 && sb === 2) ? 1 : 0, anomaly: '', rings: 0, moons: 0, air: kind !== 7 && air, pop: 'none',
        gx: [sb, xr(), kind === 5 ? xr() * .5 : 0, 0], sub: (GSUB[kind] || [])[sb] || '', moonOf: slot.indexOf(p), mi, mf: gas ? 4.5 + xr() * 4.5 : 3.2 + xr() * 2.6, mu: xr() * 6.2832, me: (xr() - .5) * .35 }; };
    const par = slot.filter((w) => w && w.moons > 0 && w.kind !== 7).sort((p, q) => (q.kind === 0) - (p.kind === 0) || q.rad - p.rad);
    for (const p of par) { const n = Math.min(p.moons, p.kind === 0 ? 1 + (xr() < .6) + (xr() < .25) : 1); for (let j = 0; j < n && slot.length < NPL; j++) slot.push(mkMoon(p, j, p.kind === 0)); } }
  const used = [];
  const wr = nameRng(id, 0x574F524C);
  s.pk = Array(NPL).fill(5); s.pk[0] = 0; s.prad = Array(NPL).fill(0); s.pg = []; s.pr = Array(NPL).fill(0); s.worlds = worlds; s.rareSum = 0;
  const SUN0 = [.45 / .9966, .32 / .9966, -.83 / .9966];
  const Rp = mulberry32((id ^ 0x9A11E7) >>> 0);
  // the ecliptic: a plane through the star's direction, tilted a little per system; EC is the arc's direction, EN its normal
  const tl = (Rp() - .5) * .7, upv = [Math.sin(tl) * .4, Math.cos(tl), Math.sin(tl) * .3], sgn = Rp() < .5 ? -1 : 1;
  const ud = upv[0] * SUN0[0] + upv[1] * SUN0[1] + upv[2] * SUN0[2]; let EN = [upv[0] - SUN0[0] * ud, upv[1] - SUN0[1] * ud, upv[2] - SUN0[2] * ud];   // the ecliptic's normal: roughly 'up', square to the star
  { const l = Math.hypot(EN[0], EN[1], EN[2]); EN = [EN[0] / l, EN[1] / l, EN[2] / l]; }
  const EC = [(EN[1] * SUN0[2] - EN[2] * SUN0[1]) * sgn, (EN[2] * SUN0[0] - EN[0] * SUN0[2]) * sgn, (EN[0] * SUN0[1] - EN[1] * SUN0[0]) * sgn];
  let feat = -1, fr = -1; for (let i = 0; i < 3; i++) { const w = slot[i]; if (w) { const r0 = w.rad / Math.max(48, w.au * 155); if (r0 > fr) { fr = r0; feat = i; } } }
  for (let i = 0; i < slot.length; i++) {
    const w = slot[i], mo = w && w.moonOf != null;
    let nm = '—';
    if (mo) nm = s.planets[w.moonOf].name + ' ' + ROMAN[w.mi];
    else if (w) {
      let guard = 0; do { nm = pickN(wr, NM.world); guard++; } while (used.includes(nm) && guard < 12);
      used.push(nm);
      if (s.fac === 0) nm = 'MC-' + nm;
      else if (s.fac === 2 && wr() < .5) nm = 'Old ' + nm;
    }
    // v1.26: the star anchors the system. Planets sit along one arc (the ecliptic) on one side of the star, 40°–115° from it, so they show
    // real phases, never crowd each other, and the biggest-looking one (the nearest) has presence; the rest are small discs, not dots.
    const raw = w ? w.rad / Math.max(48, w.au * 155) : 0;
    let ang = mo ? 0 : !w ? 0 : i === feat ? .11 + .14 * Rp() : i < 3 ? Math.max(.026, Math.min(.075, raw * 9 + .01 * Rp())) : Math.max(.011, Math.min(.032, raw * 5 + .008 * Rp()));   // v1.70: the outer worlds sit 2-6x farther out
    let d = [0, 1, 0], guard = 0, ok = false;
    if (mo) { const P = s.pg[w.moonOf], pw = slot[w.moonOf], ca = Math.cos(w.mu), sa = Math.sin(w.mu), u0 = [SUN0[0] * ca + EC[0] * sa + EN[0] * w.me, SUN0[1] * ca + EC[1] * sa + EN[1] * w.me, SUN0[2] * ca + EC[2] * sa + EN[2] * w.me], ul = Math.hypot(...u0), u = u0.map((v) => v / ul), rr = gRg(pw.rad, pw.kind) * w.mf;
      const G = [P[0] + u[0] * rr, P[1] + u[1] * rr, P[2] + u[2] * rr], gl = Math.hypot(...G); d = G.map((v) => v / gl); ang = gRg(w.rad, w.kind, 1) * TUNE.spread / gl; (s.moonU || (s.moonU = []))[i] = [u[0], u[1], u[2], w.mf, w.moonOf]; }
    else if (w) do {
      const th = .5 + Rp() * 2.1, el = (Rp() - .5) * .5, ce = Math.cos(el), cs = Math.cos(th) * ce, sn = Math.sin(th) * ce, se = Math.sin(el);
      d = [SUN0[0] * cs + EC[0] * sn + EN[0] * se, SUN0[1] * cs + EC[1] * sn + EN[1] * se, SUN0[2] * cs + EC[2] * sn + EN[2] * se];
      let nearP = false;
      for (let k = 0; k < i; k++) if (s.pl[k * 4 + 3] > 0 && Math.acos(Math.min(1, d[0] * s.pl[k * 4] + d[1] * s.pl[k * 4 + 1] + d[2] * s.pl[k * 4 + 2])) < Math.max(i < 3 ? .8 : .3, (ang + s.pl[k * 4 + 3]) * 1.6 + .1)) nearP = true;   // v1.33: at least ~46° apart, so a view rarely holds more than two
      ok = !nearP; guard++;
    } while (!ok && guard < 96);
    s.pr[i] = ang; s.prad[i] = w ? w.rad : 0; s.pk[i] = w ? w.kind : 5; s.pg[i] = w ? (() => { const D = gRg(w.rad, w.kind, mo) / ang * TUNE.spread; return [d[0] * D, d[1] * D, d[2] * D]; })() : null;
    s.pl.set(w ? [d[0], d[1], d[2], ang] : [0, 1, 0, 0], i * 4);
    (s.pd || (s.pd = []))[i] = w ? [d[0], d[1], d[2]] : null;   // v1.34: the planet's direction from the gate, kept: the system's one map is built from it
    const A = w ? w.base[0] : [.2, .2, .2], B = w ? w.base[1] : [.4, .4, .4];
    const mix = (c, p, i0) => Math.max(.02, c * .7 + p * .3);
    s.pa.set([mix(A[0], s.pal[3]), mix(A[1], s.pal[4]), mix(A[2], s.pal[5]), w && w.rings ? 1 : 0], i * 4);
    s.pb.set([mix(B[0], s.pal[0]), mix(B[1], s.pal[1]), mix(B[2], s.pal[2])], i * 3);
    const airName = !w || !w.air ? '' : w.kind === 0 ? 'Cloud Tops, ' + nm : w.kind === 5 ? 'Ice Skies of ' + nm : 'Skies of ' + nm;
    const airDesc = !w ? '' : w.kind === 0 ? 'Flight above the cloud deck · banded storms · oxygen in the deck' : w.kind === 1 ? 'A thin burning sky over a lava plain' : w.kind === 2 ? 'Dust and a hard light over dunes' : w.kind === 3 ? 'Thin air over an ocean world · settlements below' : w.kind === 4 ? 'A sour yellow deck · filters advised' : w.kind === 6 ? 'A hot face and a frozen face, and a thin dusk between' : 'Low over a frozen world · fracture light';
    s.planets.push(w ? { name: nm, type: PKN[w.kind], sub: w.sub, gx: w.gx, kind: w.kind, orbit: +w.au.toFixed(2), moons: w.moons, pop: w.pop, rare: RAREN[w.rare], rareN: w.rare, anomaly: w.anomaly, Teq: Math.round(w.Teq), mass: +w.mass.toFixed(1), air: w.air ? 1 : 0, airName, airDesc, rings: w.rings ? 1 : 0, moonOf: mo ? w.moonOf : null } : { name: '—', type: 'none', kind: 5, orbit: 0, moons: 0, pop: 'none', rare: 'common', rareN: 0, anomaly: '', Teq: 0, mass: 0, air: 0, airName: '', airDesc: '', rings: 0 });
    if (w) s.rareSum += w.rare;
  }
  s.oreBias = Math.max(-.02, Math.min(.03, (Z - .45) * .05 + (dead ? .01 : 0)));
  s.belt = Z > .7 ? 'metal-rich' : Z < .25 ? 'metal-poor' : giant ? 'soot and ice' : 'mixed crust';
  s.oreName = ['rock', 'iron', 'ice', 'molten', 'overgrown', 'obsidian'][s.mat[0]] || 'rock';
}
function mkSys(id) {
  id >>>= 0; const rnd = mulberry32(id ^ MASTER); const t = id & 7, a = ARC[t], s = { id, t, cls: t, a, salt: 0, mat: REGT[t], sky: SKYW[t].slice(), pr: Array(NPL).fill(0), locs: [], loc: 0, planets: [], pal: new Float32Array(12), pl: new Float32Array(NPL * 4), pa: new Float32Array(NPL * 4), pb: new Float32Array(NPL * 3), seed: [0, 0, 0] };
  // the kind's colours, with the hue turned a little so two systems of a kind are not twins
  const th = (rnd() - .5) * .9, co = Math.cos(th), si = Math.sin(th), k = (1 - co) / 3, q = si * .57735, P = PAL[t];
  for (let i = 0; i < 12; i += 3) { const r = P[i], g = P[i + 1], b = P[i + 2], w = i < 9 ? 1 : .3; s.pal[i] = r + w * ((co + k - 1) * r + (k - q) * g + (k + q) * b); s.pal[i + 1] = g + w * ((k + q) * r + (co + k - 1) * g + (k - q) * b); s.pal[i + 2] = b + w * ((k - q) * r + (k + q) * g + (co + k - 1) * b); }
  for (let i = 0; i < 12; i++) s.pal[i] = Math.max(.01, s.pal[i]);
  // v1.47: every system rolls a colour mood, so the galaxy runs from teal to crimson, gold, violet, dreary and dark, rainbow and iridescent.
  // (v1.21 to v1.46 pulled every sky 50-60% toward a colour from the star's near-white temperature, which made them all one mauve.)
  // v1.92: more fire: ~40% of systems sit in reds, oranges and golds, ~15% in greens and teals, the rest anywhere; richer saturation;
  // iridescence rare (~12%) and gentler, rainbow ~14%. The first draws of the generator are discarded (they ran close for nearby ids).
  { const mr = mulberry32(hs(hs(id ^ 0x4D4F4F44) + 0x9E3779B9)); mr(); mr(); const hu = mr(), wl = WRM ? .5 : .4, h = hu < wl ? (WRM ? .98 + mr() * .155 : .025 + mr() * .11) % 1 : hu < wl + .15 ? .3 + mr() * .22 : mr();   // v2.15: half of all systems warm, crimson through gold (was 40%, orange-red to gold)   // half the time warm through green (red, orange, gold, yellow, lime, green)   // v1.48: every part of the palette is continuous, so no two systems share a look
    const hv = (hh, sa, va) => { hh = ((hh % 1) + 1) % 1; const f = (n) => { const k = (n + hh * 6) % 6; return va - va * sa * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
    const sp = Math.pow(mr(), 1.6), o1 = (mr() - .5) * (.08 + sp * .95), o2 = (mr() - .5) * (.08 + sp * .95), gl = Math.pow(mr(), 3.6);   // spread: shades of one hue → complementary → triadic; gloom: mostly bright, sometimes very dark
    const C = [hv(h, .6 + mr() * .4, .6 + mr() * .4), hv(h + o1, .5 + mr() * .5, .5 + mr() * .5), hv(h + o2, .25 + mr() * .6, .7 + mr() * .3)];
    s.moodB = 1.45 - gl * 1.0 + mr() * .15 + (hu < wl ? .4 : 0); s.moodS = 1.2 - gl * .6;
    const rb = Math.max(0, Math.min(1, mr() * 2.2 - 1.9)), ir = mr() < .12 ? .25 + mr() * .35 : 0;   // ~27% of systems carry some rainbow, ~19% some iridescence, in any amount and both at once
    s.moodFx = rb || ir ? 1 + Math.round(rb * 15) + Math.round(ir * 15) / 16 : 0;
    s.mood = `h${(h * 360) | 0} spread ${sp.toFixed(2)} gloom ${gl.toFixed(2)}${rb ? ' rainbow ' + rb.toFixed(2) : ''}${ir ? ' iridescent ' + ir.toFixed(2) : ''}`;
    s.warm = WRM && hu < wl ? 1 : 0; const km = s.warm ? .05 : .15;   // v2.15: a warm system keeps its own colours (the kind's cool palette used to grey and rose them)
    for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) s.pal[j * 3 + c] = Math.max(.01, C[j][c] * (1 - km) + s.pal[j * 3 + c] * km); }
  s.seed0 = [rnd() * 40, rnd() * 40, rnd() * 40]; s.seed = s.seed0.slice(); s.rot = [co, k, q]; s.th = th;
  fillWorld(s, id, rnd);
  // the places in it. The first is the system's signature; the rest are drawn from the other kinds.
  const kinds = [t]; while (kinds.length < 4 + (id >>> 27) % 3) { const k = rnd() * 8 | 0; if (!kinds.includes(k) && (k !== 3 || t === 3)) kinds.push(k); }
  const lr = nameRng(id, 0x504C4143), used = [], LN = (k) => {   // places: a river, a volcano, a port, a desert, a lost ship, a garden... and what it is now
    if (k === 1) return s.planets[2].type === 'none' ? 'The Outer Ice' : 'Ice Rings of ' + s.planets[2].name; if (k === 7) return s.planets[0].type === 'none' ? 'High Anchor' : 'Low Orbit, ' + s.planets[0].name;
    const [ws, ss] = NM.place[k]; let w; do { w = pickN(lr, ws); } while (used.includes(w) && used.length < ws.length); used.push(w);
    const sf = pickN(lr, ss); return k === 3 ? 'The ' + w + ' ' + sf : w + ' ' + sf; };
  kinds.forEach((k, i) => s.locs.push({ i, name: LN(k), t: k, kind: NAMES[k], body: k === 7 && t !== 3 ? 0 : k === 1 ? 2 : k === 2 ? 1 : -1, desc: ARC[k].tr }));
  for (let i = 0; i < s.planets.length; i++) { const p = s.planets[i]; if (!p || !p.air) continue; const look = p.kind === 0 || p.kind === 4 ? 7 : p.kind === 5 ? 1 : 0; s.locs.push({ i: s.locs.length, name: p.airName, t: look, kind: 'Atmosphere', body: -1, atm: i + 1, skin: p.kind, desc: p.airDesc }); }
  { const h = hs(id ^ 0x5A17) >>> 0, p = (h % 1000) / 1000, q = ((h >>> 10) % 1000) / 1000 * 6.283, y = ((h >>> 20) % 1000) / 1000 * 1.2 - .5, cc = Math.sqrt(Math.max(0, 1 - y * y));   // a rare sight in this system's sky, if any
    s.ph = p < .42 ? 0 : p < .56 ? 1 : p < .67 ? 2 : p < .75 ? 3 : p < .86 ? 4 : p < .95 ? 5 : 6; s.phs = ((h >>> 5) % 97) / 97; s.pq = [Math.cos(q) * cc, y, Math.sin(q) * cc]; }
  s.fac = (hs(id ^ 0xFAC7) >>> 0) % 4; s.danger = (hs(id ^ 0xD4) >>> 0) % 5; s.econ = ['extraction', 'refining', 'agriculture', 'salvage', 'research', 'trade hub'][(hs(id ^ 0xEC0) >>> 0) % 6];
  // a place is named for the colour of its sky
  for (const L of s.locs) { setLoc(s, L.i); const r = s.pal[0] * .45 + s.pal[3] * .4 + s.pal[6] * .15, g = s.pal[1] * .45 + s.pal[4] * .4 + s.pal[7] * .15, b = s.pal[2] * .45 + s.pal[5] * .4 + s.pal[8] * .15, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = d < 1e-4 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    const w = d < mx * .16 ? (mx < .25 ? 'Umbral' : 'Ashen') : h < 14 ? 'Crimson' : h < 38 ? 'Amber' : h < 64 ? 'Golden' : h < 150 ? 'Viridian' : h < 192 ? 'Teal' : h < 222 ? 'Azure' : h < 256 ? 'Cobalt' : h < 288 ? 'Violet' : h < 335 ? 'Rose' : 'Crimson';
    L.hue = w; }   // the sky's colour is kept for descriptions; names now come from Earth
  setLoc(s, 0);
  return s;
}
// stand in one of a system's places: it decides what is around you and which world looms in the sky
function setLoc(s, i) {
  const L = s.locs[s.loc = i % s.locs.length];
  s.t = L.t; s.a = L.atm ? Object.assign({}, ARC[L.t], { rock: 4, ti: 0, mega: 0, deb: 0, cry: 0, ten: 0, geo: 0, fog: .4, st: 0, fl: .12, fr: 0, dr: 0, life: [.7, 0, .4, .15, 0, 0] }) : (() => { const R = mulberry32(s.id ^ Math.imul(s.loc + 3, 0x9E3779B1)), B = ARC[L.t], o = Object.assign({}, B), X = ARC[R() * 8 | 0];
    for (const k of ['cry', 'ten', 'deb', 'geo', 'fl', 'fr', 'dr', 'st', 'ti']) { if (typeof B[k] !== 'number') continue; o[k] = B[k] * (.25 + R() * 1.5); if (R() < .28 && typeof X[k] === 'number') o[k] = Math.max(o[k], X[k] * (.5 + R())); }
    o.deb = 0; o.fog = B.fog * (.35 + R() * R() * 4); o.rock = B.rock + (R() - .25) * .09; o.life = B.life.map((v, i) => R() < .3 ? 0 : Math.max(v, R() < .2 ? X.life[i] : 0) * (.4 + R() * 1.3)); return o; })(); s.atm = L.atm || 0; s.mat = REGT[L.t]; s.salt = hs(s.id ^ 0x5bd1e995 ^ Math.imul(s.loc + 1, 0x9E3779B1)) | 0;
  s.sky[2] = SKYW[L.t][2]; s.sky[3] = SKYW[L.t][3];
  { // ---- this place's own genome: field structure, rock mix and size, nebula style, light ----
    const G = mulberry32(Math.imul((s.id ^ Math.imul(s.loc + 11, 0x2545F491)) >>> 0, 2654435761) >>> 0); G(); G();
    const W = [[3, 1, 3, 1], [1, 1, 5, 1], [3, 4, 1, 1], [1, 1, 1, 5], [4, 1, 1, 3], [2, 5, 1, 1], [3, 4, 1, 1], [3, 1, 4, 1]][L.t], tot = W.reduce((a, b) => a + b, 0);
    let pk = G() * tot, m = 0; while (pk > W[m]) { pk -= W[m]; m++; }
    const big = () => (G() - .5) * 2e5, tl = (G() - .5) * .9, az = G() * 6.283, n = [Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az)];
    s.fg = { o: [big(), big(), big()], oc: [big(), big(), big()], s: .55 + G() * 1.35, sy: .35 + G() * 1.4, m: L.atm ? 3 : m, n, th: 350 + G() * 900, rw: 140 + G() * 420, h0: (G() < .5 ? -1 : 1) * (500 + G() * 1600) };
    s.fz = { kb: .7 + G() * .5, kh: .7 + G() * .7 };                                                       // this place's rocks run small or large
    s.mat = REGT[L.t].slice(); for (let k = G() * 4 | 0; k > 0; k--) s.mat[G() * 8 | 0] = G() * 6 | 0;     // and their own mix of rock, iron, ice...
    if (G() < .15) { const f = G() * 6 | 0; s.mat = s.mat.map((v) => v === s.mat[0] ? f : v); }
    s.sty = [.6 + G() * 1.1, (G() - .45) * .3, G() * 1.6, G()];                                             // nebula: scale, coverage, filaments, dust
    s.bri = .7 + G() * .6; s.sat = 1.1 + G() * .8;                                                          // a dim place or a bright one, washed or vivid
    if (G() < .35) s.sky[2] = G() * 1.2; if (G() < .3) s.sky[3] = G() < .5 ? 0 : .3 + G() * .7;
  }
  // the place's own look: its kind's colours (turned by the system's hue) laid over the system's, and its own clouds.
  // The star keeps its colour. Places in one system are relatives, not twins.
  if (!s.pal0) s.pal0 = s.pal.slice();
  // every place turns the hue its own way, well beyond the system's, and is pushed away from grey: no two skies alike
  const th2 = (((hs(s.id ^ Math.imul(s.loc + 1, 7919)) >>> 0) % 1000) / 1000 - .5) * .55, co = Math.cos(th2), k = (1 - co) / 3, q = Math.sin(th2) * .57735, P = PAL[L.t];
  for (let i = 0; i < 9; i += 3) { const r = P[i], g = P[i + 1], b = P[i + 2];
    const R0 = s.pal0[i], G0 = s.pal0[i + 1], B0 = s.pal0[i + 2];   // v1.47: a place is the system's mood, turned a little its own way, with a touch of its kind
    const kp = s.warm ? .06 : .18, kq = 1 - kp;   // v2.15: warm systems take a little of the place's kind, not 18%
    s.pal[i] = Math.max(.01, kq * (co * R0 + k * (R0 + G0 + B0) + q * (B0 - G0)) + kp * r); s.pal[i + 1] = Math.max(.01, kq * (co * G0 + k * (R0 + G0 + B0) + q * (R0 - B0)) + kp * g); s.pal[i + 2] = Math.max(.01, kq * (co * B0 + k * (R0 + G0 + B0) + q * (G0 - R0)) + kp * b); }
  for (let i = 0; i < 9; i += 3) { const m = (s.pal[i] + s.pal[i + 1] + s.pal[i + 2]) / 3; for (let j = 0; j < 3; j++) s.pal[i + j] = Math.max(.01, (m + (s.pal[i + j] - m) * (s.sat || 1.45) * (s.moodS || 1)) * (s.bri || 1) * (s.moodB || 1)); }
  s.seed = [s.seed0[0] + s.loc * 7.3, s.seed0[1] + s.loc * 3.1, s.seed0[2] - s.loc * 5.7];
  for (let k = 0; k < NPL; k++) { const pd = s.pd && s.pd[k]; if (pd) s.pl.set(pd, k * 4); s.pl[k * 4 + 3] = L.body === k ? (k ? .3 : .6) : s.pr[k] || 0; }
  if (L.atm && s.pg && s.pg[L.atm - 1]) { const o = s.pg[L.atm - 1];   // v1.70: from inside a world's sky, the others are where they really are from that world (a moon's giant looms)
    for (let k = 0; k < NPL; k++) { const g = s.pg[k]; if (k === L.atm - 1 || !g || !(s.pr[k] > 0)) continue; const v = [g[0] - o[0], g[1] - o[1], g[2] - o[2]], dd = Math.hypot(...v) || 1; s.pl.set([v[0] / dd, v[1] / dd, v[2] / dd, Math.max(.004, Math.min(.3, gRg(s.prad[k], s.pk[k], s.planets[k] && s.planets[k].moonOf != null) / dd))], k * 4); } }
  // one headline per sky: a black hole, a ringworld, or a rare phenomenon. Close stars and showpiece suns yield when one is already up.
  if (s.atm) { s.sky[0] = 0; s.sky[1] = 0; s.ph = 0; s.headline = 0; }
  else if (s.sky[0] > .35) { s.sky[1] = 0; s.sky[2] *= .15; s.sky[3] *= .2; s.ph = 0; s.headline = 1; }
  else if (s.sky[1] > .35) { s.sky[0] = 0; s.sky[3] *= .25; s.ph = 0; s.headline = 2; }
  else if (s.ph) { s.sky[0] = 0; s.sky[1] = 0; s.sky[3] *= .35; s.headline = 3; }
  else s.headline = 0;
  if (s.neb) { const ks = s.warm ? .05 : .15; for (let i = 0; i < 3; i++) s.pal[3 + i] = Math.max(.01, s.pal[3 + i] * (1 - ks) + s.neb[3 + i] * ks); }   // v1.47: the star's emission only tints (was a 50-60% override)
  if (s.dead && s.a) s.a.deb = Math.max(s.a.deb || 0, .9);
  if (s.sty && s.age != null) { s.sty[0] = Math.min(2.2, s.sty[0] * (.75 + s.age * .7)); s.sty[2] = Math.min(1.8, s.sty[2] * (.65 + (s.Z || .4) + (s.dead ? .4 : 0))); }
  return s;
}

// the system's music: root note (MIDI), scale, tempo. Every kind sits inside C minor at 62.5 beats a minute, the key and
// pulse of the recorded score (fretboard.m4a), so its passages can drift in over any system and stay in tune.
const MUS = [[39, [0, 2, 4, 7, 9], 62.5], [44, [0, 2, 4, 7, 9], 62.5], [36, [0, 3, 5, 7, 10], 62.5], [43, [0, 1, 5, 7, 8], 62.5], [46, [0, 2, 5, 7, 9], 62.5], [41, [0, 3, 5, 7, 10], 62.5], [51, [0, 4, 7, 11, 14], 62.5], [36, [0, 3, 7, 10, 14], 62.5]];
// minerals, by rarity
const TIERS = ['', 'Ferrite', 'Pyrite', 'Cinnabar', 'Void Opal', 'Star Heart'], TVAL = [0, 1, 5, 25, 150, 1000];
const TCOL = new Float32Array([0, 0, 0, .75, .8, .9, 1, .82, .25, 1, .32, .14, .8, .35, 1, .7, .95, 1]);   // ferrite grey (hull), pyrite yellow (fuel), cinnabar red (weapons), void opal violet, star heart pearl
const TCSS = ['', '#c3ccdc', '#ffd84a', '#ff6a3d', '#cf6bff', '#bff4ff'];

// ============================================================================
// WebGL helpers
// ============================================================================
const PSC = gl.getExtension('KHR_parallel_shader_compile');   // lets the driver compile in the background while the loader keeps moving
function progStart(vs, fs) {
  const p = gl.createProgram(), sh = [];
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); sh.push([h, s]); }
  gl.linkProgram(p); return { p, sh };
}
async function progA(vs, fs) {                                  // the same program, but the page stays alive while the GPU works on it
  const st = progStart(vs, fs);
  // v1.81: keep waiting however long the driver takes. Asking for the result before it is ready blocks the browser's shared
  // graphics process until the compile finishes: that, after the old 15 s limit ran out, was the whole-browser freeze on Windows.
  if (PSC) { const t0 = performance.now(); while (!gl.isContextLost() && !gl.getProgramParameter(st.p, PSC.COMPLETION_STATUS_KHR) && performance.now() - t0 < 600000) await new Promise((r) => setTimeout(r, performance.now() - t0 < 2000 ? 16 : 100)); }
  return progEnd(st);
}
function prog(vs, fs) { return progEnd(progStart(vs, fs)); }
function progEnd(st) {
  const p = st.p;
  if (gl.isContextLost()) throw Error('graphics context lost');
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    for (const [h, s] of st.sh) if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h) + '\n' + s.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n').slice(0, 6000));
    throw Error(gl.getProgramInfoLog(p));
  }
  gl.useProgram(p);
  const bi = gl.getUniformBlockIndex(p, 'G'); if (bi !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, bi, 0);
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  const ty = {}; for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i), nm = inf.name; u[nm] = gl.getUniformLocation(p, nm); ty[nm] = inf.type; }
  const unit = { uNeb: 0, uNz: 1, uH: 2, uB: 3, uR: 4, uDp: 5, uAO: 6, uGr: 10 }, smp = [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE];
  for (const k in unit) if (u[k] && smp.includes(ty[k])) gl.uniform1i(u[k], unit[k]);   // texture slots only: the HUD has a vector with the same name
  return { p, u };
}
function tex2(w, h, lin) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, HDRI, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, lin ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}

// ============================================================================
// Shaders (GLSL ES 3.0)
// ============================================================================
// shared by every scene shader: per-frame globals, the nebula, the fog that melts things into it
const HD = `#version 300 es
precision highp float;precision highp int;precision highp sampler3D;
layout(std140)uniform G{mat4 uVP;vec4 uSun,uSunC,uCA,uCB,uCE,uVel,uRt,uUp,uFw;};
uniform samplerCube uNeb;uniform sampler3D uNz;
#define TIME uSun.w
#define FOGD uSunC.w
float gNF=0.;
vec3 neb(vec3 d,float l){vec4 t=textureLod(uNeb,d,l);
 vec3 c=uCA.rgb*t.r*t.r*t.r*.13+uCB.rgb*t.g*t.g*t.g*.13+mix(uCB.rgb,uCE.rgb,.6)*t.a*.022;
 c=c*(1.-.6*t.b)+(uCA.rgb+uCB.rgb)*.002;
 if(uCE.w>.5&&gNF<.5){vec3 hb=vec3(0.,2.094,4.189);float lu=dot(c,vec3(.3,.5,.2)),W=uCE.w-1.,ra=floor(W)/15.,ia=fract(W)*16./15.;   // v1.48: rainbow and iridescence as amounts, together or apart
  if(ra>0.)c=mix(c,(.5+.5*cos(6.2832*(d.x*.33+d.y*.5+d.z*.21+t.r*.5)+hb))*lu*3.2,ra);
  if(ia>0.){vec3 ph=uCA.rgb*2.7+uCB.rgb*1.3;float fq=1.6+uCB.g*3.+uCA.b*2.;c=mix(c,(.5+.5*cos(6.2832*(fq*(t.g*1.4+t.r*.9+t.a*.6)+d.y*.4)+ph+hb*(.6+uCE.r*.5)))*lu*2.6,ia);}}   // holographic bands: spacing and colour phase from the system's own palette
 return c;}
vec3 glow(vec3 d){float s=max(dot(d,uSun.xyz),0.);return uSunC.rgb*(pow(s,8.)*.035+pow(s,90.)*.22);}
vec3 fog(vec3 c,vec3 p,float R){float d=length(p);vec3 v=p/d;float f=1.-exp(-d*FOGD);
 f=mix(min(f,R>2e4?.8:1.),1.,smoothstep(.5*R,.92*R,d));return mix(c,neb(v,4.5)+glow(v),f);}
vec4 quat(vec3 ax,float a){return vec4(ax*sin(a*.5),cos(a*.5));}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float h1(float n){return fract(sin(n*127.1+.7)*43758.5453);}
vec3 h3(float n){return fract(sin(vec3(n*127.1,n*269.5+1.3,n*419.2+2.7))*43758.5453);}
`;
// instancing: every object lives in a lattice cell; the lattice wraps around the camera, so the field never ends.
// iA = cell slot xyz + size, iB = position inside the cell xyz + seed, iC = per-kind extras
const VI = HD + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;
layout(location=3)in vec4 iA;layout(location=4)in vec4 iB;layout(location=5)in vec4 iC;
uniform vec3 uCell,uCam,uCN;uniform float uVd;
vec3 ctr(){if(uCN.y<.5)return iA.xyz-uCam;vec3 r=mod(iA.xyz-uCell+uCN.y*.5,uCN.y)-uCN.y*.5;return(r+iB.xyz)*uCN.x-uCam;}
vec4 rockQ(float s,float sp){return quat(normalize(h3(s*91.7)-.5+1e-3),s*40.+TIME*sp*(h1(s*3.)-.5)*2.);}
vec3 rockS(float s){return .6+.4*h3(s*33.3+5.);}
`;

const ROCK_V = VI + `
uniform float uSpin;uniform int uKind;
out vec3 vP,vN,vO;flat out vec4 vQ,vI,vJ;
void main(){
 vec3 c=ctr();float sz=iA.w,sd=iB.w;if(uCN.y>.5)sz*=smoothstep(uCN.x*uCN.y*.5,uCN.x*uCN.y*.28,length(c));
 vec4 q=rockQ(sd,uSpin);
 vec3 s=uKind==0?rockS(sd):uKind==2?.05+.95*pow(h3(sd*7.7),vec3(2.2)):vec3(1);
 vec3 o=aP*s*sz;
 float k=(1.-smoothstep(.9*uCN.z,uCN.z,length(c)))*clamp(1.-uVd,0.,1.);
 vec3 p=c+qr(q,o)*k;
 vP=p;vN=qr(q,aN/s);vO=o/sz;vQ=q;vI=vec4(sd,iC.x,iC.y,sz);vJ=vec4(iC.z,iC.w,0,0);
 gl_Position=uVP*vec4(p,1);}`;
const ROCK_F = HD + `
in vec3 vP,vN,vO;flat in vec4 vQ,vI,vJ;uniform int uKind;uniform vec3 uCN;uniform vec3 uTier[6];uniform float uFlat;out vec4 o;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
 vec3 V=normalize(-vP),N=normalize(vN),L=uSun.xyz,alb,em=vec3(0);float sp=.18,gs=20.,rim=1.,iri=0.;
 if(uFlat>.5||uKind==3)N=normalize(cross(dFdx(vP),dFdy(vP)));
 if(uKind==0){
  vec3 t=vO*.5+vI.x*13.;float sz=vI.w;int ty=int(vJ.x+.5),tr=int(vI.z+.5);
  vec4 a=texture(uNz,t),b=texture(uNz,t*4.7+.31),c=texture(uNz,vO*max(19.,sz*.02)+.7),e=texture(uNz,vO*max(60.,sz*.25)+.2);
  float bg=1.,dq=length(vP)/sz,wc=1.-smoothstep(120.,350.,dq*max(19.,sz*.02)),we=1.-smoothstep(120.,350.,dq*max(60.,sz*.25));   // fine relief fades out before it can shimmer                    // on the giants the broadest relief is too stretched to light cleanly
  N=normalize(N-qr(vQ,(a.gba-.5)*1.5*bg+(b.gba-.5)*1.2*bg+(c.gba-.5)*.8*wc+(e.gba-.5)*.6*we)*(uFlat>.5?.6:1.15));
  float m=mix(.5,a.r*.55+b.r*.45,bg),vn=(1.-smoothstep(0.,.03,abs(a.r-.5)))*smoothstep(.42,.6,b.r)*bg;
  alb=mix(vec3(.07,.065,.065),vec3(.33,.28,.24),smoothstep(.3,.72,m*.8+mix(.5,c.r,wc)*.2));
  alb=mix(alb,alb*(uCA.rgb+uCB.rgb+.25)*1.3,.4*vI.y);
  if(ty==1){alb=mix(vec3(.1,.095,.1),vec3(.32,.2,.12),smoothstep(.45,.7,b.r));sp=.9;gs=36.;}
  else if(ty==2){alb=mix(vec3(.28,.4,.55),vec3(.75,.86,.95),smoothstep(.3,.7,m));sp=1.1;gs=90.;rim=1.8;}
  else if(ty==3){alb*=.35;float lv=smoothstep(.09,0.,abs(a.r-.5)-.03*b.r)*smoothstep(.3,.6,b.r+.2);
   em=mix(vec3(1.,.2,.02),vec3(1.,.75,.3),lv*lv)*lv*(3.5+1.5*sin(TIME*.8+vI.x*30.));}
  else if(ty==4){alb=mix(alb,vec3(.04,.15,.09),.6);em=uCE.rgb*smoothstep(.68,.76,c.r)*smoothstep(.45,.6,a.r)*2.6*(.6+.4*sin(TIME*1.5+c.g*40.));}
  else if(ty==5){alb=vec3(.02,.02,.03);sp=2.;gs=140.;iri=1.;}
  else if(ty==6){alb=vec3(.03);em=uTier[tr]*(.3+3.5*smoothstep(.12,0.,abs(b.r-.5)))*(.7+.3*sin(TIME*2.+vI.x*20.));sp=1.5;gs=100.;}
  alb*=.5+.5*mix(.5,c.r,wc)+.5*mix(.5,e.r,we);
  if(ty!=6&&tr>0)em+=uTier[tr]*vn*3.;
 }else if(uKind==1){
  float an=atan(vO.z,vO.x),rr=length(vO.xz),fs=vI.w>2000.?6.:1.;
  vec2 g=vec2(an*28.65+rr*3.,vO.y*26.+rr*18.)*fs,id=floor(g),f=fract(g);
  float ln=step(.05,f.x)*step(.08,f.y)*step(f.x,.97);
  alb=vec3(.13,.14,.17)*(.4+.8*hh(id))*mix(.25,1.,ln)*(.6+.4*hh(floor(g/fs)));
  {vec3 wp=vO*vI.w;float rs=texture(uNz,wp*.0035).r,st=texture(uNz,vec3(wp.x*.02,wp.y*.0025,wp.z*.02)).g,gr=texture(uNz,wp*.03).b;
   alb=mix(alb,vec3(.3,.13,.05)*(.5+.8*gr),smoothstep(.56,.78,rs+.25*hh(floor(g/fs/4.)))*.75);   // rust blooming from the seams
   alb*=mix(1.,.45,smoothstep(.55,.8,st))*(.75+.5*gr);}                                          // soot streaks and scuffing
  float w=step(.7,hh(id+3.7))*step(.25,f.x)*step(f.x,.75)*step(.3,f.y)*step(f.y,.7)*step(.66,hh(vec2(floor(g.y/fs/3.),7.)))*step(.45,hh(floor(g/fs/vec2(7.,3.))+1.3))*(.25+.75*step(.3,fract(TIME*.013*(.4+hh(id+5.1))+hh(id+2.2))));   // rooms go dark and light again as people come and go
  em=mix(uCE.rgb,vec3(1.,.68,.3),step(.5,hh(id+9.1)))*w*6.;sp=.7;gs=70.;
 }else if(uKind==4){                                          // ship hulls: plating, paint, engines, canopy glass, lit windows
  vec3 ln=vQ.xyz,ap=abs(ln),q3=vO*vI.w;float mid=vQ.w,big=step(100.,vI.w),ps=mix(vI.w*.11,max(vI.w*.012,6.),big);
  vec2 q=ap.y>.6?q3.xz:ap.x>.6?q3.zy:q3.xy,g=q/ps,id=floor(g),f=fract(g);
  float pl=step(.04,f.x)*step(.04,f.y),r=hh(id+vI.x*7.),wr=texture(uNz,q3/ps*.07).r;
  alb=vec3(.13,.14,.16)*(.55+.5*r)*mix(.4,1.,pl)*(.55+.8*wr);sp=.8;gs=50.;
  vec3 hue=.5+.5*cos(6.283*(vI.y+vec3(0,.33,.67)));
  if(mid>13.5){float vein=pow(abs(sin(q3.x*.012+q3.z*.004)),20.)+pow(abs(sin(q3.z*.009-q3.x*.003)),26.)*.7;   // v1.58: fin membrane, translucent with glowing veins
   alb=mix(vec3(.04,.05,.06),hue*.22,.45);em=mix(hue,vec3(.3,.9,.85),.4)*(.05+.55*vein)*(.75+.25*sin(TIME*.8+q3.z*.004));sp=.9;gs=40.;}
  else if(mid>12.5){float up=ln.y*.5+.5,mot=texture(uNz,q3*.0035).r*.6+texture(uNz,q3*.016).g*.4;   // hide: dark back, pale belly, mottled, rows of soft photophores along the flank
   alb=mix(vec3(.2,.21,.2),vec3(.028,.032,.042),smoothstep(.35,.7,up))*(.55+.85*mot);alb=mix(alb,alb*hue*1.7,.3);
   vec2 sp2=vec2(q3.z*.03,ln.y*5.5);float dt2=smoothstep(.2,.02,length(fract(sp2)-.5))*step(abs(ln.y),.45);
   em=mix(vec3(.25,.95,.85),hue,.45)*dt2*(.55+.45*sin(TIME*1.2+q3.z*.02))*1.4;sp=.7;gs=26.;}
  else if(mid>11.5){alb=vec3(.035,.04,.045);em=vec3(.35,.1,.04)*(.25+.12*sin(TIME*.35+vI.x));sp=.25;gs=12.;}
  else if(mid>10.5){alb=vec3(.012,.014,.02);em=vec3(1.,.74,.42)*(.55+.28*sin(TIME*.9+vI.x*7.))*2.1;sp=.2;gs=10.;}
  else if(mid>9.5){alb=vec3(.015,.03,.06);em=vec3(.08,.22,.45)*.35;sp=1.15;gs=64.;}
  else if(mid>8.5){alb=vec3(.55,.36,.12)*(.82+.28*wr);sp=1.45;gs=96.;}
  else if(mid>7.5){alb=vec3(.8,.82,.84)*(.92+.08*wr);sp=.55;gs=34.;}
  else if(mid>6.5){float pulse=.62+.38*sin(TIME*1.15+vI.x*9.+q3.y*2.4);alb=mix(vec3(.025,.02,.022),vec3(.11,.045,.05),wr)*pulse;em=mix(vec3(.2,.85,.55),.5+.5*cos(6.283*(vI.y+vec3(0,.33,.67))),.4)*pow(abs(sin(q3.x*6.+q3.z*4.+TIME*.7)),6.)*1.8*pulse;sp=1.35;gs=28.;}
  else if(mid>5.5){alb=vec3(.02,.014,.012)*(.45+.9*wr);em=vec3(.7,.16,.03)*smoothstep(.5,.88,wr)*.4;sp=.15;gs=8.;}
  else if(mid>4.5){alb=vec3(.01);em=(abs(vI.y-.67)<.06?vec3(.8,.86,1.):.5+.5*cos(6.283*(vI.y+vec3(0,.33,.67))))*5.*(.75+.25*sin(TIME*3.+vI.x*20.));}
  else if(mid>3.5){alb=vec3(.01);em=vec3(1.,.15,.1)*3.*step(.5,fract(TIME*.8+vI.x*5.));}
  else if(mid>2.5){alb=vec3(.008,.01,.016);sp=2.5;gs=140.;}
  else if(mid>1.5){alb=vec3(.01);em=mix(vec3(.3,.6,1.),vec3(1.,.55,.25),step(.5,h1(vI.x*3.)))*7.*(.8+.2*sin(TIME*23.+vI.x*9.));}
  else if(mid>.5)alb=mix(alb,(.5+.5*cos(6.283*(vI.y+vec3(0,.33,.67))))*.3,.8);
  else if(big>.5&&ap.y<.6){vec2 wg=q/(ps*.22),wi=floor(wg),wf=fract(wg);
   em=mix(vec3(1.,.8,.5),vec3(.6,.8,1.),step(.6,hh(wi+3.)))*step(.88,hh(wi*vec2(1.,.37)))*step(.45,hh(vec2(wi.y,7.)))*step(.25,wf.x)*step(wf.x,.75)*step(.3,wf.y)*step(wf.y,.7)*2.2;}
  if(big>.5&&mid<12.5){
   float dq=length(vP),det=1.-smoothstep(900.,4200.,dq);
   vec3 wp=q3;
   float nA=texture(uNz,wp*.0045).r,nB=texture(uNz,wp*.02).g;
   vec3 cell=abs(fract(wp*vec3(.035,.028,.02))-.5);
   float seam=smoothstep(.42,.49,max(cell.x,max(cell.y,cell.z)));
   float fine=smoothstep(.455,.49,max(abs(fract(wp.x*.11)-.5),abs(fract(wp.z*.09)-.5)));
   alb=mix(alb,alb*vec3(.7,.62,.55),smoothstep(.6,.9,nA)*.3);
   alb=mix(alb,vec3(.02,.022,.028),seam*(.45+.35*det));
   alb*=mix(1.,.62,fine*det);
   vec2 wg=vec2((ap.x>ap.z?wp.z:wp.x)*.22,wp.y*.16),wi=floor(wg),wf=fract(wg);   // v1.33: windows in neat rows, lit in runs, not noise blobs
   float win=step(.5,hh(vec2(wi.y,floor(wi.x/9.))+vI.x))*step(.25,hh(wi+vI.x*3.))*step(.3,wf.x)*step(wf.x,.7)*step(.38,wf.y)*step(wf.y,.62)*(1.-smoothstep(.25,.55,length(fwidth(wg))));
   em+=mix(vec3(1.,.8,.52),vec3(.6,.78,1.),step(.82,hh(wi*.37+2.)))*win*1.1;
   vec3 tn=normalize(cross(N,vec3(.21,1.,.07)));
   N=normalize(N+tn*(nA-.5)*det*.55+cross(N,tn)*(nB-.5)*det*.35);
   sp=mix(sp,.22+.85*nB,.5);gs=mix(gs,16.+80.*nB,.45);
   float stripe=step(.92,fract(wp.y*.008+wp.x*.001));
   alb=mix(alb,vec3(.55,.32,.05),stripe*.35);em+=vec3(1.,.45,.05)*stripe*.15;
  }
 }else if(uKind==2){
  alb=vec3(.24,.25,.3)*(.4+.9*h1(vI.x*5.));sp=1.;gs=50.;
  em=step(.9,h1(vI.x*9.))*vec3(1.,.42,.12)*3.*(.5+.5*sin(TIME*3.+vI.x*90.));
 }else{
  alb=vec3(.02);sp=2.;gs=60.;
  em=uTier[int(vI.z+.5)]*(1.1+1.6*pow(1.-abs(dot(N,V)),2.))*(.8+.2*sin(TIME*5.+vI.x*30.));
 }
 float nl=dot(N,L),df=clamp(nl*1.15+.06,0.,1.),fr=1.-max(dot(N,V),0.);
 gNF=1.;vec3 amb=neb(N,6.)*1.6+.004,H=normalize(L+V);
 vec3 col=alb*(uSunC.rgb*df*3.2+amb)+uSunC.rgb*pow(max(dot(N,H),0.),gs)*sp*df;
 col+=fr*fr*fr*neb(N,6.)*.85*rim+uSunC.rgb*pow(fr,2.2)*.22*rim+em+iri*(.5+.5*cos(6.283*(fr*1.6+vI.x+vec3(0,.33,.67))))*fr*fr*.15;
 gNF=0.;o=vec4(fog(col,vP,uCN.z),0);}`;

// ships fly: uShip 0 = fighter wings holding formation round a patrol loop, 1 = frigates on a slow orbit,
// 2 = drone swarms hanging in a turning lattice. iC = a, b, hue, index. Shaded by ROCK_F as hull (uKind 4).
const SHIP_V = VI + `
uniform int uShip;
out vec3 vP,vN,vO;flat out vec4 vQ,vI,vJ;
vec3 loop(vec3 c,vec3 u,vec3 w,vec3 n,float sd,float t){float A=uCN.x*.33,g=sd*6.283+t*105./A;
 return c+(u*cos(g)+w*sin(g))*A*(1.+.3*sin(2.*g+sd*9.))+n*sin(3.*g+sd*5.)*A*.16;}
void main(){
 vec3 c=ctr(),lp=aP,P0,X,Y,Z,nrm=aN;float sd=iB.w,a=iC.x,b=iC.y,k=iC.w,sz=iA.w;
 float part=aU.y;
 if(part>5.5&&part<6.5){lp.y+=sin(TIME*(2.4+fract(part)*3.)+sd*5.)*.22*lp.z;}
 else if(part>4.5&&part<5.5){float w=sin(TIME*1.25+lp.z*4.5+sd);lp.x*=1.+.05*w;lp.y*=1.+.035*w;}
 else if(part>3.5&&part<4.5){lp.y+=sin(TIME*.55+abs(lp.x)*2.2)*.02*abs(lp.x);}
 else if(part>6.5&&part<7.5){float w=TIME*.42+sd*3.;lp.x+=sin(w-lp.z*3.)*.075*smoothstep(-.9,1.1,lp.z)+sin(w*.5)*.015;}   // v1.58: a leviathan's body sways as it swims, most at the tail
 else if(part>2.5&&part<3.5){float ang=TIME*.62+fract(part)*6.283+sd*2.;float cs=cos(ang),sn=sin(ang),rad=.48;vec3 side=vec3(-sn,0.,cs);lp=vec3(cs*rad,.1+lp.y,sn*rad)+side*lp.x*.9+vec3(cs,0.,sn)*lp.z*.35;nrm=vec3(cs*nrm.x-sn*nrm.z,nrm.y,sn*nrm.x+cs*nrm.z);}
 else if(part>1.5&&part<2.5){float id=floor(fract(part)*6.);float base=id*1.047,yaw=sin(TIME*.42+id+sd)* .55;float cs=cos(base+yaw),sn=sin(base+yaw),rad=.2;lp=vec3(cs*rad,.08+lp.y,sn*rad)+vec3(-sn,0.,cs)*lp.x+vec3(cs,0.,sn)*lp.z;nrm=vec3(cs*nrm.z-sn*nrm.x,nrm.y,sn*nrm.z+cs*nrm.x);}
 else if(part>0.5&&part<1.5){float ang=TIME*.16+sd*.4;float cs=cos(ang),sn=sin(ang),x=lp.x,y=lp.y;lp.x=cs*x-sn*y;lp.y=sn*x+cs*y;float nx=nrm.x,ny=nrm.y;nrm.x=cs*nx-sn*ny;nrm.y=sn*nx+cs*ny;}
 vec3 n=normalize(h3(sd*3.3)-.5+vec3(0,1.4,0)),u=normalize(cross(n,vec3(1,0,.2))),w=cross(n,u);
 if(uShip==0){
  vec3 p0=loop(c,u,w,n,sd,TIME),p1=loop(c,u,w,n,sd,TIME+.25),p2=loop(c,u,w,n,sd,TIME+.5),F=normalize(p1-p0);
  Y=normalize(n+normalize(p2-2.*p1+p0+n*1e-4)*.9);X=normalize(cross(Y,-F));Y=cross(-F,X);Z=-F;   // banked into the turn
  float kk=mod(k,4.),fl=floor(k/4.),row=ceil(kk*.5),sd2=mod(kk,2.)<.5?-1.:1.,s=sz*2.6;
  P0=p0+X*(sd2*row*s+(fl-1.)*s*5.)-F*(row*s*.9+abs(fl-1.)*s*4.)+Y*(sin(TIME*.7+k*2.)*.25+(fl-1.)*1.5)*sz;
 }else if(uShip==1){
  float ro=uCN.x*(.2+.1*a),g=sd*6.283+k*2.6+TIME*16./ro;
  P0=c+(u*cos(g)+w*sin(g))*ro+n*(b-.5)*uCN.x*.14;Z=u*sin(g)-w*cos(g);Y=n;X=cross(Y,Z);
  lp.xy*=.85+.4*b;
 }else if(uShip==4){P0=c;Z=-normalize(iB.xyz);Y=normalize(iC.xyz);X=normalize(cross(Y,Z));Y=cross(Z,X);
 }else if(uShip==3){P0=c;X=vec3(.8,0,.6);Y=vec3(0,1,0);Z=vec3(-.6,0,.8);
 }else if(uShip==5||uShip==6||uShip==7){P0=c;float g=TIME*(uShip==7?.012:.02)+sd*(uShip==5?2.:5.);float cs=cos(g),sn=sin(g);
  X=vec3(cs,0,sn);Y=vec3(0,1,0);Z=vec3(-sn,0,cs);
  if(uShip==7)P0.y+=sin(TIME*.15+sd*4.)*uCN.x*.01;
 }else if(uShip==8){float beh=k;vec3 nn=normalize(h3(sd*4.4)-.5+vec3(0,1.05,0)),uu=normalize(cross(nn,vec3(.21,1.,.04))),ww=cross(nn,uu);
  float ro=uCN.x*(beh>2.5?.1:.2+.1*a),spd=beh<.5?26.:beh<1.5?34.:beh<2.5?12.:7.;
  float an=sd*6.283+b*2.4+TIME*spd/max(ro,1.);
  P0=c+(uu*cos(an)+ww*sin(an))*ro+nn*(b-.5)*uCN.x*.1;
  float cam=length(P0);
  if(beh>.5&&beh<1.5)P0+=normalize(P0+1e-3)*smoothstep(1100.,90.,cam)*sz*6.;
  else if(beh>1.5&&beh<2.5)P0=mix(P0,vec3(0.),smoothstep(2200.,280.,cam)*.5);
  Z=uu*sin(an)-ww*cos(an);Y=nn;X=cross(Y,Z);lp.y+=sin(TIME*(1.5+a*1.6)-lp.z*4.2)*.1*(.25+abs(lp.z));lp.x+=cos(TIME*1.05+lp.z*3.)*.05;
 }else{
  vec3 cc=c+vec3(sin(TIME*.02+sd*9.),sin(TIME*.017+sd*5.),cos(TIME*.019+sd*7.))*uCN.x*.25;
  vec3 ax=normalize(h3(sd*7.+k*1.37)-.5+vec3(.01)),o1=normalize(cross(ax,vec3(.3,1.,.2))),o2=cross(ax,o1);
  float rr=sz*(5.+26.*fract(k*.618+sd))*(1.+.35*sin(TIME*.11+sd*20.)),t=TIME*(.18+.5*fract(k*.37+sd*3.))*(mod(k,2.)<1.?1.:-1.)+k*2.4;
  P0=cc+(o1*cos(t)+o2*sin(t))*rr*(1.+.3*sin(t*1.7+k))+ax*sin(t*.6+k)*sz*5.;
  Z=-normalize(-o1*sin(t)+o2*cos(t)+ax*.2*cos(t*.6+k));X=normalize(cross(ax,Z));Y=cross(Z,X);
 }
 float d=length(P0),fd=(1.-smoothstep(.85*uCN.z,uCN.z,d))*clamp(1.-uVd,0.,1.);
 if(uShip==8&&sz>180.)fd*=smoothstep(sz*.28,sz*1.15,d);
 vec3 p=P0+(X*lp.x+Y*lp.y+Z*lp.z)*sz*fd;
 vP=p;vN=X*nrm.x+Y*nrm.y+Z*nrm.z;vO=lp;vQ=vec4(nrm,aU.x);vI=vec4(sd+k*.13,uShip==4?k:iC.z,0,sz);vJ=vec4(0);
 gl_Position=uVP*vec4(p,1);}`;

// glowing crystals rooted in the big asteroids: iC.xyz = the root on the unit rock, iC.w = hue
const CRY_V = VI + `
uniform float uSpin;
out vec3 vP,vN;out vec2 vU;flat out vec4 vI;
void main(){
 vec3 c=ctr();float sz=iA.w,sd=iB.w;if(uCN.y>.5)sz*=smoothstep(uCN.x*uCN.y*.5,uCN.x*uCN.y*.28,length(c));
 vec4 q=rockQ(sd,uSpin);vec3 s=rockS(sd);
 vec3 up=normalize(iC.xyz/s),t=normalize(cross(up,vec3(.31,.9,.23))),b=cross(up,t);
 float cs=sz*(.16+.3*iC.w);
 vec3 o=iC.xyz*s*sz-up*cs*.12+(t*aP.x+up*aP.y+b*aP.z)*cs;
 float k=1.-smoothstep(.9*uCN.z,uCN.z,length(c));
 vec3 p=c+qr(q,o)*k;
 vP=p;vN=qr(q,t*aN.x+up*aN.y+b*aN.z);vU=aU;vI=vec4(sd,iC.w,0,0);
 gl_Position=uVP*vec4(p,1);}`;
const CRY_F = HD + `
in vec3 vP,vN;in vec2 vU;flat in vec4 vI;uniform vec3 uCN;out vec4 o;
void main(){
 vec3 N=normalize(vN),V=normalize(-vP);
 vec3 cc=mix(uCE.rgb,.5+.5*cos(6.283*(vI.y+h1(vI.x)+vec3(0,.33,.67))),.4);
 float fr=pow(1.-abs(dot(N,V)),2.),pl=.75+.25*sin(TIME*1.3+vI.x*50.);
 vec3 col=cc*cc*(.12+1.9*vU.x*vU.x+fr*.8)*pl+cc*max(dot(N,uSun.xyz),0.)*.35;
 o=vec4(fog(col,vP,uCN.z),0);}`;

// luminous life, drawn additively. uKind 0 jellyfish swarms, 1 void rays, 2 star minnows. iC = a, b, hue, index
const LIFE_V = VI + `
uniform int uKind;uniform float uSpin;
out vec3 vP,vN;out vec2 vU;flat out vec4 vI;
void main(){
 vec3 c=ctr(),lp=aP,P0,X,Y,Z,p;float sd=iB.w,a=iC.x,b=iC.y,sz,gl2=1.,hue=iC.z;bool direct=false;
 if(uKind==0){
  vec3 H=normalize(h3(sd*5.1)-.5+vec3(0,.001,0)),Ux=normalize(cross(H,vec3(.13,1,.07))),Wz=cross(H,Ux);
  float Ls=uCN.x*.45,Rs=uCN.x*.085,s=fract(a*7.3+b*3.1+TIME*(5.+4.*a)/Ls),an=a*18.85,rd=sqrt(b)*Rs;
  P0=c+(Ux*cos(an)+Wz*sin(an))*rd+H*(s-.5)*Ls;
  sz=iA.w*(.5+1.2*h1(a*91.+b))*smoothstep(0.,.1,s)*smoothstep(1.,.9,s);
  float ph=TIME*(1.1+a)+a*40.;
  if(iC.w<.5){sz=iA.w*7.;P0=c;ph=TIME*.5+sd*9.;gl2=-1.;}
  Y=normalize(H+.3*(h3(a*17.)-.5));X=normalize(cross(Y,Wz));Z=cross(X,Y);
  float cn=sin(ph);P0+=Y*sz*.35*sin(ph-1.2);gl2=gl2<0.?-2.:cn;
  if(aU.x<1.){lp.xz*=1.-.2*cn*aU.x;lp.y*=1.+.1*cn;}
  else{float t=aU.x-1.;lp.x+=sin(ph-t*5.+aU.y*6.28)*.25*t;lp.z+=cos(ph*.8-t*4.+aU.y*9.)*.25*t;lp.xz*=1.-.15*cn*(1.-t);}
 }else if(uKind==1||uKind==3){
  bool wh=uKind==3;
  vec3 n=normalize(h3(sd*3.3)-.5+vec3(0,wh?1.8:1.2,0)),u=normalize(cross(n,vec3(1,0,.2))),w=cross(n,u);
  float ro=uCN.x*(wh?.26+.1*a:.2+.12*a),an=sd*6.283+a*(wh?.9:.4)+TIME*(wh?20.:13.)/ro;
  P0=c+(u*cos(an)+w*sin(an))*ro+n*(b-.5)*(wh?uCN.x*.12:140.);
  Z=u*sin(an)-w*cos(an);Y=n;X=cross(Y,Z);sz=iA.w*(.7+.6*b);
  if(wh)lp.y+=sin(TIME*.5+a*9.-aP.z*1.7)*.08*(aP.z+1.15);
  else lp.y+=sin(TIME*1.1+a*20.-abs(aU.x)*1.6)*pow(abs(aU.x),1.5)*.5;
 }else if(uKind==2){
  vec3 cc=c+vec3(sin(TIME*.05+sd*9.),sin(TIME*.04+sd*5.),cos(TIME*.045+sd*7.))*uCN.x*.2;
  vec3 n=normalize(h3(sd*8.8)-.5),u=normalize(cross(n,vec3(.2,1,.1))),w=cross(n,u);
  float ro=22.+75.*a,an=b*6.283+TIME*(.55-.3*a)+sin(TIME*.3+a*9.)*.4;
  P0=cc+(u*cos(an)+w*sin(an))*ro+n*sin(TIME*.6+b*40.)*14.*(.3+a);
  Z=u*sin(an)-w*cos(an);Y=n;X=cross(Y,Z);sz=iA.w*(.6+.8*h1(b*77.));
  lp.x+=sin(TIME*9.+b*50.+aP.z*3.)*.1;
 }else if(uKind==4){
  vec3 cc=c+vec3(sin(TIME*.03+sd*9.),sin(TIME*.025+sd*5.),cos(TIME*.028+sd*7.))*uCN.x*.22;
  vec3 n=normalize(h3(sd*6.6+a*3.)-.5),u=normalize(cross(n,vec3(.2,1,.1))),w=cross(n,u);
  sz=iA.w*(.5+b);float ro=70.+230.*a,wv=TIME*1.7-aP.z*6.+a*20.;
  float an=b*6.283+TIME*17./ro-aP.z*sz/ro;ro+=sin(wv)*sz*.07*(aP.z+1.3);
  X=u*cos(an)+w*sin(an);Y=n;Z=u*sin(an)-w*cos(an);
  P0=cc+X*ro+n*(cos(wv*.8)*sz*.05*(aP.z+1.3)+(a-.5)*90.);lp.z=0.;
 }else{
  float rs=iA.w;vec4 q=rockQ(sd,uSpin);vec3 s=rockS(sd);hue=iC.w;
  vec3 up=normalize(iC.xyz/s),t=normalize(cross(up,vec3(.31,.9,.23))),bb=cross(up,t);
  float ln=rs*(.3+.9*iC.w),tt=aP.y;
  vec3 o=iC.xyz*s*rs*.95+up*tt*ln+t*(aP.x*ln*.0018*(1.-.6*tt)+sin(TIME*.6+iC.w*40.-tt*3.)*tt*tt*ln*.13)+bb*cos(TIME*.45+iC.w*23.-tt*2.5)*tt*tt*ln*.1;
  P0=c;p=c+qr(q,o);vN=qr(q,bb);direct=true;
 }
 float d=length(P0),k=(1.-smoothstep(.8*uCN.z,uCN.z,d))*clamp(1.-uVd,0.,1.);
 if(!direct){p=P0+(X*lp.x+Y*lp.y+Z*lp.z)*sz;vN=X*aN.x+Y*aN.y+Z*aN.z;}
 if(uKind==0&&iC.w<.5)k*=smoothstep(sz*.9,sz*2.6,d);                // a colossus fades as you fly into it, instead of filling the view with its bell
 vP=p;vU=aU;vI=vec4(hue,gl2,k*exp(-min(d*FOGD*.7,1.7)),0);
 gl_Position=uVP*vec4(p,1);}`;
const LIFE_F = HD + `
in vec3 vP,vN;in vec2 vU;flat in vec4 vI;uniform int uKind;out vec4 o;
void main(){
 vec3 N=normalize(vN),V=normalize(-vP);float fr=pow(1.-abs(dot(N,V)),2.),g;
 vec3 cc=mix(uCE.rgb,.5+.5*cos(6.283*(vI.x+vec3(0,.33,.67))),.65);
 if(uKind==0){
  if(vU.x<1.)g=.1+1.5*fr+.8*pow(.5+.5*sin(vU.y*50.27),6.)*vU.x+1.3*smoothstep(.85,1.,vU.x);
  else g=(2.-vU.x)*.7+.05;
  g*=vI.y<-1.5?.4:.85+.35*vI.y;
 }else if(uKind==1)g=.08+1.3*fr+.9*pow(.5+.5*sin(vU.x*22.),10.)*(1.-abs(vU.x))+1.6*smoothstep(.8,1.,abs(vU.x));
 else if(uKind==2)g=2.6;
 else if(uKind==3)g=.04+.8*fr+pow(.5+.5*cos(vU.y*43.98),16.)*(.45+.9*pow(.5+.5*sin(vU.x*40.-TIME*1.5),6.))*smoothstep(0.,.15,vU.x);
 else if(uKind==4)g=.1+.8*fr+1.2*pow(.5+.5*sin(vU.x*70.-TIME*5.),8.);
 else g=(.05+1.1*vU.y*vU.y*vU.y+2.5*smoothstep(.94,1.,vU.y))*smoothstep(15.,90.,length(vP));
 float band=pow(.5+.5*sin(vU.y*16.+TIME*(.8+vI.x)+vU.x*7.),3.);
 vec3 bio=mix(cc,cc.brg,.28+.4*sin(vI.x*6.2));
 o=vec4((bio*(g+.65*band)+vec3(.2,.55,.7)*band*fr*1.4)*vI.z,0);}`;

// soft sprites, additive. uMode 0 space dust (stretches into streaks at speed), 1 drifting spores, 2 nebula wisps
const SPR_V = VI + `
uniform int uMode;uniform float uDark;
out vec2 vC;out vec4 vK;out vec3 vT;out vec3 vP;
void main(){
 vec3 c=ctr(),p;float sd=iB.w,sz=iA.w,R=uCN.z,a;
 if(uMode<2){
  c+=sin(TIME*.15+sd*vec3(40,70,90))*(uMode==0?.8:7.);
  float d=length(c),sp=length(uVel.xyz);
  vec3 ax=sp>2.?uVel.xyz/sp:uUp.xyz;float ln=sz+max(sp-2.,0.)*.011;
  p=c+normalize(cross(ax,c))*sz*aP.x+ax*aP.y*ln;
  a=smoothstep(.6,2.5+sz*6.,d)*(1.-smoothstep(.6*R,R,d))*sqrt(sz/ln)*(.55+.45*sin(TIME*(1.+sd*3.)+sd*99.))*(1.+5.*pow(max(dot(normalize(c),uSun.xyz),0.),12.));
  vK=vec4((iC.x>.86?vec3(1.,.35,.2):iC.x>.45?vec3(.55,.72,1.):vec3(1.,.95,.9))*a*(uMode==0?1.3:.55)*exp(-d*FOGD),float(uMode));
 }else if(uMode==2){
  float d=length(c),r=iC.z*6.283;vec2 q=vec2(aP.x*cos(r)-aP.y*sin(r),aP.x*sin(r)+aP.y*cos(r));
  p=c+(uRt.xyz*q.x+uUp.xyz*q.y)*sz;
  a=iC.x*smoothstep(.25*sz,sz,d)*(1.-smoothstep(.65*R,R,d));
  float s=max(dot(normalize(c),uSun.xyz),0.);
  vK=vec4((mix(uCA.rgb,uCB.rgb,iC.y)+uCE.rgb*.12+uSunC.rgb*s*s*s*.9)*a*.03,2.);
  if(uDark>.5)vK.rgb=vec3(a*.8);
 }else if(uMode==3){
  vec3 ax=iB.xyz;p=c+normalize(cross(ax,c))*sz*aP.x+ax*(aP.y*.5+.5);vK=vec4(iC.rgb,3.);
 }else{
  p=c+(uRt.xyz*aP.x+uUp.xyz*aP.y)*sz;vK=vec4(iC.rgb,4.+iC.w);
 }
 vC=aP.xy;vT=vec3(aP.xy*.22+sd*7.,sd*3.);vP=p;gl_Position=uVP*vec4(p,1);}`;
const SPR_F = HD + `
in vec2 vC;in vec4 vK;in vec3 vT;in vec3 vP;out vec4 o;uniform vec4 uPlS[8];
void main(){float r=dot(vC,vC),a;
 vec3 jt=vT+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.012;
 if(vK.w<.5)a=exp(-r*4.)-.018;
 else if(vK.w<1.5)a=exp(-r*7.)+.4*exp(-(r-.5)*(r-.5)*70.)-.03;
 else if(vK.w<2.5){float n=texture(uNz,jt).r*texture(uNz,jt*2.7+.4).r*4.;a=smoothstep(1.,.1,r)*smoothstep(.25,1.15,n);}
 else if(vK.w<3.5)a=exp(-vC.x*vC.x*5.)*smoothstep(1.,.5,abs(vC.y));
 else if(vK.w<4.5)a=exp(-r*4.)-.018;
 else{float n=texture(uNz,jt).r*texture(uNz,jt*2.7+.4).r*4.;a=smoothstep(1.,.1,r)*smoothstep(.15,1.,n);}
 if(vK.w>1.5&&vK.w<2.5){vec3 dd=normalize(vP);for(int i=0;i<8;i++){vec4 Q=uPlS[i];if(Q.w>0.){float an=acos(clamp(dot(dd,Q.xyz),-1.,1.)),rr=asin(min(Q.w,.999));a*=smoothstep(rr*.985,rr*1.03,an);}}}   // v1.52: the nebula sheets lie beyond the planets: a planet's disc hides them (they used to veil every world)
 o=vec4(vK.rgb*max(a,0.),0);}`;

// the cockpit: solid metal lit by the system's star and sky, so light slides across it as the ship turns.
// uv.x = material (0 hull, 1 bronze trim, 2-4 screens, 5 cool lamps, 6 warm lamps, 7 grip, 8 red cap),
// uv.y = moving part (1 throttle lever, 2 flight stick)
const COCK_V = HD + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aU;
uniform mat3 uShip;uniform vec3 uEye;uniform vec4 uMo,uCk,uSt;uniform float uWd;
out vec3 vL,vW,vN,vM;out vec2 vU;
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
void main(){vec3 l=aP,n=aN;
 if(aU.y>1.5){vec3 pv=vec3(-.62,-1.5,-1.95);l-=pv;l.xy=r2(uSt.x)*l.xy;l.yz=r2(uSt.y)*l.yz;n.xy=r2(uSt.x)*n.xy;n.yz=r2(uSt.y)*n.yz;l+=pv;}
 else if(aU.y>.5){vec3 pv=vec3(.62,-1.5,-1.95);float a=uCk.x*.6-.12;l-=pv;l.yz=r2(a)*l.yz;n.yz=r2(a)*n.yz;l+=pv;}
 vL=aP;vM=aN;l.x*=uWd;l.xy=r2(uMo.w)*l.xy;n.xy=r2(uMo.w)*n.xy;l+=uMo.xyz;
 vec3 p=uShip*l-uEye;vW=p;vN=uShip*n;vU=aU;gl_Position=uVP*vec4(p,1);}`;
// materials: 0 hull, 1 trim, 2-4 screens, 5 lamps, 6 warm lamps, 7 grip, 8 red cap, 9 instrument panel, 10 glass,
// 11 cyan strip, 12 frame alloy. uDm = how damaged the ship is (0..1).
const COCK_F = HD + `
in vec3 vL,vW,vN,vM;in vec2 vU;uniform vec2 uAt;uniform vec4 uCk,uSt,uCg;uniform float uDm,uHt;uniform vec3 uHc;uniform vec4 uHk;uniform sampler2D uPip;out vec4 o;
float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float bar(vec2 q,float y,float h,float f){return step(abs(q.y-y),h)*step(-.8,q.x)*step(q.x,-.8+1.6*f);}
float pool(vec3 c,float k){vec3 d=vL-c;return exp(-dot(d,d)*k);}
void plate(inout vec3 alb,inout vec3 em,inout float sp,inout float gs,vec3 AM){
 vec2 q=abs(vM.y)>.5?vL.xz:abs(vM.x)>.7?vL.zy:vL.xy,g=q*vec2(3.2,4.4),f=fract(g),e=min(f,1.-f);
 float n=texture(uNz,vL*16.).r,br=texture(uNz,vL*vec3(2.5,48.,2.5)).r;
 float seam=smoothstep(.022,.003,min(e.x,e.y)),bolt=smoothstep(.03,.012,length(e-vec2(.055,.07)));
 float soft=smoothstep(.2,.7,n);
 alb=mix(vec3(.018,.019,.022),vec3(.05,.053,.058),soft*.4)*(.8+.25*n)*(1.-seam*.8);
 alb=mix(alb,vec3(.012,.013,.016),bolt*.8);alb*=.82+.18*br;
 sp=mix(.08,.62,soft);gs=mix(8.,64.,soft);
 float trim=smoothstep(.014,.002,min(e.x,e.y*.55))*step(.4,f.y);
 em=AM*trim*(.45+.55*step(.25,fract(TIME*.12+n*5.)));
 em+=mix(AM,vec3(.3,.85,1.),.35)*step(.91,hh(floor(g)+2.))*smoothstep(.028,.008,length(f-vec2(.8,.22)))*(.35+.65*step(.55,fract(TIME*.07+hh(floor(g)))));}
void cockMain(){
 vec3 N=normalize(vN),Vd=normalize(vW),V=-Vd,L=uSun.xyz,alb=vec3(.014,.016,.021),em=vec3(0),AM=mix(vec3(1.,.5,.13),uHk.rgb,uHk.w);float id=vU.x,sp=.35,gs=40.;
 float fn=texture(uNz,vL*7.).r,warn=step(.3,uDm)*step(.5,fract(TIME*1.3));
 if(id>12.5){                                                  // the living quarters: fabrics, wood, paper, ceramic, warm bulbs; and the aux screen
#ifdef CABIN
  float n1=texture(uNz,vL*9.).r,n2=texture(uNz,vL*37.).r;
  if(id<13.5){alb=vec3(.15,.145,.135)*(.8+.3*n1)*(.92+.08*sin(vL.z*80.+n1*6.));sp=.04;gs=6.;}                                   // linen: mattress, pillow
  else if(id<14.5){plate(alb,em,sp,gs,AM);}
  else if(id<15.5){                                                                                                              // the aux CRT
   const float yw=.28,pt=-.35;vec3 d=vL-vec3(-1.15,-1.16,-2.06),Rx=vec3(cos(yw),0.,-sin(yw)),Uy=vec3(sin(yw)*sin(pt),cos(pt),cos(yw)*sin(pt));
   vec2 uv=vec2(dot(d,Rx)/.17,dot(d,Uy)/.0956),c=uv*(1.+.045*dot(uv,uv)),tc=vec2(c.x*.465+.5,.5-c.y*.465);
   float ins=smoothstep(1.075,1.05,abs(c.x))*smoothstep(1.075,1.04,abs(c.y)),px=1./640.,py=1./360.;
   float lum=texture(uPip,tc).r*1.1+(texture(uPip,tc+vec2(px*1.5,0)).r+texture(uPip,tc-vec2(px*1.5,0)).r+texture(uPip,tc+vec2(0,py*1.5)).r+texture(uPip,tc-vec2(0,py*1.5)).r)*.16;
   float fl=.88+.12*hh(vec2(floor(TIME*24.),5.)),rb=1.+.18*exp(-pow(fract(TIME*.11)*1.6-.3-tc.y,2.)*90.),scan=.62+.38*pow(sin(tc.y*3.1416*150.),2.);
   float gl2=step(.985,hh(vec2(floor(TIME*7.),9.)))*step(.5,fract(tc.y*6.+TIME));                                              // now and then a line tears
   lum=mix(lum,texture(uPip,tc+vec2(.02,0)).r,gl2);
   float vig=smoothstep(1.35,.5,length(c*vec2(.85,1.))),dmg=1.-.7*uDm*step(.8,hh(vec2(floor(TIME*11.),2.)));
   vec3 ph=uHc*(lum*1.7*scan*fl*rb+.05+.03*n2)*vig*ins*dmg;
   ph+=vec3(.025)*pow(1.-max(dot(normalize(vN),-Vd),0.),3.)+vec3(.04)*smoothstep(.25,0.,length(c-vec2(-.45,.5)))*.4;   // the curved glass catches the cabin
   o=vec4(ph,-1.);return;}
  else if(id<16.5){alb=vec3(.12,.05,.032)*(.65+.55*n2)*(.85+.15*sin((vL.x+vL.z)*55.))*(.85+.3*n1);sp=.03;gs=5.;}                // wool: blanket, rug, a bin
  else if(id<17.5){float k=floor(fract(id)*10.+.5);                                                                             // photographs (and a notebook)
   vec2 pc=k<.5?vec2(2.,-.75):k<1.5?vec2(2.65,-.85):vec2(4.3,.25),ph2=k<.5?vec2(.2,.15):k<1.5?vec2(.14,.1):vec2(.115,.16),u=(vec2(vL.z,vL.y)-pc)/ph2;
   if(k>2.5){alb=vec3(.2,.19,.16)*(1.-.35*step(.8,fract(vL.z*22.)));sp=.1;gs=10.;}
   else{float hz=-.15+.25*sin(k*3.1+1.),hl=hz+.12*sin(u.x*2.3+k*5.)*sin(u.x*5.1+k);
    vec3 sky=mix(vec3(.9,.55,.35),vec3(.25,.4,.65),clamp(u.y*.6+.4+.2*k,0.,1.)),gr=k>1.5?vec3(.1,.18,.12):vec3(.18,.12,.08);
    vec3 pic=u.y>hl?sky+vec3(1.,.85,.6)*smoothstep(.2,.15,length(u-vec2(.35*sin(k*2.),hz+.3))):gr*(.7+.3*n1);
    alb=pic*.28*(.85+.15*n2);sp=.6;gs=40.;}}
  else if(id<18.5){alb=vec3(.01);em=vec3(1.,.6,.28)*(1.6+.25*sin(TIME*1.7+vL.z*9.));}                                              // warm bulbs
  else if(id<19.5){alb=vec3(.02,.07,.075)*(.7+.45*n1)*(.75+.25*sin(vL.z*95.+vL.y*3.));sp=.05;gs=6.;}                              // deep teal fabric: curtain, a bin, a jacket
  else if(id<20.5){float gr=fract(dot(vL,vec3(1.,.3,3.2))*1.5+n1*1.8);alb=vec3(.12,.065,.03)*(.7+.4*smoothstep(0.,.5,gr)*smoothstep(1.,.6,gr));sp=.5;gs=30.;}   // wood
  else if(id<21.5){alb=vec3(.27,.26,.24)*(.95+.05*n2);sp=.9;gs=70.;}                                                                // ceramic, frames
  else if(id<22.5){alb=vec3(.025,.11,.035)*(.6+.7*n2);sp=.3;gs=12.;}                                                                // leaves
  else{float h=fract(id)*2.5;vec3 bc=h<.5?vec3(.5,.1,.08):h<1.?vec3(.08,.13,.3):h<1.5?vec3(.5,.36,.1):h<2.?vec3(.1,.28,.16):vec3(.45,.42,.36);   // book spines
   alb=bc*.22*(.8+.3*n2)*(1.-.4*step(.92,fract(vL.y*6.)));sp=.25;gs=18.;}
#else
  plate(alb,em,sp,gs,AM);   // in the dash's own shader only the plain panels exist: the quarters draw with their own
#endif
 }
 else if(id>11.5){float br=texture(uNz,vL*vec3(1.5,70.,1.5)).r;alb=vec3(.055,.058,.062)*(.7+.45*br);sp=.95;gs=70.;}        // brushed frame alloy
 else if(id>10.5){o=vec4(mix(mix(vec3(.2,.9,1.),uHk.rgb,uHk.w),vec3(1.,.15,.1),warn)*(.5+.3*step(.5,fract(TIME*.5+vL.x*3.))),-1.);return;}
 else if(id>9.5){                                             // canopy: fresnel, edge thickness, faint scratches, a soft sun streak. One cheap pass, no refraction.
  vec3 Ng=faceforward(N,Vd,N),R=reflect(Vd,Ng);float nd=abs(dot(Ng,Vd)),fr=.03+.97*pow(1.-nd,3.2);
  float e=min(vL.y+.97,1.45-vL.y),edge=smoothstep(0.,.28,e);
  float n=texture(uNz,vL*vec3(3.2,9.,2.4)).r,n2=texture(uNz,vL*vec3(40.,8.,40.)).r;
  float scratch=smoothstep(.72,.9,n2)*smoothstep(.2,.8,abs(fract(vL.x*37.+vL.y*11.)-.5));
  vec3 cabin=AM*exp(-abs(vL.y+1.05)*3.2)*.05+vec3(.25,.55,.7)*exp(-dot(vL.xz,vL.xz)*.08)*.02;
  vec3 c=(neb(R,2.)*1.35+glow(R)*1.6)*fr*(.55+1.1*(1.-edge))+cabin*fr*1.4;
  c+=uSunC.rgb*pow(max(dot(R,L),0.),90.)*fr*(.35+scratch*1.8);
  c+=uSunC.rgb*pow(max(dot(Vd,L),0.),18.)*scratch*.08;
  c+=vec3(.55,.75,.9)*pow(1.-edge,2.)*.045+vec3(.95,.55,.25)*pow(1.-edge,5.)*.04;
  c+=vec3(.7,.85,1.)*pow(nd,6.)*.012;
  o=vec4(c,.045+.16*(1.-edge)+scratch*.04);return;}
 if(id>12.5){}
 else if(id>11.5){}
 else if(id<.5){float n=texture(uNz,vL*28.).r,fib=texture(uNz,vL*vec3(8.,36.,8.)).r;alb=vec3(.02,.021,.024)*(.75+.4*n)*(.9+.1*fib);sp=.1;gs=12.;}
 else if(id<1.5){alb=vec3(.005,.0055,.0068);sp=1.5;gs=240.;}
 else if(id<4.5){
  alb=vec3(.003);sp=.2;gs=200.;vec3 sc=vec3(.008,.02,.03);vec2 q;float scan=(.8+.2*sin(vL.y*400.+TIME*6.))*(1.-.7*uDm*step(.82,hh(vec2(floor(TIME*9.),id))))*(1.-uHt*.65*step(.5,fract(TIME*18.)));
  if(id<2.5){q=vec2(vL.x/.2,(vL.y+1.18)/.15);
   float bi=floor((q.x+.9)*2.78),bf=fract((q.x+.9)*2.78),lv=bi<1.?uCg.x:bi<2.?uCg.y:bi<3.?uCg.z:bi<4.?uCg.w:uSt.w,h=(q.y+.85)/1.2;
   vec3 bc=bi<1.?vec3(.75,.8,.9):bi<2.?vec3(.2,1.,.5):bi<3.?vec3(.25,.65,1.):bi<4.?vec3(.8,.35,1.):vec3(1.,.72,.2);
   float in1=step(0.,bi)*step(bi,4.)*step(.15,bf)*step(bf,.85)*step(0.,h)*step(h,1.);
   sc+=bc*in1*(step(h,lv)*step(.25,fract(h*12.))*1.1+.07);
   float row=floor((q.y-.45)*9.),ry=fract((q.y-.45)*9.);sc+=AM*step(.45,q.y)*step(q.y,.9)*step(.3,ry)*step(ry,.7)*step(-.85,q.x)*step(q.x,-.85+1.7*(.3+.6*hh(vec2(row,floor(TIME*.2+row)))))*step(.3,fract(q.x*9.+row))*.7;}
  else if(id<3.5){q=vec2((vL.x+.62)/.2,(vL.y+1.2)/.13);
   sc+=(uCk.x<0.?vec3(1.,.2,.15):AM)*bar(q,.35,.24,abs(uCk.x))*1.2+AM*.12*bar(q,.35,.24,1.);
   sc+=vec3(.5,.8,1.)*bar(q,-.4,.14,uSt.z)*step(.25,fract(q.x*8.))+vec3(.03,.05,.07)*bar(q,-.4,.14,1.);}
  else{q=vec2((vL.x-.62)/.2,(vL.y+1.2)/.13);                                                            // hull integrity over gun spin
   sc+=mix(vec3(1.,.15,.1),vec3(.2,1.,.5),smoothstep(.3,.8,1.-uDm))*bar(q,.35,.24,1.-uDm)*(uDm>.5?.6+.6*step(.5,fract(TIME*2.)):1.1)+vec3(.05,.08,.05)*bar(q,.35,.24,1.);
   sc+=vec3(1.,.5,.1)*bar(q,-.4,.14,max(uCk.y,uCk.z))*step(.2,fract(q.x*10.))*1.2+AM*.06*bar(q,-.4,.14,1.);}
  em=sc*scan*1.5*smoothstep(0.,-.1,length(max(abs(q)-vec2(.76,.68),0.))-.2);sp=.9;gs=260.;}
 else if(id<5.5){alb=vec3(.01);em=vec3(.85,.92,1.)*(1.1+uCk.z*2.);}
 else if(id<6.5){alb=vec3(.01);em=mix(AM,vec3(1.,.1,.06),warn)*(1.4+.8*uCk.w+uCk.z);}
 else if(id<7.5){alb=vec3(.016,.014,.013)*(.75+.5*texture(uNz,vL*90.).r);sp=.04;gs=8.;}
 else if(id<8.5){alb=vec3(.4,.035,.02);sp=1.;gs=50.;}
 else{                                                        // instrument modules: each bay is a key bank, a dial, a read-out or a plate
  if(abs(vL.x)>.84&&vL.z<-1.9&&vL.y<-.9&&vL.y>-1.6){plate(alb,em,sp,gs,AM);}else{
  vec2 q=abs(vM.y)>.5?vL.xz:abs(vM.x)>.7?vL.zy:vL.xy,g=q*vec2(4.2,6.),ci=floor(g),f=fract(g);float h=hh(ci),h2=hh(ci+7.3);
  vec2 bq=abs(f-.5)-vec2(.35,.32);float bd=length(max(bq,0.))+min(max(bq.x,bq.y),0.)-.08,in1=smoothstep(.015,-.015,bd),rim=smoothstep(.03,0.,abs(bd));
  alb=vec3(.0035)+.009*in1;sp=mix(.95,.4,in1);gs=mix(160.,35.,in1);em=vec3(.2,.55,.75)*rim*.035;
  if(h<.34){vec2 kg=f*vec2(5.,3.6),ki=floor(kg),kf=fract(kg)-.5;float kd=length(max(abs(kf)-vec2(.2,.15),0.))-.13,key=in1*smoothstep(.03,-.03,kd),kh=hh(ki+ci*3.1);
   alb+=.022*key;sp=mix(sp,.6,key);em+=AM*key*(.035+step(.9,kh)*.8)*smoothstep(.34,.05,length(kf))+vec3(.3,.8,1.)*key*step(kh,.05)*.7*smoothstep(.34,.05,length(kf));}
  else if(h<.56){vec2 d=(f-.5)*vec2(1.,.72);float r=length(d),a=atan(d.y,d.x);
   if(h2>.45){float yy=d.x*sin(uAt.y)+d.y*cos(uAt.y)+uAt.x*.17;
    em+=smoothstep(.255,.245,r)*(mix(vec3(.5,.27,.07),vec3(.08,.42,.7),smoothstep(-.004,.004,yy))*.55+vec3(1.)*smoothstep(.014,0.,abs(yy))*1.3)+AM*smoothstep(.02,0.,abs(r-.27))*.6+vec3(1.,.8,.3)*step(abs(d.y),.009)*step(abs(d.x),.13)*step(.045,abs(d.x))*1.6;}
   else{float nd=h2*5.+uSt.z*4.5+uCk.x*1.5+sin(TIME*.3+h*20.)*.12;
    em+=AM*(smoothstep(.02,0.,abs(r-.27))*.6+smoothstep(.255,.245,r)*smoothstep(.05,0.,abs(sin(a-nd)))*step(0.,cos(a-nd))*1.2+step(r,.27)*step(.92,fract(a*1.9))*.25);}}
  else if(h<.72){float ry=fract(f.y*3.),rw=floor(f.y*3.);em+=AM*in1*smoothstep(.28,.34,ry)*smoothstep(.72,.66,ry)*step(f.x,.15+.7*hh(ci+rw+floor(TIME*.15)))*step(.3,fract(f.x*12.))*.6;}
  else if(h<.88){vec2 d=(f-.5)*vec2(1.,.72);float r=length(d),a=atan(d.y,d.x),kn=h2*5.+uCk.x*2.2,body=smoothstep(.2,.19,r);
   alb=mix(alb,vec3(.018)+.03*step(.5,fract(a*11.))*smoothstep(.12,.19,r)+.02*smoothstep(.1,0.,r),body);sp=mix(sp,.85,body);gs=mix(gs,90.,body);
   em+=AM*(smoothstep(.014,0.,abs(sin(a-kn))*r)*step(0.,cos(a-kn))*step(.05,r)*step(r,.18)*1.3+step(.225,r)*step(r,.26)*step(.82,fract(a*2.55))*.5)*in1;}
  else{em+=mix(vec3(.3,.8,1.),vec3(.2,1.,.4),h2)*in1*smoothstep(.07,.03,length((f-vec2(.25,.5))*vec2(1.,.7)))*1.2+mix(AM,vec3(1.,.1,.06),warn)*in1*smoothstep(.07,.03,length((f-vec2(.5,.5))*vec2(1.,.7)))*step(.5,h2)*1.2;}}
 }
 // light pools from the screens, the cabin lamps and the side strips: the cabin is lit by what is in it
 vec3 Lc=AM*(pool(vec3(0,-1.15,-2.05),2.2)+.7*pool(vec3(-.62,-1.15,-2.05),4.)+.7*pool(vec3(.62,-1.15,-2.05),4.))*(1.-.5*uDm)
  +AM*(pool(vec3(-2.2,1.3,2.2),.3)+pool(vec3(2.2,1.3,2.2),.3))*.3+vec3(.2,.8,1.)*pool(vec3(0,.5,5.3),.4)*.25
  +vec3(.8,.9,1.)*pool(vec3(0,1.25,-2.15),2.5)*.7+vec3(.2,.8,1.)*(pool(vec3(-2.2,-1.2,-1.7),1.5)+pool(vec3(2.2,-1.2,-1.7),1.5))*.3
#ifdef CABIN
  +vec3(1.,.55,.25)*(pool(vec3(-3.,-.6,4.8),.9)*.9+pool(vec3(-2.9,-.4,3.),.35)*.45+pool(vec3(3.,-.5,2.6),.8)*.8+pool(vec3(.2,-2.6,3.),.2)*.12)
#endif
  +uHc*pool(vec3(-1.1,-1.12,-1.96),9.)*.35;
 float df=clamp(dot(N,L)*1.1+.05,0.,1.);vec3 H=normalize(L+V),R=reflect(Vd,N);float fr=pow(1.-max(dot(N,V),0.),4.);
 vec3 col=alb*(uSunC.rgb*df*.9+neb(N,6.)*.8+Lc*3.2+.002)+uSunC.rgb*pow(max(dot(N,H),0.),gs)*sp*df*.5;
 col+=(neb(R,4.)+glow(R))*(.012+.35*fr)*sp+Lc*sp*fr*.05;
 col+=alb*(Lc*.9+neb(N,6.)*.4)*14.*pow(1.-max(dot(N,V),0.),3.)*step(6.5,id)*step(id,7.5);
 col*=.62+.38*smoothstep(-3.6,-1.,vL.y);
 col+=em;
 col+=vec3(.55,.62,.7)*pow(1.-max(dot(N,V),0.),2.6)*.07;
 col+=vec3(1.,.45,.12)*uCk.z*pool(vec3(0.,-1.15,-2.05),1.1)*.2;
 col+=vec3(1.,.15,.08)*warn*uDm*.04;
 float ao=mix(.78,1.,clamp(N.y*.5+.6,0.,1.))*mix(.86,1.,texture(uNz,vL*2.4).r);
 col*=ao;
 if(id>11.2&&id<12.6){vec3 T=normalize(cross(N,vec3(.04,1.,.02)));float an=1.-abs(dot(T,normalize(L+V)));col+=uSunC.rgb*pow(an,6.)*.28;}
 if(id>1.5&&id<4.5){float hs=fract(vL.x*22.+TIME*.45)+fract(vL.y*30.-TIME*.3);col+=vec3(.35,.85,1.)*smoothstep(1.15,1.7,hs)*.16;col+=vec3(.55,.9,1.)*pow(1.-max(dot(N,V),0.),1.5)*.25;}
 col+=vec3(1.,.58,.22)*uCk.z*pow(1.-max(dot(N,V),0.),2.)*.2;
 col+=vec3(.4,.8,1.)*max(uCk.w,0.)*.05;
 col+=vec3(1.,.06,.04)*warn*(.03+.1*pow(1.-max(dot(N,V),0.),2.));
 o=vec4(col,-1.);}
uniform vec4 uPh;uniform mat3 uShip;
void main(){cockMain();                                       // v1.46: the re-entry plasma lights the cockpit from the nose: dash tops, rims, the glass
 if(uPh.x+uPh.y>.003){vec3 N=normalize(vN),V=-normalize(vW),Lf=-uShip[2],Up=uShip[1];float fr=pow(1.-abs(dot(N,V)),3.),fl=.75+.25*sin(uPh.z*31.)*sin(uPh.z*17.3+1.);
  vec3 pc=mix(vec3(1.,.48,.12),vec3(1.,.86,.58),uPh.y);o.rgb+=pc*(max(dot(N,Lf),0.)*.55+max(dot(N,Up),0.)*.3+fr*.7)*(uPh.x*uPh.x*.6+uPh.y*1.1)*fl*uPh.w;}}`;

// one big triangle for every full-screen pass
// v1.46: the bow shock: turbulent plasma driven outward from the nose, white-yellow at the core, orange, then violet wisps at the edge,
// with incandescent sparks. Drawn into the scene just behind the cockpit's depth, so the canopy frame and dash mask it.
const PLS_V = `#version 300 es
out vec2 vU;void main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,-.97,1);}`;
const PLS_F = `#version 300 es
precision highp float;uniform vec4 uPs,uPq;uniform vec3 uPc0,uPc1,uPc2;in vec2 vU;out vec4 o;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vnp(vec2 p,float P){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mod(i.x,P),b=mod(i.x+1.,P);
 return mix(mix(h2(vec2(a,i.y)),h2(vec2(b,i.y)),f.x),mix(h2(vec2(a,i.y+1.)),h2(vec2(b,i.y+1.)),f.x),f.y);}
void main(){vec2 q=vU*2.-1.;q.x*=uPs.w;float r=length(q),u=atan(q.y,q.x)/6.2832+.5,t=uPs.z,H=uPs.x,F=uPs.y,S=uPq.x,lr=log(r+.03);
 float n1=vnp(vec2(u*150.,lr*1.3-t*5.5),150.),n2=vnp(vec2(u*340.,lr*2.6-t*11.),340.),n3=vnp(vec2(u*40.,lr*.9-t*1.8),40.);
 float jag=pow(clamp(n1*.65+n2*.35+n3*.45-.2,0.,1.),3.2)*3.2+pow(1.-abs(2.*n2-1.),10.)*.9*n3;
 float rh=mix(1.2,-.35,pow(H,1.3)),m=smoothstep(rh,rh+.6,r);
 float I=(m*jag*(.5+1.1*H)+exp(-r*r*mix(7.,1.1,H))*H*H*1.6)*S;
 vec3 col=mix(uPc0,uPc1,smoothstep(.05,.75,r));col=mix(col,uPc2,smoothstep(1.05,1.75,r)*(.25+.45*n3));   // v1.56: colours come in: re-entry plasma, or the cloud-break on the way out
 float ac=floor(u*150.),rn=h2(vec2(ac,7.3)),sp=fract(rn*13.+t*(1.2+rn*2.6)),rs=mix(.1,1.7,sp),fu=fract(u*150.)-.5;
 float sk=exp(-fu*fu*300.)*exp(-pow((r-rs)/(.02+.16*sp),2.))*step(.6,rn)*smoothstep(.15,.6,H)*S*uPq.y;
 I+=F*S*.9;col=mix(col,uPc0*.85,clamp(F,0.,1.)*.7);
 o=vec4(col*I+vec3(1.,.82,.5)*sk*5.,clamp(F*.97+I*.45*(1.-F)+sk*.3,0.,.97));}`;   // v1.68: cover follows the flare evenly, so the view thins out gradually instead of clearing all at once
const TRI_V = `#version 300 es
out vec2 vU;void main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,1,1);}`;

// the sky: nebula, stars, the sun, and a ringed giant with a moon
const SKY_F = HD + `
in vec2 vU;uniform vec4 uBS[8],uBC[8],uCS;uniform vec3 uCC;uniform vec4 uSky,uPl[8],uPa[8],uOrb,uPh,uPk;uniform vec3 uPb[8],uPLd[8],uSd,uOa,uOb,uPq,uAir,uPD;uniform float uPoA[8],uPkd[8];uniform ivec3 uLoop;uniform vec4 uSkT;uniform mat3 uPM;uniform vec4 uPG;out vec4 o;
float hsh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
// smooth noise worked out per pixel: the sky's large shapes are far too magnified to read from a small texture cleanly
#ifndef UZ
#define UZ
uniform int uZero;
#endif
// v1.77: the noise as small loops the compiler can't unroll (bounded by a never-set uniform): the same values, a fraction of the code.
// On Windows the DirectX compiler writes every call out in full; unrolled, the planet sky took 60 s to compile on an RTX 3050 Ti.
// Only in the planet sky program: elsewhere the unrolled forms compile quickly and draw faster.
#if defined(ATM)||defined(LOOPN)
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
 for(int c=0;c<8+uZero;c++){vec3 o=vec3(float(c&1),float((c>>1)&1),float((c>>2)&1)),w=mix(1.-f,f,o);r+=w.x*w.y*w.z*hsh(i+o);}return r;}
#else
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
#endif
#if defined(ATM)||defined(LOOPN)
float tn(vec3 p){p*=4.;float r=0.;for(int o=0;o<3+uZero;o++){r+=(o==0?.55:o==1?.3:.15)*vn(o==0?p:o==1?p*2.03+7.:p*4.1+3.);}return r;}
#else
float tn(vec3 p){p*=4.;return .55*vn(p)+.3*vn(p*2.03+7.)+.15*vn(p*4.1+3.);}
#endif
float stars(vec3 d,float sc,float th){vec3 p=d*sc,i=floor(p),f=p-i;float h=hsh(i);
 vec3 q=.2+.6*vec3(hsh(i+3.1),hsh(i+7.7),hsh(i+11.3));
 float r=length(f-q),tw=.6+.4*sin(TIME*(1.3+h*7.)+h*97.)*sin(TIME*(.7+h*3.1)+h*41.);   // far stars scintillate, each at its own pace
 return step(th,h)*smoothstep(.16,0.,r)*(h-th)/(1.-th)*tw;}
// ---- big stars: a few per place, each a kind and a stage of life. S = direction + kind, C = colour + angular size ----
float spk(vec2 v,float s,float L,float rot,float th){float a=0.;for(int i=0;i<3;i++){float an=rot+float(i)*1.0472;vec2 ax=vec2(cos(an),sin(an));
 a+=exp(-abs(dot(v,vec2(-ax.y,ax.x)))/(.00045+s*th*.12))*exp(-abs(dot(v,ax))/min(s*L*.3,.045));}return a*.35;}   // thin, short, faint: a hint of the optics, not searchlights            // six diffraction spikes
vec3 bigStar(vec3 d,vec4 S,vec4 C){
 float s=C.w,dS=dot(d,S.xyz);if(s<=0.||dS<.8)return vec3(0);
 vec3 T=normalize(cross(S.xyz,vec3(.17,1.,.31))),B=cross(S.xyz,T);vec2 v=vec2(dot(d,T),dot(d,B));float r=length(v),ty=S.w,ph=fract(S.x*91.7+S.y*13.1),an=atan(v.y,v.x);
 vec3 col=C.rgb,o=vec3(0);float halo=s*s/(r*r+s*s*.25)*1.6*smoothstep(.8,.97,dS),core=exp(-r*r/(s*s*.05));   // v1.26: the halo thins to nothing before the cut, so there is no edge
 if(ty<.5){                                                   // a star in its prime: hard core, soft corona, spikes
  o=col*(core*22.+halo*.6+spk(v,s,9.,ph*2.,.05)*1.6);}
 else if(ty<1.5){                                             // a red giant: a swollen, mottled disc that breathes, darker at its rim
  float R=s*(1.+.04*sin(TIME*.25+ph*9.)),q=clamp(r/R,0.,1.),cv=n3(vec3(v/s*5.,TIME*.05+ph*7.))*.6+n3(vec3(v/s*13.,ph*3.))*.4;
  o=col*(smoothstep(1.,.96,r/R)*sqrt(max(0.,1.-q*q))*(.6+.7*cv)*2.4+halo*.7+exp(-max(r-R,0.)/(s*.6))*.6)+col*spk(v,s,4.,ph,.04)*.4;}
 else if(ty<2.5){                                             // a blue supergiant: fierce, with long spikes
  o=col*(core*40.+halo*1.4+spk(v,s,26.,ph*2.,.04)*2.6)+vec3(.5,.7,1.)*exp(-r/(s*5.))*.5;}
 else if(ty<3.5){                                             // a white dwarf in the ring of gas it shed: teal inside, red at the edge, clumped
  float Rr=s*6.,dr=(r-Rr)/Rr,cl=.55+.45*n3(vec3(cos(an)*3.,sin(an)*3.,ph*9.)+r/s*.4);
  o=vec3(1.)*exp(-r*r/(s*s*.004))*30.+vec3(.25,.95,.85)*exp(-r*r/(Rr*Rr*.55))*.35+mix(vec3(.3,1.,.8),vec3(1.,.25,.2),smoothstep(-.15,.2,dr))*exp(-dr*dr*28.)*cl*2.;}
 else if(ty<4.5){                                             // a pulsar: a pinprick with a soft pulse, two short beams that drift slowly round it, a faint wind nebula
  float ba=TIME*.012+ph*6.28,fl=.8+.2*pow(.5+.5*sin(TIME*2.2+ph*30.),6.);vec2 ax=vec2(cos(ba),sin(ba));
  float bm=exp(-abs(dot(v,vec2(-ax.y,ax.x)))/(r*.06+s*.04))*exp(-r/(s*9.));
  o=vec3(.8,.9,1.)*(exp(-r*r/(s*s*.02))*40.*fl+bm*2.6*fl)+vec3(.35,.5,1.)*exp(-r/(s*4.))*n3(vec3(v/s*1.5,ph))*.8;}
 else if(ty<5.5){                                             // a protostar: a warm glow still wrapped in dust, jets driven out of its poles
  vec2 ax=vec2(cos(ph*6.28),sin(ph*6.28));float al=dot(v,ax),ac=dot(v,vec2(-ax.y,ax.x));
  float jet=exp(-abs(ac)/(s*.12+abs(al)*.05))*exp(-abs(al)/(s*9.))*(.5+.5*sin(abs(al)/s*3.-TIME*.8))*smoothstep(s*.3,s*1.2,abs(al));
  o=vec3(1.,.5,.25)*(core*10.+halo*.8)+vec3(1.,.3,.45)*jet*4.;}
 else if(ty<6.5){                                             // a Wolf-Rayet star: fierce and hot, inside a clumpy bubble it is blowing
  float Rb=s*5.5,dr=(r-Rb)/Rb,cl=n3(vec3(cos(an)*4.,sin(an)*4.,ph*5.)+r/s*.8);
  o=vec3(.75,.85,1.)*(core*36.+halo*.8+spk(v,s,14.,ph,.04)*1.8)+mix(vec3(1.,.35,.6),vec3(.6,.4,1.),cl)*exp(-dr*dr*14.)*smoothstep(.3,.75,cl)*2.4;}
 else{                                                        // a binary pair: gold and blue, close enough to share a glow
  vec2 off=vec2(cos(ph*6.28+TIME*.02),sin(ph*6.28+TIME*.02))*s*1.4;float r1=length(v-off),r2=length(v+off);
  o=vec3(1.,.78,.45)*(exp(-r1*r1/(s*s*.04))*26.+spk(v-off,s,7.,ph,.05)*1.3)+vec3(.55,.7,1.)*(exp(-r2*r2/(s*s*.035))*30.+spk(v+off,s,7.,ph,.05)*1.3)+mix(vec3(1.,.8,.5),vec3(.6,.75,1.),.5)*halo*.9;}
 return o;}
// ---- the system's own star, close: a disc that fills part of the sky. uCS = angular radius, stage, seed, giant phase; uCC = colour ----
#ifdef NOCS
#define CLOSESTAR(d) vec3(0)
#else
#define CLOSESTAR(d) closeStar(d)
#endif
vec3 closeStar(vec3 d){
 float R=uCS.x;vec3 L=uSun.xyz;float mu0=dot(d,L);if(R<=0.||mu0<cos(min(R*4.,1.5)))return vec3(0);
 vec3 T=normalize(cross(L,vec3(.17,1.,.31))),B=cross(L,T);vec2 v=vec2(dot(d,T),dot(d,B));float th=acos(clamp(mu0,-1.,1.)),rr=th/R,an=atan(v.y,v.x),ph=uCS.z,st=uCS.y,gi=uCS.w;
 vec3 col=uCC,o=vec3(0);float gs=gi>.5?7.:st>3.5&&st<5.5?26.:16.;
 if(rr<1.){
  float mu=sqrt(1.-rr*rr);vec3 p=vec3(v/max(th,1e-5)*rr,mu);float ca=cos(TIME*.004+ph),sa=sin(TIME*.004+ph);p=vec3(p.x*ca+p.z*sa,p.y,-p.x*sa+p.z*ca);   // the surface turns, slowly
  float g1=n3(p*gs+TIME*.02),g2=n3(p*gs*2.7+9.-TIME*.03),cell=1.-abs(2.*g1-1.),fine=n3(p*gs*7.+3.);
  float gran=.62+.22*cell*cell+.1*g2+.06*fine;                                                            // fine convection cells, coarser for a giant
  float grp=smoothstep(.62,.8,n3(p*1.6+ph*7.)),spn=n3(p*14.+ph*3.)*grp,spot=smoothstep(.55,.62,spn)*(st>4.5&&st<5.5||st>6.5?.3:1.),umb=smoothstep(.6,.66,spn);   // small spots, in groups
  float act=smoothstep(.4,.55,spn)*(1.-spot)*.6,loops=exp(-abs(n3(p*22.+ph)-.5)*40.)*smoothstep(.35,.5,spn);                      // active regions: bright plage and magnetic loops around the spots
  float limb=1.-.62*(1.-mu)-.25*(1.-mu)*(1.-mu);
  vec3 hot=mix(col,vec3(1.,.9,.6),.3),cool=col*vec3(1.,.6,.35);
  vec3 surf=mix(cool,hot,clamp((gran-.5)*2.2,0.,1.))*limb*(1.-spot*.6-umb*.35)+hot*act*.5+vec3(1.,.95,.8)*loops*.7;
  if(gi>.5)surf*=.75+.25*sin(TIME*.15+ph*5.);                                                             // a giant breathes
  o=surf*(st>6.5?2.4:1.8)*smoothstep(1.,.985,rr);                                                       // a star glows: brighter than anything else in the sky, colour kept saturated
  o+=col*pow(1.-mu,4.)*.6;}                                                              // a thin bright rim of the atmosphere
 else{
  float h=th-R;
  float cor=exp(-h/(R*.12))*.9+exp(-h/(R*.6))*.15,str=n3(vec3(cos(an)*3.,sin(an)*3.,ph))*exp(-h/(R*.7));
  o=col*(cor+str*.2)*(st>4.5&&st<5.5?1.4:1.)*smoothstep(min(R*3.,1.5-R),R*.4,h);
  float sec=smoothstep(.62,.78,n3(vec3(cos(an)*2.2,sin(an)*2.2,ph*3.)));                                   // prominences: flame arcs standing off the limb in a few places
  float hn=h/R,fl=exp(-abs(n3(vec3(an*7.,hn*9.,TIME*.03+ph))-.5)*14.)*smoothstep(.3,.02,hn)*step(0.,hn);
  o+=col*vec3(1.,.55,.4)*fl*sec*1.6*(gi>.5?.6:1.);}
 if(st>5.5&&st<6.5){vec3 C2=normalize(L+T*R*2.3+B*R*.6);float t2=acos(clamp(dot(d,C2),-1.,1.)),R2=R*.35;   // a binary: the companion, small and blue, close by
  float rq=t2/(R*.03);o+=vec3(.6,.75,1.)*(exp(-rq*rq)*14.+.02/(rq*rq*.02+.02)*.06);}
 return o;}
// v1.35: one planet. The orbit view, the clouds and the ground all read the same recipe on the unit sphere: integer-hashed
// noise, identical on the GPU and in JS (the ground's collision samples it too).
uint sh3(ivec3 p){uvec3 q=uvec3(p)*uvec3(1597334673u,3812015801u,2798796415u);return (q.x^q.y^q.z)*1597334673u;}
float shv(ivec3 p){return float(sh3(p)>>8u)*(1./16777216.);}
#ifndef UZ
#define UZ
uniform int uZero;
#endif
#if defined(ATM)||defined(LOOPN)
float sv3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec3 j=ivec3(i);float r=0.;
 for(int c=0;c<8+uZero;c++){ivec3 o=ivec3(c&1,(c>>1)&1,(c>>2)&1);vec3 w=mix(1.-f,f,vec3(o));r+=w.x*w.y*w.z*shv(j+o);}return r;}
#else
float sv3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);ivec3 j=ivec3(i);
 float a=mix(mix(shv(j),shv(j+ivec3(1,0,0)),f.x),mix(shv(j+ivec3(0,1,0)),shv(j+ivec3(1,1,0)),f.x),f.y);
 float b=mix(mix(shv(j+ivec3(0,0,1)),shv(j+ivec3(1,0,1)),f.x),mix(shv(j+ivec3(0,1,1)),shv(j+ivec3(1,1,1)),f.x),f.y);return mix(a,b,f.z);}
#endif
float sn(vec3 p){p*=4.;float r=0.;for(int o=0;o<3+uZero;o++){r+=(o==0?.55:o==1?.3:.15)*sv3(o==0?p:o==1?p*2.03+7.:p*4.1+3.);}return r;}
float cloudD(vec3 n,float cz){vec3 cw=n+vec3(sn(n*2.+5.),sn(n*2.3+11.),sn(n*1.8+2.))*.32;float v=sn(cw*1.3);if(cz>0.)v+=((sn(cw*22.+3.)-.5)*.2+(sn(cw*85.+7.)-.5)*.08)*cz;return smoothstep(.52,.84,v);}
float cloudA(vec3 n){return cloudD(n,0.);}
vec3 sDet(vec3 n,float cz){return cz<=0.?n:n+((vec3(sn(n*37.+1.),sn(n*41.+2.),sn(n*39.+3.))-.5)*.03+(vec3(sn(n*170.+4.),sn(n*163.+5.),sn(n*177.+6.))-.5)*.007)*cz;}   // v1.38: finer layers of the same pattern, fading in as you close in: same coasts, more detail
vec3 surfS(vec3 n,int k,vec3 ca,vec3 cb,vec3 L,out float land,out float cl){float w=sn(n*1.15+.2),w2=sn(n*2.6+.7),w3=sn(n*5.2+1.4);vec3 s=mix(ca,cb,w2);cl=0.;land=1.;
  if(k==0){}
  else if(k==1){s=mix(mix(vec3(.045,.016,.01),ca*.3,.6),mix(vec3(.2,.07,.03),cb*.3,.6),w2);land=smoothstep(.07,0.,abs(fract(w*2.4+w2)-.5)-.4);cl=0.;}
  else if(k==2){float dune=.5+.5*sin(n.x*16.+w*5.);s=mix(ca,cb,smoothstep(.15,.85,w2*.55+dune*.45));cl=smoothstep(.74,.94,w)*.16;land=1.;}
  else if(k==3){land=smoothstep(.46,.64,w*.7+w2*.3);vec3 sea=mix(vec3(.02,.07,.16),ca*.8,.62),grd=mix(cb,ca*.75+.08,smoothstep(.25,.75,w2));s=mix(sea,grd,land);cl=smoothstep(.58,.86,w2)*.38;}
  else if(k==4){float bd=.5+.5*sin(n.y*5.2+w*2.4);s=mix(ca,cb,bd);s=mix(s,mix(vec3(.12,.32,.06),cb.brg*.55,.55),smoothstep(.35,.8,w3)*.45);cl=smoothstep(.38,.72,w)*.42;land=0.;}
  else if(k==6){float hot=smoothstep(-.08,.4,dot(n,L));vec3 cold=mix(vec3(.5,.66,.8),cb,.6),hotc=mix(ca*.3,mix(vec3(.95,.32,.06),ca,.45),smoothstep(.1,0.,abs(w-.48)));s=mix(cold,hotc,hot);cl=smoothstep(.72,.92,w2)*.12;land=hot;}
  else if(k==7){float br=smoothstep(.12,0.,abs(w-.4)-.07);s=mix(ca*.5+.03,cb,w2)*(1.-br*.7);cl=0.;land=0.;}
  else{s=mix(mix(vec3(.8,.9,.97),cb,.4),mix(ca,vec3(.72,.86,.95),.2),.4+.2*w2);s=mix(s,ca*.4,smoothstep(.045,0.,abs(fract(n.y*5.+w*2.4)-.5)-.47)*.6);cl=smoothstep(.66,.9,w)*.2;land=1.;}

 s=mix(vec3(dot(s,vec3(.3,.5,.2))),s,1.25);s*=.94+.06*w3;return s;}
// v1.78: one pixel's angular size, measured once in main(). planet() runs inside a loop whose length comes from a uniform; a derivative
// (fwidth) inside such a loop makes the Windows DirectX compiler try to force-unroll it, which took 10-60 s and froze the browser.
float gPxA=.001;
uniform vec4 uGx[8];vec4 gGx=vec4(0);
// v1.69: the planet genome: sub-types and features layered on each world type, the same in the orbit view and on the ground
vec3 gh3(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yzz)*p.zyx);}
float gCrater(vec3 p,out float rim){vec3 i=floor(p),f=fract(p);float fl=0.;rim=0.;
 for(int q=0;q<8+uZero;q++){vec3 o=vec3(float(q&1),float((q>>1)&1),float((q>>2)&1)),h=gh3(i+o),c=o+(h-.5)*.7;float r=.16+.3*fract(h.x*7.3),d=length(f-c)/r;
  fl=max(fl,smoothstep(1.,.72,d));rim=max(rim,smoothstep(.14,0.,abs(d-1.)));}
 return fl;}
void gFeat(vec3 n,int k,vec4 g,vec3 ca,vec3 cb,vec3 L,float w,float w2,float w3,inout vec3 s,inout float cl,out vec3 em){em=vec3(0);int sb=int(g.x+.5);float a=g.y,b=g.z,c=g.w;
 float hi=sn(n*61.+3.),e=sn(n*4.+3.),rm=0.,fl=0.,cs=k==1&&sb==2?9.:k==2&&sb==3?7.:k==5&&sb==3?8.:k==7?6.+a*8.:0.;
 if(cs>0.)fl=gCrater(n*cs,rm);
 if(k==0){
  if(sb==1){for(int j=0;j<5+uZero;j++){vec3 h=gh3(vec3(float(j)*7.1,a*13.,3.3))*2.-1.,cc=normalize(vec3(h.x,h.y*.45,h.z));float d=acos(clamp(dot(n,cc),-1.,1.)),r=.07+.12*fract(h.x*9.);
    if(d<r*1.6){vec3 t=normalize(cross(cc,vec3(0.,1.,0.))+1e-4),bt=cross(cc,t);float sw=.5+.5*sin(atan(dot(n,bt),dot(n,t))*2.-d/r*10.);s=mix(s,mix(cb*1.25,ca*.55,sw),smoothstep(r*1.45,r*.5,d));}}}
  else if(sb==2){s=mix(ca,cb,.5+.5*sin(n.y*4.+w*1.2))*.9;s=mix(s,vec3(dot(s,vec3(.33))),.2);cl=0.;}
  else if(sb==3){em=vec3(1.,.38,.12)*(.45+.55*w2)*(.5+b);s=mix(s,s*vec3(1.1,.7,.5),.4);}
 }else if(k==1){
  if(sb==1){s=mix(vec3(.05,.02,.01),ca*.4,w2*.5);em=vec3(1.,.38,.08)*smoothstep(.35,.75,w*.6+w2*.4)*1.6;}
  else if(sb==2){vec3 io=mix(vec3(.92,.82,.3),vec3(.85,.45,.15),smoothstep(.3,.7,w2));io=mix(io,vec3(.95,.95,.85),smoothstep(.75,.9,w3)*.5);s=mix(io,vec3(.08,.05,.03),fl*.8);em=vec3(1.,.45,.1)*fl*.7;}
  else if(sb==3){s=vec3(.03,.03,.035)*(.6+.8*w2);em=vec3(.6,.8,1.)*step(.93,hi)*.9;}
  else em=vec3(1.,.4,.1)*smoothstep(.045,0.,abs(e-.5))*(.5+a)*1.4;
 }else if(k==2){
  if(sb==1)s=mix(s,cb*.5,smoothstep(.04,0.,abs(e-.5))*.85);
  else if(sb==2){s=mix(s,vec3(.92,.9,.86),smoothstep(.45,.6,w));s*=1.-.3*smoothstep(.03,0.,abs(fract(w3*9.)-.5)-.44);}
  else if(sb==3){s=mix(s,s*.6,fl*.7)+rm*.09;}
 }else if(k==3){
  vec3 sea=mix(vec3(.02,.07,.16),ca*.8,.62),grd=mix(cb,ca*.75+.08,smoothstep(.25,.75,w2));
  if(sb==1)s=mix(sea,grd,smoothstep(.6,.66,w3*.65+w2*.35));
  else if(sb==2){s=mix(sea*.7,sea*1.15,w2);cl=max(cl,smoothstep(.42,.75,w)*.75);}
 }else if(k==4){
  if(sb==1)s=mix(s,vec3(.36,.12,.42)*(.7+.5*w2),.55);
  else if(sb==2)s=mix(s,vec3(.5,.1,.08)*(.7+.5*w2),.55);
  else if(sb==3)em=vec3(.2,.9,.7)*smoothstep(.55,.8,w3)*.7;
 }else if(k==5){
  if(sb==1){s=mix(s,vec3(.55,.25,.15),smoothstep(.03,0.,abs(e-.5))*.85);s=mix(s,vec3(.6,.3,.2),smoothstep(.02,0.,abs(w3-.5))*.5);}
  else if(sb==2){s=mix(s,vec3(.85,.55,.25),.45);cl=max(cl,.25);}
  else if(sb==3){s=mix(s,s*.7,fl*.6)+rm*.1;}
 }else if(k==6){
  if(sb==1)s=mix(s,mix(vec3(.02,.08,.2),ca*.6,.4),smoothstep(.55,.72,dot(n,L)));
 }else if(k==7){
  if(sb==1){s=vec3(.025,.025,.03)*(.7+.6*w2);em=vec3(.8,.9,1.)*step(.95,hi)*.9;}
  else if(sb==2)s=mix(vec3(.38,.36,.34),vec3(.55,.25,.12),smoothstep(.4,.7,w2))*(.8+.3*w3);
  else if(sb==3){vec3 ir=.5+.5*cos(6.283*(w2*1.5+n.y+vec3(0.,.33,.67)));s=mix(s,ir*.6,.6);em=ir*step(.94,hi)*1.1;}
  s=mix(s,s*.6,fl*.75)+rm*.07;
 }
 if(b>.01&&k!=0&&k!=1){float cap=smoothstep(1.-b*.55-.04,1.-b*.55+.04,abs(n.y)+(w-.5)*.12);s=mix(s,vec3(.88,.92,.96),cap*.9);}
 if(c>.01){float cty=smoothstep(.62,.8,hi)*smoothstep(.5,.7,w3);em+=vec3(1.,.78,.45)*cty*c*1.2;}
}
vec4 planet(vec3 d,vec3 P,float rp,vec3 ca,vec3 cb,float ring,float kd,vec4 Lo){
 float b=dot(d,P),ds=b*b-(1.-rp*rp);vec4 c=vec4(0);float ts=1e9;vec3 Ls0=Lo.w>0.?Lo.xyz:uSun.xyz;
 vec3 axis=normalize(abs(P.yzx)+vec3(.18,.9,.16));float spin=TIME*.008+P.x*4.+kd*1.7;int k=int(kd+.5);
 vec3 L=Lo.w>0.?Lo.xyz:normalize(Ls0*1.6-P);   // v1.26: lit from where the star actually is (the star lies beyond, on its side of the sky): real phases
 // colour language: the air's own colour (by world type), lit by the star's colour. Airless worlds get no limb at all.
 vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05));
 vec3 airC=k==3||k==4?vec3(.32,.58,1.):k==2?vec3(.95,.7,.42):k==1?vec3(1.,.5,.22):k==5?vec3(.62,.86,1.):k==0?mix(ca,vec3(1.,.9,.75),.5):k==6?vec3(.75,.72,.85):vec3(0.);
 {vec3 tn=ca/max(max(ca.r,ca.g),max(ca.b,.02))*.9+.1;if(k!=7)airC=mix(airC,tn,.5);}   // v1.51: half the type's air, half the world's own hue (same rule in JS airOf)
 float airK=k==7?0.:k==1||k==6?.5:1.;
 vec3 atm=mix(airC,ca,.2)*mix(vec3(1.),sunT,.55)*airK;
 if(ds>0.&&b>0.){ts=b-sqrt(ds);vec3 n=normalize(d*ts-P);float nl=dot(n,L);
  float cz=smoothstep(.55,.97,rp);vec3 nq=sDet(n,cz);float w=sn(nq*1.15+.2),w2=sn(nq*2.6+.7),w3=sn(nq*5.2+1.4);vec3 s;float cl,land=1.;
  if(k==0){float psd=dot(ca+cb,vec3(3.71,2.13,4.77)),freq=7.+6.*fract(psd*1.7);vec3 nw=n+vec3(sn(n*1.8+3.),sn(n*2.2+9.),sn(n*1.6+1.))*.22;float bd=.5+.5*sin(nw.y*freq+w2*1.8),bd2=.5+.5*sin(nw.y*(freq*.37)+1.4+w);s=mix(ca*.55,cb*1.55,smoothstep(.12,.88,bd));s=mix(s,ca*vec3(1.4,.9,.55),smoothstep(.4,.92,bd2)*.75);float sx=nw.x*2.4,sy=(nw.y-.2)*6.;s=mix(s,cb*vec3(1.2,.7,.45),exp(-(sx*sx+sy*sy))*1.3);vec2 st=vec2(atan(n.z,n.x)+psd*6.,n.y*5.5);float vr=length(st-vec2(.8,.15));float arm=.5+.5*sin(atan(st.y-.15,st.x-.8)*4.-vr*18.);s=mix(s,cb*vec3(1.35,.8,.5),exp(-vr*vr*8.)*(.45+.55*arm));s*=mix(1.,.78+.44*sn(vec3(nw.x*26.,nw.y*190.,nw.z*26.)),smoothstep(.35,.95,rp));cl=smoothstep(.48,.78,w*.45+w2*.55)*.28;land=0.;}
  else if(k==1){s=mix(mix(vec3(.045,.016,.01),ca*.3,.6),mix(vec3(.2,.07,.03),cb*.3,.6),w2);land=smoothstep(.07,0.,abs(fract(w*2.4+w2)-.5)-.4);cl=0.;}
  else if(k==2){float dune=.5+.5*sin(n.x*16.+w*5.);s=mix(ca,cb,smoothstep(.15,.85,w2*.55+dune*.45));cl=smoothstep(.74,.94,w)*.16;land=1.;}
  else if(k==3){land=smoothstep(.46,.64,w*.7+w2*.3);vec3 sea=mix(vec3(.02,.07,.16),ca*.8,.62),grd=mix(cb,ca*.75+.08,smoothstep(.25,.75,w2));s=mix(sea,grd,land);cl=smoothstep(.58,.86,w2)*.38;}
  else if(k==4){float bd=.5+.5*sin(n.y*5.2+w*2.4);s=mix(ca,cb,bd);s=mix(s,mix(vec3(.12,.32,.06),cb.brg*.55,.55),smoothstep(.35,.8,w3)*.45);cl=smoothstep(.38,.72,w)*.42;land=0.;}
  else if(k==6){float hot=smoothstep(-.08,.4,dot(n,L));vec3 cold=mix(vec3(.5,.66,.8),cb,.6),hotc=mix(ca*.3,mix(vec3(.95,.32,.06),ca,.45),smoothstep(.1,0.,abs(w-.48)));s=mix(cold,hotc,hot);cl=smoothstep(.72,.92,w2)*.12;land=hot;}
  else if(k==7){float br=smoothstep(.12,0.,abs(w-.4)-.07);s=mix(ca*.5+.03,cb,w2)*(1.-br*.7);cl=0.;land=0.;}
  else{s=mix(mix(vec3(.8,.9,.97),cb,.4),mix(ca,vec3(.72,.86,.95),.2),.4+.2*w2);s=mix(s,ca*.4,smoothstep(.045,0.,abs(fract(n.y*5.+w*2.4)-.5)-.47)*.6);cl=smoothstep(.66,.9,w)*.2;land=1.;}
  vec3 gem;gFeat(n,k,gGx,ca,cb,L,w,w2,w3,s,cl,gem);
  s=mix(vec3(dot(s,vec3(.3,.5,.2))),s,1.22);s*=.94+.06*w3;if(k!=1&&k!=7){vec3 cw=n+vec3(sn(n*2.+5.),sn(n*2.3+11.),sn(n*1.8+2.))*.32;float cA=smoothstep(.52,.84,sn(cw*1.3)+(cz>0.?((sn(cw*22.+3.)-.5)*.2+(sn(cw*85.+7.)-.5)*.08)*cz:0.)),cB=smoothstep(.52,.84,sn((cw+L*.07)*1.3));s=mix(s,mix(vec3(.94,.96,.98),ca,.22),cA*(k==0?.4:.82));s*=1.-clamp(cB-cA,0.,1.)*(k==3?.35:.5);}
  float shd=k==5||k==7?0.:(k==3?smoothstep(.46,.64,sn((n+L*.04)*1.15+.2)*.7+sn((n+L*.04)*2.6+.7)*.3):smoothstep(.52,.8,sn((n+L*.05)*1.2)))*(1.-cl);
  s*=1.-.32*shd;s=mix(s,k==0?mix(vec3(.96,.9,.8),ca,.45):mix(vec3(.92,.93,.95),airC,.18),cl);
  float nr=smoothstep(.45,.9,rp),lit=smoothstep(-.14,.2,nl),mu=max(dot(n,-d),0.),rim=pow(1.-mu,2.6)*(1.-nr*.85),hz=pow(1.-mu,1.55)*(1.-nr*.9),tw=exp(-nl*nl*36.)*smoothstep(-.22,.08,nl);
  vec3 col=s*lit*(.22+.78*max(nl,0.))*(.45+.7*max(atm,vec3(.3)))*.92+atm*.04*lit+gem*(.12+.88*(1.-lit));   // v1.52: falls off toward the terminator (was flat lit, so worlds glowed like discs)
  if(k==1)col+=vec3(1.,.32,.04)*land*(1.6+.5*sin(TIME*.35+w*18.));
  if(k==3)col+=vec3(1.,.74,.4)*(1.-lit)*land*smoothstep(.7,.9,w3)*1.5;
  if(k==5)col+=vec3(.55,.75,1.)*(1.-lit)*.05;
  if(k==6)col+=vec3(1.,.4,.08)*land*(1.-smoothstep(.2,.8,dot(n,L)))*.35;
  col+=vec3(1.,.48,.22)*tw*(.12+.45*cl);
  col=mix(col,atm*(.12+1.05*lit),hz*.55);
  col+=atm*rim*pow(max(dot(d,Ls0),0.),4.)*1.35;{float ray=pow(1.-mu,2.5);vec3 rayC=airK*mix(airC*vec3(.55,.66,1.),vec3(1.,.52,.25)*sunT,pow(max(dot(d,Ls0),0.),2.2));col+=rayC*ray*(.2+.95*max(nl,0.))*1.25+uSunC.rgb*pow(max(dot(d,Ls0),0.),7.)*ray*.5;}if(k==3){vec3 Rv=reflect(-L,n);col+=uSunC.rgb*pow(max(dot(Rv,-d),0.),48.)*(1.-land)*lit*(1.4+.8*w3);}if((k==2||k==3||k==5)&&nl<.08){float ct=step(.74,sn(n*22.))*step(.58,sn(n*6.5+2.));col+=mix(vec3(1.,.74,.38),vec3(.5,.72,1.),sn(n*3.))*ct*smoothstep(.2,-.5,nl)*2.6;}
  c=vec4(col,1.);}
 else if(b>0.&&rp>0.){float h=(acos(clamp(b,-1.,1.))-asin(min(rp,.999)))/rp;
  if(h<.5){float lit=smoothstep(-.35,.35,dot(normalize(d-P*b),L)),a=(exp(-h*16.)*.65+exp(-h*4.5)*.16*smoothstep(.5,.2,h))*(.015+lit+.6*pow(max(dot(d,Ls0),0.),8.))*(1.-smoothstep(.45,.9,rp)*.92);   // the air glows where the star lights it (and when the star is behind it), not as a ring all the way round
   c=vec4((mix(atm,airC*airK,.4)*a*1.55+vec3(1.,.62,.32)*sunT*pow(max(dot(d,Ls0),0.),5.)*a*.8*airK),min(.88,a*1.2)*airK);}}
 if(ring>.5&&(k==0||k==5||k==7)){vec3 rn=normalize(vec3(.25,1.,.35)),e1=normalize(cross(rn,vec3(0,0,1))),e2=cross(rn,e1);float t=dot(P,rn)/max(dot(d,rn),1e-4);
  vec3 hp=d*t-P;float r=length(hp)/max(rp,.02),fw=t*gPxA/(max(abs(dot(d,rn)),.02)*max(rp,.02));
  if(t>0.&&t<ts&&r>1.32&&r<2.75){
   float lane=smoothstep(.42,.16,abs(fract(r*2.6)-.5));lane=mix(lane,.62,smoothstep(.015,.07,fw));
   float env=smoothstep(1.32,1.48,r)*smoothstep(2.75,2.45,r)*(1.-smoothstep(.05,0.,abs(r-1.92))*.8);
   float sh=dot(hp,L),shd=length(hp-L*sh)<rp&&sh<0.?.15:1.,a=env*lane*.8;
   vec3 ice=mix(vec3(.84,.88,.93),vec3(.5,.4,.3),smoothstep(1.45,2.55,r));
   c.rgb=c.rgb*(1.-a*.5)+ice*shd*a*(.4+.6*max(dot(normalize(P),L),0.));c.a=max(c.a,a*.6);}}
 return c;}
void main(){
 vec3 d=normalize(uFw.xyz+uRt.xyz*mix(uRt.w,uFw.w,vU.x)+uUp.xyz*mix(uUp.w,uVel.w,vU.y));gPxA=length(fwidth(d));
 vec4 t=texture(uNeb,d);vec3 c=neb(d,0.);float dens=max(t.r,t.g),m=1.;
 // storms: lightning flickering inside the densest cloud
 float k=floor(TIME*.6),fl=exp(-fract(TIME*.6)*7.)*step(.45,hsh(vec3(k,1,2)))*(.6+.4*sin(TIME*70.));
 vec3 lp=normalize(vec3(hsh(vec3(k,3,4)),hsh(vec3(k,5,6)),hsh(vec3(k,7,8)))-.5);
 c+=uCE.rgb*fl*uSky.w*exp(-(1.-dot(d,lp))*12.)*dens*dens*6.;
#ifndef NOFX
 // a spiral galaxy, far behind everything
 {vec3 P=normalize(vec3(.2,.75,.62)),gx=normalize(cross(P,vec3(.3,1,.1))),gy=cross(P,gx);float w=dot(d,P);
  if(w>0.){vec2 g=vec2(dot(d,gx),dot(d,gy)*2.3)/w/.36;float r=length(g);
   float arm=.5+.5*cos(2.*atan(g.y,g.x)-2.6*log(r+.06));
   float gb=(exp(-r*3.2)*(.45+.55*arm)*(.4+1.2*tn(vec3(g*.9,.3)))+exp(-r*16.)*1.1)*smoothstep(1.5,.7,r);
   c+=mix(vec3(1.,.85,.6),vec3(.5,.68,1.),smoothstep(0.,.5,r))*gb*(.025+.45*uSky.z)*(1.-.7*dens);}}
#endif
 float st=stars(d,110.,.93)*3.+stars(d,230.,.9)*1.6+stars(d,60.,.985)*9.,fine=stars(d,470.,.62),hc=hsh(floor(d*230.));
 float Tk=mix(2800.,18000.,pow(hc,1.15));vec3 scol=mix(vec3(1.,.42,.16),mix(vec3(1.,.9,.7),vec3(.55,.7,1.),smoothstep(5200.,11000.,Tk)),smoothstep(3000.,5600.,Tk));
 c+=(st*1.5+fine*.9)*scol*(1.-.9*t.b);
#ifndef NOBS
 for(int i=0;i<uLoop.x;i++)c+=bigStar(d,uBS[i],uBC[i])*(1.-.7*t.b);
#endif
#ifndef NOFX
 // one soft ribbon of light following a level curve of a smooth, gently warped field
 {vec3 q1=(d+uSd*.07)*.9;q1+=vec3(n3(q1*.8+3.),n3(q1*.8+13.),n3(q1*.8+23.))*1.5;
  float phi=n3(q1+50.)*.7+n3(q1*2.+9.)*.3,den=smoothstep(.5,.85,n3(q1*1.3+31.)*.75+t.r*.35);
  float rib=exp(-(phi-.5)*(phi-.5)*500.),band=exp(-(phi-.5)*(phi-.5)*60.);
  c+=mix(mix(uCB.rgb,uCE.rgb,.6),vec3(1.),rib*.5)*(band*.05+rib*.3)*den*den*(.7+.6*tn(d*9.))*(1.-.8*t.b);}
#endif
 float s=dot(d,uSun.xyz),s2=dot(d,normalize(uSun.xyz+vec3(.07,.045,.02)));
 c+=glow(d)*(uCS.x>0.?.15:1.)+(uCS.x>0.?CLOSESTAR(d):uSunC.rgb*(smoothstep(.99982,.99994,s)*30.+pow(max(s,0.),1500.)*1.3));
 c+=vec3(1.,.3,.12)*(smoothstep(.99996,.99999,s2)*22.+pow(max(s2,0.),4000.)*1.4);
#ifndef NOFX
 // a ringworld: we are inside its hoop, so it crosses the whole sky as a band of lit land and city lights
 if(uSky.y>.01){vec3 n=normalize(vec3(.35,.25,.9));float sn=dot(d,n),w=.017;
  if(abs(sn)<w){vec3 rd=normalize(d-n*sn),e1=normalize(cross(n,vec3(0,1,0))),e2=cross(n,e1);
   float ph=atan(dot(rd,e2),dot(rd,e1)),v=sn/w,k=v*13.,li=floor(k),lf=fract(k),lh=hsh(vec3(li,2.,9.)),l2=hsh(vec3(li,4.,1.));
   float dd=fract(ph*(60.+floor(lh*240.))+TIME*.01*(l2-.5)),ln=smoothstep(.48,.15,abs(lf-.5))*(.1+.03*dd);
   vec3 tc=l2<.12?vec3(1.,.3,.15):l2<.3?vec3(1.,.75,.45):mix(vec3(.35,.55,1.),vec3(1.),lh*lh);
   float a=uSky.y*smoothstep(1.,.8,abs(v));c=c*(1.-a*.55)+tc*ln*a*(.25+3.5*lh*lh*lh);}}
 // a black hole and its accretion disc
 if(uSky.x>.01){vec3 P=normalize(vec3(.58,-.22,.78)),rn=normalize(vec3(.18+.7*sin(uSd.z*2.1),.96,-.2+.7*cos(uSd.z*1.3))),sd=normalize(cross(rn,P)),fw=cross(sd,rn);
  float rp=.05+.035*fract(uSd.x*.37),ang=acos(clamp(dot(d,P),-1.,1.))/rp,tt=dot(P,rn)/dot(d,rn);vec3 hp=d*tt-P;float r=length(hp)/rp;vec3 dc=vec3(0);
  if(tt>0.&&r>1.6&&r<8.){float w=TIME*.5/pow(r,1.5);vec2 hq=vec2(dot(hp,sd),dot(hp,fw))/rp;float dop=1.+.75*hq.x/r;
   vec2 hr=mat2(cos(w),-sin(w),sin(w),cos(w))*hq;float tb=tn(vec3(hr*1.3,TIME*.02))*.8+tn(vec3(hr*3.1,2.+TIME*.01))*.2;
   vec3 tc=mix(vec3(1.,.38,.1),vec3(1.,.82,.55),smoothstep(7.,3.2,r));tc=mix(tc,vec3(.85,.93,1.),smoothstep(3.2,1.8,r));
   dc=tc*(.25+1.5*tb*tb)*pow(1.6/r,2.4)*dop*dop*dop*4.*smoothstep(1.6,2.,r)*smoothstep(8.,5.5,r);}
  float hole=smoothstep(1.06,.96,ang);vec3 e2=normalize(d-P*dot(d,P)+1e-5);float tb2=abs(dot(e2,rn));
  vec3 halo=vec3(1.,.95,.9)*exp(-(ang-1.025)*(ang-1.025)*6000.)*(.25+.7*max(0.,dot(e2,sd)))+vec3(1.,.86,.66)*exp(-(ang-1.55)*(ang-1.55)*9.)*(.15+1.1*tb2*tb2);
  c=mix(c,c*(1.-hole)+halo,uSky.x);m*=1.-hole*uSky.x;
  c+=dc*uSky.x*(tt<1.?1.:1.-hole);}
 if(uPh.x>.5){vec3 Q=uPq,U=normalize(cross(Q,vec3(.13,.97,.21))),W=cross(Q,U);float ca=dot(d,Q),an=acos(clamp(ca,-1.,1.)),ty=uPh.x,sv=uPh.y;vec2 pp=vec2(dot(d,U),dot(d,W));
  if(ca>0.){
   if(ty<1.5){float R=.16+.1*sv,fl=tn(d*22.+sv*9.),f2=tn(d*55.+sv*3.),q1=(an-R*(.92+.16*fl))/.018,q2=(an-R*.8*(.9+.2*f2))/.03;
    c+=(vec3(1.,.22,.18)*exp(-q1*q1)*(.3+1.4*f2*f2)+vec3(.15,.75,.7)*exp(-q2*q2)*(.15+.8*fl*fl)+vec3(.25,.3,.6)*smoothstep(R,0.,an)*.05)*.9;}
   else if(ty<2.5){float R=.035+.03*sv,el=length(pp*vec2(1.,1.+.6*sv)),q1=(el-R)/(R*.22),q2=(el-R*1.25)/(R*.3);
    c+=vec3(.2,.9,.75)*exp(-q1*q1)*.9+vec3(.9,.3,.25)*exp(-q2*q2)*.35+vec3(.3,.5,.9)*smoothstep(R,0.,el)*.18+vec3(1.)*exp(-an*an*3e5)*3.;}
   else if(ty<3.5){float th=TIME*(.012+.02*sv),bd=abs(pp.x*sin(th)-pp.y*cos(th)),pl=.75+.25*sin(TIME*(.4+.3*sv));
    c+=vec3(.7,.85,1.)*(exp(-an*an*2.5e5)*5.*pl+exp(-bd*bd*2.5e4)*exp(-length(pp)*16.)*.8+exp(-an*an*900.)*.12);}
   else if(ty<4.5){vec3 sc=mix(vec3(.6,.75,1.),vec3(1.,.5,.25),sv);c+=sc*(exp(-an*an*6e3)*6.+exp(-an*an*220.)*.35+exp(-an*18.)*.08);}
   else if(ty<5.5){vec3 aw=normalize(Q-uSun.xyz);vec2 td=normalize(vec2(dot(aw,U),dot(aw,W))+1e-4);float al0=dot(pp,td),al=max(al0,0.),pe=pp.x*td.y-pp.y*td.x+al*al*.6*(sv-.5),p2=pe-al*.25;
    c+=vec3(.75,.9,1.)*exp(-an*an*8e4)*3.+step(0.,al0)*exp(-al*(7.+4.*sv))*(vec3(.5,.75,1.)*exp(-pe*pe*9e3/(1.+al*40.))*.8+vec3(1.,.85,.6)*exp(-p2*p2*2.5e3/(1.+al*30.))*.35);}
   else{vec2 gq=pp*520.,gi=floor(gq),gf=fract(gq)-.2-.6*vec2(hsh(vec3(gi,1.)),hsh(vec3(gi,2.)));float h=hsh(vec3(gi,sv*31.)),fall=exp(-an*an*(160.+200.*sv));
    c+=mix(vec3(1.,.8,.55),vec3(.8,.88,1.),hsh(vec3(gi,7.)))*(step(1.-fall*.9,h)*exp(-dot(gf,gf)*14.)*1.6+fall*.1);}
  }}

#endif
#ifndef NOPL
 for(int j=0;j<uLoop.y;j++){int i=int(uPoA[j]+.5);float rq=uPG.x>.5?min(uPl[i].w,.3):uPl[i].w;vec3 dq=uPG.x>.5?uPM*d:d;if(rq>0.&&!(uPG.x>.5&&float(i)==uPk.w)&&dot(dq,uPl[i].xyz)>cos(min(3.*asin(min(rq,.999))+.004,3.14159))){float kd=uPkd[i];gGx=uGx[i];vec4 p=planet(dq,uPl[i].xyz,rq,uPa[i].rgb,uPb[i],uPa[i].a,kd,vec4(uPLd[i],dot(uPLd[i],uPLd[i])>.5?1.:0.));c=c*(1.-p.a)+p.rgb;m*=1.-p.a;}}
#endif
#ifdef ATM
 if(uOrb.x>0.){float R=uPG.x>.5?uPG.w:90000.,h=uOrb.y,cl=R+h,b=-d.y*cl,q=2.*R*h+h*h,disc=b*b-q;vec3 L=uSun.xyz;float sunEl=L.y;c*=1.-.85*smoothstep(-.1,.25,sunEl)*uPh.z;m*=1.-.85*smoothstep(-.1,.25,sunEl)*uPh.z;   // v1.26: under a day sky the stars go: the sun here is the planet's day, set from where you came down
  vec3 sunT=uSunC.rgb/max(max(uSunC.r,uSunC.g),max(uSunC.b,.05)),at=mix(uAir*mix(vec3(1.),sunT,.55),uOa,.25);float sunH=smoothstep(-.25,.25,L.y+.15);
  // the horizon: ground and sky both melt into one band of haze, brightest toward the sun, with a thin glow along the limb
  float yh=-sqrt(q)/cl,hzv=d.y-yh,sdh=pow(max(dot(normalize(vec3(d.x,0.,d.z)+1e-4),normalize(vec3(L.x,0.,L.z)+1e-4)),0.),3.);
  vec3 hcol=mix(at*at*.22,mix(at,vec3(.86,.89,.93),uSkT.x)*(.55+.45*sunH)*uSkT.y,sunH)+mix(vec3(1.,.55,.25),uSunC.rgb,.4)*sdh*(.15+.6*sunH)*(.4+.6*smoothstep(.35,-.05,L.y));
  float dens=uPG.x>.5?exp(-h/uSkT.w):1.;   // the air thins with height: at the top of the sky there is almost none
  gGx=uPk.w>-.5?uGx[int(uPk.w+.5)]:vec4(0);vec4 pp=uPG.x>.5?planet(uPM*d,uPM*uPD,uPG.y,uOa,uOb,0.,uPG.z,vec4(uPM*L,1.)):vec4(0.);
  if(b>0.&&disc>0.){float t=b-sqrt(disc);vec3 cc;
   if(uPG.x>.5){cc=pp.rgb;int kk=int(uPG.z+.5);
#ifndef NOGND
    {vec2 gq=d.xz*t+uOrb.zw;float d1=tn(vec3(gq*.00004,3.3)),d2=tn(vec3(gq*.00025,5.1)),d3=tn(vec3(gq*.0016,7.7)),det=d1*.5+d2*.33+d3*.17;vec2 gs=gq+normalize(L.xz+1e-4)*(220.+t*.004);float e2=tn(vec3(gs*.00025,5.1))*.6+tn(vec3(gs*.0016,7.7))*.4,shd=clamp(1.+((d2*.6+d3*.4)-e2)*3.2*(1.-smoothstep(.2,.9,L.y)*.5),.55,1.35);   // ground detail at three scales: it sharpens as you come down
     cc*=mix(1.,(.6+.8*det)*shd,1.-smoothstep(4e4,2.5e5,t));if(kk==2)cc*=1.-.12*smoothstep(.4,.9,sin(gq.x*.0021+d2*5.))*(1.-smoothstep(2e4,9e4,t));}
#endif
   float ca2=(kk==0?1.:kk==1?.5:kk==2?.25:kk==3?.65:kk==4?.75:kk==5?.5:kk==6?.4:0.),ct=12500.;
    if(kk==0&&h>ct+40.&&ca2>0.){float clc=R+h,bc=-d.y*clc,qc=clc*clc-(R+ct)*(R+ct),dc=bc*bc-qc;   // the cloud deck seen from above: the same pattern as its underside, lit from the sun
     if(bc>0.&&dc>0.){float tc=bc-sqrt(dc);vec2 qq=d.xz*tc+uOrb.zw;float nn=tn(vec3(qq*.00012,1.7))*.62+tn(vec3(qq*.0005,4.1))*.38;vec3 nsC=uPM*normalize(d*tc-uPD*(R+h));float cv=clamp(cloudD(nsC,1.)*1.1+(nn-.5)*.25,0.,1.)*(kk==0||kk==1||kk==7?0.:1.);float cvS=cloudD(normalize(nsC+uPM*L*.006),1.);
      vec3 ccl=mix(vec3(.96),at*1.2+.15,.22)*(.06+.95*smoothstep(-.12,.5,L.y));if(kk==0)ccl=mix(ccl,uOa*1.3+.1,.35);ccl*=.82+.18*tn(vec3(qq*.002,2.3));ccl*=clamp(.78+(cv-cvS)*1.6,.45,1.25)*(.8+.2*cv);
      ccl=mix(ccl,hcol,1.-exp(-tc/120000.));cc=mix(cc,ccl,cv);}}}
#ifdef NOGND
   else cc=mix(uOb,uOa,.5)*.6;
#else
   else{vec3 P=d*t,N=normalize(P+vec3(0,cl,0));vec2 s=P.xz+uOrb.zw;
   float big=tn(vec3(s*.000035,.3)),c1=tn(vec3(s*.00011+big*.6,1.7)),c2=tn(vec3(s*.0005,4.1));
   {float h0=smoothstep(.4,.85,big*.5+c1*.4+c2*.18);vec2 pv=d.xz/max(.18,dot(-d,N))*1400.*h0;s+=pv;big=tn(vec3(s*.000035,.3));c1=tn(vec3(s*.00011+big*.6,1.7));c2=tn(vec3(s*.0005,4.1));}
   float cov=smoothstep(.46,.8,big*.5+c1*.4+c2*.18),cov2=smoothstep(.46,.8,tn(vec3((s+L.xz*900.)*.000035,.3))*.5+tn(vec3((s+L.xz*900.)*.00011+big*.6,1.7))*.4+c2*.18);
   float ty=uOrb.x,ndl=smoothstep(-.12,.35,dot(N,L)),sh=clamp(1.-(cov2-cov)*3.2,.08,1.3),top=.35+.65*c2+.5*(cov-cov2);if(ty>1.5)cov*=.7;
   vec3 warm=mix(vec3(1.,.4,.13),vec3(1.),smoothstep(0.,.6,ndl)),lit=uSunC.rgb*warm*ndl*sh;
   float land=smoothstep(.47,.56,tn(vec3(s*.00006,11.))+.22*tn(vec3(s*.0004,12.))-.08),rg=tn(vec3(s*.0012,5.));
   vec3 band=mix(mix(uOb,uOa.zxy,smoothstep(.3,.7,tn(vec3(s.x*.000012,s.y*.00007,3.)))),uCE.rgb*.6,.3*smoothstep(.55,.8,tn(vec3(s*.00002,9.))));
   vec3 surf=ty<1.5?band:ty<2.5?mix(uOb*.45+vec3(0.,.03,.09),mix(uOa.yxz*.55,uOa,rg),land):mix(vec3(.7,.86,1.),uOa,.25)*(.55+.55*rg);
   if(ty>2.5)surf=mix(surf,vec3(.1,.5,.7),smoothstep(.035,0.,abs(tn(vec3(s*.0003,8.))-.5))*.7);
   vec3 gnd=surf*(lit*.85+at*.05);
   if(ty>1.5&&ty<2.5)gnd+=uSunC.rgb*pow(max(dot(reflect(d,N),L),0.),90.)*(1.-land)*1.6*ndl;
   vec3 ccol=mix(vec3(1.),uOa*.6+.4,.55)+(ty<1.5?(uCE.rgb-.4)*.35*sin(c1*9.+big*6.):vec3(0));
   cc=mix(gnd,ccol*top*(lit*.95+at*.07),cov);
   float gp=smoothstep(.6,.8,tn(vec3(s*.00022,7.)))*(1.-cov*.85)*(.35+.65*smoothstep(.3,.7,tn(vec3(s*.004,2.))));
   cc+=(ty<1.5?mix(uCE.rgb,vec3(1.,.72,.22),.7)*gp*(.5+1.2*(1.-ndl)):ty<2.5?vec3(1.,.75,.4)*gp*land*(smoothstep(.5,.1,ndl)*1.5+smoothstep(.05,-.4,sunEl)*1.8):vec3(.2,.7,1.)*gp*.15);
   cc+=uSunC.rgb*warm*pow(max(dot(reflect(d,N),L),0.),50.)*.3*cov*ndl;
   }
#endif
   float sd2=pow(max(dot(d,L),0.),4.);vec3 air=mix(at*at*1.3,vec3(1.,.5,.2),sd2*.6)*(.05+.22*sunH+1.2*sd2);
   if(uPG.x<.5)cc=mix(vec3(dot(cc,vec3(.33))),cc,1.45);float fg=1.-exp(-t/30000.*dens);cc=mix(cc,air,fg*.85);
   cc=mix(cc,hcol,smoothstep(-.09,0.,hzv)*.92*dens);                        // far ground dissolves into the horizon haze
   {float ah=abs(hzv);cc+=hcol*(exp(-ah*140.)*.55+exp(-ah*9.)*.12)*(1.-uPh.z)*dens;}
   cc=mix(cc,hcol,uPh.z);   // below the deck the real ground is drawn; what lies beyond it is haze
   c=cc;m=0.;}
  else{float bb=max(b,0.),alt=sqrt(max(cl*cl-bb*bb,0.))-R;
   c=c*(1.-pp.a)+pp.rgb;
   float g=uPG.x>.5?exp(-max(h,0.)/11000.)*1.4:exp(-max(alt,0.)/1500.)+.25*exp(-max(alt,0.)/7000.);c+=at*at*g*(.08+.3*sunH+1.6*pow(max(dot(d,L),0.),5.));
   float hz=max(mix(hzv,d.y,uPh.z),0.);c=mix(c,hcol,exp(-hz*26.)*(.9+.1*uPh.z)*dens);c+=hcol*(exp(-hz*140.)*.55+exp(-hz*9.)*.12)*(1.-uPh.z);m*=1.-exp(-hz*26.)*.9;
   if(uPG.x>.5&&uPh.z<1.){float dA=(1.-smoothstep(3500.,19500.,h))*(1.-uPh.z)*smoothstep(-.15,.1,L.y)*.9,yy=max(d.y-yh,0.);vec3 sky=mix(hcol,at*(.3+.48*sunH)*vec3(.72,.86,1.),smoothstep(0.,.55,yy));c=mix(c,sky+c*(1.-sunH)*.6,dA);m*=1.-dA*.8;}   // upper air: the black of space gives way to day sky as you come down toward the deck
   if(uPh.z>0.&&d.y>=0.){vec3 sky=mix(hcol,at*(uSkT.z+.48*sunH)*vec3(.72,.86,1.)*uSkT.y,smoothstep(0.,.55,d.y));c=mix(c,sky+c*(1.-sunH)*.6*smoothstep(0.,.12,d.y),uPh.z);}   // a day sky from below: pale at the horizon, deeper overhead; at night the stars come back
   if(uPh.z>0.&&d.y<0.){c=mix(c,hcol,uPh.z);m*=1.-uPh.z;}   // below the deck, everything under the level line is the far haze the ground fades into
   if(uPh.z>0.&&d.y>0.){float t=uPh.w/max(d.y,.03);vec2 q=d.xz*t+uOrb.zw;int k3=int(uPG.z+.5);float ca3=uPG.x<.5?.58:k3==0?1.:k3==1?.5:k3==2?.25:k3==3?.65:k3==4?.75:k3==5?.5:k3==6?.4:0.,cv=uPG.x<.5?smoothstep(1.-ca3,1.-ca3+.3,tn(vec3(q*.00012,1.7))*.62+tn(vec3(q*.0005,4.1))*.38):clamp(cloudD(uPM*normalize(d*t-uPD*(R+h)),1.)*1.1+.45*(tn(vec3(q*.00012,1.7))*.62+tn(vec3(q*.0005,4.1))*.38-.5)*.55,0.,1.)*step(.01,ca3)*(k3==0||uPG.x<.5?1.:0.);   // the deck seen from below: an uneven ceiling, darker underneath, lit by the sun
    vec3 cu=mix(vec3(.82,.84,.88),at,.3)*(.24+.63*sunH)+uSunC.rgb*pow(max(dot(d,L),0.),6.)*.5*sunH;float fd=smoothstep(0.,.18,d.y)*(1.-exp(-1.5e4/t));c=mix(c,cu,cv*fd*uPh.z*.92);m*=1.-cv*fd*uPh.z*.92;}}   // haze above the horizon, and the glow along it
 }
#endif
 o=vec4(c,m);}`;

// baked once into a cubemap: R, G two cloud layers, B dark dust lanes, A bright filaments
const BAKE_F = `#version 300 es
precision highp float;in vec2 vU;uniform vec3 uFa,uRa,uUa,uSeed;uniform vec4 uSty;out vec4 o;
float hsh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
void main(){vec2 n=vU*2.-1.;vec3 d=normalize(uFa+uRa*n.x+uUa*n.y)+uSeed;
 vec3 w=(vec3(fbm(d*2.+3.),fbm(d*2.+11.),fbm(d*2.+19.))-.5)*(0.55+uSty.w*1.35);w+=(vec3(n3(d*2.6+w*1.7+uSeed),n3(d*2.4+w.yzx*1.8+uSeed.yxy+4.),n3(d*2.1+w.zxy+uSeed.z+9.))-.5)*(0.7+uSty.y*1.4);
 float sc=uSty.x,cv=uSty.y;                                                                // this place's nebula: scale and coverage
 float r=smoothstep(.3-cv,.8-cv,fbm(d*1.7*sc+w*1.6));
 float g=smoothstep(.38-cv,.85-cv,fbm(d*2.2*sc+17.+w.yzx*1.8));
 float b=smoothstep(.5-cv*.6,.78-cv*.6,fbm(d*3.4*sc+31.+w.zxy*2.4))*(.5+uSty.w);
 // a few long filaments: three level curves of a smooth, gently warped field
 vec3 q1=d*.9+vec3(n3(d*.7+3.),n3(d*.7+13.),n3(d*.7+23.))*1.5;
 float phi=n3(q1+50.)*.7+n3(q1*2.+9.)*.3,den=smoothstep(.45,.8,n3(d*1.2+w*.6+7.)*.7+n3(q1*1.7+31.)*.4),core=exp(-(phi-.5)*(phi-.5)*1400.);
 float br=smoothstep(.35,.65,n3(d*4.+w*2.+70.));                                         // filaments come and go along their length
 float a=clamp((exp(-(phi-.5)*(phi-.5)*260.)+.5*exp(-(phi-.36)*(phi-.36)*200.))*den*br,0.,1.);
 o=vec4(r,g,b,clamp(a*uSty.z,0.,1.));}`;

// post: one shader blurs both down and up the bloom chain
const BLUR_F = `#version 300 es
precision highp float;uniform sampler2D uH;uniform vec2 uPx;in vec2 vU;out vec4 o;
void main(){vec4 d=uPx.xyxy*vec4(-1,-1,1,1);
 o=min(.25*(texture(uH,vU+d.xy)+texture(uH,vU+d.zy)+texture(uH,vU+d.xw)+texture(uH,vU+d.zw)),vec4(60.));}`;
// star shafts: march toward the sun, gathering bright sky; alpha is 0 wherever something solid is in the way
const RAY_F = `#version 300 es
precision highp float;uniform sampler2D uH;uniform vec3 uSunS;in vec2 vU;out vec4 o;
void main(){vec2 dl=(uSunS.xy-vU)/float(NS)*.92;
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec2 p=vU+dl*j;vec3 acc=vec3(0);float w=1.;
 for(int i=0;i<NS;i++){vec4 s=texture(uH,p);float l=max(max(s.r,s.g),s.b);
  acc+=min(s.rgb,vec3(8.))*max(s.a,0.)*smoothstep(.9,4.,l)*w;w*=.976;p+=dl;}
 o=vec4(acc/float(NS)*uSunS.z,1);}`;
const COMP_F = HD + `
uniform sampler2D uH,uB,uR;uniform sampler3D uGr;uniform vec4 uGp,uSt,uQ[8],uPk[3];uniform sampler2D uDp,uAO;uniform vec3 uGh;uniform vec2 uPx,uJc;uniform vec3 uFl,uJ,uFc;uniform vec4 uFx,uFy,uFz,uHt;uniform float uFs;in vec2 vU;out vec4 o;
#define ZN .4
#define ZF 4e5
float lzf(float d){d=d*2.-1.;return 2.*ZN*ZF/(ZF+ZN-d*(ZF-ZN));}
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 q=vU-.5;float bs=uCA.w;bool pp=uHt.z<0.;float vs=abs(uHt.z);
 vec2 of=q*dot(q,q)*((.004+.05*bs)*uFx.x*uQ[2].x)*mix(1.,smoothstep(.2,.85,length(q)*1.6)*1.4,uPk[1].x),hd=vec2(0);   /* v2.13 lab: edge-only fringing and its amount (1 and 0 when off: the same as before) */
 if(uHt.x+uHt.y>.001){float hz=(uHt.x+uHt.y*.6)*vs;hd=vec2(sin(vU.y*83.+uHt.w*21.)+sin(vU.y*37.-uHt.w*13.),cos(vU.x*71.-uHt.w*19.)+sin(vU.x*29.+uHt.w*9.))*.0011*hz*smoothstep(.0,.35,length(q));}   // heat shimmer
 vec3 c=vec3(texture(uH,vU+of+hd).r,texture(uH,vU+hd).g,texture(uH,vU-of+hd).b);
 vec2 mv=uFx.zw+q*dot(q,q)*uFs;                               // motion blur: the turn, plus speed streaming past the edges
 if(texture(uH,vU).a>-.5&&dot(mv,mv)>2e-7){float jt=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));vec3 mb=c,c0=c;for(int i=1;i<7;i++){vec2 u=vU+mv*(float(i)-jt)/6.;vec4 sg=texture(uH,u);mb+=sg.a<-.5?c0:vec3(texture(uH,u+of).r,sg.g,texture(uH,u-of).b);}c=mb/7.;}   // the cabin is not moving relative to you: it stays sharp
 vec2 qj=vU-uJc;   // the jump is centred on the point dead ahead of the ship, projected for this eye: in a headset both eyes agree, so the tunnel has depth
 if(uJ.x>0.){vec3 ac=vec3(0);for(int i=0;i<12;i++){float t=float(i)/12.;ac+=texture(uH,uJc+qj*(1.-uJ.x*.6*t)).rgb*(1.-.5*t);}c=mix(c,ac/8.*(1.+uJ.x),uJ.x);}
 float zc=1e9;vec3 vd0=vec3(0,0,-1);
 if(uPk[0].w>0.){float dd=texture(uDp,vU).r;zc=dd>.99999?1e9:lzf(dd);vd0=normalize(uRt.xyz*mix(uRt.w,uFw.w,vU.x)+uUp.xyz*mix(uUp.w,uVel.w,vU.y)+uFw.xyz);   /* v2.13 lab: the depth pack, in the demo's order: occlusion, far focus, haze */
  if(uPk[0].x>0.&&zc<uPk[1].z){vec2 e2=uPx*3.;float a=(texture(uAO,vU).r+texture(uAO,vU+e2).r+texture(uAO,vU-e2).r+texture(uAO,vU+vec2(e2.x,-e2.y)).r+texture(uAO,vU+vec2(-e2.x,e2.y)).r)*.2;c*=mix(1.,a,uPk[0].x*(1.-smoothstep(uPk[1].z*.5,uPk[1].z,zc)));}
  if(uPk[0].z>0.&&zc<1e8){float coc=clamp((zc-uPk[2].x)/uPk[2].x,0.,1.)*uPk[0].z;if(coc>.02){float ar=uPx.y/uPx.x;vec3 sb=c;for(int i=0;i<8;i++){float a=float(i)*.7854+.3;vec2 oo=vec2(cos(a)*ar,sin(a))*coc*(.004+.003*float(i&1));sb+=texture(uH,vU+oo).rgb;}c=mix(c,sb/9.,clamp(coc*1.5,0.,1.));}}
  if(uPk[0].y>0.&&zc<1e8){float f=1.-exp(-zc*uPk[1].w);vec3 hz=mix(vec3(.55,.68,.9),uSunC.rgb*.8+vec3(.2),.25)*(.3+.7*clamp(dot(c,vec3(.33))*2.,0.,1.));c=mix(c,hz*dot(c,vec3(.33))*1.4+hz*.05,f*uPk[0].y*.55);c+=uSunC.rgb*pow(max(dot(vd0,uSun.xyz),0.),5.)*f*uPk[0].y*.3;}}
 vec4 e=uPx.xyxy*vec4(-5,-5,5,5);
 {vec3 gw=(texture(uB,vU).rgb*.03+.25*(texture(uR,vU+e.xy)+texture(uR,vU+e.zy)+texture(uR,vU+e.xw)+texture(uR,vU+e.zw)).rgb)*uFy.y*uQ[1].z;   // glow and sun rays (the lab scales them; 1 when off)
  if(uQ[1].w>0.){float gl=dot(gw,vec3(.33));gw*=gl>1e-4?max(gl-uQ[1].w*.1,0.)/gl:0.;}c+=gw;}
 if(uQ[4].z>0.){vec3 hb=texture(uB,vU).rgb;c+=hb*vec3(1.,.36,.12)*uQ[4].z*.035;}   /* v2.14 lab: halation, a warm halo round bright light */
 if(uQ[4].y>0.){vec3 st=vec3(0);for(int i=1;i<4;i++){float f=float(i)*uQ[5].x*.03,wt=1.-float(i)/4.;st+=(texture(uB,vU+vec2(f,0.)).rgb+texture(uB,vU-vec2(f,0.)).rgb)*wt;}c+=st*vec3(.3,.55,1.)*uQ[4].y*.012;}   /* v2.14 lab: anamorphic streaks, blue and horizontal 
 if(uQ[3].y>0.&&uJ.y<=0.&&texture(uH,vU).a>-.5){vec3 bl=.25*(texture(uH,vU+vec2(uPx.x,0.)).rgb+texture(uH,vU-vec2(uPx.x,0.)).rgb+texture(uH,vU+vec2(0.,uPx.y)).rgb+texture(uH,vU-vec2(0.,uPx.y)).rgb);vec3 d0=texture(uH,vU).rgb-bl;float lc=max(abs(d0.r),max(abs(d0.g),abs(d0.b)))/(dot(c,vec3(.33))+.05);c+=clamp(d0,-c*.5-.01,c*.5+.01)*uQ[3].y*(1.-uPk[1].y*smoothstep(.1,.5,lc));}   /* v2.13 lab: sharpen that eases off where contrast is already high */
 if(uFl.z>0.){vec2 sv=vU-uFl.xy,g1=vU-mix(uFl.xy,1.-uFl.xy,.62),g2=vU-(1.-uFl.xy);float vis=uFl.z*uPk[2].y*max(texture(uH,clamp(uFl.xy,.002,.998)).a,0.);
  c+=vis*uSunC.rgb*(vec3(.45,.65,1.)*exp(-abs(sv.y)*110.)*exp(-abs(sv.x)*3.2)*.22+vec3(.6,.8,1.)*exp(-dot(g1,g1)*700.)*.035+vec3(1.,.7,.5)*smoothstep(.012,0.,abs(length(g2)-.11))*.02);}
 if(uJ.y>0.){vec2 qa=qj*vec2(uPx.y/uPx.x,1.);float r=length(qa),a=atan(qa.y,qa.x),z=.22/(r+.03)+uJ.z*5.;
  float ag=(a+3.1416)*52.,id=floor(ag),af=fract(ag)-.5,h=h1(id),h2=h1(id+91.),ln=exp(-af*af*(10.+30.*h2));
  float s=(pow(fract(z*(.25+h*.9)+h2*9.),6.)*step(.3,h)+.3*pow(fract(z*(.6+h2)+h*5.),10.))*ln;
  float sw=texture(uNz,vec3(cos(a)*.35,sin(a)*.35,z*.06)).r;
  vec3 tc=mix(uCE.rgb,vec3(.35,.6,1.),.6)*(s*smoothstep(.03,.45,r)*4.+sw*sw*r*.9)+vec3(.9,.95,1.)*exp(-r*r*90.)*(1.+.4*sin(uJ.z*40.))+c*.25;
  c=mix(c,tc*uGh,uJ.y);}
 if(uFz.x>0.){vec2 vq=q*vec2(uPx.y/uPx.x,1.)*vec2(.92,1.);float rim=length(vq*vec2(.9,1.3)+vec2(0.,.1))-.8;   // the visor: a tinted rim where the glass curves away, a faint line on its edge
  float gm=smoothstep(-.02,.06,rim)*uFz.x;vec2 rq=vU-q*.035*gm;vec3 bent=texture(uH,rq).rgb;
  c=mix(c,bent*vec3(.55,.62,.7),gm*.8);c+=vec3(.55,.75,1.)*exp(-abs(rim-.005)*320.)*.01*uFz.x;
  c+=vec3(.6,.8,1.)*smoothstep(.55,1.,1.-vU.y)*smoothstep(.2,.9,abs(q.x)*2.)*.012*uFz.x;}
 c*=.85*(1.-dot(q,q)*1.15*uFy.z);                           // vignette
 if(uFy.w>0.){float hy=uFy.w;c=mix(c,vec3(dot(c,vec3(.3,.5,.2))),hy*.7);c*=1.-hy*smoothstep(.12,.75,length(q*vec2(1.25,1.)));c*=1.-hy*.25*(.5+.5*sin(uSun.w*4.));}   // hypoxia: colour drains, sight closes in, a slow pulse
 c=pow(aces(c*uQ[0].x),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),uPk[2].z);c*=mix(vec3(.9,.98,1.1),vec3(1.),smoothstep(0.,.5,dot(c,vec3(.33))));   // exposure 1 and filmic .55 unless the lab changes them
 if(uQ[0].w>0.){float lu=dot(c,vec3(.3,.5,.2));c=mix(vec3(lu),c,uQ[0].z);c=(c-.5)*uQ[0].y+.5;c*=vec3(1.+.1*uQ[1].x-.04*uQ[1].y,1.+.08*uQ[1].y,1.-.1*uQ[1].x-.04*uQ[1].y);c=max(c,0.);}   /* v2.13 lab: saturation, contrast, temperature, tint */
 if(uGp.x>0.)c=mix(c,texture(uGr,clamp(c,0.,1.)*(15./16.)+.5/16.).rgb,uGp.x);   /* v2.13 lab: the learned grade, one lookup in a 16 cubed table */
 if(uSt.x>0.){vec3 c0=c;vec2 ex=uPx*uQ[3].w;   /* v2.13 lab: cel shade, flat light bands and a dark outline where the light changes sharply */
  float l1=log2(1.+dot(texture(uH,vU+vec2(ex.x,0.)).rgb,vec3(.3,.5,.2))),l2=log2(1.+dot(texture(uH,vU-vec2(ex.x,0.)).rgb,vec3(.3,.5,.2))),l3=log2(1.+dot(texture(uH,vU+vec2(0.,ex.y)).rgb,vec3(.3,.5,.2))),l4=log2(1.+dot(texture(uH,vU-vec2(0.,ex.y)).rgb,vec3(.3,.5,.2)));
  float ed=smoothstep(.07,.3,abs(l1-l2)+abs(l3-l4)),lm=dot(c,vec3(.3,.5,.2)),b=lm*uQ[3].z,fb=floor(b),q=(fb+smoothstep(.35,.65,b-fb))/uQ[3].z;
  c*=(q+.015)/(lm+.015);c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.22);c*=1.-ed*uQ[4].x*(1.-.5*smoothstep(.6,1.,lm));c=mix(c0,clamp(c,0.,1.),uSt.x);}
 c*=1.-.045*step(fract(gl_FragCoord.y/3.),.34)*uFy.x;                // faint scanlines: the view as a screen
 if(uQ[4].w>0.){float hv=uQ[4].w,bn=exp(-pow(fract(vU.y*.6-TIME*.07)-.5,2.)*260.);c=mix(c,c*vec3(.82,1.04,1.18),.45*hv);c*=1.-.07*hv*step(.5,fract(gl_FragCoord.y*.5));c+=vec3(.15,.55,1.)*(bn*.07+smoothstep(.3,.75,length(q))*.05)*hv;}   /* v2.14 lab: holographic visor: cool tint, fine lines, a slow scan band, cyan at the edges */
 c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+TIME*61.,vec2(.06711056,.00583715))))-.5)*(1./160.+uFx.y*(.6-.45*dot(c,vec3(.33))));
 c=mix(c,uFc,uCB.w);
 // v1.45: re-entry as a plasma sheath round the canopy: gold at the leading edge, orange, then dark red at the rim, streaks flowing back;
 // at the switch the whole canopy lights up for a moment (that is when the planet-side view takes over)
 if(pp&&uHt.x+uHt.y>.001){c*=1.+vec3(.22,.06,-.06)*uHt.x*vs;c=mix(c,c*vec3(1.2,.95,.8)+vec3(.08,.04,.01),clamp(uHt.y,0.,1.)*.35);}
 else if(uHt.x+uHt.y>.001){vec2 q=vU*2.-1.;q.x*=uPx.y/uPx.x;float r=length(q),an=atan(q.y,q.x),hv=uHt.x*vs;
  float sh=smoothstep(mix(.2,-.5,hv*hv),1.3,r),st=.6+.4*sin(an*21.+uHt.w*7.+sin(an*5.+uHt.w)*2.5)*smoothstep(.35,1.,r);
  vec3 pc=mix(mix(vec3(1.,.84,.55),vec3(1.,.5,.17),smoothstep(.35,.85,r)),vec3(.42,.11,.04),smoothstep(.85,1.45,r));
  float a=clamp(hv*sh*st*1.3,0.,1.);c=c*(1.-a*.6)+pc*a*1.15;
  c=mix(c,mix(vec3(1.,.86,.6),pc,.35)*1.05,clamp(smoothstep(0.,.5,uHt.y),0.,.97));}
 o=vec4(c,1);}`;
// v2.13 lab: half-resolution ambient occlusion from the depth texture (demo 1.07): 10 golden-angle samples, nothing past 1500 m
const AO_F = `#version 300 es
precision highp float;uniform sampler2D uDp;uniform vec4 uA;in vec2 vU;out vec4 o;
float lz(vec2 u){float d=texture(uDp,u).r*2.-1.;return 2.*.4*4e5/(4e5+.4-d*(4e5-.4));}
void main(){float z=lz(vU);if(z>uA.y){o=vec4(1);return;}
 float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float a0=j*6.2832;
 float rv=uA.x/z*uA.z,occ=0.;
 for(int i=0;i<10;i++){float a=a0+float(i)*2.39996,r=(float(i)+.5)/10.;vec2 of=vec2(cos(a)*uA.w,sin(a))*r*rv;
  float dz=z-lz(vU+of),bi=.012*z+.04;occ+=step(bi,dz)*(1.-smoothstep(uA.x,uA.x*3.,dz))*(1.-.5*r);}
 o=vec4(clamp(1.-occ*.16,0.,1.),0,0,1);}`;
// ============================================================================
// Textures built at start-up
// ============================================================================
// tileable 3D noise: R = value, GBA = its gradient (for bump mapping without extra taps)
function noiseTex() {
  const S = 64, v = new Float32Array(S * S * S);
  rs = 4242;
  for (const [P, amp] of [[4, .5], [8, .28], [16, .15], [32, .07]]) {
    const g = new Float32Array(P * P * P); for (let i = 0; i < g.length; i++) g[i] = rnd();
    const k = P / S;
    for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o++) {
      const X = x * k, Y = y * k, Z = z * k, xi = X | 0, yi = Y | 0, zi = Z | 0, x1 = (xi + 1) % P, y1 = (yi + 1) % P, z1 = (zi + 1) % P;
      let fx = X - xi, fy = Y - yi, fz = Z - zi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
      const G = (a, b, c) => g[(c * P + b) * P + a];
      const lo = (G(xi, yi, zi) * (1 - fx) + G(x1, yi, zi) * fx) * (1 - fy) + (G(xi, y1, zi) * (1 - fx) + G(x1, y1, zi) * fx) * fy;
      const hi = (G(xi, yi, z1) * (1 - fx) + G(x1, yi, z1) * fx) * (1 - fy) + (G(xi, y1, z1) * (1 - fx) + G(x1, y1, z1) * fx) * fy;
      v[o] += amp * (lo + (hi - lo) * fz);
    }
  }
  const d = new Uint8Array(S * S * S * 4), at = (x, y, z) => v[(((z + S) % S) * S + (y + S) % S) * S + (x + S) % S], c8 = (f) => Math.max(0, Math.min(255, f * 255));
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) {
    d[o] = c8((at(x, y, z) - .5) * 1.7 + .5);
    d[o + 1] = c8(.5 + (at(x + 1, y, z) - at(x - 1, y, z)) * 5);
    d[o + 2] = c8(.5 + (at(x, y + 1, z) - at(x, y - 1, z)) * 5);
    d[o + 3] = c8(.5 + (at(x, y, z + 1) - at(x, y, z - 1)) * 5);
  }
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, t);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, S, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
}
let NEB = null;
function bakeNebula(seed) {
  const S = Q.cube;
  if (!NEB) {
    NEB = { t: gl.createTexture(), p: prog(TRI_V, BAKE_F), f: gl.createFramebuffer() };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, NEB.t);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(S) + 1, gl.RGBA8, S, S);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  const p = NEB.p;
  gl.useProgram(p.p); gl.uniform3f(p.u.uSeed, seed[0], seed[1], seed[2]); { const st = (SYS && SYS.sty) || [1, 0, 1, .5]; gl.uniform4f(p.u.uSty, st[0], st[1], st[2], st[3]); }
  gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, NEB.t);
  gl.bindFramebuffer(gl.FRAMEBUFFER, NEB.f); gl.viewport(0, 0, S, S); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const D = [[1, 0, 0, 0, 0, -1, 0, -1, 0], [-1, 0, 0, 0, 0, 1, 0, -1, 0], [0, 1, 0, 1, 0, 0, 0, 0, 1], [0, -1, 0, 1, 0, 0, 0, 0, -1], [0, 0, 1, 1, 0, 0, 0, -1, 0], [0, 0, -1, -1, 0, 0, 0, -1, 0]];
  for (let i = 0; i < 6; i++) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, NEB.t, 0);
    const d = D[i]; gl.uniform3f(p.u.uFa, d[0], d[1], d[2]); gl.uniform3f(p.u.uRa, d[3], d[4], d[5]); gl.uniform3f(p.u.uUa, d[6], d[7], d[8]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
}

// ============================================================================
// Meshes: 8 floats per vertex (position, normal, uv), all built from maths
// ============================================================================
function mesh(V, I) {
  const m = { vb: gl.createBuffer(), ib: gl.createBuffer(), n: I.length };
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  return m;
}
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a flat-shaded polygon (triangle fan); u = one uv.x per corner
function face(V, I, pts, u, uy = 0) {
  const a = pts[0], b = pts[1], c = pts[2], n = nrm(crs([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])), s = V.length / 8;
  pts.forEach((p, i) => V.push(p[0], p[1], p[2], n[0], n[1], n[2], u[i], uy));
  for (let i = 1; i < pts.length - 1; i++) I.push(s, s + i, s + i + 1);
}
// the same box with every edge and corner cut back: 6 faces, 12 edge bevels, 8 corner facets. Used for everything in the cabin.
function rbox(V, I, c, ax, ay, az, u = 0, uy = 0) {           // a box whose edges and corners are cut back and shaded smooth, so it reads as rounded
  const A = [ax, ay, az], h = A.map((v) => Math.hypot(v[0], v[1], v[2])), e = A.map((v, i) => v.map((q) => q / (h[i] || 1))), mn = Math.min(h[0], h[1], h[2]), r = Math.min(.07, mn * .42);
  if (mn < .012) return box(V, I, c, ax, ay, az, u, uy);
  const P = (l) => [c[0] + e[0][0] * l[0] + e[1][0] * l[1] + e[2][0] * l[2], c[1] + e[0][1] * l[0] + e[1][1] * l[1] + e[2][1] * l[2], c[2] + e[0][2] * l[0] + e[1][2] * l[1] + e[2][2] * l[2]];
  const W = (d) => [e[0][0] * d[0] + e[1][0] * d[1] + e[2][0] * d[2], e[0][1] * d[0] + e[1][1] * d[1] + e[2][1] * d[2], e[0][2] * d[0] + e[1][2] * d[1] + e[2][2] * d[2]];
  const out = (L, Ns, d) => { let p = L.map(P), n = Ns.map(W); const a = p[0], b = p[1], q = p[2], fn = crs([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [q[0] - a[0], q[1] - a[1], q[2] - a[2]]), D = W(d);
    if (fn[0] * D[0] + fn[1] * D[1] + fn[2] * D[2] < 0) { p = p.reverse(); n = n.reverse(); }
    const s = V.length / 8; p.forEach((pp, i) => V.push(pp[0], pp[1], pp[2], n[i][0], n[i][1], n[i][2], u, uy)); for (let i = 1; i < p.length - 1; i++) I.push(s, s + i, s + i + 1); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, q = (a + 2) % 3;
    for (const s of [-1, 1]) { const d = [0, 0, 0]; d[a] = s; const L = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sb, sq]) => { const l = [0, 0, 0]; l[a] = s * h[a]; l[b] = sb * (h[b] - r); l[q] = sq * (h[q] - r); return l; }); out(L, L.map(() => d), d); }
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) { const mk = (ia, ib, sq) => { const l = [0, 0, 0]; l[a] = sa * (h[a] - (ia ? r : 0)); l[b] = sb * (h[b] - (ib ? r : 0)); l[q] = sq * (h[q] - r); return l; }, da = [0, 0, 0], db = [0, 0, 0], d = [0, 0, 0]; da[a] = sa; db[b] = sb; d[a] = sa; d[b] = sb;
      out([mk(0, 1, -1), mk(0, 1, 1), mk(1, 0, 1), mk(1, 0, -1)], [da, da, db, db], d); }
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) out([[sx * h[0], sy * (h[1] - r), sz * (h[2] - r)], [sx * (h[0] - r), sy * h[1], sz * (h[2] - r)], [sx * (h[0] - r), sy * (h[1] - r), sz * h[2]]], [[sx, 0, 0], [0, sy, 0], [0, 0, sz]], [sx, sy, sz]);
}
// a rounded-rectangle panel: front and back faces with true round corners, and a side band shaded smooth
function rpan(V, I, C, R, U, hx, hy, hz, rad, m, part = 0, seg = 5) {
  const Fw = nrm(crs(R, U)), O = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1.5708], [-1, -1, 3.1416], [1, -1, 4.7124]]) for (let i = 0; i <= seg; i++) { const g = a0 + i / seg * 1.5708; O.push([sx * (hx - rad) + Math.cos(g) * rad, sy * (hy - rad) + Math.sin(g) * rad, Math.cos(g), Math.sin(g)]); }
  const W = (x, y, z) => [C[0] + R[0] * x + U[0] * y + Fw[0] * z, C[1] + R[1] * x + U[1] * y + Fw[1] * z, C[2] + R[2] * x + U[2] * y + Fw[2] * z], N2 = (nx, ny) => [R[0] * nx + U[0] * ny, R[1] * nx + U[1] * ny, R[2] * nx + U[2] * ny];
  let s = V.length / 8; for (const o of O) { const p = W(o[0], o[1], hz); V.push(p[0], p[1], p[2], Fw[0], Fw[1], Fw[2], m, part); } for (let i = 1; i < O.length - 1; i++) I.push(s, s + i, s + i + 1);
  s = V.length / 8; for (const o of O) { const p = W(o[0], o[1], -hz); V.push(p[0], p[1], p[2], -Fw[0], -Fw[1], -Fw[2], m, part); } for (let i = 1; i < O.length - 1; i++) I.push(s, s + i + 1, s + i);
  for (let i = 0; i < O.length; i++) { const o = O[i], q = O[(i + 1) % O.length], s2 = V.length / 8, no = N2(o[2], o[3]), nq = N2(q[2], q[3]);
    for (const [pt, nn] of [[W(o[0], o[1], hz), no], [W(o[0], o[1], -hz), no], [W(q[0], q[1], -hz), nq], [W(q[0], q[1], hz), nq]]) V.push(pt[0], pt[1], pt[2], nn[0], nn[1], nn[2], m, part);
    I.push(s2, s2 + 1, s2 + 2, s2, s2 + 2, s2 + 3); }
}
// a turned part: a profile of [height, radius] spun round a vertical axis, shaded smooth, capped on top
function lathe(V, I, cx, cz, prof, n, m, part = 0) {
  const s0 = V.length / 8, NR = prof.length;
  for (let j = 0; j < NR; j++) { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(NR - 1, j + 1)], dr = b[1] - a[1], dy = b[0] - a[0], l = Math.hypot(dr, dy) || 1, nr = dy / l, ny = -dr / l;
    for (let k = 0; k < n; k++) { const g = k / n * 6.2832, co = Math.cos(g), si = Math.sin(g); V.push(cx + co * prof[j][1], prof[j][0], cz + si * prof[j][1], co * nr, ny, si * nr, m, part); } }
  for (let j = 0; j < NR - 1; j++) for (let k = 0; k < n; k++) { const k2 = (k + 1) % n, a = s0 + j * n + k, b = s0 + j * n + k2, c = s0 + (j + 1) * n + k2, d = s0 + (j + 1) * n + k; I.push(a, d, c, a, c, b); }
  const top = prof[NR - 1], sc = V.length / 8; V.push(cx, top[0], cz, 0, 1, 0, m, part);
  for (let k = 0; k < n; k++) { const g = k / n * 6.2832; V.push(cx + Math.cos(g) * top[1], top[0], cz + Math.sin(g) * top[1], 0, 1, 0, m, part); }
  for (let k = 0; k < n; k++) I.push(sc, sc + 1 + (k + 1) % n, sc + 1 + k);
}
// a box from a centre and three half-extent axes
function box(V, I, c, ax, ay, az, u = 0, uy = 0) {
  const P = (i, j, k) => [c[0] + ax[0] * i + ay[0] * j + az[0] * k, c[1] + ax[1] * i + ay[1] * j + az[1] * k, c[2] + ax[2] * i + ay[2] * j + az[2] * k], uu = [u, u, u, u];
  face(V, I, [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], uu, uy); face(V, I, [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], uu, uy);
  face(V, I, [P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], uu, uy); face(V, I, [P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)], uu, uy);
  face(V, I, [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], uu, uy); face(V, I, [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], uu, uy);
}

// asteroid shapes: three families of lumps and craters, plus two angular fracture shards (a blob cut by random planes).
// The same functions root crystals and tendrils on the surface.
const CR = [[], [], []], PLN = [[], []];
for (let v = 0; v < 3; v++) { rs = 99 + v * 7; for (let i = 0; i < [9, 5, 15][v]; i++) { const d = nrm([rnd() - .5, rnd() - .5, rnd() - .5]); CR[v].push(d[0], d[1], d[2], .05 + .22 * rnd() * rnd(), .5 + .5 * rnd()); } }
for (let v = 0; v < 2; v++) { rs = 55 + v; for (let i = 0; i < 12; i++) { const d = nrm([rnd() - .5, rnd() - .5, rnd() - .5]); PLN[v].push(d[0], d[1], d[2], .45 + .5 * rnd()); } }
function rockR(v, x, y, z) {
  const f = [1.25, .95, 1.6][v], c = CR[v];
  let r = 1 + [.62, .95, .36][v] * (noise(x * f + 7, y * f, z * f, 91 + v * 10) - .5) + .26 * (noise(x * 3.1, y * 3.1, z * 3.1, 92 + v * 10) - .5) + .09 * (noise(x * 8, y * 8, z * 8, 93) - .5);
  if (v === 1) r *= .82 + .4 * x * x;                                         // the long, lumpy family
  for (let i = 0; i < c.length; i += 5) {
    const d = 1 - (x * c[i] + y * c[i + 1] + z * c[i + 2]), w = c[i + 3];
    if (d < w * 1.3) { const t = d / w; r += t < 1 ? -w * .55 * c[i + 4] * (1 - t * t) : w * .12 * (1 - (t - 1) / .3) * ((t - 1) / .3) * 4; }
  }
  return r;
}
function shardR(v, x, y, z) {
  const p = PLN[v]; let r = 1.5;
  for (let i = 0; i < p.length; i += 4) { const d = x * p[i] + y * p[i + 1] + z * p[i + 2]; if (d > .05) { const q = p[i + 3] / d; if (q < r) r = q; } }
  return r * (1 + .06 * (noise(x * 6, y * 6, z * 6, 95) - .5));
}
function rockMesh(sub, fn) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
  let f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  for (let s = 0; s < sub; s++) {
    const m = new Map(), nf = [];
    const mid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = m.get(k); if (i == null) { i = v.length / 3; v.push(v[a * 3] + v[b * 3], v[a * 3 + 1] + v[b * 3 + 1], v[a * 3 + 2] + v[b * 3 + 2]); m.set(k, i); } return i; };
    for (let i = 0; i < f.length; i += 3) { const a = f[i], b = f[i + 1], c = f[i + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); nf.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); }
    f = nf;
  }
  const n = v.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), V = [];
  for (let i = 0; i < n; i++) { const d = nrm([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]), r = fn(d[0], d[1], d[2]); P[i * 3] = d[0] * r; P[i * 3 + 1] = d[1] * r; P[i * 3 + 2] = d[2] * r; }
  for (let i = 0; i < f.length; i += 3) {
    const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3;
    const x = crs([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
    for (const o of [a, b, c]) { N[o] += x[0]; N[o + 1] += x[1]; N[o + 2] += x[2]; }
  }
  for (let i = 0; i < n; i++) { const m = nrm([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]); V.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], m[0], m[1], m[2], 0, 0); }
  return mesh(V, f);
}
// a cluster of hexagonal crystal shards, uv.x = height along the shard
function crystalMesh() {
  const V = [], I = []; rs = 777;
  for (let c = 0; c < 7; c++) {
    const tl = c ? .3 + .6 * rnd() : 0, az = rnd() * 6.283, len = c ? .45 + .75 * rnd() : 1.5, rad = c ? .06 + .06 * rnd() : .13;
    const a = [Math.sin(tl) * Math.cos(az), Math.cos(tl), Math.sin(tl) * Math.sin(az)], u = nrm(crs(a, [.3, .1, .9])), w = crs(a, u);
    const pt = (i, h, r) => { const g = i * 1.0472; return [a[0] * h + (u[0] * Math.cos(g) + w[0] * Math.sin(g)) * r, a[1] * h + (u[1] * Math.cos(g) + w[1] * Math.sin(g)) * r, a[2] * h + (u[2] * Math.cos(g) + w[2] * Math.sin(g)) * r]; };
    const tip = [a[0] * len, a[1] * len, a[2] * len];
    for (let i = 0; i < 6; i++) {
      face(V, I, [pt(i, 0, rad * .8), pt(i + 1, 0, rad * .8), pt(i + 1, len * .78, rad), pt(i, len * .78, rad)], [0, 0, .78, .78]);
      face(V, I, [pt(i, len * .78, rad), pt(i + 1, len * .78, rad), tip], [.78, .78, 1]);
    }
  }
  return mesh(V, I);
}
// jellyfish: a bell (uv.x 0 crown .. 1 rim, uv.y around) and trailing ribbons (uv.x 1..2 along, uv.y a random phase)
function jellyMesh() {
  const V = [], I = [], A = 12, R = 6;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
    const t = j / R, ph = t * 1.75, g = i / A * 6.283, r = Math.pow(Math.sin(Math.min(ph, 1.57)), .8) * (ph > 1.57 ? 1 - (ph - 1.57) * .9 : 1), y = Math.cos(ph) * .75;
    const p = [Math.cos(g) * r, y, Math.sin(g) * r], n = nrm([p[0], p[1] + .25, p[2]]);
    V.push(p[0], p[1], p[2], n[0], n[1], n[2], t, i / A);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  rs = 31;
  for (let k = 0; k < 11; k++) {
    const arm = k > 7, g = k * .785 + rnd(), r0 = arm ? .18 : .78, len = arm ? 1.6 + rnd() : 2.6 + 2.2 * rnd(), wd = arm ? .1 : .035, ph = rnd(), S = 7, s = V.length / 8;
    const cx = Math.cos(g), cz = Math.sin(g);
    for (let j = 0; j <= S; j++) {
      const t = j / S, y = -.12 - t * len, w = wd * (1 - .7 * t);
      V.push(cx * r0 - cz * w, y, cz * r0 + cx * w, cx, 0, cz, 1 + t, ph, cx * r0 + cz * w, y, cz * r0 - cx * w, cx, 0, cz, 1 + t, ph);
    }
    for (let j = 0; j < S; j++) { const a = s + j * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  return mesh(V, I);
}
// void ray: a manta-like flying wing, uv.x = -1..1 across the span
function rayMesh() {
  const V = [], I = [], NU = 20, NV = 7;
  for (const sd of [1, -1]) {
    const s = V.length / 8;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU * 2 - 1, v = j / NV, au = Math.abs(u), ch = Math.pow(1 - Math.pow(au, 1.7), .8) * 1.1 + .02;
      const z = (v - .38) * ch + au * au * .45, y = sd * .13 * ch * Math.pow(Math.sin(v * 3.1416), .7) * (1 - au * .6);
      const n = nrm([u * au * .6, sd, (v - .5) * .8]);
      V.push(u * 1.7, y, z, n[0], n[1], n[2], u, v);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = s + j * (NU + 1) + i, b = a + NU + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const s = V.length / 8;                                   // whip tail
  for (let j = 0; j <= 8; j++) { const t = j / 8, z = .6 + t * 2.2, w = .03 * (1 - t); V.push(-w, 0, z, 0, 1, 0, 0, 1, w, 0, z, 0, 1, 0, 0, 1); }
  for (let j = 0; j < 8; j++) { const a = s + j * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return mesh(V, I);
}
function dartMesh() {                                       // star minnow: a stretched octahedron
  const V = [], I = [], p = [[0, 0, -1], [.2, 0, 0], [0, .2, 0], [-.2, 0, 0], [0, -.2, 0], [0, 0, .55]];
  for (let i = 0; i < 4; i++) { const a = p[1 + i], b = p[1 + (i + 1) % 4]; face(V, I, [p[0], b, a], [0, 0, 0]); face(V, I, [p[5], a, b], [0, 0, 0]); }
  return mesh(V, I);
}
// stations are built from boxes. seg = one box of a ring of radius r at height y0
function seg(V, I, r, i, n, hr, hy, k = 1.03, y0 = 0) {
  const g = i / n * 6.283, c = Math.cos(g), s = Math.sin(g), hl = Math.PI * r / n * k;
  box(V, I, [c * r, y0, s * r], [c * hr, 0, s * hr], [0, hy, 0], [-s * hl, 0, c * hl]);
}
function ringMesh() {                                       // a broken outer ring, an inner ring, spokes and a hub
  const V = [], I = [], S = 56;
  for (let i = 0; i < S; i++) {
    if ((i > 8 && i < 14) || i === 33 || i === 34 || i === 47) continue;      // torn away
    seg(V, I, 1, i, S, .05 + .02 * (i % 3 === 0), .085 + .03 * (i % 7 === 0));
    if (i % 4 === 1) seg(V, I, 1.07, i, S, .02, .03, .5);
  }
  for (let i = 0; i < 36; i++) if (i < 22 || i > 25) seg(V, I, .52, i, 36, .022, .03);
  for (const g of [.4, 2.5, 4.6]) { const c = Math.cos(g), s = Math.sin(g); box(V, I, [c * .6, 0, s * .6], [c * .42, 0, s * .42], [0, .016, 0], [-s * .02, 0, c * .02]); }
  for (let i = 0; i < 8; i++) seg(V, I, .12, i, 8, .03, .16);
  box(V, I, [0, 0, 0], [.06, 0, 0], [0, .3, 0], [0, 0, .06]);
  return mesh(V, I);
}
function gateMesh() {                                       // a warp gate: a heavy segmented ring with emitter blocks and four pylons
  const V = [], I = [], S = 40;
  for (let i = 0; i < S; i++) { seg(V, I, 1, i, S, .06 + .03 * (i % 5 === 0), .1 + .05 * (i % 5 === 0)); if (i % 5 === 2) seg(V, I, .9, i, S, .025, .04, .6); if (i % 2) seg(V, I, 1.09, i, S, .012, .16, .4); }
  for (let k = 0; k < 4; k++) { const g = k * 1.571 + .785, c = Math.cos(g), s = Math.sin(g); box(V, I, [c * 1.22, 0, s * 1.22], [c * .16, 0, s * .16], [0, .05, 0], [-s * .05, 0, c * .05]); box(V, I, [c * 1.4, 0, s * 1.4], [c * .04, 0, s * .04], [0, .3, 0], [-s * .07, 0, c * .07]); }
  return mesh(V, I);
}
function hubMesh() {                                        // a core with six arms at two levels, pods at their ends, solar wings, a girdle ring and a mast
  const V = [], I = [];
  box(V, I, [0, 0, 0], [.2, 0, 0], [0, .3, 0], [0, 0, .2]); box(V, I, [0, .37, 0], [.13, 0, 0], [0, .07, 0], [0, 0, .13]); box(V, I, [0, -.37, 0], [.13, 0, 0], [0, .07, 0], [0, 0, .13]);
  for (let k = 0; k < 6; k++) { const g = k * 1.0472, c = Math.cos(g), s = Math.sin(g), y = k & 1 ? .16 : -.16;
    box(V, I, [c * .5, y, s * .5], [c * .3, 0, s * .3], [0, .032, 0], [-s * .032, 0, c * .032]); box(V, I, [c * .86, y, s * .86], [c * .08, 0, s * .08], [0, .11, 0], [-s * .08, 0, c * .08]);
    if (k % 3 === 0) box(V, I, [c * .55, y + .2, s * .55], [c * .26, 0, s * .26], [0, .004, 0], [-s * .12, 0, c * .12]); }
  for (let i = 0; i < 36; i++) seg(V, I, .64, i, 36, .018, .035, 1.03, 0);
  box(V, I, [0, .72, 0], [.022, 0, 0], [0, .3, 0], [0, 0, .022]); for (let i = 0; i < 10; i++) seg(V, I, .1, i, 10, .012, .03, 1.03, .98);
  return mesh(V, I);
}
function dockMesh() {                                       // a yard: one long truss, berths out to both sides with hulls in them, a habitat wheel, tanks at the foot
  const V = [], I = [], R = mulberry32(77);
  box(V, I, [0, 0, 0], [.035, 0, 0], [0, 1, 0], [0, 0, .035]);
  for (let k = 0; k < 9; k++) { const y = -.75 + k * .17; for (const s of [-1, 1]) { box(V, I, [s * .2, y, 0], [.17, 0, 0], [0, .014, 0], [0, 0, .02]); if (R() < .6) box(V, I, [s * .41, y, 0], [.06, 0, 0], [0, .05 + R() * .03, 0], [0, 0, .035 + R() * .03]); } }
  for (let i = 0; i < 30; i++) seg(V, I, .34, i, 30, .028, .06, 1.03, .62); for (let k = 0; k < 4; k++) { const g = k * 1.571, c = Math.cos(g), s = Math.sin(g); box(V, I, [c * .17, .62, s * .17], [c * .17, 0, s * .17], [0, .012, 0], [-s * .012, 0, c * .012]); }
  for (let k = 0; k < 4; k++) { const g = k * 1.571 + .785, c = Math.cos(g), s = Math.sin(g); box(V, I, [c * .12, -.9, s * .12], [.075, 0, 0], [0, .1, 0], [0, 0, .075]); }
  box(V, I, [0, 1.06, 0], [.12, 0, 0], [0, .004, 0], [0, 0, .12]);
  return mesh(V, I);
}
function spireMesh() {                                      // a long spine threaded through three rings, with panels and a dish
  const V = [], I = [];
  box(V, I, [0, 0, 0], [.03, 0, 0], [0, 1, 0], [0, 0, .03]);
  for (const [y, r, n, hr, hy] of [[-.45, .3, 28, .03, .05], [.12, .46, 40, .035, .07], [.62, .2, 20, .02, .04], [.12, .52, 40, .012, .02]])
    for (let i = 0; i < n; i++) { if (r > .4 && i > 5 && i < 9) continue; seg(V, I, r, i, n, hr, hy, 1.03, y); }
  for (const [y, r] of [[-.45, .15], [.12, .23], [.62, .1]]) for (let k = 0; k < 4; k++) { const g = k * 1.571 + y, c = Math.cos(g), s = Math.sin(g); box(V, I, [c * r, y, s * r], [c * r, 0, s * r], [0, .012, 0], [-s * .012, 0, c * .012]); }
  for (const sx of [-1, 1]) for (const y of [-.86, -.72]) box(V, I, [sx * .26, y, 0], [.2, 0, 0], [0, .055, 0], [0, 0, .004]);
  for (let i = 0; i < 10; i++) seg(V, I, .09 + .0 * i, i, 10, .012, .05, 1.03, .93);
  return mesh(V, I);
}
// ---- ships, built from lofted hulls, slabs and boxes ----
// a face wound so its normal points along `out`
function fq(V, I, pts, m, out, uy = 0) {
  const a = pts[0], b = pts[1], c = pts[2], n = crs([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
  face(V, I, n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? pts.slice().reverse() : pts, pts.map(() => m), uy);
}
// a hull lofted through sections [z, half-width, half-height, y, x] with an n-sided cross-section
function loft(V, I, secs, n, m, capA = m, capB = m, uy = 0) {
  const ring = (s) => { const p = []; for (let i = 0; i < n; i++) { const g = (i + .5) / n * 6.283; p.push([Math.cos(g) * s[1] + (s[4] || 0), Math.sin(g) * s[2] + (s[3] || 0), s[0]]); } return p; };
  const R = secs.map(ring);
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; face(V, I, [R[i][k], R[i][k2], R[i + 1][k2], R[i + 1][k]], [m, m, m, m], uy); }
  fq(V, I, R[0], capA, [0, 0, -1], uy); fq(V, I, R[R.length - 1], capB, [0, 0, 1], uy);
}
// a flat panel of four corners, given thickness
function slab(V, I, P, th, m, uy = 0) {
  const n = nrm(crs([P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]]));
  const T = P.map((p) => [p[0] + n[0] * th, p[1] + n[1] * th, p[2] + n[2] * th]), Bt = P.map((p) => [p[0] - n[0] * th, p[1] - n[1] * th, p[2] - n[2] * th]);
  const c = [0, 1, 2].map((k) => (P[0][k] + P[1][k] + P[2][k] + P[3][k]) / 4);
  fq(V, I, T, m, n, uy); fq(V, I, Bt, m, [-n[0], -n[1], -n[2]], uy);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; fq(V, I, [T[i], T[j], Bt[j], Bt[i]], m, [(P[i][0] + P[j][0]) / 2 - c[0], (P[i][1] + P[j][1]) / 2 - c[1], (P[i][2] + P[j][2]) / 2 - c[2]], uy); }
}
const mirX = (P) => P.map((p) => [-p[0], p[1], p[2]]);
// materials (uv.x): 0 hull, 1 squadron paint, 2 engine glow, 3 canopy glass, 4 running light. Nose at z = -1.
function fighterMesh() {
  const V = [], I = [];
  loft(V, I, [[-1, .012, .012], [-.72, .06, .045], [-.3, .11, .085, .01], [.2, .13, .09, .01], [.7, .12, .075], [.84, .1, .06]], 6, 0);
  loft(V, I, [[-.56, .012, .012, .055], [-.42, .045, .04, .075], [-.16, .05, .045, .082], [.06, .02, .02, .075]], 6, 3);
  for (const s of [-1, 1]) {
    const mx = (P) => s < 0 ? mirX(P) : P;
    slab(V, I, mx([[.1, 0, -.28], [.78, -.02, .46], [.78, -.02, .62], [.1, 0, .7]]), .012, 0);                 // delta wing
    slab(V, I, mx([[.6, -.015, .3], [.78, -.02, .46], [.78, -.02, .62], [.6, -.015, .62]]), .014, 1);          // painted tip
    slab(V, I, mx([[.1, 0, .56], [.42, 0, .82], [.42, 0, .93], [.1, 0, .9]]), .009, 0);                        // tailplane
    slab(V, I, mx([[.09, .06, .34], [.21, .34, .76], [.21, .34, .89], [.09, .06, .84]]), .009, 0);             // canted fin
    slab(V, I, mx([[.14, -.05, -.35], [.2, -.05, -.05], [.2, -.09, .3], [.12, -.09, .3]]), .012, 0);           // intake
    loft(V, I, [[.5, .055, .055, 0, s * .065], [.9, .05, .05, 0, s * .065], [.96, .04, .04, 0, s * .065]], 6, 0, 0, 2);   // engine
    slab(V, I, mx([[.77, -.02, .5], [.8, -.02, .5], [.8, -.02, .54], [.77, -.02, .54]]), .014, 4);
  }
  return mesh(V, I);
}
// a frigate about two units long (scaled to 1-3 km): v 0 is a tapering warship, v 1 a blocky hauler
function frigateMesh(v) {
  const V = [], I = [], R = mulberry32(900 + v);
  const blk = (z0, z1, w0, h0, w1, h1, y = 0, x = 0, m = 0, n = 4) => loft(V, I, [[z0, w0, h0, y, x], [z1, w1, h1, y, x]], n, m);   // a tapered block
  if (v === 0) {                                             // warship: knife bow, armoured back, citadel, twin nacelles on pylons, a keel
    loft(V, I, [[-1, .012, .02], [-.82, .06, .05], [-.5, .105, .07], [-.05, .12, .08], [.45, .135, .09], [.8, .12, .085], [.88, .09, .07]], 8, 0);
    loft(V, I, [[-.55, .03, .012, .075], [-.2, .075, .03, .09], [.3, .085, .035, .1], [.55, .06, .02, .095]], 6, 0);
    loft(V, I, [[.05, .035, .03, .135], [.18, .05, .04, .15], [.4, .045, .035, .15], [.5, .02, .02, .14]], 6, 0);
    blk(.2, .3, .052, .01, .048, .008, .2, 0, 3, 6);
    for (const s of [-1, 1]) {
      loft(V, I, [[.1, .02, .02, -.02, s * .2], [.3, .045, .04, -.02, s * .21], [.75, .05, .045, -.02, s * .21], [.92, .035, .03, -.02, s * .21]], 8, 0, 0, 2);
      slab(V, I, [[s * .1, -.02, .25], [s * .19, -.02, .3], [s * .19, -.02, .62], [s * .1, -.02, .7]], .012, 0);
      slab(V, I, [[s * .11, 0, -.45], [s * .2, -.015, -.2], [s * .2, -.015, -.05], [s * .11, 0, -.1]], .008, 1);
    }
    slab(V, I, [[0, -.07, -.2], [0, -.2, .25], [0, -.2, .6], [0, -.08, .7]], .01, 0);
    for (const [x, y] of [[-.05, .03], [.05, .03], [0, -.04]]) loft(V, I, [[.88, .035, .035, y, x], [.97, .05, .05, y, x]], 8, 0, 0, 2);
  } else {                                                   // freighter: command module, a spine, cargo drums in frames, engine block
    loft(V, I, [[-1, .03, .025], [-.9, .075, .06], [-.72, .085, .07], [-.64, .05, .045]], 8, 0); blk(-.93, -.86, .05, .012, .06, .012, .062, 0, 3, 6);
    loft(V, I, [[-.64, .03, .03], [.6, .03, .03]], 6, 0);
    for (let i = 0; i < 5; i++) {
      const z = -.52 + i * .22;
      for (const s of [-1, 1]) loft(V, I, [[z, .02, .02, 0, s * .1], [z + .015, .07, .07, 0, s * .1], [z + .165, .07, .07, 0, s * .1], [z + .18, .02, .02, 0, s * .1]], 8, i === 2 ? 1 : 0);
      blk(z + .07, z + .11, .2, .012, .2, .012);
    }
    loft(V, I, [[.58, .05, .05], [.66, .13, .11], [.86, .14, .12], [.92, .1, .09]], 8, 0);
    for (const [x, y] of [[-.07, .045], [.07, .045], [-.07, -.045], [.07, -.045]]) loft(V, I, [[.92, .04, .04, y, x], [1.02, .06, .06, y, x]], 8, 0, 0, 2);
  }
  for (let i = 0; i < 22; i++) { const z = -.5 + 1.2 * R(), q = .006 + .012 * R(); box(V, I, [(R() - .5) * .1, (v ? .035 : .11) + q * .5, z], [q, 0, 0], [0, q * .6, 0], [0, 0, q * (1 + 2 * R())]); }
  box(V, I, [.03, .26, .4], [.002, 0, 0], [0, .09, 0], [0, 0, .002]); box(V, I, [.03, .355, .4], [.004, 0, 0], [0, .004, 0], [0, 0, .004], 4);
  return mesh(V, I);
}
// a drone: a sphere with one glowing eye, three armour shells standing off it, a mast and a tail vane
function droneMesh() {
  const V = [], I = [], secs = [[-.56, .2, .2]];
  for (let i = 1; i < 8; i++) { const t = .38 + i / 8 * 2.76; secs.push([-Math.cos(t) * .6, Math.sin(t) * .6, Math.sin(t) * .6]); }
  loft(V, I, secs, 10, 0, 2, 0);
  for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) {
    const a0 = j * 2.094 + .5 + (k - 2) * .36, a1 = a0 + .36, r = .86, p = (a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
    slab(V, I, [p(a0, -.4), p(a1, -.4), p(a1, .55), p(a0, .55)], .035, 0);
  }
  box(V, I, [0, .8, .1], [.012, 0, 0], [0, .25, 0], [0, 0, .012], 0); box(V, I, [0, 1.06, .1], [.03, 0, 0], [0, .03, 0], [0, 0, .03], 4);
  slab(V, I, [[0, .1, .5], [0, .35, .95], [0, -.1, .95], [0, -.1, .5]], .012, 0);
  loft(V, I, [[-.66, .1, .1], [-.6, .17, .17], [-.55, .19, .19]], 10, 5, 5, 0);          // a mender's lens glows its swarm's colour
  for (const s of [-1, 1]) {                                                             // and two jointed tool arms reach forward under it
    box(V, I, [s * .42, -.42, -.2], [.025, 0, 0], [0, .025, 0], [0, 0, .32], 0);
    box(V, I, [s * .42, -.42, -.55], [.05, 0, 0], [0, .05, 0], [0, 0, .05], 5);
  }
  return mesh(V, I);
}
// a siphon: a long tank drone with a flared intake at the nose, saddle tanks, a glowing band and a lit tail. Nose at z = -1.
function siphonMesh() {
  const V = [], I = [];
  loft(V, I, [[-1, .46, .46], [-.9, .3, .3], [-.75, .2, .2], [-.6, .27, .27], [-.2, .34, .34], [.4, .33, .33], [.8, .24, .24], [.95, .12, .12]], 12, 0, 0, 2);
  loft(V, I, [[-.02, .355, .355], [.06, .355, .355]], 12, 5);                            // the glowing band
  loft(V, I, [[-.32, .345, .345], [-.27, .345, .345]], 12, 1);
  for (const s of [-1, 1]) loft(V, I, [[-.45, .02, .02, -.08, s * .5], [-.35, .15, .13, -.08, s * .5], [.3, .16, .14, -.08, s * .5], [.5, .03, .03, -.08, s * .5]], 8, 1, 0, 0);
  for (const s of [-1, 1]) slab(V, I, [[s * .3, -.08, -.1], [s * .36, -.08, -.1], [s * .36, -.08, .2], [s * .3, -.08, .2]], .02, 0);
  slab(V, I, [[0, .3, .3], [0, .62, .62], [0, .62, .82], [0, .3, .78]], .015, 0);
  box(V, I, [0, .64, .72], [.03, 0, 0], [0, .03, 0], [0, 0, .03], 4);
  return mesh(V, I);
}
// a spark: a cut-crystal capacitor core, six vanes around it and a broken halo of plates. It hums.
function sparkMesh() {
  const V = [], I = [], P = [[0, .5, 0], [0, -.5, 0], [.3, 0, 0], [-.3, 0, 0], [0, 0, .3], [0, 0, -.3]];
  for (const [a, b] of [[2, 4], [4, 3], [3, 5], [5, 2]]) { face(V, I, [P[0], P[a], P[b]], [5, 5, 5]); face(V, I, [P[1], P[b], P[a]], [5, 5, 5]); }
  for (let i = 0; i < 6; i++) { const g = i / 6 * 6.283, c = Math.cos(g), s = Math.sin(g), q = (r, y) => [c * r, y, s * r];
    slab(V, I, [q(.34, -.06), q(.34, .06), q(.78, .02), q(.78, -.02)], .012, i & 1 ? 1 : 0); }
  for (let i = 0; i < 10; i++) { if (i === 3 || i === 8) continue; const g0 = i / 10 * 6.283 + .08, g1 = g0 + .5, r = .95, p = (g, y) => [Math.cos(g) * r, y + Math.sin(g) * .25, Math.sin(g) * r];
    slab(V, I, [p(g0, -.04), p(g1, -.04), p(g1, .04), p(g0, .04)], .02, i % 3 ? 0 : 5); }
  box(V, I, [0, .62, 0], [.015, 0, 0], [0, .1, 0], [0, 0, .015], 0); box(V, I, [0, .74, 0], [.035, 0, 0], [0, .035, 0], [0, 0, .035], 4);
  return mesh(V, I);
}
// leviathan: a whale-like body (nose at z = -1) with tail flukes and fins. uv = along the body, around it
function whaleMesh() {
  const V = [], I = [], NZ = 24, NA = 12;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) {
    const t = j / NZ, g = i / NA * 6.283, r = .2 * Math.pow(Math.sin(Math.PI * Math.pow(t, .6)), .75) * (1 - .3 * t) + .004;
    V.push(Math.cos(g) * r, Math.sin(g) * r * .85, t * 2 - 1, Math.cos(g), Math.sin(g), 0, t, i / NA);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const sx of [-1, 1]) {
    face(V, I, [[0, 0, .84], [sx * .46, .02, 1.16], [sx * .06, 0, 1.0]], [.9, 1, .95], .25);
    face(V, I, [[sx * .14, -.06, -.42], [sx * .6, -.16, -.02], [sx * .15, -.06, -.14]], [.3, .5, .4], .25);
  }
  face(V, I, [[0, .15, -.05], [0, .3, .25], [0, .13, .3]], [.5, .6, .65], .25);
  return mesh(V, I);
}
function serpentMesh() {                                    // a long tapering tube, bent along its path by the shader
  const V = [], I = [], NZ = 56, NA = 6;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) {
    const t = j / NZ, g = i / NA * 6.283, r = .015 * Math.sin(Math.PI * Math.pow(t, .32)) + .001;
    V.push(Math.cos(g) * r, Math.sin(g) * r, t * 2 - 1, Math.cos(g), Math.sin(g), 0, t, i / NA);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  return mesh(V, I);
}
function tendrilMesh() {                                    // a ribbon: x = side, y = 0..1 along
  const V = [], I = [], S = 14;
  for (let j = 0; j <= S; j++) V.push(-1, j / S, 0, 0, 0, 1, 0, j / S, 1, j / S, 0, 0, 0, 1, 1, j / S);
  for (let j = 0; j < S; j++) { const a = j * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return mesh(V, I);
}
// the cockpit: three windows between two pillars, a header with an overhead console, a dash of instruments with
// three screens, side consoles, a throttle lever and a flight stick. The glass panes come last in the index list
// so they can be drawn on their own (m.ng indices).
// Ship space: x right, y up, z back; the pilot's eye is at the origin. m = material, part = moving part (see COCK_V).
function cockpitMesh() {
  const V = [], I = [];
  const ob = (c, hx, hy, hz, yw, pt, m, part = 0) => {         // a box turned by yaw then pitch (radians)
    const cy = Math.cos(yw), sy = Math.sin(yw), cp = Math.cos(pt), sp = Math.sin(pt);
    rbox(V, I, c, [cy * hx, 0, -sy * hx], [sy * sp * hy, cp * hy, cy * sp * hy], [sy * cp * hz, -sp * hz, cy * cp * hz], m, part);
  };
  const beam = (pts, w, h, m) => {
    const sh = [[1, .45], [.45, 1], [-.45, 1], [-1, .45], [-1, -.45], [-.45, -1], [.45, -1], [1, -.45]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], t = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), u = nrm(crs(t, Math.abs(t[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), v = crs(t, u);
      const ring = (p) => sh.map((s) => [p[0] + u[0] * s[0] * w + v[0] * s[1] * h, p[1] + u[1] * s[0] * w + v[1] * s[1] * h, p[2] + u[2] * s[0] * w + v[2] * s[1] * h]), A = ring(a), B2 = ring(b);
      for (let k = 0; k < 8; k++) { const k2 = (k + 1) % 8, s = sh[k], s2 = sh[k2], ox = (s[0] + s2[0]) * w, oy = (s[1] + s2[1]) * h; fq(V, I, [A[k], A[k2], B2[k2], B2[k]], m, [u[0] * ox + v[0] * oy, u[1] * ox + v[1] * oy, u[2] * ox + v[2] * oy]); }
    }
  };
  const screen = (c, hx, hy, yw, pt, m) => {                   // a housing with a glowing face just proud of it
    const cy = Math.cos(yw), sy = Math.sin(yw), cp = Math.cos(pt), sp = Math.sin(pt), R = [cy, 0, -sy], U = [sy * sp, cp, cy * sp], k = .032;
    rpan(V, I, c, R, U, hx + .035, hy + .03, .028, .05, 1); rpan(V, I, [c[0] + sy * cp * k, c[1] - sp * k, c[2] + cy * cp * k], R, U, hx, hy, .003, .032, m);   // a rounded bezel and a rounded glass face
  };
  const PB = [1.35, -.95, -2.9], PT = [1, 1.25, -2.5], RB = [3.4, -1, -1], RT = [3.1, 1.45, -.8];
  for (const s of [-1, 1]) {
    const m = (q, dz = 0) => [s * q[0], q[1], q[2] + dz];
    const gk = (q, d) => [s * (q[0] + d[0]), q[1] + d[1], q[2] + d[2] + .03];                  // gaskets: the pane's seat in its frame
    ob([s * 1.5, 1.5, -1.75], .34, .05, .45, 0, .18, 0); ob([s * 1.5, 1.44, -1.76], .3, .008, .4, 0, .18, 9);             // overhead side panels
    ob([s * .34, 1.3, -2.3], .05, .012, .05, 0, .2, 5); ob([s * .34, 1.33, -2.05], .05, .012, .05, 0, .2, 5);             // cabin lamps
  }
  beam([[-1, 1.25, -2.5], [1, 1.25, -2.5]], .055, .09, 12); beam([[-1.35, -.95, -2.9], [1.35, -.95, -2.9]], .04, .07, 12);   // header and sill
  beam([[-.94, 1.19, -2.47], [.94, 1.19, -2.47]], .012, .012, 7); beam([[-1.29, -.89, -2.87], [1.29, -.89, -2.87]], .012, .012, 7);
  ob([0, 1.45, -2.05], .72, .1, .52, 0, .2, 0); ob([0, 1.345, -2.07], .62, .008, .44, 0, .2, 9);                          // overhead console
  ob([0, -.97, -2.52], 1.5, .028, .42, 0, 0, 0); ob([0, -1.36, -2.5], 1.5, .36, .36, 0, 0, 0);                            // glare shield and dash
  rpan(V, I, [0, -1.2, -2.13], [1, 0, 0], [0, Math.cos(.35), -Math.sin(.35)], 1.42, .21, .012, .08, 9);                    // instrument face, rounded at its ends
  screen([-.62, -1.2, -2.115], .2, .13, 0, -.35, 3); screen([.62, -1.2, -2.115], .2, .13, 0, -.35, 4); screen([0, -1.18, -2.115], .2, .15, 0, -.35, 2);
  ob([0, -1.52, -1.8], .3, .12, .5, 0, -.2, 0); ob([0, -1.4, -1.83], .26, .008, .46, 0, -.2, 9);                          // pedestal
  // stick on the left, throttle lever on the right (Shawn's layout): turned parts in rubber boots, a grip with a thumb button
  lathe(V, I, .62, -1.95, [[-1.51, .12], [-1.49, .118], [-1.46, .095], [-1.44, .06], [-1.425, .034], [-1.415, .026]], 22, 1); lathe(V, I, -.62, -1.95, [[-1.51, .1], [-1.49, .098], [-1.46, .078], [-1.44, .05], [-1.425, .03], [-1.415, .022]], 22, 1);
  lathe(V, I, .62, -1.95, [[-1.43, .017], [-1.235, .015]], 12, 12, 1); ob([.62, -1.2, -1.95], .17, .038, .038, 0, 0, 7, 1); lathe(V, I, .8, -1.95, [[-1.24, .03], [-1.205, .042], [-1.165, .03]], 16, 6, 1);
  lathe(V, I, -.62, -1.95, [[-1.43, .016], [-1.215, .014]], 12, 12, 2);
  lathe(V, I, -.62, -1.95, [[-1.235, .026], [-1.215, .038], [-1.16, .046], [-1.1, .047], [-1.055, .042], [-1.03, .032], [-1.018, .016]], 20, 7, 2);
  lathe(V, I, -.62, -1.968, [[-1.03, .016], [-1.012, .015], [-1.004, .007]], 14, 8, 2);
  // density: bezels round each bank of instruments, raised key blocks, ribs, light strips, status lamps
  for (const x of [-.94, -.32, .32, .94]) ob([x, -1.2, -2.118], .012, .215, .02, 0, -.35, 1);
  ob([0, -1.0, -2.19], 1.44, .012, .022, 0, -.35, 1); ob([0, -1.4, -2.05], 1.44, .012, .022, 0, -.35, 1);
  for (const s of [-1, 1]) {
    if (s > 0) { ob([s * 1.15, -1.17, -2.1], .17, .07, .012, 0, -.35, 14); ob([s * 1.15, -1.3, -2.055], .17, .035, .02, 0, -.35, 1); ob([s * 1.15, -1.05, -2.15], .15, .006, .006, 0, -.35, 11); }
    ob([s * 2.05, 1.33, -1.65], .012, .012, .8, s * .82, .1, 5); ob([s * 2.22, -1.215, -1.62], .005, .006, .95, s * .82, 0, 11);                 // strips
    ob([s * 2.05, -1.2, -2.3], .12, .03, .1, s * .82, 0, 1); ob([s * 2.42, -1.2, -1.95], .1, .04, .12, s * .82, 0, 0); ob([s * 2.42, -1.155, -1.95], .08, .006, .1, s * .82, 0, 14);
    ob([s * .5, 1.36, -2.18], .1, .008, .03, 0, .2, 11);
  }
  ob([0, -1.385, -1.6], .2, .012, .16, 0, -.2, 1); ob([0, -1.37, -1.6], .16, .006, .12, 0, -.2, 9);
  // ---- the rest of the cabin, so that turning your head in a headset shows a ship and not open space.
  // Kept very dark: hull plates, ribs, a seat, lockers, a hatch, and a few small lights to give it depth.
  ob([0, -3.7, 1.2], 3.6, .06, 4.4, 0, 0, 0); ob([0, 1.68, 1.4], 3.6, .06, 4.2, 0, 0, 0);                                    // deck and overhead
  ob([0, 1.47, -2.56], 1.08, .2, .03, 0, 0, 0); ob([0, -2.4, -3.0], 1.7, 1.35, .05, 0, 0, 0);                                // above the header, below the dash
  ob([0, -3.62, -1.2], .5, .03, 1.4, 0, 0, 1);                                                                               // foot plate
  for (const s of [-1, 1]) {
    ob([s * 3.5, -1, 2.3], .06, 2.75, 3.3, 0, 0, 0);                                                                         // cabin wall
    ob([s * 3.3, -.95, -.86], .16, 2.7, .1, 0, 0, 12);                                                                       // the frame behind the side window
    for (const z of [.6, 2.2, 3.8]) { ob([s * 3.4, -1, z], .07, 2.7, .06, 0, 0, 12); if (s > 0 || z > 3) ob([s * 3.42, .2, z + .8], .012, .5, .6, 0, 0, 14); }
    if (s > 0) { ob([s * 3.2, -2.6, 2.6], .28, 1.05, 1.5, 0, 0, 0); ob([s * 2.915, -2.3, 2.6], .008, .6, 1.3, 0, 0, 14); }   // galley cupboards (right); the bunk takes the left wall
    beam([[s * 3.25, 1.45, -.7], [s * 3.25, 1.45, 5.4]], .07, .07, 1); beam([[s * 2.95, 1.55, -.6], [s * 2.95, 1.55, 5.4]], .03, .03, 12);   // conduits
    ob([s * 1.5, -3.63, 1.6], .014, .006, 3.2, 0, 0, 11);                                                                    // deck strips
    ob([s * 2.2, 1.6, 2.2], .1, .012, .1, 0, 0, 6); ob([s * 1.2, 1.6, .2], .06, .012, .06, 0, 0, 5);                         // lamps
    ob([s * .56, -1.5, .1], .07, .045, .55, 0, 0, 1); ob([s * .56, -2.1, .35], .05, .6, .06, 0, 0, 1);                       // arm rests
    ob([s * .34, -.2, .62], .1, .5, .07, s * -.35, -.1, 7);                                                                  // seat wings
  }
  for (const z of [.6, 2.2, 3.8]) ob([0, 1.6, z], 3.5, .06, .07, 0, 0, 12);
  ob([0, -.9, .68], .4, 1.25, .09, 0, -.1, 7); ob([0, .62, .5], .22, .2, .08, 0, 0, 7);                                      // seat back and head rest
  ob([0, -2.05, .1], .46, .1, .6, 0, 0, 7); ob([0, -2.9, .3], .3, .75, .32, 0, 0, 1); ob([0, -3.6, .3], .6, .05, .7, 0, 0, 12);   // seat pan, column, rails
  ob([0, -1, 5.6], 3.6, 2.75, .06, 0, 0, 0);                                                                                 // rear bulkhead
  ob([0, -1.5, 5.52], .8, 2.1, .04, 0, 0, 1); ob([0, -1.5, 5.47], .68, 1.95, .02, 0, 0, 0); ob([0, .72, 5.5], .5, .02, .02, 0, 0, 11);   // the hatch
  ob([.95, -1.2, 5.5], .06, .1, .02, 0, 0, 9); ob([.95, -1.02, 5.48], .02, .02, .01, 0, 0, 6);
  ob([-2.2, -.6, 5.5], .8, .9, .05, 0, 0, 9); ob([2.2, -.3, 5.5], .7, .5, .05, 0, 0, 1); ob([2.2, -1.9, 5.45], .7, .7, .1, 0, 0, 0);       // equipment racks
  const CN = 28, GJ = 7, cr = (a, v) => { const k = 1 + .07 * Math.sin(Math.PI * v), X = (3.4 - .3 * v) * k, Z = (2.1 - .25 * v) * k; return [X * Math.sin(a), -.97 + 2.47 * v, -1 + .2 * v - Z * Math.cos(a)]; };
  for (let i = 0; i < CN; i++) {
    const a0 = -1.5708 + i / CN * 3.1416, a1 = a0 + 3.1416 / CN, b0 = cr(a0, 0), b1 = cr(a1, 0), t0 = cr(a0, 1), t1 = cr(a1, 1);
    beam([b0, b1], .05, .09, 12); beam([t0, t1], .05, .08, 12); beam([[b0[0] * .985, b0[1] + .09, b0[2] * .985], [b1[0] * .985, b1[1] + .09, b1[2] * .985]], .014, .014, 7);   // sill rail, head rail, gasket
    face(V, I, [[b0[0], -3.7, b0[2]], [b1[0], -3.7, b1[2]], b1, b0], [0, 0, 0, 0]); face(V, I, [t0, t1, [t1[0], 1.7, t1[2]], [t0[0], 1.7, t0[2]]], [0, 0, 0, 0]);          // hull below the sill and above the head
  }
  // a console that follows the curve of the canopy on both sides: a coaming under the glass, an instrument face leaning in toward the pilot, a lit lip, a knee wall
  { const cq = (pts, m, want) => { const p0 = pts[0], p1 = pts[1], p2 = pts[2], n = crs([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]]); if (n[0] * want[0] + n[1] * want[1] + n[2] * want[2] < 0) pts.reverse(); face(V, I, pts, pts.map(() => m)); };
    const cs = (a, k, y) => { const p = cr(a, 0); return [p[0] * k, y, -1 + (p[2] + 1) * k]; }, SN = 56;
    for (let i = 0; i < SN; i++) { const a0 = -1.5708 + i / SN * 3.1416, a1 = a0 + 3.1416 / SN, am = (a0 + a1) / 2; if (Math.abs(am) < .52) continue; const inw = [-Math.sin(am), .45, Math.cos(am)];
      cq([cs(a0, .995, -.99), cs(a1, .995, -.99), cs(a1, .82, -1.03), cs(a0, .82, -1.03)], 0, [0, 1, 0]);
      cq([cs(a0, .82, -1.03), cs(a1, .82, -1.03), cs(a1, .805, -1.075), cs(a0, .805, -1.075)], 11, inw);
      cq([cs(a0, .805, -1.075), cs(a1, .805, -1.075), cs(a1, .7, -1.6), cs(a0, .7, -1.6)], 14, inw);
      cq([cs(a0, .7, -1.6), cs(a1, .7, -1.6), cs(a1, .66, -3.7), cs(a0, .66, -3.7)], 0, [inw[0], 0, inw[2]]); } }

  const cb0 = I.length;   // from here to the glass: the aux screen, then the quarters
  // the aux screen: a small 16:9 CRT left of the dash (material 15)
  screen([-1.15, -1.16, -2.06], .17, .0956, .28, -.35, 15);
  const qt0 = I.length;   // quarters start here: skipped on desktop unless you glance aft
  // a long-haul berth and a galley ledge. Same cabin size, almost no clutter: one pad, one counter, two light strips.
  ob([-2.72, -2.55, 3.15], .62, .07, 2.2, 0, 0, 14);
  ob([-2.72, -2.44, 3.15], .56, .045, 2.05, 0, 0, 13);
  ob([-2.74, -2.38, 4.55], .5, .03, .48, 0, 0, 13);
  ob([3.05, -1.5, 2.65], .4, .03, 1.5, 0, 0, 14);
  ob([-3.2, .55, 3.2], .015, .012, 1.7, 0, 0, 18);
  ob([3.28, .2, 2.65], .015, .012, 1.35, 0, 0, 18);
  const n0 = I.length, gs = V.length / 8;                       // the glass: one smooth curved sheet
  for (let j = 0; j <= GJ; j++) for (let i = 0; i <= CN; i++) { const p = cr(-1.5708 + i / CN * 3.1416, j / GJ), nx = -p[0] / 11.5, nz = -(p[2] + 1) / 4.4, l = Math.hypot(nx, .12, nz); V.push(p[0], p[1], p[2], nx / l, -.12 / l, nz / l, 10, 0); }
  for (let j = 0; j < GJ; j++) for (let i = 0; i < CN; i++) { const a = gs + j * (CN + 1) + i; I.push(a, a + 1, a + CN + 2, a, a + CN + 2, a + CN + 1); }
  const me = mesh(V, I); me.ng = I.length - n0; me.nv = V.length / 8; me.cb = cb0; me.qt = qt0; if (me.nv > 65535) console.error('cockpit mesh has too many vertices for 16-bit indices', me.nv);
  return me;
}
function quadMesh() { return mesh([-1, -1, 0, 0, 0, 1, 0, 0, 1, -1, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, -1, 1, 0, 0, 0, 1, 0, 1], [0, 1, 2, 0, 2, 3]); }
function boxMesh() { const V = [], I = []; box(V, I, [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]); return mesh(V, I); }

// ============================================================================
// The endless field. Each layer is a lattice of cells (size C, N cells across) centred on the camera.
// When the camera enters a new cell, the layer's instance lists are refilled from the hash of every cell in
// range: nothing is stored, so the same place always looks the same, and there is no edge to reach.
// The only thing remembered is what you have destroyed.
// ============================================================================
const F = 12;
let px = 0, py = 0, pz = 0;                                  // camera position, in doubles
const newBuf = (max) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, max * F * 4, gl.DYNAMIC_DRAW); return b; };
function Layer(C, N, per, gen, salt) {
  N = Math.max(2, Math.round(N * Q.k / 2) * 2);
  const L = { C, N, R: C * N / 2, per, gen, salt, max: N * N * N * per, n: 0, cx: 1e9, cy: 0, cz: 0, fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, slaves: [], vao: new Map() };
  L.root = L; L.d = new Float32Array(L.max * F); L.buf = newBuf(L.max);
  return L;
}
// a second instance list that shares a layer's cells (another mesh, or things growing on its rocks)
function Sub(root, per) {
  const s = { C: root.C, N: root.N, R: root.R, per, salt: root.salt, root, max: root.N ** 3 * per, n: 0, fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, vao: new Map() };
  s.d = new Float32Array(s.max * F); s.buf = newBuf(s.max); root.slaves.push(s);
  return s;
}
// a list of free-moving things (rubble, pickups, tracers, sparks), rebuilt every frame relative to the camera
function Dyn(max) { return { C: 1, N: 0, R: 1e9, max, n: 0, d: new Float32Array(max * F), buf: newBuf(max), fx: 0, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, vao: new Map() }; }
function put(L, sx, sy, sz, size, jx, jy, jz, seed, a, b, c, d) {
  if (L.n >= L.max) return;
  const o = L.n++ * F, D = L.d;
  D[o] = sx; D[o + 1] = sy; D[o + 2] = sz; D[o + 3] = size; D[o + 4] = jx; D[o + 5] = jy; D[o + 6] = jz; D[o + 7] = seed; D[o + 8] = a; D[o + 9] = b; D[o + 10] = c; D[o + 11] = d;
}
const flush = (L) => { gl.bindBuffer(gl.ARRAY_BUFFER, L.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, L.d, 0, L.n * F); };
const pm = (a, n) => ((a % n) + n) % n;
let gr2 = 0;
function upd(L) {
  const C = L.C, N = L.N, H = N / 2, cx = Math.floor(px / C), cy = Math.floor(py / C), cz = Math.floor(pz / C);
  L.fx = px - cx * C; L.fy = py - cy * C; L.fz = pz - cz * C;
  for (const s of L.slaves) { s.fx = L.fx; s.fy = L.fy; s.fz = L.fz; }
  if (cx === L.cx && cy === L.cy && cz === L.cz) return;
  L.cx = cx; L.cy = cy; L.cz = cz; L.mx = pm(cx, N); L.my = pm(cy, N); L.mz = pm(cz, N);
  L.n = 0; for (const s of L.slaves) s.n = 0;
  const H2 = (H + .5) * (H + .5);
  for (let k = -H; k < H; k++) for (let j = -H; j < H; j++) for (let i = -H; i < H; i++) {
    if ((gr2 = i * i + j * j + k * k) > H2) continue;
    L.gen(L, cx + i, cy + j, cz + k, pm(cx + i, N), pm(cy + j, N), pm(cz + k, N));
  }
  flush(L);
  for (const s of L.slaves) { s.mx = L.mx; s.my = L.my; s.mz = L.mz; flush(s); }
}
function vaoFor(L, m) {
  let v = L.vao.get(m);
  if (!v) {
    v = gl.createVertexArray(); gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
    gl.bindBuffer(gl.ARRAY_BUFFER, L.buf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    L.vao.set(m, v);
  }
  return v;
}

// ---- what lives in a cell. cellRnd leaves the cell's hash, a position inside it and a seed in globals ----
const dead = new Set(), dmg = new Map();                     // destroyed cells, and damage taken so far
let gh = 0, gj0 = 0, gj1 = 0, gj2 = 0, gsd = 0;
const hx = (k) => hs(gh + k) * U;
function cellRnd(wx, wy, wz, s) { gh = h3(wx, wy, wz, s ^ SYS.salt); gj0 = (gh & 1023) / 1024; gj1 = (gh >>> 10 & 1023) / 1024; gj2 = (gh >>> 20 & 1023) / 1024; gsd = hx(77); }
const gateClear = (C, wx, wy, wz, s, m) => { const x = (wx + gj0) * C, y = (wy + gj1) * C, z = (wz + gj2) * C, r = s + m; return x * x + y * y + z * z < r * r; };
const tierOf = (h) => { const x = h + ((SYS && SYS.oreBias) || 0); return x < .86 ? 0 : x < .94 ? 1 : x < .975 ? 2 : x < .99 ? 3 : x < .997 ? 4 : 5; };
const typeAt = () => SYS.mat[gh >>> 5 & 7];
// lists the generators fill: [shape family] for each size class, things growing on rocks, station kinds
let HV, BF, BN, SV, LC, LTd, LTb, TV, RV, MV, FV;
function titanAt(C, wx, wy, wz) { if (SYS.atm) return 0; cellRnd(wx, wy, wz, 14); if (hx(1) > SYS.a.ti * .6) return 0; const r = hx(5), s = 2200 + 5200 * r * r; return gateClear(C, wx, wy, wz, s, 1500) ? 0 : s; }
function hugeAt(C, wx, wy, wz) { if (SYS.atm || ((wx | wy | wz) & 1)) return 0; cellRnd(wx, wy, wz, 2); const p = hx(1); if (p > .75 ||   // only every other cell on each axis: no two giants side by side
  dead.has(gh) || p > .1 && fM((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) < .82) return 0; const r = hx(5), s = (170 + 400 * r * r) * ((SYS.fz && SYS.fz.kh) || 1); return gateClear(C, wx, wy, wz, s, 700) ? 0 : s; }
function bigAt(C, wx, wy, wz) {
  if (SYS.atm) return 0; cellRnd(wx, wy, wz, 1); if (dead.has(gh)) return 0;
  const a = fM((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) - .82 - SYS.a.rock - (hx(1) - .5) * .3;
  if (a <= 0) return 0;
  const r = hx(5), s = (13 + 66 * r * r * r) * Math.min(1, a * 8) * ((SYS.fz && SYS.fz.kb) || 1);
  return gateClear(C, wx, wy, wz, s, 420) ? 0 : s;
}
const grow = (L, n, v, sx, sy, sz, s, w) => { rs = gh; for (let k = 0; k < n; k++) { const d = nrm([rnd() - .5, rnd() - .5, rnd() - .5]), r = rockR(v, d[0], d[1], d[2]) * .97; put(L, sx, sy, sz, s, gj0, gj1, gj2, gsd, d[0] * r, d[1] * r, d[2] * r, w * .25 + rnd() * .75); } };
function genTitan(L, wx, wy, wz, sx, sy, sz) { const s = titanAt(L.C, wx, wy, wz); if (s) put(TV[(gh >>> 3) % 3], sx, sy, sz, s, gj0, gj1, gj2, gsd, hx(6), 0, typeAt(), 0); }
function genHuge(L, wx, wy, wz, sx, sy, sz) {
  const s = hugeAt(L.C, wx, wy, wz); if (!s) return;
  const v = (gh >>> 3) % 3, ty = typeAt();
  put(HV[v], sx, sy, sz, s, gj0, gj1, gj2, gsd, hx(6), tierOf(hx(7)), ty, 0);
  if (hx(12) < SYS.a.ten * .7) grow(LTd, 10 + (hx(13) * 18 | 0), v, sx, sy, sz, s, hx(11));   // forests of glowing tendrils
}
function genBig(L, wx, wy, wz, sx, sy, sz) {
  const s = bigAt(L.C, wx, wy, wz); if (!s) return;
  const v = (gh >>> 3) % 3, ty = typeAt();
  put((gr2 <= 6 ? BN : BF)[v], sx, sy, sz, s, gj0, gj1, gj2, gsd, hx(6), tierOf(hx(7)), ty, 0);   // the nearest ones get the detailed mesh
  if (hx(9) < SYS.a.cry * .8) grow(LC, 2 + (hx(10) * 5 | 0), v, sx, sy, sz, s, hx(11));
  else if (hx(12) < SYS.a.ten * .3) grow(LTb, 4 + (hx(13) * 7 | 0), v, sx, sy, sz, s, hx(11));
}
function smallAt(C, wx, wy, wz) {
  if (SYS.atm) return 0; cellRnd(wx, wy, wz, 3); if (dead.has(gh)) return 0;
  const a = fM((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) - .64 - SYS.a.rock - (hx(1) - .5) * .5;
  if (a <= 0 && hx(2) > .006) return 0;
  const r = hx(5); return .35 + 4.6 * r * r * r;
}
function genSmall(L, wx, wy, wz, sx, sy, sz) {
  const s = smallAt(L.C, wx, wy, wz); if (!s) return;
  put(SV[(gh >>> 3) % 3], sx, sy, sz, s, gj0, gj1, gj2, gsd, hx(6), hx(8) < .4 ? tierOf(hx(7)) : 0, typeAt(), 0);
}
// rarities: lone geodes, glowing in the colour of what is inside. Rarer minerals are rarer finds.
function geodeAt(C, wx, wy, wz) { if (SYS.atm) return 0; cellRnd(wx, wy, wz, 13); return hx(1) < SYS.a.geo * .5 && !dead.has(gh) ? 4 + 5 * hx(5) : 0; }
const geodeTier = () => { const h = hx(7); return h < .4 ? 1 : h < .7 ? 2 : h < .88 ? 3 : h < .97 ? 4 : 5; };
function genGeode(L, wx, wy, wz, sx, sy, sz) { const s = geodeAt(L.C, wx, wy, wz); if (s) { const t = geodeTier(); put(L, sx, sy, sz, s + t, gj0, gj1, gj2, gsd, hx(6), t, 6, 0); } }
function genDebris(L, wx, wy, wz, sx, sy, sz) {
  if (SYS.atm) return; cellRnd(wx, wy, wz, 4); const C = L.C, dk = SYS.a.deb;
  if (!dk || fW((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) - .78 + .3 * dk - (hx(1) - .5) * .25 - .6 * fC((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) <= 0) return;
  const r = hx(5); put(L, sx, sy, sz, .4 + 3.2 * r * r, gj0, gj1, gj2, gsd, 0, 0, 0, 0);
}
function genRing(L, wx, wy, wz, sx, sy, sz) { if (SYS.atm) return; cellRnd(wx, wy, wz, 12); if (hx(1) < SYS.a.st * .6) put(RV[gh >>> 4 & 3], sx, sy, sz, 320 + 520 * hx(5), gj0, gj1, gj2, gsd, 0, 0, 0, 0); }
function genMega(L, wx, wy, wz, sx, sy, sz) { if (SYS.atm) return; cellRnd(wx, wy, wz, 15); if (hx(1) < SYS.a.mega * .6) put(MV[gh >>> 4 & 1], sx, sy, sz, 7000 + 11000 * hx(5), gj0, gj1, gj2, gsd, 0, 0, 0, 0); }
function swarmAt(C, wx, wy, wz) { cellRnd(wx, wy, wz, 5); return fL((wx + gj0) * C, (wy + gj1) * C, (wz + gj2) * C) + (hx(1) - .5) * .4 > .8 - .3 * SYS.a.life[0] && SYS.a.life[0] > 0; }
const pack = (L, s, hue, hv, w) => { rs = gh; for (let k = 0; k < L.per; k++) put(L, gsx, gsy, gsz, s, gj0, gj1, gj2, gsd, rnd(), rnd(), hue + (rnd() - .5) * hv, w < 0 ? k : w); };
let gsx = 0, gsy = 0, gsz = 0;
function genJelly(L, wx, wy, wz, sx, sy, sz) { if (SYS.atm) { const y = (wy + .5) * L.C; if (y < 2200 || y > 7600) return; } if (swarmAt(L.C, wx, wy, wz)) { gsx = sx; gsy = sy; gsz = sz; pack(L, 1.8 + 3 * hx(5), hx(3), .18, -1); } }
function genColossus(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 16); if (hx(1) < SYS.a.life[1] * .7) { gsx = sx; gsy = sy; gsz = sz; pack(L, 45 + 60 * hx(5), hx(3), 0, 0); } }
function genMinnow(L, wx, wy, wz, sx, sy, sz) { if (SYS.atm) { const y = (wy + .5) * L.C; if (y < 1800 || y > 8200) return; } cellRnd(wx, wy, wz, 6); if (hx(1) < SYS.a.life[2] * .7) { gsx = sx; gsy = sy; gsz = sz; pack(L, .9 + hx(5), hx(3), .1, -1); } }
function genRay(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 7); if (hx(1) < SYS.a.life[3]) { gsx = sx; gsy = sy; gsz = sz; pack(L, 26 + 50 * hx(5), hx(3), 0, -1); } }
function genWhale(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 17); if (hx(1) < SYS.a.life[4] * .8) { gsx = sx; gsy = sy; gsz = sz; pack(L, 220 + 420 * hx(5), hx(3), .05, -1); } }
function genSerpent(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 18); if (hx(1) < SYS.a.life[5] * .6) { gsx = sx; gsy = sy; gsz = sz; pack(L, 45 + 90 * hx(5), hx(3), .2, -1); } }
const home = (wx, wy, wz, on, j) => { if (wx | wy | wz || !on) return 0; gj0 = gj1 = gj2 = j; return 1; };   // the cell that holds the gate
function genFleet(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 20); if (home(wx, wy, wz, SYS.a.fl >= .25, .06) || hx(1) < SYS.a.fl * .8 * (1 - fC((wx + .5) * L.C, (wy + .5) * L.C, (wz + .5) * L.C))) { gsx = sx; gsy = sy; gsz = sz; pack(L, 8 + 6 * hx(5), hx(3), 0, -1); } }
function genFrig(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 21); if (home(wx, wy, wz, SYS.a.fr >= .15, .05) || hx(1) < SYS.a.fr * .8 * (1 - fC((wx + .5) * L.C, (wy + .5) * L.C, (wz + .5) * L.C))) { gsx = sx; gsy = sy; gsz = sz; pack(FV[gh >>> 4 & 1], 450 + 900 * hx(5), hx(3), .3, -1); } }
function genDrone(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 22); if (Math.abs(wx) + Math.abs(wy) + Math.abs(wz) > 3 && hx(1) < SYS.a.dr * .16 + .008) { gsx = sx; gsy = sy; gsz = sz; pack(L, 1.6 + 1.8 * hx(5), .67, .02, -1); } }   // menders: silver
function genSiphon(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 24); if (Math.abs(wx) + Math.abs(wy) + Math.abs(wz) > 3 && hx(1) < SYS.a.dr * .13 + .008) { gsx = sx; gsy = sy; gsz = sz; pack(L, 2 + 1.6 * hx(5), .85, .02, -1); } }      // siphons: yellow, make fuel
function genSpark(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 25); if (Math.abs(wx) + Math.abs(wy) + Math.abs(wz) > 3 && hx(1) < SYS.a.dr * .13 + .008) { gsx = sx; gsy = sy; gsz = sz; pack(L, 1.4 + 1.4 * hx(5), .95, .02, -1); } }     // sparks: orange-red, charge the guns
function genDark(L, wx, wy, wz, sx, sy, sz) {                // banks of dark dust that dim whatever is behind them
  cellRnd(wx, wy, wz, 23); const C = L.C;
  const a = (fG((wx + .5) * C + 900, (wy + .5) * C, (wz + .5) * C) - .45) * 4; if (a <= 0) return;
  rs = gh; for (let k = 0; k < L.per; k++) put(L, sx, sy, sz, 300 + 500 * rnd(), rnd(), rnd(), rnd(), rnd(), Math.min(1, a), rnd(), rnd(), 0);
}
function genWisp(L, wx, wy, wz, sx, sy, sz) {
  cellRnd(wx, wy, wz, 8); const C = L.C;
  const a = (fG((wx + .5) * C, (wy + .5) * C, (wz + .5) * C) - .4) * 3.5; if (a <= 0) return;
  rs = gh;
  for (let k = 0; k < L.per; k++) put(L, sx, sy, sz, 260 + 480 * rnd(), rnd(), rnd(), rnd(), rnd(), Math.min(1, a), rnd(), rnd(), 0);
}
function genDust(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 9); const r = hx(5); put(L, sx, sy, sz, .025 + .11 * r * r, gj0, gj1, gj2, gsd, hx(6), 0, 0, 0); }
function genSpore(L, wx, wy, wz, sx, sy, sz) { cellRnd(wx, wy, wz, 10); if (hx(1) < .2) put(L, sx, sy, sz, .5 + 1.4 * hx(5), gj0, gj1, gj2, gsd, .4 + .6 * hx(6), 0, 0, 0); }

let cHit = 0, cNx = 0, cNy = 0, cNz = 0;                         // the last contact, and its surface normal
// keep the camera outside the solid asteroids of a layer
function collide(L, at) {
  const C = L.C, cx = Math.floor(px / C), cy = Math.floor(py / C), cz = Math.floor(pz / C);
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const s = at(C, cx + i, cy + j, cz + k); if (!s) continue;
    const x = px - (cx + i + gj0) * C, y = py - (cy + j + gj1) * C, z = pz - (cz + k + gj2) * C, d = Math.hypot(x, y, z), r = s * .93 + 2;
    if (d < r && d > 0) { const f = r / d; px += x * (f - 1); py += y * (f - 1); pz += z * (f - 1); cHit = 1; cNx = x / d; cNy = y / d; cNz = z / d; }
  }
}
