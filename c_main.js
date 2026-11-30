// ============================================================================
// Build everything (with a loading bar), then fly
// ============================================================================
await step(.06, 'Igniting stars past the edge…');
noiseTex();
// ---- what is remembered. The universe is regenerated from seeds every time; only the player's own marks on it
// are stored (IndexedDB, falling back to localStorage): cargo, credits, where they are, where they have been,
// which rocks they broke, task progress, discoveries, a courier job in hand.
const BUILD = 'v2.18';
// v1.74: if the last session ended in a graphics reset, put what was being built at the time in the log (F9 → Copy settings shows it)
try { const g = JSON.parse(localStorage.ieGlLost || 'null'); if (g) evLog(`Graphics · last reset (${g.build}, ${g.at.slice(0, 16).replace('T', ' ')}): ${g.was ? 'building the ' + g.was + ' program, ' + g.secs + ' s in' : 'no program was being built'}`); } catch {}                                          // shown on the pause screen. From v1.20 a new value keeps the save.
let draws = 0, verts = 0, frameDraws = 0, frameVerts = 0;
const _dei = gl.drawElementsInstanced.bind(gl), _de = gl.drawElements.bind(gl), _da = gl.drawArrays.bind(gl);
gl.drawElementsInstanced = (m, c, ty, off, n) => { draws++; verts += c * n; return _dei(m, c, ty, off, n); };
gl.drawElements = (m, c, ty, off) => { draws++; verts += c; return _de(m, c, ty, off); };
gl.drawArrays = (m, a, c) => { draws++; verts += c; return _da(m, a, c); };
const ST = { v: 1, hull: 100, cargo: [0, 0, 0, 0, 0, 0], credits: 0, sec: [0, 0, 0], loc: 0, visited: {}, dead: [], missions: {}, found: {}, courier: null };
let idb = null, saveT = 0, dNo = null;   // dNo: ore the full hold turned away, left alone for a while
function blankState(seed) {
  return { v: 1, hull: 100, cargo: [0, 0, 0, 0, 0, 0], credits: 0, sec: [0, 0, 0], loc: 0, visited: {}, dead: [], missions: {}, found: {}, courier: null, build: BUILD, seed: seed >>> 0, o2: 100, fuel: 100, wen: 100, spice: 60, spiceV: 1, deadNames: [], jumps: 0, lens: 0 };
}
function migrateState() {
  if (ST.seed == null) ST.seed = (Math.random() * 4294967296) >>> 0;
  const d = blankState(ST.seed >>> 0);
  for (const k of Object.keys(d)) if (ST[k] == null) ST[k] = d[k];
  if (!Array.isArray(ST.cargo)) ST.cargo = [0, 0, 0, 0, 0, 0];
  while (ST.cargo.length < 6) ST.cargo.push(0);
  if (!Array.isArray(ST.deadNames)) ST.deadNames = [];
  if (!Array.isArray(ST.sec) || ST.sec.length < 3) ST.sec = [0, 0, 0];
  if (!ST.chart || typeof ST.chart !== 'object') ST.chart = {};
  if (ST.lens == null) ST.lens = 0;
  if (ST.spice == null) ST.spice = 60;
  ST.build = BUILD; ST.v = 1;
}
async function loadState() {
  idb = await new Promise((r) => { try { const q = indexedDB.open('endless-space', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
  let d = null;
  if (idb) d = await new Promise((r) => { try { const q = idb.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
  if (!d) try { d = JSON.parse(localStorage.esState || 'null'); } catch {}
  if (d && d.v === 1) Object.assign(ST, d);
  migrateState();
  MASTER = ST.seed >>> 0; HOME = hs(MASTER ^ 0x40E) >>> 0;
}
function newUniverse() {
  if (!confirm('Start a new universe? This pilot\'s charts, credits and crew will be left behind.')) return;
  CFG.diff = 1; CFG.diffPick = 0; try { localStorage.ibCfg = JSON.stringify(CFG); } catch {}
  for (const q of Object.keys(ST)) delete ST[q];
  Object.assign(ST, blankState((Math.random() * 4294967296) >>> 0));
  try { if (idb) idb.transaction('kv', 'readwrite').objectStore('kv').put(ST, 'state'); else localStorage.esState = JSON.stringify(ST); } catch {}
  setTimeout(() => location.reload(), 400);
}
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { if (idb) idb.transaction('kv', 'readwrite').objectStore('kv').put(ST, 'state'); else localStorage.esState = JSON.stringify(ST); } catch {} }, 1000); }
if (!TEST || QS.has('keep')) await loadState();
SYS = mkSys(sysIdAt(ST.sec[0], ST.sec[1], ST.sec[2])); SYS.sec = ST.sec;
await step(.18, 'Pouring nebulae into the void…');
bakeNebula(SYS.seed);
await step(.36, 'Seeding ore in the rocks…');
const fam = (sub) => [0, 1, 2].map((v) => rockMesh(sub, (x, y, z) => rockR(v, x, y, z)));
const mHi = fam(LV > 1 ? 4 : 5), mMid = fam(4), mFar = fam(LV > 1 ? 2 : 3), mLo = fam(1), mShard = [0, 1].map((v) => rockMesh(3, (x, y, z) => shardR(v, x, y, z)));
await step(.5, 'Waking the leviathans…');
const mSiphon = siphonMesh(), mSpark = sparkMesh(), mCry = crystalMesh(), mJelly = jellyMesh(), mRay = rayMesh(), mDart = dartMesh(), mRing = ringMesh(), mSpire = spireMesh(), mWhale = whaleMesh(), mSerp = serpentMesh(), mTen = tendrilMesh(), mQuad = quadMesh(), mBox = boxMesh(), mCock = cockpitMesh(), mFighter = fighterMesh(), mFrig = [frigateMesh(0), frigateMesh(1)], mDrone = droneMesh(), mGate = gateMesh();
for (const g of ST.dead) dead.add(g);
await step(.62, 'Growing crystal…');
const pStep = async (p, t, vs, fs) => { await step(p, t); DG.load = `${Math.round(p * 100)}% ${t}`; try { localStorage.ieDiagHB = JSON.stringify(dgSnap(0)); } catch {} const t0 = performance.now(), r = await progA(vs, fs), ms = Math.round(performance.now() - t0); if (ms > 120) evLog(`Load · ${Math.round(p * 100)}% ${t} ${ms} ms`); return r; };   // one step per program: the bar moves as each one is ready
await dgGate();
// v1.95: the racing line. Hold a target and a GPS line draws out to it; keep holding and a laser racing track builds from the ship,
// rib by rib: two rails, a curved trough between them, posts along the edges, all in the HUD colour. The path is generated from the
// target and the field: a bezier toward the target with a seeded weave, pushed out of every big and huge rock's no-hit sphere, so it
// threads the gaps, and spaced to the speed you fly so its turns stay flyable at full throttle or boost. On the track a gentle pull
// keeps you on the line ("gravity"); steer off hard and you break free, and a laser connector redraws toward the track ahead.
// v2.10: the cockpit's light colour (the HUD colour at full strength), and when the middle-button pull started
let ckHk = [1, .5, .13], ckHkH = -1, trkMM0 = 0, trkLastOn = -99, trkWh = 0, trkWhT = 0, mmEatUp = 0;
// v2.18: the comfortable ride. The ship aims at a point a little way down the road (averaged over the stretch ahead, so the
// line it flies is the smooth one inside the road's width), and the push that gets it there is capped in g and eased in.
let rcA = [0, 0, 0], rcReb = -9, rcGmax = 0, rcJmax = 0;
const menuRideP = () => RCX && (jpOpen || PIP.big || invOpen) && trkRv > .5;
function rcAim(L) {
  const P = trk.dP, n = trk.dn; let i = Math.min(n, trkJ * 3), d = 0, sx = 0, sy = 0, sz = 0, sw = 0, prev = [px, py, pz];
  for (; i <= n && d < L; i++) { const p = P[i]; d += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p; const wgt = d / L; sx += p[0] * wgt; sy += p[1] * wgt; sz += p[2] * wgt; sw += wgt; }
  return sw > 0 ? [sx / sw, sy / sw, sz / sw] : P[n];
}
let trkRide = 0, trkPaid = 0, trkMM = 0, trk = null, trkId = '', trkHold = 0, trkRv = 0, trkGps = 0, trkOn = 0, trkJ = 0, trkTip = 0, trkLat = 1e9, trkW = 30, trkT0 = 0;
const trkH = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
function trkPush(p) { for (const [L, at, m] of [[LH, hugeAt, 1.25], [LB, bigAt, 1.35]]) { const C = L.C, cx = Math.floor(p[0] / C), cy = Math.floor(p[1] / C), cz = Math.floor(p[2] / C);
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const s = at(C, cx + i, cy + j, cz + k); if (!s) continue;
    const ox = (cx + i + gj0) * C, oy = (cy + j + gj1) * C, oz = (cz + k + gj2) * C, dx = p[0] - ox, dy = p[1] - oy, dz = p[2] - oz, d = Math.hypot(dx, dy, dz), need = s * m + trkW + 25;
    if (d < need && d > 1e-3) { const f = need / d; p[0] = ox + dx * f; p[1] = oy + dy * f; p[2] = oz + dz * f; } } } }
function trkTgt(c) { return c.npc ? [c.npc.x, c.npc.y, c.npc.z] : [c.x, c.y, c.z]; }
function trkBuild(c, from) {
  const sp = Math.max(160, Math.hypot(vx, vy, vz)), F = from ? from.t : [sFx, sFy, sFz], O = from ? from.p : [px + sFx * 40, py + sFy * 40, pz + sFz * 40], T = trkTgt(c);
  let dx = T[0] - O[0], dy = T[1] - O[1], dz = T[2] - O[2]; const D = Math.hypot(dx, dy, dz) || 1, u = [dx / D, dy / D, dz / D], L = Math.max(300, Math.min(D - (c.far ? 0 : 80), Math.max(1600, sp * 12), 7000));
  trkW = Math.max(36, Math.min(95, sp * .11));   // v1.98: twice as wide
  const E = [O[0] + u[0] * L, O[1] + u[1] * L, O[2] + u[2] * L], n = Math.max(10, Math.min(48, Math.round(L / Math.max(110, sp * .45))));
  let B = [u[1] * sUz - u[2] * sUy, u[2] * sUx - u[0] * sUz, u[0] * sUy - u[1] * sUx]; const bl = Math.hypot(B[0], B[1], B[2]) || 1; B = [B[0] / bl, B[1] / bl, B[2] / bl];
  const N = [B[1] * u[2] - B[2] * u[1], B[2] * u[0] - B[0] * u[2], B[0] * u[1] - B[1] * u[0]], h = trkH(c.id + ':' + SYS.id), A = Math.min(L * .07, 280), fq = 1 + Math.floor(h * 3), ph = h * 6.283;
  const P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, cc = 3 * (1 - t) * t * t, e = t ** 3, w = Math.sin(Math.PI * t) * (from ? Math.min(1, t * 3) : 1), s1 = A * w * Math.sin(t * fq * 6.283 + ph), s2 = A * .45 * w * Math.sin(t * fq * 3.14 + ph * 1.7), p = [0, 0, 0];
    for (let q = 0; q < 3; q++) p[q] = a * O[q] + b * (O[q] + F[q] * L * .35) + cc * (E[q] - u[q] * L * .3) + e * E[q] + B[q] * s1 + N[q] * s2;
    if (i > 0) trkPush(p); P.push(p); }
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n; i++) for (let q = 0; q < 3; q++) P[i][q] = (P[i - 1][q] + 2 * P[i][q] + P[i + 1][q]) / 4;
  for (let i = 1; i <= n; i++) trkPush(P[i]);
  // frames: tangent, a side vector carried along (parallel transport) and banked into the turns, and the track's up
  const Tn = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; });
  const S = [], U = []; let sd = B.slice();
  for (let i = 0; i <= n; i++) { const t = Tn[i], dp = sd[0] * t[0] + sd[1] * t[1] + sd[2] * t[2]; sd = [sd[0] - t[0] * dp, sd[1] - t[1] * dp, sd[2] - t[2] * dp]; const l = Math.hypot(sd[0], sd[1], sd[2]) || 1; sd = [sd[0] / l, sd[1] / l, sd[2] / l];
    const up = [t[1] * sd[2] - t[2] * sd[1], t[2] * sd[0] - t[0] * sd[2], t[0] * sd[1] - t[1] * sd[0]], tn = Tn[Math.min(n, i + 1)], tp = Tn[Math.max(0, i - 1)], turn = ((tn[0] - tp[0]) * sd[0] + (tn[1] - tp[1]) * sd[1] + (tn[2] - tp[2]) * sd[2]), bk = Math.max(-.6, Math.min(.6, turn * 4)), cb = Math.cos(bk), sb = Math.sin(bk);
    S.push([sd[0] * cb + up[0] * sb, sd[1] * cb + up[1] * sb, sd[2] * cb + up[2] * sb]); U.push([up[0] * cb - sd[0] * sb, up[1] * cb - sd[1] * sb, up[2] * cb - sd[2] * sb]); }
  // v1.97: a smooth copy for drawing: Catmull-Rom through the points, three steps per stretch, frames blended between
  const DN = 3, dP = [], dS = [], dU = [], nz = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  for (let i = 0; i < n; i++) for (let k = 0; k < DN; k++) { const f = k / DN, p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)], f2 = f * f, f3 = f2 * f, q = [0, 0, 0];
    for (let a = 0; a < 3; a++) q[a] = .5 * (2 * p1[a] + (p2[a] - p0[a]) * f + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * f2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * f3);
    dP.push(q); dS.push(nz([S[i][0] * (1 - f) + S[i + 1][0] * f, S[i][1] * (1 - f) + S[i + 1][1] * f, S[i][2] * (1 - f) + S[i + 1][2] * f])); dU.push(nz([U[i][0] * (1 - f) + U[i + 1][0] * f, U[i][1] * (1 - f) + U[i + 1][1] * f, U[i][2] * (1 - f) + U[i + 1][2] * f])); }
  dP.push(P[n]); dS.push(S[n]); dU.push(U[n]);
  trk = { P, T: Tn, S, U, n, id: c.id, dP, dS, dU, dn: n * DN }; trkT0 = tm;
}
function trkNear() { let best = 1e18, bj = 0, bq = null; const P = trk.P;
  for (let i = Math.max(0, trkJ - 4); i < trk.n; i++) { const a = P[i], b = P[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ey * ey + ez * ez || 1; let t = ((px - a[0]) * ex + (py - a[1]) * ey + (pz - a[2]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a[0] + ex * t, qy = a[1] + ey * t, qz = a[2] + ez * t, d = (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2; if (d < best) { best = d; bj = i; bq = [qx, qy, qz, t]; } }
  trkJ = bj; return bq; }
function trkTick(dt, fly) {
  if (!TRX || !fly || SYS.atm || hl || entLock || gvOn || hudHide) { trk = null; trkRv = trkGps = 0; trkOn = 0; trkMM = 0; return; }
  const c = navCur(); if (!c) { trk = null; trkId = ''; return; }
  if (c.id !== trkId) { trkId = c.id; trk = null; trkHold = 0; trkRv = 0; trkGps = 0; trkOn = 0; trkJ = 0; }
  trkHold += dt; trkGps = Math.min(1, trkGps + dt / .5); if (trkHold > 1.1) trkRv = Math.min(1, trkRv + dt / 1.6);
  if (!trk && trkHold > .25) trkBuild(c);
  if (!trk) return;
  const Q = trkNear(), j = trkJ, T = trk.T[j], lx = px - Q[0], ly = py - Q[1], lz = pz - Q[2], sp = Math.hypot(vx, vy, vz) || 1, along = (vx * T[0] + vy * T[1] + vz * T[2]) / sp;
  trkLat = Math.hypot(lx, ly, lz);
  // near the end, or far off it: lay the next stretch from where the track goes (or from the ship when lost)
  if (j > trk.n * .62 && trkTgtDist(c) > 400) { const k = trk.n; trkBuild(c, { p: trk.P[k], t: trk.T[k] }); trkJ = 0; }
  else if (trkLat > 1800) { trkBuild(c); trkJ = 0; }
  const W = trkW;
  if (trkOn) trkLastOn = tm;
  if (trkWh && (tm > trkWhT || (trkOn && trkLat < W * .5))) { trkWh = 0; trkMM = 0; }   // v2.17: a guide tap pulls until you are on the line, or 3 s
  if (!trkOn && trkRv > .9 && trkLat < W * 1.1 && along > .8) { trkOn = 1; buzz(.3, 90); }
  else if (trkOn && !trkMM && !menuRideP() && (trkLat > W * (RCX ? 3 : 2.2) || along < (RCX ? .3 : .45))) { trkOn = 0; if (tm > trkTip) { trkTip = tm + 25; tip('Off the line · the track redraws toward you; fly back onto it', 2500); } }
  // v1.97: hold the middle button with a track up: the ship is drawn onto the road a little ahead and turned to run along it
  if (trkMM) { const g = MRG, ram = g > 0 ? Math.min(1, (tm - trkMM0) / (.9 * g)) : 1, ram2 = 1 - g + g * ram * ram * (3 - 2 * ram), lead = 40 + (Math.max(120, sp * 1.1) - 40) * g, k2 = Math.min(trk.n, trkJ + (g >= .5 ? 2 : 1)), A = trk.P[k2], T2 = trk.T[k2], ax = A[0] + T2[0] * lead - px, ay = A[1] + T2[1] * lead - py, az = A[2] + T2[2] * lead - pz, ad = Math.hypot(ax, ay, az) || 1, pull = Math.min(1, dt * (1.8 - .95 * g) * ram2);
    const vv = Math.max(sp, 120); let gx = (ax / ad * vv - vx) * pull, gy = (ay / ad * vv - vy) * pull, gz = (az / ad * vv - vz) * pull;
    if (RCX) { const cap = (bst > .3 ? 2.2 : 1.2) * 9.81 * dt, gm = Math.hypot(gx, gy, gz); if (gm > cap) { gx *= cap / gm; gy *= cap / gm; gz *= cap / gm; } }   // v2.18: the guide's merge is capped too (2.2 g boosting, 1.2 g at throttle)
    vx += gx; vy += gy; vz += gz;
    const aim = trkLat > W * .8 ? [ax / ad, ay / ad, az / ad] : T2, yp = ypFromDir(aim), ea = Math.min(1, dt * (2.2 - 1.1 * g) * ram2); let dy = yp[0] - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * ea; pitch += (yp[1] - pitch) * ea; if (g < .5) snap = 1;
    if (trkLat < W * .9) { if (!trkOn) buzz(.3, 90); trkOn = 1; } }
  // v1.98: the road's gravity: a pull toward the centre line that grows the farther out you are (like falling into a groove),
  // sideways drift damped, and a slipstream along the road: up to 25% faster than you'd go off it. Weaker while boosting.
  const menuRide = RCX && (jpOpen || PIP.big || invOpen) && trkRv > .5;   // a menu open: you can't steer, so the road keeps you
  if (menuRide && trkLat > W * 2.5 && trkLat < 1800 && tm - rcReb > 2) { rcReb = tm; trkBuild(c); trkJ = 0; }   // and redraws from where you are
  if (menuRide && !trkOn && trkLat < W * 1.1) trkOn = 1;
  if (RCX && (trkOn || menuRide)) { const G = 9.81, aCap = (bst > .3 ? 1.5 : .8) * G * (trkOn ? 1 : .6), A = rcAim(Math.min(700, Math.max(80, sp * 1.3))), ax = A[0] - px, ay = A[1] - py, az = A[2] - pz, ad = Math.hypot(ax, ay, az) || 1, vs = Math.max(sp, menuRide ? 60 : 0);
    let rx = (ax / ad * vs - vx) / .9, ry = (ay / ad * vs - vy) / .9, rz = (az / ad * vs - vz) / .9; const rm = Math.hypot(rx, ry, rz); if (rm > aCap) { rx *= aCap / rm; ry *= aCap / rm; rz *= aCap / rm; }   // the push it needs, capped in g
    const kf = Math.min(1, dt / .35), ox = rcA[0], oy = rcA[1], oz = rcA[2]; rcA[0] += (rx - rcA[0]) * kf; rcA[1] += (ry - rcA[1]) * kf; rcA[2] += (rz - rcA[2]) * kf;   // eased in over a third of a second: no jolts
    if (dt > 0) { rcJmax = Math.max(rcJmax, Math.hypot(rcA[0] - ox, rcA[1] - oy, rcA[2] - oz) / dt / G); rcGmax = Math.max(rcGmax, Math.hypot(...rcA) / G); }
    vx += rcA[0] * dt; vy += rcA[1] * dt; vz += rcA[2] * dt;
    if (trkOn) { const va = vx * T[0] + vy * T[1] + vz * T[2]; if (va > 30) { vx += T[0] * 2 * dt; vy += T[1] * 2 * dt; vz += T[2] * 2 * dt; } }   // a gentle slipstream (0.2 g) along the road
    if (menuRide) { const yp = ypFromDir([vx / (Math.hypot(vx, vy, vz) || 1), vy / (Math.hypot(vx, vy, vz) || 1), vz / (Math.hypot(vx, vy, vz) || 1)]), mx = .5 * dt; let dy = yp[0] - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += Math.max(-mx, Math.min(mx, dy)); pitch += Math.max(-mx, Math.min(mx, yp[1] - pitch)); }   // the nose follows, gently
  } else { rcA[0] = rcA[1] = rcA[2] = 0; }
  if (trkOn) { const g = bst > .3 ? .45 : 1, va = vx * T[0] + vy * T[1] + vz * T[2], lvx = vx - T[0] * va, lvy = vy - T[1] * va, lvz = vz - T[2] * va, k = (2.2 + 3.5 * Math.min(1, trkLat / W)) * g;
    if (!RCX) { vx += (-lx * k - lvx * 1.1 * g) * dt; vy += (-ly * k - lvy * 1.1 * g) * dt; vz += (-lz * k - lvz * 1.1 * g) * dt;
    if (va > 30) { const sl = Math.min(va * .25, 160) * dt * .6; vx += T[0] * sl; vy += T[1] * sl; vz += T[2] * sl; } }
    // the reward for staying on: the road feeds you purple spice (hyperlight charge) and a little credit as you ride it
    trkRide += dt; spP(dt * 1.7); if (trkRide - trkPaid > 6) { trkPaid = trkRide; ST.credits += 4 + Math.min(16, trkRide / 6 | 0); pop(`ON THE LINE ${trkRide | 0}s · +${4 + Math.min(16, trkRide / 6 | 0)} CR · SPICE`, '#b57bff'); }
    if (Math.random() < dt * 30) { const i = Math.min(trk.dn, trkJ * 3 + 6 + (Math.random() * 30 | 0)), sd = Math.random() < .5 ? -1 : 1, P0 = trk.dP[i], S0 = trk.dS[i], x = P0[0] + S0[0] * W * sd, y = P0[1] + S0[1] * W * sd, z = P0[2] + S0[2] * W * sd, dx = px - x, dy = py - y, dz = pz - z, dd = Math.hypot(dx, dy, dz) || 1, v = dd / .9;
      spark(x, y, z, dx / dd * v + vx, dy / dd * v + vy, dz / dd * v + vz, .9, .9, -.6, .9, .55, 2.2, 0); } }   // shimmering motes stream off the rails into the ship
  else { if (trkRide > 0) trkRide = Math.max(0, trkRide - dt * 3); trkPaid = Math.min(trkPaid, trkRide); }
}
const trkTgtDist = (c) => { const T = trkTgt(c); return Math.hypot(T[0] - px, T[1] - py, T[2] - pz); };
// v2.02 (RFX): within about three road-widths of the ship the road fades to 40% strength, smoothly, so it reads as see-through up close
function trkDraw() {
  DRT.n = 0; if (!trk || !trkGps) return;
  const P = trk.dP, S = trk.dS, U = trk.dU, n = trk.dn, W = trkW, pal = HCOL[CFG.hud][1], lin = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)), cm = lin(pal[0]), ca = lin(pal[3]), j0 = Math.max(0, trkJ * 3 - (RKX && trkOn ? 9 : 2));
  const fN = Math.max(140, W * 3), seg = (a, b, col, k, w) => { const ax = a[0] - px, ay = a[1] - py, az = a[2] - pz, d = Math.hypot(ax, ay, az); if (d > 9000) return; if (RFX && d < fN) { const t = d / fN, lo = RKX && trkOn ? .75 : .4; k *= lo + (1 - lo) * t * t * (3 - 2 * t); } put(DRT, ax, ay, az, (w || .2) * .7 + d * .0006, b[0] - a[0], b[1] - a[1], b[2] - a[2], 0, col[0] * k, col[1] * k, col[2] * k, 0); };
  const at = (i, s, h) => [P[i][0] + S[i][0] * s + U[i][0] * h, P[i][1] + S[i][1] * s + U[i][1] * h, P[i][2] + S[i][2] * s + U[i][2] * h];
  const ng = Math.floor(n * trkGps), nr = n * trkRv, onK = trkOn ? 1.25 : 1;
  for (let i = j0; i < ng; i++) if ((i >> 1) % 2 === 0) seg(P[i], P[i + 1], ca, trkRv > .99 ? .35 : 1, .26);   // the GPS line: dashed, along the centre
  if (trkRv <= 0) return;
  const prof = [[-1, .04], [-.55, -.07], [0, -.1], [.55, -.07], [1, .04]];                         // the curved racing surface, across
  for (let i = j0; i < n && i < nr; i++) { const age = nr - i, sh = trkOn ? 1 + .9 * Math.max(0, Math.sin(i * .45 + tm * 9)) ** 3 : 1, fl = (age < 4 ? 1 + (4 - age) * .35 : 1) * sh, k = .95 * fl * onK;   // a shimmer runs down the rails toward you while you ride
    const pl = RFX2 ? Math.max(0, 1 - Math.abs((((i - tm * 16) % 30) + 30) % 30 - 15) / 2.2) : 0, kr = k * (1 + 1.8 * pl);   // v2.14: light pulses running up the rails toward the target
    seg(at(i, -W, W * .04), at(i + 1, -W, W * .04), cm, kr); seg(at(i, W, W * .04), at(i + 1, W, W * .04), cm, kr);   // rails: smooth curves
    if (RFX2 && i % 3 === 0) seg(at(i, 0, -W * .1), at(Math.min(i + 3, n), 0, -W * .1), ca, .06 * fl * onK, Math.max(3, W * .09));   // a faint glowing lane down the middle
    if (RFX2 && i % 9 === 0 && i + 2 < nr) { const ph = ((((i / 9) | 0) - tm * 2.5) % 6 + 6) % 6, kc = (.24 + .6 * (ph < 1 ? 1 - ph : 0)) * fl * onK;   // chevrons on the surface, lit one after another toward the target
      seg(at(i, -W * .32, -W * .08), at(i + 2, 0, -W * .1), ca, kc, .24); seg(at(i + 2, 0, -W * .1), at(i, W * .32, -W * .08), ca, kc, .24); }
    if (i % 6 === 0) for (let q = 0; q < 4; q++) seg(at(i, prof[q][0] * W, prof[q][1] * W), at(i, prof[q + 1][0] * W, prof[q + 1][1] * W), ca, .42 * fl * onK, .22);   // a rib every other point
    if (i % 6 === 0 && i + 6 <= n && i + 6 < nr) for (let q = 0; q < 4; q++) { const up = (q + (i / 6 | 0)) & 1, a0 = up ? q : q + 1, a1 = up ? q + 1 : q; seg(at(i, prof[a0][0] * W, prof[a0][1] * W), at(i + 6, prof[a1][0] * W, prof[a1][1] * W), ca, .22 * fl * onK, .18); }   // the surface triangulated between ribs, diagonals alternating
    if (i % 12 === 0) { seg(at(i, -W, W * .04), at(i, -W, W * .4), ca, .6 * fl, .24); seg(at(i, W, W * .04), at(i, W, W * .4), ca, .6 * fl, .24); } }   // posts
  if (!trkOn && trkRv > .99 && trkLat > trkW * 1.2 && trkLat < 1800) {        // off the line: a laser connector curves from the ship back to the track ahead
    const k = Math.min(trk.n, trkJ + 3), E = trk.P[k], Tk = trk.T[k], O = [px + sFx * 30, py + sFy * 30, pz + sFz * 30], L = Math.hypot(E[0] - O[0], E[1] - O[1], E[2] - O[2]); let prv = O;
    for (let s2 = 1; s2 <= 16; s2++) { const t = s2 / 16, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, cc = 3 * (1 - t) * t * t, e = t ** 3, p = [0, 0, 0]; for (let q = 0; q < 3; q++) p[q] = a * O[q] + b * (O[q] + [sFx, sFy, sFz][q] * L * .35) + cc * (E[q] - Tk[q] * L * .35) + e * E[q]; if (s2 & 1) seg(prv, p, ca, .8, .24); prv = p; } }
}
// v1.99: ramming a rich rock (geode). Fly into one fast enough and it cracks open: 2 gems spill out, fewer than the laser gets
// (a lasered geode gives 3-6 gems, and the mining laser adds more per pickup); the hull takes a knock and the ship bounces off.
// Slower than 60 u/s you just bump it.
function ramGeode() {
  const L = LG, D = L.d, C = L.C, N = L.N, Hh = N / 2;
  for (let n = L.n, o = 0; n > 0; n--, o += F) { const size = D[o + 3]; if (!size) continue;
    const rx = ((D[o] - L.mx + Hh) % N + N) % N - Hh, ry = ((D[o + 1] - L.my + Hh) % N + N) % N - Hh, rz = ((D[o + 2] - L.mz + Hh) % N + N) % N - Hh;
    const cx = (rx + D[o + 4]) * C - L.fx, cy = (ry + D[o + 5]) * C - L.fy, cz = (rz + D[o + 6]) * C - L.fz, d = Math.hypot(cx, cy, cz), r = size + 6;
    if (d > r || d < 1e-3) continue;
    const nx = -cx / d, ny = -cy / d, nz = -cz / d, vn = vx * nx + vy * ny + vz * nz;
    px += nx * (r - d); py += ny * (r - d); pz += nz * (r - d);
    if (vn >= 0) continue;
    vx -= nx * vn * 1.6; vy -= ny * vn * 1.6; vz -= nz * vn * 1.6; vx *= .7; vy *= .7; vz *= .7; trauma = Math.min(1, trauma + .5);
    if (-vn < 60) { thud(-vn); continue; }
    cellRnd(L.root.cx + rx, L.root.cy + ry, L.root.cz + rz, L.salt); dead.add(gh); ST.dead.push(gh); if (ST.dead.length > 6000) ST.dead.splice(0, 1000); dmg.delete(gh); D[o + 3] = 0; L.root.cx = 1e9;
    const tier = D[o + 9] || 3; shatter(px - nx * size, py - ny * size, pz - nz * size, size, D[o + 8], 0, 0, 0, 0, 0, -nx, -ny, -nz);
    for (let k = 0; k < 2; k++) { rdir(); spawnD(2, px - nx * size * .6 + rd[0] * 6, py - ny * size * .6 + rd[1] * 6, pz - nz * size * .6 + rd[2] * 6, rd[0] * 4, rd[1] * 4, rd[2] * 4, .55, 0, tier, 0, 90); }
    hurtSrc = 'rock'; hurtSrcT = tm; hurt(Math.min(12, (-vn - 60) * .05 + 3)); pop('RAMMED A RICH ROCK · SOME ORE · THE LASER GETS MORE', '#ffb44a'); save(); break; }
}
// v1.93: the shader timing lab (test builds, TEST panel): compiles each big program and pieces of the sky in the background, one
// at a time, each with a fresh salt so the browser's shader cache can't answer, and logs how long the driver took. On Windows
// this is where the 69% wait and the planet sky's build time come from, so it shows which part to shrink.
async function shaderLab(say) {
  const salt = (src, defs) => src.replace('#version 300 es', '#version 300 es' + defs.map((d) => '\n#define ' + d).join('') + '\n#define LABS ' + (1 + Math.random() * 1e6 | 0) + '.0').replace(/void main\(\)\s*\{/, 'void main(){if(gl_FragCoord.x<-LABS)discard;');
  const V = [['space sky', TRI_V, SKY_F, []], ['space sky · loop noise', TRI_V, SKY_F, ['LOOPN']], ['space sky · no planets', TRI_V, SKY_F, ['NOPL']], ['space sky · no close star', TRI_V, SKY_F, ['NOCS']], ['space sky · no big stars', TRI_V, SKY_F, ['NOBS']], ['space sky · no extras', TRI_V, SKY_F, ['NOFX']],
    ['planet sky', TRI_V, SKY_F, ['ATM']], ['planet sky · no ground detail', TRI_V, SKY_F, ['ATM', 'NOGND']], ['planet sky · no planets', TRI_V, SKY_F, ['ATM', 'NOPL']], ['planet sky · no stars or extras', TRI_V, SKY_F, ['ATM', 'NOCS', 'NOBS', 'NOFX']], ['clouds', TRI_V, CLD_F, []], ['ground', TER_V, TER_F, []]];
  const res = [];
  for (let i = 0; i < V.length; i++) { const [n, vs, fs, d] = V[i]; say(`Lab ${i + 1}/${V.length}: ${n}…`); const t0 = performance.now(); let ms;
    try { const p = await progA(vs, salt(fs, d)); ms = Math.round(performance.now() - t0); try { gl.deleteProgram(p.p); } catch {} } catch (e) { ms = 'error ' + String(e.message || e).slice(0, 60); }
    res.push(`${n} ${ms}${typeof ms === 'number' ? ' ms' : ''}`); dgNote('lab', `Lab · ${n}: ${ms}${typeof ms === 'number' ? ' ms' : ''}`); await new Promise((r) => setTimeout(r, 400)); }
  say('Lab done · Copy report'); evLog('Lab · ' + res.join(' · ')); }
const SKYS = SKY_F.replace('#version 300 es', '#version 300 es' + (dgOff('skyplanets') ? '\n#define NOPL' : '') + (dgOff('skyfx') ? '\n#define NOFX' : '') + (dgOff('skystars') ? '\n#define NOBS' : '') + (dgOff('skyground') ? '\n#define NOGND' : ''));
const P_ROCK = await pStep(.63, 'Carving the rocks…', ROCK_V, ROCK_F), P_CRY = await pStep(.645, 'Growing crystal…', CRY_V, CRY_F), P_LIFE = await pStep(.66, 'Waking the drifters…', LIFE_V, LIFE_F), P_SPR = await pStep(.675, 'Scattering motes…', SPR_V, SPR_F);
const P_SKY = await pStep(.69, 'Painting the sky, star by star…', TRI_V, SKYS), P_BLUR = await pStep(.72, 'Softening the glare…', TRI_V, BLUR_F), P_RAY = await pStep(.73, 'Bending the light…', TRI_V, RAY_F.replace('precision', `#define NS ${Q.rays}\nprecision`)), P_COMP = await pStep(.745, 'Grinding the lens…', TRI_V, COMP_F), P_COCK = await pStep(.76, 'Lighting the dash…', COCK_V, COCK_F), P_SHIP = await pStep(.775, 'Plating the hulls…', SHIP_V, ROCK_F), P_AO = await pStep(.78, 'Shading the creases…', TRI_V, AO_F);
const P_CAB = await pStep(.79, 'Warming the cab…', COCK_V, COCK_F.replace('#version 300 es', '#version 300 es\n#define CABIN'));   // the quarters and the aux screen: their materials stay out of the dash's shader
gl.useProgram(P_CAB.p); gl.uniform1i(P_CAB.u.uPip, 6);   // the aux screen's picture lives in texture slot 6
gl.useProgram(P_SHIP.p); gl.uniform3fv(P_SHIP.u['uTier[0]'], TCOL); gl.uniform1i(P_SHIP.u.uKind, 4); gl.uniform1f(P_SHIP.u.uFlat, 0);
gl.useProgram(P_ROCK.p); gl.uniform3fv(P_ROCK.u['uTier[0]'], TCOL);
await step(.8, 'Rousing the swarms…');

const LTi = Layer(26000, 4, 1, genTitan, 14), LH = Layer(1500, 10, 1, genHuge, 2), LB = Layer(230, 12, 1, genBig, 1), LS = Layer(48, 18, 1, genSmall, 3);
TV = [LTi, Sub(LTi, 1), Sub(LTi, 1)]; HV = [LH, Sub(LH, 1), Sub(LH, 1)]; LTd = Sub(LH, 28);
BF = [LB, Sub(LB, 1), Sub(LB, 1)]; BN = [Sub(LB, 1), Sub(LB, 1), Sub(LB, 1)]; LC = Sub(LB, 7); LTb = Sub(LB, 11);
SV = [LS, Sub(LS, 1), Sub(LS, 1)];
const LG = Layer(700, 6, 1, genGeode, 13), LD = Layer(60, 14, 1, genDebris, 4), LR = Layer(6000, 4, 1, genRing, 12), LMg = Layer(45000, 4, 1, genMega, 15);
RV = [LR, Sub(LR, 1), Sub(LR, 1), Sub(LR, 1)]; MV = [LMg, Sub(LMg, 1)];
const LJ = Layer(800, 6, Math.round(96 * Q.per), genJelly, 5), LQ = Layer(7000, 4, 1, genColossus, 16), LM = Layer(420, 6, Math.round(80 * Q.per), genMinnow, 6);
const LY = Layer(1800, 4, 5, genRay, 7), LWh = Layer(5000, 4, 2, genWhale, 17), LSp = Layer(700, 6, 5, genSerpent, 18);
const LF = Layer(1400, 6, 12, genFleet, 20), LFr = Layer(9000, 4, 2, genFrig, 21), LDr = Layer(600, 6, Math.round(48 * Q.per), genDrone, 22), LDk = Layer(700, 6, 3, genDark, 23);
FV = [LFr, Sub(LFr, 2)];
const LW = Layer(520, 6, 2, genWisp, 8), LU = Layer(14, 28, 1, genDust, 9), LP = Layer(110, 10, 1, genSpore, 10);
const LDs = Layer(600, 6, Math.round(40 * Q.per), genSiphon, 24), LDe = Layer(600, 6, Math.round(40 * Q.per), genSpark, 25);
const LAYERS = [LTi, LH, LB, LS, LG, LD, LR, LMg, LJ, LQ, LM, LY, LWh, LSp, LW, LU, LP, LF, LFr, LDr, LDk, LDs, LDe];
if (typeof v122Boot === 'function') v122Boot();
const SHOOT = [...HV, ...BF, ...BN, ...SV, LG];             // everything the gun can break
const DRT = Dyn(640), DGt = Dyn(1), DTr = Dyn(1), GATE = 280, DC = [Dyn(420), Dyn(420)], DGm = Dyn(240), DT = Dyn(200), DPa = Dyn(900);

const G = new Float32Array(52), ubo = gl.createBuffer(), VA0 = gl.createVertexArray();
gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, G.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
const SUN = nrm([.45, .32, -.83]);
const VAC = gl.createVertexArray(), M3 = new Float32Array(9);
gl.bindVertexArray(VAC); gl.bindBuffer(gl.ARRAY_BUFFER, mCock.vb);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 24);
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mCock.ib); gl.bindVertexArray(null);

// ---- render targets, rebuilt when the window, the render scale or the eye size changes ----
let W = 0, H = 0, S = 1, T = null, junk = [], stereo = 0;
function ensureT(w, h) {
  if (T && T.w === w && T.h === h) return;
  for (const [k, o] of junk) k === 0 ? gl.deleteTexture(o) : k === 1 ? gl.deleteFramebuffer(o) : gl.deleteRenderbuffer(o);
  junk = [];
  const keepT = (t) => { junk.push([0, t.t], [1, t.f]); return t; };
  const rb = (fmt, n) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); n ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h); junk.push([2, r]); return r; };
  T = { w, h, hdr: keepT(tex2(w, h, true)), bl: [], ms: null };
  const aa = Math.min(Q.aa, gl.getParameter(gl.MAX_SAMPLES));
  if (aa > 1) {
    T.ms = gl.createFramebuffer(); junk.push([1, T.ms]); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(HDRI, aa));
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, aa));
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.hdr.f);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, 0));
  }
  for (let i = 1; i < 7; i++) T.bl.push(keepT(tex2(Math.max(1, w >> i), Math.max(1, h >> i), true)));
  T.ray = keepT(tex2(Math.max(1, w >> 2), Math.max(1, h >> 2), true));
}
function resize() {
  const k = Math.min(devicePixelRatio || 1, Q.dpr) * (stereo ? 1 : S) * (dgOff('half') ? .6 : 1);
  W = Math.max(96, Math.round(cv.clientWidth * k)); H = Math.max(54, Math.round(cv.clientHeight * k));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
}
addEventListener('resize', resize);

// ---- ship state and input ----
let syaw = .05, spit = .08, hurtTip = 0, subO = null, subG = null;
let bHold = 0, bRamp = 0, bOd = 0, odOn = 0, QA = null, QAs = null, yawL = 0, pitchL = 0, rollIn = 0, atmWas = 0, rightT = 0, softArr = 0, levelAim = -.28, rollBias = 0;
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qn = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const qax = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const qv = (q, x, y, z) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
const qslerp = (a, b, t) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1; return qn([a[0] + (b[0] * s - a[0]) * t, a[1] + (b[1] * s - a[1]) * t, a[2] + (b[2] * s - a[2]) * t, a[3] + (b[3] * s - a[3]) * t]); };
const qYP = (y, p) => qmul(qax(0, 1, 0, -y), qax(1, 0, 0, p));   // a heading and a pitch, wings level
let yaw = .05, pitch = .08, roll = 0, vx = 0, vy = 0, vz = 0, bst = 0, thr = 0, flash = 0, fogD = .0004, tm = 0, snap = 1, dyaw = 0, trauma = 0, REG = 0;
let sRx = 1, sRy = 0, sRz = 0, sUx = 0, sUy = 1, sUz = 0, sFx = 0, sFy = 0, sFz = -1;   // the ship's right, up and forward
const pal = new Float32Array(12), skyw = new Float32Array(4), K = {};
// v2.13 lab: demo 1.07's learned grade (a tiny distilled net, weights inlined, trained offline against a procedural art-direction teacher;
// it reads the scene state and bakes a 16 cubed colour table, and scales glow, fringing and vignette). Runs only when the lab turns it on.
const GR = (() => {
  const M = /*GRM*/{"v":1,"sizes":[20,24,24,17],"w":[[0.1368,-0.9062,-0.4143,0.4176,-0.9056,-0.6364,0.2909,-0.8655,-0.3744,0.0366,-0.0499,-0.0155,-0.0318,0.0042,-0.004,-0.0272,0.0033,0.0208,0.0166,-0.0169,-0.1212,-0.0737,-0.0232,-0.046,0.1607,-0.0584,-0.372,1.6694,-1.3261,-0.0898,0.0474,-0.0892,-0.1312,-0.1605,0.1841,-0.0188,0.0235,0.1366,-0.0515,0.1687,0.1252,0.3114,-0.1664,0.1975,-0.4552,0.2328,0.476,-0.7849,0.2322,-0.1373,-0.0323,0.0081,0.0347,-0.1195,0.1013,-0.0342,0.061,0.1438,0.0801,0.1644,0.5398,0.2167,0.7451,-0.31,0.0753,-0.3791,-0.7297,0.1117,0.2151,-0.1017,-0.0539,-0.062,-0.1921,-0.0117,0.0326,0.0031,0.14,0.2119,0.1079,-0.0052,-0.3754,-0.1425,-0.5223,-0.3557,0.2166,0.0103,-0.2977,-0.0283,0.1358,-0.3942,-0.0129,0.0644,-0.0472,0.0197,-0.0276,-0.0504,0.1528,0.0757,0.0342,-0.0084,0.0605,0.0751,-0.0216,-0.6284,0.2545,3.0649,0.0315,-0.0139,-0.0344,1.0084,0.2396,0.0019,0.0038,-0.0088,-0.0015,0.1005,0.0037,-0.0008,0.0048,-0.0033,0.0786,0.0495,0.1265,0.0933,0.0591,0.0068,2.4793,-0.6653,-1.7193,-0.1328,0.0553,-0.3236,-0.0449,-0.0029,-0.0527,0.0011,0.0098,-0.3048,0.0248,-0.0216,0.1103,0.1674,0.0368,0.109,-0.1077,0.0188,-0.4721,1.1886,-0.7048,-0.0325,-0.0632,0.1095,0.1033,0.1324,-0.2023,-0.0349,0.2969,0.1831,-0.0115,-0.0498,0.0045,-0.0081,0.0373,-0.0043,0.0321,0.0551,-0.2559,0.0732,0.2014,-0.0627,0.0427,-0.0476,0.0134,0.6233,-0.0206,5.0508,0.0014,-0.0271,0.003,-0.0151,0.3157,0.3415,-0.1947,0.1528,0.1827,-0.2375,0.7415,-1.5131,0.9646,-0.1575,-0.003,0.0831,0.0299,-0.136,0.1307,0.0111,0.0755,0.3294,-0.0822,-0.0197,0.033,-0.0067,0.0435,2.9245,0.0369,-2.6702,0.1527,-0.055,0.1696,-0.1415,0.0148,-0.0158,0.0045,0.0137,0.0008,-0.0453,0.033,0.0199,0.0038,0.0044,0.0219,0.0158,-0.0233,-0.0339,-0.0428,-0.0128,0.263,-0.1673,-0.157,0.1257,-0.1489,0.2294,0.0992,-0.3969,-0.012,1.7614,-0.0883,-0.0361,-0.0187,0.0203,0.297,-0.0112,0.4305,0.134,-0.3799,0.2157,-0.3224,0.1744,0.1753,-0.2832,-0.0206,0.0093,-0.1929,0.0364,-0.0471,-0.0374,-0.0631,-0.356,-0.1,-0.0294,0.0597,0.079,-1.0545,0.1436,-0.0303,-1.6827,-0.0443,-0.0805,-0.9092,-0.3299,0.0431,-0.0487,0.0311,-0.0043,0.0178,-0.0198,-0.0228,-0.0027,0.0142,-0.0014,0.0978,-0.0056,0.0813,-0.0003,-0.0486,-0.0202,2.5573,0.4259,-2.7991,0.0945,-0.0256,0.2091,-0.0138,0.0206,-0.0025,-0.0084,-0.0248,0.1534,-0.0038,-0.0579,-0.0641,-0.0306,-0.1091,-2.8911,1.0413,-1.0832,-0.0436,-0.0121,-0.0982,-1.0155,-0.2382,-0.044,-0.0031,0.005,-0.0032,-0.0166,-0.0102,-0.0355,-0.0008,0.0054,-0.8807,0.6224,0.603,-0.2446,-0.1107,-0.0673,-0.0636,-0.5039,0.2159,-0.0632,-0.0354,-0.0091,0.0674,-0.0223,0.0234,-0.017,0.0072,0.053,-0.0055,0.0154,-0.0536,-0.0468,-0.0736,0.7725,-3.2943,-0.3019,-0.0455,0.0112,-0.0529,-0.9586,-0.2545,-0.0151,0.0024,-0.006,0.0028,-0.0207,-0.0112,-0.0076,0.0006,-0.0021,0.1097,-0.5155,0.4462,-0.055,0.0287,0.0585,0.2653,-0.4552,0.2036,-0.2368,-0.0376,0.1114,0.2917,-0.0906,0.0603,-0.0361,0.1112,0.2533,-0.0036,0.0569,0.1767,0.0799,-0.1051,-0.0896,0.1767,-0.2825,0.8257,-0.93,-0.2522,0.1305,-0.1061,0.1241,0.0706,0.1651,-0.197,-0.0577,0.0381,-0.3339,-0.0099,0.2013,-0.0014,-0.0891,-0.0111,2.4903,-4.3971,2.0066,-0.0278,0.0052,-0.0238,-0.1039,0.0449,0.0027,-0.0301,0.0055,0.0069,0.0356,-0.0063,-0.0319,0.0023,0.0008,-0.0247,-0.0459,-0.0392,-2.2918,-1.8361,1.583,-0.0004,-0.0367,-0.0363,-0.9418,-0.2096,-0.0283,0.0048,-0.0018,0.0005,-0.1015,0.0013,-0.0118,0.002,0.0001,-0.0116,-0.0099,-0.0243,-0.0148,0.0142,-0.0226,-0.2738,0.1528,0.1353,0.1964,-0.1381,0.1782,-0.0034,-0.2894,0.0239,-1.7681,-0.044,0.0654,-0.025,-0.0198,0.206,0.4455,-0.0966,0.0897,0.0548,-0.1999,-0.6304,1.4316,-0.7868,-0.1362,-0.0728,0.0219,0.23,-0.089,0.0688,-0.0258,-0.1297,-0.2103,0.0272,-0.0328],[-0.187,-0.4781,-0.3031,0.2207,0.0465,-0.053,-0.1394,0.0027,-0.0822,0.1385,-0.1766,-0.1293,-0.5874,0.1353,0.4192,0.0006,-0.1773,0.1362,-0.326,-0.3073,0.0551,-0.1249,-0.0084,-0.0577,-0.2699,0.3239,0.4279,0.1974,0.0465,0.1665,-0.1745,0.2799,0.1864,-0.2334,0.0001,0.1663,-0.3209,-0.0103,-0.1817,-0.0022,-0.0678,0.0749,0.0306,0.2855,-0.0064,-0.0049,0.1624,-0.2604,0.2175,-0.055,0.1228,-0.0259,-0.4816,-0.031,-0.1328,-0.3973,-0.1034,-0.3917,-0.074,0.08,-0.1224,0.1831,-0.0607,-0.3637,-0.3138,0.3813,0.1125,0.1411,-0.2455,0.0212,0.1284,0.0773,-0.2329,0.1297,-0.0558,-0.0095,0.0219,0.3926,-0.1159,0.1416,-0.1946,0.0755,0.2831,0.0161,0.1913,0.0724,0.0172,-0.1802,0.2494,0.0689,-0.0471,-0.0841,-0.3066,0.4997,-0.003,-0.286,0.4444,0.2281,-0.1339,-0.0123,-0.1521,-0.1011,-0.0591,0.4431,0.0259,0.4006,-0.082,-0.024,-0.2089,0.3798,0.0334,-0.0735,-0.1153,0.0879,-0.0754,0.1067,0.0053,-0.1616,-0.0135,-0.2113,0.1566,2.0718,-0.5513,-0.2354,-0.0985,-0.1569,1.4141,1.3597,-0.1632,-1.1844,-0.0638,-0.039,-0.3688,-0.0772,3.0544,0.1022,-0.3591,0.0191,-0.2876,-0.5107,0.0193,0.2383,-0.2254,1.3656,-0.2588,2.0701,-0.747,0.203,-0.1165,0.0968,-1.6263,1.5767,-0.0833,-1.8191,0.0493,0.1631,0.1552,0.0882,0.2211,0.0129,-0.5605,0.0146,-0.475,-0.7389,0.0324,0.0524,0.0489,1.7333,-0.4486,0.2637,-0.4622,-0.0348,-0.0342,-0.3063,-0.0564,-0.1178,0.0203,0.1834,-0.3289,0.0149,-0.3073,0.3743,-0.1523,-0.0237,0.2516,0.0463,-0.1591,0.3211,0.0619,-0.3343,0.0458,0.2454,-0.1834,0.1239,0.1989,0.1669,0.236,-0.2507,-0.0163,-0.0824,-0.2436,-0.2261,0.0523,0.0684,-0.0714,0.2004,-0.0506,0.254,-0.4014,-0.4618,0.0673,0.0176,0.1086,0.108,0.0064,-0.1429,-0.1614,0.0379,-0.0222,0.096,0.4251,-0.3904,0.1316,0.1184,0.0315,0.0935,-0.3046,-0.0398,0.1533,-0.1663,-0.0038,-0.3388,-0.0282,0.428,0.2118,-0.1201,-0.1863,-0.3303,-0.1113,-0.1965,-0.4624,-0.0018,0.0228,-0.0158,0.2611,1.1239,0.1977,-0.0059,-0.0178,0.0261,-1.5678,-0.0698,-0.001,-0.5341,-0.0883,1.5474,-0.1769,-1.1192,0.1152,-0.0176,-0.8839,1.1094,-0.0382,-0.0657,0.0689,-0.0804,0.2635,-0.1759,0.0007,0.1224,0.2671,-0.1184,-1.3283,-0.1487,-0.0511,-1.6158,0.1195,0.0821,0.0614,0.0717,0.1093,0.0648,0.3201,0.3945,-0.009,-0.1575,1.8839,0.2456,0.1395,0.932,0.6706,0.0952,0.0715,-0.029,-0.2418,-0.4289,0.1386,0.5211,-0.0268,0.126,-0.1827,-0.0506,0.0755,0.0531,0.1013,0.0127,0.4032,-0.3921,-0.0047,-0.0959,0.1578,0.0433,0.1092,0.2618,-0.2157,-0.1604,-0.5337,-0.4181,-0.2798,0.2058,-0.0289,0.2323,-0.1711,-0.0013,0.1001,-0.4205,0.1047,0.115,0.1731,-0.2063,0.1205,-0.0115,0.1646,-0.1805,0.0676,-0.38,-0.4143,0.9831,-0.3557,0.3284,-0.1784,0.1287,-2.2796,0.9726,0.2735,-1.2536,0.0812,-0.0219,0.3709,0.1516,-2.8733,-0.0358,-0.4591,-0.0679,-0.3304,-0.4832,0.0041,-0.0553,0.2951,1.0214,0.0385,-0.0537,0.1956,-0.0447,-0.1386,-1.6769,-0.0902,0.0304,-0.0675,-0.1989,1.5173,0.093,0.242,0.8206,0.0368,-0.1621,0.1049,-0.1884,0.0021,-0.153,-0.9578,-1.8945,0.0667,-0.1054,-0.142,0.077,-0.2568,0.1054,0.1732,-0.4345,-0.0291,-0.1826,0.0026,-0.0027,-0.0302,0.006,-0.021,0.2798,0.0125,1.5049,-0.0493,-1.674,0.0912,0.1248,-0.8609,-0.6677,-0.0337,-0.0563,0.044,0.0691,0.229,0.1149,-0.1189,-0.0965,-0.0492,0.5581,-0.2744,0.157,-0.0239,-0.3504,-0.6207,0.0495,-0.0294,-0.0048,0.0581,-0.051,0.3437,-0.3009,0.0142,0.0329,-0.4401,-0.2217,-0.3273,-0.0247,-0.3401,0.9078,-0.9038,0.1213,0.132,-0.0524,0.0021,0.3453,-0.0957,-0.0562,0.2863,-0.0061,0.0358,-0.1204,-0.1351,-0.1013,0.5768,0.3239,0.094,-0.1248,-0.0108,0.2578,-0.0036,0.2554,0.0936,0.0233,-0.0891,-0.1243,-0.4154,-0.1351,1.2734,0.0048,0.0272,0.4156,0.0735,-0.0375,0.5242,-0.032,0.0036,-0.1132,-0.1093,0.223,-0.0087,0.1482,-1.4961,-0.1826,-0.02,-0.2441,-0.0153,-0.2393,-0.0365,0.0186,-0.2274,0.4281,0.0769,0.2011,-0.0117,0.4194,-0.5045,0.1774,0.0562,-0.0227,0.1597,-0.058,0.8929,-0.0472,0.0315,0.1838,0.4427,0.522,0.8209,-0.0486,-0.1447,-0.0967,0.1183,0.0501,-0.1548,-0.1849,0.0089,-0.65,-0.1809,0.1008,0.0828,-0.0547,-0.1141,0.1746,0.4625,-0.1066,0.3917,-0.2196,0.0903,0.1072,0.0954,-0.5172,-0.2321,-0.2427,0.6131,0.5029,-0.8948,0.0205,-0.0288,0.4476,-0.0082,0.8177,-0.2134,-0.0854,0.3334,0.1499,0.0466,-0.1259,0.0837,-0.2445,-0.4807,0.2326,-0.0136,-0.1357,-0.0674,0.6578,0.6527,0.1351,-0.2079,-0.683,1.0107,-0.106,-0.1136,-0.2965,0.0092,-0.3792,0.0691,0.0482,-0.3906,-0.0615,-0.1347,0.1356,-1.2339,0.1047,0.1059,-0.1488,-0.0059,0.1809,0.0322,-0.3171],[0.1107,0.0282,0.2795,-0.1405,-0.0035,0.0045,-0.007,0.3919,-0.0047,0.6207,-0.4124,0.0323,-0.0351,0.0871,-0.0085,0.3537,-0.4367,-0.0058,0.0396,-0.0382,-0.0335,-0.0335,0.0151,-0.0116,-0.0118,-0.0137,-0.3753,-0.4194,-0.1574,0.0006,-0.0085,0.0036,0.2856,-0.2907,0.2504,0.0334,-0.0192,0.2564,-0.0023,0.3219,0.5709,0.0207,-0.0563,-0.0405,0.0017,0.15,0.1713,0.0289,-0.1029,-0.2317,0.2526,0.9786,0.0941,0.0046,-0.0029,-0.1055,0.2806,-0.281,0.3223,0.0539,-0.0545,-0.3028,-0.0051,-0.5465,-0.4664,0.1146,0.0336,0.0759,0.1121,-0.0563,-0.0479,-0.007,0.2944,0.2357,0.1779,-0.2944,-0.1741,-0.0045,0.0049,-0.3076,0.2604,0.0667,-0.0048,0.0034,-0.0083,-0.3098,0.0046,0.0083,0.0241,0.0175,0.7359,0.0065,-0.0027,-0.0256,0.5673,1.3724,0.0499,0.0509,-0.098,0.1166,-0.0409,0.0018,-0.0133,0.2672,-0.1058,-0.1102,0.001,-0.0061,0.0251,-0.1072,-0.0076,-0.0048,-0.0526,0.035,-1.4298,-0.0153,-0.0276,-0.152,0.6964,-0.5602,-0.3396,-0.276,-0.0743,0.1735,0.2103,0.0039,0.0086,0.0422,-0.168,0.0332,0.0054,0.0012,-0.0194,0.4244,0.0021,0.0005,0.0289,-0.0439,0.7042,0.0056,0.0261,0.1994,-1.2529,-0.7705,-0.3464,0.4729,0.1358,-0.0389,0.0256,0.1488,-0.2017,0.175,0.0486,-0.0912,0.0053,0.9521,0.0907,0.0246,-0.3354,0,-0.0052,-0.0502,-0.0029,0.9611,-0.0612,-0.0489,-0.0524,-0.0171,0.0233,0.0451,-0.0218,-0.0444,0.0533,0.2646,0.2276,-0.008,-0.0598,-0.0058,-0.0045,0.1284,0.016,-0.0137,0.214,-0.0017,0.0113,-0.0556,0.0208,0.1227,0.0142,0.032,-0.0245,-0.0117,0.4666,-0.5372,-0.1366,0.1207,-0.0194,-0.3767,-0.0861,-0.1953,-0.0071,0.0678,-0.0026,-0.9145,0.0403,0.0353,0.1846,-0.0009,-0.0004,0.1822,0.019,-0.8934,0.0537,0.013,0.0081,0.0058,-0.1659,0.2245,-0.3093,-0.2653,0.1021,0.0023,-0.0012,-0.2442,-0.1614,0.332,-0.0108,0.0242,0.043,-0.1446,-0.0067,0.0111,0.0488,-0.4337,0.0823,-0.1481,1.6324,-0.0342,-0.0324,-0.026,-0.2035,-0.0094,0.1134,0.1246,-0.127,0.0075,-0.0103,0.0721,0.2562,0.0627,0.0034,0.2422,1.4035,-0.0487,-0.0186,-0.0081,-0.0522,0.0284,0.03,0.1957,0.0104,-0.0403,0.0306,-0.0106,0.0373,0.2687,-0.1525,-0.1851,-0.0242,0.0062,-0.0006,-0.2099,-0.1097,0.1297,-0.0046,0.1221,-0.0766,-0.2015,-0.003,0.006,0.0284,1.3596,0.0689,-0.0794,0.2573,-0.0288,-0.02,-0.0037,0.2781,0.8997,-0.4534,0.3987,0.8297,0,0.0005,-0.4066,0.0241,0.2663,-0.0035,-0.001,0.1957,0.436,-0.0253,-0.0015,0.0049,0.6362,-0.0198,-0.0222,0.0675,-0.065,0.01,-0.0163,-0.2471,-0.0147,-0.6523,0.1025,0.3871,0.0024,0.0087,-0.3034,0.1748,0.6259,0.0019,0.14,0.0908,-0.316,0.019,-0.0143,-0.0328,0.3392,0.0574,-0.1065,0.1179,-0.0306,-0.0151,-0.0224,-0.2135,-0.3365,0.3397,-0.4003,0.9616,-0.006,0.002,-0.6711,0.041,-0.1774,0.0243,-0.0049,0.0349,-0.1733,0.011,-0.0118,-0.0059,-0.0362,0.1747,-0.0126,-0.0412,-0.2664,0.1991,0.33,0.2315,0.1693,-0.3525,0.361,-0.0658,0.0077,0.0041,0.9128,0.0378,-0.2163,0.0031,-0.0078,0.041,-0.3244,-0.0023,0.0166,-0.0051,-0.0857,-0.3077,-0.0036,-0.0129,-0.4303,-0.1389,-0.2125,0.0966,0.2233,-0.0309,0.0984,-0.7575,0.0028,-0.0002,-0.3224,-0.0414,0.4065,-0.0147,-0.0049,0.0211,0.526,-0.0081,0.0218,-0.0124,-0.0633,0.1141,-0.0112,-0.152,0.8324,-0.0231,-0.1108]],"b":[[0.0796,-0.0524,-0.0106,0.0694,0.3585,0.0083,0.1936,-0.2519,-0.1088,-0.1758,-0.0939,-0.1949,0.2337,0.1637,0.105,0.1915,0.0078,0.0681,-0.0983,-0.0524,0.0499,-0.0674,0.808,0.0271],[-0.2549,-0.0173,0.2275,0.0187,0.2749,-0.2958,0.3148,-0.076,0.1235,0.0901,-0.3189,0.8361,-0.32,-0.1606,0.503,0.0661,-0.2079,-0.2206,0.0888,-0.2797,-0.1894,0.0401,0.2145,-0.221],[-0.1467,0.0074,0.1991,0.0543,0.0505,-0.0721,-0.0429,-0.0306,0.244,0.7594,1.1618,0.8268,0.5553,0.2627,0.04,0.0155,0.0237]]}/*GRM-end*/;
  const NI = 20, NO = 17, S = 16, RNG = [.05, .05, .05, 1, 1, 1, .08, .08, .08, .22, .35, .35, .5, .3, .35, .35, .35];
  const g = new Float32Array(NO), y = new Float32Array(NO), x = new Float32Array(NI), bk = new Float32Array(11), lut = new Uint8Array(S * S * S * 4), T = [new Float32Array(S), new Float32Array(S), new Float32Array(S)];
  const bufs = M ? M.sizes.map((n) => new Float32Array(n)) : [];
  const R = { M, on: false, str: 0, k: 1, ak: 1, bl: 1, ca: 1, vg: 1, hx: [1, 1, 1], first: 1, t: 9, tb: 9, nb: 0, cpu: 0, ev: 0, bn: null, force: null, tex: null, x, g, y };
  const c01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v, q2 = (v) => (v < 0 ? 0 : v > 2 ? 2 : v) / 2;
  function net() {
    bufs[0].set(x);
    for (let l = 0; l < M.w.length; l++) { const W = M.w[l], B = M.b[l], a = bufs[l], z = bufs[l + 1], ni = M.sizes[l], no = M.sizes[l + 1]; for (let r = 0; r < no; r++) { let v = B[r]; const o = r * ni; for (let c = 0; c < ni; c++) v += W[o + c] * a[c]; z[r] = Math.tanh(v); } }
    y.set(bufs[M.w.length].subarray(0, NO));
  }
  /* the scene state: the sky palette in use, the world's mood, atmosphere or space, altitude, sun height, speed, hyperlight, and two numbers hashed from the world's id (its own taste) */
  function feat() {
    for (let i = 0; i < 3; i++) { x[i] = q2(pal[i]); x[3 + i] = q2(pal[3 + i]); x[6 + i] = q2(pal[9 + i]); }
    x[9] = c01(((SYS.moodB || 1) - .45) / 1.15); x[10] = c01(((SYS.moodS || 1) - .6) / .6);
    const mf = SYS.moodFx || 0; if (mf > 0) { const W = mf - 1, fl = Math.floor(W + 1e-6); x[11] = Math.min(1, fl / 15); x[12] = Math.min(1, (W - fl) * 16 / 15); } else { x[11] = 0; x[12] = 0; }
    const atm = SYS.atm ? 1 : 0, alt = atm ? v126Alt() : null; x[13] = atm; x[14] = alt != null ? Math.tanh(alt / 25) : 0; x[15] = atm ? Math.max(-1, Math.min(1, SUN[1])) : 0;
    x[16] = c01(Math.hypot(vx, vy, vz) / 1500); x[17] = c01(hlFx);
    const h = Math.imul((SYS.id | 0) ^ 0x9E3779B9, 2654435761) >>> 0, h2 = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; x[18] = h / 2147483648 - 1; x[19] = h2 / 2147483648 - 1;
  }
  /* the lookup table: per channel a curve (shadow lift, midtone gamma, highlight gain, a little S), then saturation across the three */
  function bake() {
    for (let k = 0; k < 3; k++) { const lf = g[k] * RNG[k], gm = 1 / (1 + .2 * g[3 + k] * RNG[3 + k]), gn = 1 + g[6 + k] * RNG[6 + k], ct = g[10] * RNG[10], t = T[k];
      for (let i = 0; i < S; i++) { let v = i / (S - 1); v += lf * (1 - v) * (1 - v); v = Math.pow(v < 0 ? 0 : v, gm) * gn; v = c01(v); v += (v * v * (3 - 2 * v) - v) * ct; t[i] = c01(v); } }
    const sa = 1 + g[9] * RNG[9]; let o = 0;
    for (let b = 0; b < S; b++) for (let gg = 0; gg < S; gg++) for (let r = 0; r < S; r++) {
      const cr = T[0][r], cg = T[1][gg], cb = T[2][b], l = cr * .3 + cg * .5 + cb * .2;
      lut[o++] = Math.round(c01(l + (cr - l) * sa) * 255); lut[o++] = Math.round(c01(l + (cg - l) * sa) * 255); lut[o++] = Math.round(c01(l + (cb - l) * sa) * 255); lut[o++] = 255; }
    for (let i = 0; i < 11; i++) bk[i] = g[i];
    const at = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, R.tex); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, S, S, S, gl.RGBA, gl.UNSIGNED_BYTE, lut); gl.activeTexture(at); R.nb++;
  }
  function mkTex() { { const at = gl.getParameter(gl.ACTIVE_TEXTURE); gl.activeTexture(gl.TEXTURE10); R.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, R.tex); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, S, S, S);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.CLAMP_TO_EDGE);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, S, S, S, gl.RGBA, gl.UNSIGNED_BYTE, (() => { const d = new Uint8Array(S * S * S * 4); let o = 0; for (let b = 0; b < S; b++) for (let gg = 0; gg < S; gg++) for (let r = 0; r < S; r++) { d[o++] = Math.round(r / (S - 1) * 255); d[o++] = Math.round(gg / (S - 1) * 255); d[o++] = Math.round(b / (S - 1) * 255); d[o++] = 255; } return d; })());
    gl.activeTexture(at); } }
  R.tick = (dt) => {
    const t0 = performance.now(); dt = Math.min(dt, .25);
    const live = !!M && (R.force != null ? R.force : R.on); R.str += ((live ? 1 : 0) - R.str) * (R.force != null ? 1 : Math.min(1, dt * 5));
    if (M && (live || R.str > .002)) { if (!R.tex) mkTex();
      R.t += dt; if (R.first || R.t > .2) { R.t = 0; feat(); net(); }
      const k = R.first ? 1 : 1 - Math.exp(-dt / .9); for (let i = 0; i < NO; i++) g[i] += (y[i] - g[i]) * k;
      R.tb += dt; if (R.first || R.tb > .05) { let d = 0; for (let i = 0; i < 11; i++) d = Math.max(d, Math.abs(g[i] - bk[i])); if (R.first || d > .004) { bake(); R.tb = 0; } }
      R.first = 0;
      const s = R.str; R.bl = 1 + (g[11] * RNG[11]) * s; R.ca = 1 + (g[12] * RNG[12]) * s; R.vg = 1 + (g[13] * RNG[13]) * s; for (let i = 0; i < 3; i++) R.hx[i] = 1 + g[14 + i] * RNG[14 + i] * s;
    } else { R.bl = R.ca = R.vg = 1; R.hx[0] = R.hx[1] = R.hx[2] = 1; }
    R.cpu += (performance.now() - t0 - R.cpu) * .02;
  };
  R.set = (v) => { R.on = !!v; };
  /* cost test: alternate the grade on and off frame by frame and time the composite pass (the GPU is drained before and after, so it is that pass alone) */
  R.bench = (n) => new Promise((res) => { R.bn = { n: n || 120, i: 0, on: [], off: [], res }; });
  R.bnBegin = () => { if (!R.bn) return 0; dgSync(); return performance.now(); };
  R.bnEnd = (t) => { const b = R.bn; if (!b || !t) return; dgSync(); (R.force ? b.on : b.off).push(performance.now() - t); };
  R.bnTick = () => { const b = R.bn; if (!b) return; if (b.i >= b.n * 2) { R.bn = null; R.force = null; const md = (a) => { a = a.slice().sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; }; b.res({ on: md(b.on), off: md(b.off), delta: md(b.on) - md(b.off), frames: b.on.length, eyes: eyeN, px: [R.pw, R.ph] }); return; } R.force = (b.i++ & 1) ? 0 : 1; };
  R.report = () => `${R.M ? 'model ' + R.M.sizes.join('-') : 'no model'} · ${R.on ? 'ON' : 'off'} · LUT bakes ${R.nb} · CPU ${R.cpu.toFixed(3)} ms/frame · bloom x${R.bl.toFixed(2)} fringe x${R.ca.toFixed(2)} vignette x${R.vg.toFixed(2)} tunnel ${R.hx.map((v) => v.toFixed(2)).join('/')}`;
  return R;
})();
// v2.13 lab: each frame the rows become two small uniform blocks (uQ, uPk), the cel amount eases, the grade net ticks.
// Off rows write the values that leave the picture exactly as it was (exposure 1, filmic .55, scales 1, amounts 0).
const LBU = new Float32Array(32), LBP = new Float32Array(12);
let labSt = 0, labRl = 2, labFlyT = 0, labLow = 0, labHigh = 0;
const labAct = (id) => !!(LAB.on && !xr && LAB.r[id].on);
function labTick(dt) {
  const R = LAB.r, A = labAct, look = LAB.on && !xr ? LAB.look : 0, offM = look === 4, ac = A('aces'), ec = A('eca') && !offM, dep = look <= 2;
  LBU[0] = ac ? R.aces.exp : 1; LBU[1] = ac && !offM ? R.aces.con : 1; LBU[2] = ac && !offM ? R.aces.sat : 1; LBU[3] = ac ? 1 : 0;
  LBU[4] = 0; LBU[5] = 0; LBU[6] = A('bloom') ? R.bloom.str : 1; LBU[7] = A('bloom') ? R.bloom.thr : 0;
  LBU[17] = A('ana') && !offM ? R.ana.str : 0; LBU[18] = A('hal') && !offM ? R.hal.str : 0; LBU[19] = A('holo') && !offM ? R.holo.str : 0; LBU[20] = R.ana.len;
  LBU[8] = ec ? R.eca.amt : 1; LBU[12] = 1; LBU[13] = A('cas') && !offM ? R.cas.shp : 0; LBU[14] = 5; LBU[15] = 1.25; LBU[16] = .8; LBU[27] = 0;
  LBP[0] = dep && A('ao') && labRl >= 2 ? R.ao.str : 0; LBP[1] = dep && A('haze') && labRl >= 1 ? R.haze.amt : 0; LBP[2] = dep && A('dof') && labRl >= 1 ? R.dof.amt : 0; LBP[3] = LBP[0] || LBP[1] || LBP[2] ? 1 : 0;
  LBP[4] = ec ? R.eca.edge : 0; LBP[5] = R.cas.ad; LBP[6] = 1500; LBP[7] = R.haze.den; LBP[8] = R.dof.d; LBP[9] = A('glare') && !offM ? R.glare.str : 1; LBP[10] = ac && !offM ? R.aces.film : .55; LBP[11] = R.ao.rad;
  labSt += ((LAB.on && !xr && look === 3 ? 1 : 0) - labSt) * Math.min(1, dt * 4); if (labSt < .002) labSt = 0;
  GR.on = A('grade') || A('ai'); GR.k = A('grade') ? R.grade.str : 0; GR.ak = A('ai') ? R.ai.str : 0;
  if (GR.on || GR.str > .002) GR.tick(dt); else { GR.bl = GR.ca = GR.vg = 1; GR.hx[0] = GR.hx[1] = GR.hx[2] = 1; }
  if (LAB.on && LAB.gov && flying()) {                      // the governor (off unless asked for): after 25 s of flight, a low frame rate at a low render scale drops SSAO, then haze and focus; never rocks or budgets
    labFlyT += dt; if (labFlyT > 25) {
      labLow = fps && fps < 40 ? labLow + dt : 0; labHigh = fps > 52 ? labHigh + dt : 0;
      if (labLow > 5 && S <= .75 && labRl > 0) { labRl--; labLow = 0; tip('Graphics governor · ' + (labRl ? 'ambient occlusion off' : 'haze and far focus off'), 2500); }
      else if (labHigh > 10 && S >= .9 && labRl < 2) { labRl++; labHigh = 0; tip('Graphics governor · ' + (labRl === 2 ? 'ambient occlusion back' : 'haze and far focus back'), 2500); } } }
}
// the depth texture and the occlusion target are made the first time something needs them, and kept until the next resize
function labDep() {
  if (!LBP[3] || !T || T.dep) return;
  T.dep = gl.createTexture(); junk.push([0, T.dep]); gl.bindTexture(gl.TEXTURE_2D, T.dep); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, T.w, T.h);
  for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.hdr.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.dep, 0);
}
function labAo() { if (T.ao) return; T.ao = tex2(Math.max(1, T.w >> 1), Math.max(1, T.h >> 1), true); junk.push([0, T.ao.t], [1, T.ao.f]); }

let tn = 0, tx0 = 0, ty0 = 0, tdx = 0, tdy = 0, locked = 0, steer = 0, mxn = 0, myn = 0, mFire = 0, tFire = 0, xFire = 0, muted = 0, stats = 0, started = 0;
const flying = () => B.className[0] === 'g';
const cargo = ST.cargo;
function showCargo() {
  let h = '', v = 0;
  for (let i = 5; i > 0; i--) { v += cargo[i] * TVAL[i]; h += `<i style="color:${TCSS[i]}"><b>${cargo[i]}</b>${TIERS[i]}</i>`; }
  $('cargo').innerHTML = h + `<i class=val><b>${v}</b>cargo value</i><i class=val><b>${ST.credits}</b>credits</i>`;
}
showCargo();

const lookAt = (x, y, z, d, s) => { px = x + d * .8; py = y + d * .3; pz = z + d * .6; yaw = Math.atan2(x - px, pz - z) + (s || 0); snap = 1; pitch = Math.atan2(y - py, Math.hypot(x - px, z - pz)); };
const unstick = () => { for (let i = 0; i < 4; i++) { collide(LTi, titanAt); collide(LH, hugeAt); collide(LB, bigAt); } vx = vy = vz = 0; snap = 1; };
// find the nearest cell of a layer that holds something, and fly to look at it
function seek(L, ok, d, s) {
  const C = L.C, cx = Math.floor(px / C), cy = Math.floor(py / C), cz = Math.floor(pz / C);
  for (let r = 0; r < 14; r++) for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
    const v = ok(C, cx + i, cy + j, cz + k);
    if (v) { lookAt((cx + i + gj0) * C, (cy + j + gj1) * C, (cz + k + gj2) * C, d || v * 2.2, s); unstick(); return v; }
  }
}
const cellHas = (salt, p) => (C, x, y, z) => (cellRnd(x, y, z, salt), hx(1) < p ? 1 : 0);
// arrive at a place: a sector's system (new clouds, colours, sky) and one of its locations (what is around you).
// You always come out of that location's warp gate, which sits at the origin of its space.
const hooks = [];
function arrive(sec, loc, quiet) {
  const id = sysIdAt(sec[0], sec[1], sec[2]);
  if (!SYS || SYS.id !== id) SYS = mkSys(id);
  SYS.sec = sec; setLoc(SYS, loc || 0); if (!keepNeb) bakeNebula(SYS.seed); keepNeb = 0;    // each place has its own clouds
  rpgArrive();
  ST.sec = sec; ST.loc = SYS.loc;
  px = 0; py = 30; pz = 760; yaw = Math.PI; pitch = 0; if (!softArr) snap = 1; gateIn = 0; tradeIn = 0;
  for (const L of LAYERS) L.cx = 1e9;
  dKind.fill(0); bL.fill(0); pL.fill(0); mReg = -1;
  if (!palEase) { for (let i = 0; i < 12; i++) pal[i] = SYS.pal[i]; for (let i = 0; i < 4; i++) skyw[i] = SYS.sky[i]; }
  unstick(); thr = Math.min(thr, .3);
  // this place's quiet furniture, all from its seed: a signal beacon some kilometres out, and sometimes a trader by the gate
  const R = mulberry32(SYS.salt ^ 0xBEAC), a = R() * 6.283, e = (R() - .5) * .8, d = 3000 + 4000 * R();
  bcn = [Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d, Math.sin(a) * Math.cos(e) * d]; bcnN = R() * 8 | 0;
  trader = SYS.atm ? 0 : 1;          // a trader waits by the gate, never inside an atmosphere
  // the log of where you have been, and anything that completes by arriving
  const v = ST.visited[SYS.id] || (ST.visited[SYS.id] = { name: SYS.name, sec, locs: [], charted: 0 }), first = !v.locs.includes(SYS.loc);
  if (first) v.locs.push(SYS.loc);
  let note = '';
  if (!v.charted && v.locs.length >= SYS.locs.length) { v.charted = 1; const p = 50 * SYS.locs.length; ST.credits += p; note = `${SYS.name} fully charted · +${p} credits`; }
  const cj = ST.courier;
  if (cj && cj.sec[0] === sec[0] && cj.sec[1] === sec[1] && cj.sec[2] === sec[2] && cj.loc === SYS.loc) { ST.credits += cj.pay; ST.courier = null; note = `Case delivered · +${cj.pay} credits`; }
  mission(); save(); showCargo(); if (typeof navBuild === 'function') navBuild();
  if (!quiet) { flash = TEST ? 0 : 1; tip(note || SYS.locs[SYS.loc].name + ' · ' + SYS.name, 6000); cueStop(); swell(); setTimeout(() => cue(note ? 'outro' : 'intro', 1), 9000); }
  for (const f of hooks) try { f(describe()); } catch (er) { console.error(er); }
}
// what a story layer needs to know about where the player is
const describe = () => ({ sector: SYS.sec, id: SYS.id, name: SYS.name, star: SYS.star, planets: SYS.planets, location: SYS.loc, locations: SYS.locs.map((l) => ({ index: l.i, name: l.name, kind: l.kind, body: l.body < 0 ? null : SYS.planets[l.body].name, description: l.desc })), neighbours: reach(SYS.sec), state: ST });

// ---- quiet things to do. One small task per place, drawn from its seed; nothing is timed and nothing points at it. ----
let bcn = [0, 0, 0], bcnN = 0, trader = 0, tradeIn = 0, pingT = 0;
const mkey = () => SYS.id + ':' + SYS.loc;
function mission() {
  const k = mkey(); let t = ST.missions[k];
  if (!t) { const R = mulberry32(SYS.salt ^ 0x51ED), ty = R() * 3 | 0; t = ST.missions[k] = { ty, tier: 1 + (R() * 2 | 0), n: 3 + (R() * 4 | 0), got: ty ? 0 : [], pay: 40 + (R() * 26 | 0) * 10, done: 0 }; }
  return t;
}
const taskText = (t) => t.done ? 'Task here complete' : t.ty === 0 ? `Survey: bring aboard three different minerals from this place (${t.got.length}/3)` : t.ty === 1 ? `Collect ${t.n} ${TIERS[t.tier]} here (${t.got}/${t.n})` : 'A faint signal repeats somewhere out here. Find its source.';
let hitPing = -9, hitAng = 0, hitFromX = 0, hitFromY = 0, hitFromZ = 0, hullHitT = -9;
function hurt(a) { a *= TUNE.dmg; buzz(Math.min(1, .35 + a / 25), 170);
  a *= 1 - .2 * upLv('plt');
  const incoming = a;
  a = shieldTake(a);
  if (incoming > .2) {
    hitPing = tm; hullHitT = tm; gFlash[0] = 1.2;
    const dx = hitFromX - px, dy = hitFromY - py, dz = hitFromZ - pz;
    hitAng = Math.atan2(dx * sRx + dy * sRy + dz * sRz, dx * sUx + dy * sUy + dz * sUz);
  }
  if (a <= 0) return;
  ST.hull = Math.max(0, ST.hull - a); save(); if (ST.hull <= 0) return shipLost();
  if (tm > hurtTip) { hurtTip = tm + 4; const src = tm - hurtSrcT < 1 ? ({ rock: ' · impact', storm: ' · ion storm strike', raider: ' · weapons fire', ground: ' · ground contact' })[hurtSrc] || '' : ''; tip((ST.hull < 25 ? 'Hull critical · boost offline · find a trader to repair' : ST.hull < 60 ? `Hull ${ST.hull | 0}% · thrusters limited` : `Hull ${ST.hull | 0}%`) + src, 3500); }
}
function shipLost() {                                          // the hull gives: the hold is lost, a salvage crew tows the shell to the gate
  for (let i = 1; i < cargo.length; i++) cargo[i] = 0; const fee = Math.round(ST.credits * .15); ST.credits -= fee;
  ST.hull = 55; ST.fuel = Math.max(ST.fuel, 40); ST.wen = Math.max(ST.wen, 50); ST.o2 = Math.max(ST.o2 == null ? 100 : ST.o2, 45); flash = 1; trauma = 1; thr = 0; vx = vy = vz = 0; drift = 0;
  arrive(SYS.sec, SYS.loc, 1); showCargo(); save();
  tip(`Hull breached. A salvage crew towed what was left to the gate. The hold is gone${fee ? ', and ' + fee + ' credits for the tow' : ''}.`, 9000);
}
function finish(t) { t.done = 1; ST.credits += t.pay; tip(`Task complete · +${t.pay} credits`, 5000); cue('outro'); showCargo(); }
function collected(tier) {
  rpgCollected(tier);
  const t = mission();
  if (!t.done) { if (t.ty === 0 && !t.got.includes(tier)) { t.got.push(tier); if (t.got.length >= 3) finish(t); } else if (t.ty === 1 && tier === t.tier && ++t.got >= t.n) finish(t); }
  save();
}
const DISC = ['An old survey buoy. Its log ends mid-sentence.', 'A sealed cache, left by someone who meant to come back.', 'A drifting marker stone, carved by no tool you know.', 'A dead probe, still pointing its dish at home.', 'A memorial light, kept burning by a tiny reactor.', 'A relay that repeats one word in a language of clicks.', 'A lifeboat, empty, its seats still warm-coloured.', 'A garden pod: one plant, alive, turning toward the star.'];
function discover() {
  ST.found[mkey()] = 1; const R = mulberry32(SYS.salt ^ 0xD15C), tier = 2 + (R() * 3 | 0), n = 1 + (R() * 3 | 0);
  n = n > 0 ? Math.max(1, Math.round(n * TUNE.ore)) : n; cargo[tier] += n; ST.credits += 30; const t = mission(); if (t.ty === 2 && !t.done) { t.done = 1; ST.credits += t.pay; }
  tip(`${DISC[bcnN]} · ${n} ${TIERS[tier]} aboard`, 9000); cue('outro', 1); showCargo(); save();
}

// ---- one panel serves the gate, the trader and the log: a titled list; entries with an action can be picked ----
let items = [], jpOpen = 0, jumpTo = null, jumpT = 0, jumped = 0, gateIn = 0;
// v1.83: the console can ask any panel for its rows instead of opening it (panelCap): journal, gate, log live in the console
let panelCap = 0, panelGot = null;
function panel(title, sub, list, foot) { if (panelCap) { panelGot = { title, sub, list }; return; } evLog('Panel · ' + title);
  if (xr && !jpOpen) xrBuzz(.45, 50);   // a short buzz on the Touch Plus, so a panel is not missed
  if (!list.some((d) => d.run)) foot = xr ? 'B to close' : 'Click, or press J, to close'; else if (xr && foot && /number|press/i.test(foot)) foot = 'Right stick to choose · A to select · B to close';
  if (MSX && !xr) foot = list.some((d) => d.run) ? 'Wheel or point to choose · middle or right click picks · left click closes · keys work too' : 'Left click, or J, closes';   // v2.16: the panel says how to get through it with the mouse
  items = list; psel = Math.max(0, list.findIndex((d) => d.run)); $('jh').textContent = title; $('jc').textContent = sub; $('jk').textContent = foot;
  $('jl').innerHTML = list.map((d, i) => `<li data-i=${i} class="${d.far ? 'far ' : ''}${d.run ? '' : 'ro'}"><b>${d.name}</b><i>${d.kind || ''}</i><span>${d.desc || ''}</span></li>`).join('');
  $('jp').className = 'on'; jpOpen = 1; if (MSX) jpHi();
}
const closePanel = () => { $('jp').className = ''; jpOpen = 0; };
const pick = (i) => { const d = items[i]; if (d && d.run) { closePanel(); d.run(); } };
const gateDist = () => Math.hypot(px, py, pz);
function gatePanel() {
  if (gateDist() > 2600) { tip(`The warp gate is ${(gateDist() / 1000).toFixed(1)} km away: follow the marker`, 4000); return; }
  // Gates go to the other places in this system; only the system's own gate (its first place) has lanes to other systems.
  // Planet skies aren't on the gate: you fly down to a world (and that's where oxygen comes from).
  const list = [], home = SYS.loc === 0;
  SYS.locs.forEach((l, i) => { if (i !== SYS.loc && !l.atm) list.push({ name: l.name, kind: i === 0 ? 'system gate' : l.kind, desc: l.desc + (ST.visited[SYS.id].locs.includes(i) ? '' : ' · not yet visited') + (i === 0 ? ' · lanes to other systems leave from here' : ''), run: () => startJump({ sec: SYS.sec, loc: i }) }); });
  if (home) for (const n of reach(SYS.sec)) { const s = mkSys(sysIdAt(n[0], n[1], n[2])), v = ST.visited[s.id]; list.push({ far: 1, name: s.name, kind: s.star, desc: `Lane to sector ${n.join(' ')} · ${s.locs.filter((l) => !l.atm).length} places${v ? ' · visited' : ''}`, run: () => startJump({ sec: n, loc: 0 }) }); }
  panel('Warp gate', `${SYS.locs[SYS.loc].name} · ${SYS.name} · ${SYS.star}`, list, home ? 'Press a number to warp · J to close' : `Lanes to other systems leave from ${SYS.locs[0].name} · J to close`);
}
function tradePanel() {
  let v = 0; for (let i = 1; i < 6; i++) v += cargo[i] * TVAL[i];
  const R = mulberry32(SYS.salt ^ 0x7EADE0 ^ Math.floor(Date.now() / 864e5)), others = SYS.locs.filter((l) => l.i !== SYS.loc), to = others[R() * others.length | 0], pay = 60 + (R() * 15 | 0) * 10, list = [];
  list.push({ name: 'Trade', kind: `${slotsUsed()}/${holdSlots()} slots`, desc: 'Open your hold beside the trader\'s stock: ore, fuel cells, energy cells, repair kits', run: () => { closePanel(); invShow('trader'); } });
  list.push(v ? { name: 'Sell all minerals', kind: `${v} credits`, desc: 'Every mineral aboard, at the going rate', run: () => { ST.credits += v; cargo.fill(0); showCargo(); save(); tip(`Hold sold · +${v} credits`, 4000); } } : { name: 'Nothing to sell', desc: 'Your hold is empty' });
  if (ST.hull < 99) { const cost = Math.ceil((100 - ST.hull) * 1.5 * (typeof berthMul === 'function' ? berthMul() : 1)); list.push(ST.credits >= cost ? { name: 'Repair the hull', kind: `${cost} credits`, desc: `Hull is at ${ST.hull | 0}%. ${typeof berthNote === 'function' ? berthNote() : 'The yard will plate it.'}`, run: () => { ST.credits -= cost; ST.hull = 100; gain({ rep: 1, xp: 4 }); save(); showCargo(); tip('Hull repaired', 3000); } } : { name: 'Repair the hull', kind: `${cost} credits`, desc: `Hull is at ${ST.hull | 0}%. Not enough credits yet: sell the hold, or crack ferrite in the field.` }); }
  if (typeof v122Berth === 'function') v122Berth(list);
  list.push(ST.courier ? { name: 'You are carrying a case', kind: ST.courier.name, desc: `${ST.courier.pay} credits on delivery` } : { name: 'Carry a sealed case', kind: to.name, desc: `${pay} credits when it arrives. No hurry.`, run: () => { ST.courier = { sec: SYS.sec, loc: to.i, name: to.name, pay }; save(); tip(`Case aboard for ${to.name}`, 4000); } });
  list.push(...rpgTrade());
  panel('Trader', `A quiet word off ${SYS.locs[SYS.loc].name} · you hold ${ST.credits} credits`, list, 'Press a number · J to close');
}
function logPanel() {
  const vs = Object.values(ST.visited), list = [{ name: 'Here', kind: SYS.locs[SYS.loc].kind, desc: taskText(mission()) }];
  list.push({ name: 'Signal', kind: ST.found[mkey()] ? 'found' : 'unresolved', desc: ST.found[mkey()] ? DISC[bcnN] : `Repeating, about ${(Math.hypot(bcn[0], bcn[1], bcn[2]) / 1000).toFixed(1)} km from the gate. Look for its light.` });
  if (ST.courier) list.push({ name: 'Case aboard', kind: ST.courier.name, desc: `${ST.courier.pay} credits on delivery` });
  list.push({ name: 'Hold', kind: `${ST.credits} credits`, desc: [5, 4, 3, 2, 1].map((i) => `${cargo[i]} ${TIERS[i]}`).join(' · ') });
  list.push({ name: SYS.name, kind: `${ST.visited[SYS.id].locs.length}/${SYS.locs.length} places`, desc: SYS.locs.map((l) => (ST.visited[SYS.id].locs.includes(l.i) ? '● ' : '○ ') + l.name).join('   ') });
  list.push({ name: 'Systems visited', kind: String(vs.length), desc: vs.slice(-8).map((s) => s.name + (s.charted ? ' ✓' : '')).join(' · ') });
  panel('Log', `${Object.keys(ST.found).length} discoveries · ${ST.dead.length} rocks broken`, list, 'L or J to close');
}
function startJump(d) { closePanel(); if (!d || jumpTo || !flying()) return; jumpTo = d; jumpT = 0; jumped = 0; if (AC && AC.state === 'running') burst(AC.currentTime, 2.6, .28, 60, 900, 'lowpass'); note(41, AC.currentTime, .1, 'sine', 2.4, 0); note(mf(60), AC.currentTime + .1, .03, 'sawtooth', 2.3, 1); }
$('jl').onclick = (e) => { const li = e.target.closest('li'); if (li) pick(+li.dataset.i); };
$('jb').onclick = () => jpOpen ? closePanel() : gatePanel();

addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && flying()) e.preventDefault();   // Tab is the aux display in flight, not focus cycling
  // v1.82 pilot controls: Ctrl is the throttle's zero (tap) and reverse (hold). v1.83: Shift boosts again (as does the right button). Other keys keep working while it is held.
  // The browser keeps a few Ctrl shortcuts for itself (Ctrl W closes the tab, Ctrl T and Ctrl N open tabs); the rest are blocked in flight.
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') { if (flying() && CFG.ctl === 2) { e.preventDefault(); if (!e.repeat) { K[e.code] = 1; ctlT = performance.now(); thr = 0; thrStop = 0; } } return; }
  if (e.ctrlKey && flying() && CFG.ctl === 2) e.preventDefault();
  if (e.repeat || e.metaKey || (e.ctrlKey && !(flying() && CFG.ctl === 2))) return;
  K[e.code] = 1;
  if (e.code === 'KeyM') setMute(!muted);
  if (e.code === 'KeyC') setCock(!cockpit);
  if (e.code === 'KeyK' && !xr) { labLook((LAB.look + 1) % LOOKN.length); if (!LAB.on) LAB.on = 1; labSave(); tip('Look · ' + LOOKN[LAB.look] + ' (K) · its effects are on', 1800); if (typeof setUi === 'function' && setP.style.display !== 'none') setUi(); }   // v2.13 lab: look modes
  if (e.code === 'F3') { e.preventDefault(); stats = !stats; if (!stats) $('i').textContent = ''; }
  if (e.code === 'KeyH' && flying()) { hudHide = !hudHide; tip(hudHide ? 'HUD off · H brings it back' : 'HUD on', 1800); }
  if (e.code === 'KeyX' && !CFG.ctl) thr = 0;
  if (CFG.ctl === 2 && flying() && !jpOpen && !PIP.big) { if (e.code === 'KeyQ') hlKey(); if (e.code === 'KeyE') navCycle(e.shiftKey ? -1 : 1); }
  if (e.code === 'KeyV' && started) vr();
  if (e.code === 'KeyJ' && flying()) jpOpen ? closePanel() : pipOpen('GATE');
  if (e.code === 'KeyL' && flying()) jpOpen ? closePanel() : pipOpen('LOG');
  if (e.code === 'KeyN' && flying() && !jpOpen) pipOpen('MAP');
  if (e.code === 'KeyR') { CFG.radio = CFG.radio ? 0 : 1; setUi(); if (CFG.radio) radioJump(); tip(CFG.radio ? 'Ikosagon radio on: tuning in somewhere new' : 'Radio off: ship\'s score', 3000); }
  if (e.code === 'BracketRight' && CFG.radio) radioJump();
  if (flying() && !jpOpen && !invOpen && /^Digit[1-5]$/.test(e.code)) wpnSet(WSLOT[+e.code[5] - 1]);
  if (e.code === 'KeyI' && flying() && !jpOpen) pipOpen('CARGO');
  if ((e.code === 'Tab' || e.code === 'KeyU') && flying() && !jpOpen && !invOpen) pipOpen();   // the aux display, full screen (U is a quiet alias)
  if (e.code === 'KeyB' && flying()) jpOpen ? closePanel() : pipOpen('MISSIONS');
  if (e.code === 'KeyT' && flying() && !jpOpen) navCycle(e.shiftKey ? -1 : 1);
  if (e.code === 'KeyF' && flying()) interact();
  if (e.code === 'KeyG' && flying() && !(SPX && CFG.ctl === 2)) hlKey();   // v1.36 hyperlight
  if (e.code === 'F9' && TUNE_ON) { e.preventDefault(); tuneToggle(); }
  if (e.code === 'Escape' && flying() && !locked) jpOpen ? closePanel() : menu();
  if (flying() && jpOpen && /^Digit[1-9]$/.test(e.code)) { const ri = items.map((d, i) => d.run ? i : -1).filter((i) => i >= 0); pick(ri[+e.code[5] - 1]); }   // the n-th row you can choose: text rows carry no number
  if (flying() && /^(Key[WASDQEX]|Space|Arrow|Tab)/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { K[e.code] = 0; });
addEventListener('blur', () => { for (const k in K) K[k] = 0; mFire = 0; mBoost = 0; rearV = 0; });
const lock = () => { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch {} };
cv.addEventListener('mousedown', (e) => { if (!flying() || e.button) return; mFire = 1; cv.focus(); if (!locked) lock(); });   // a click always tries to capture the mouse again
// v1.82 pilot controls: right button boosts, the middle button looks straight behind, the wheel picks the weapon
let gvOn = 0, gvSpd = 0, gvVy = 0, gvHopT = 0, gvNo = 0, btMan = 0, ygT = 0, hudHide = 0, mBoost = 0, rearV = 0, rearP = 0, ctlT = 0, whAcc = 0;
cv.addEventListener('mousedown', (e) => { if (!flying() || CFG.ctl !== 2) return; if (e.button === 2) mBoost = 1; if (e.button === 1) { e.preventDefault(); if (MSX && (bst > .3 || mBoost)) { mmDn = 1; mmHeld = 0; mmGuide = 1; mmG0 = performance.now(); clearTimeout(mmTo); guideOn(); return; }   // v2.17: boosting, the middle button is the guide
    if (MCX) { mmDn = 1; mmHeld = 0; mmGuide = 0; clearTimeout(mmTo); mmTo = setTimeout(() => { if (mmDn) { mmHeld = 1; mmHold(); } }, 260); } else mmHold(); } });
cv.addEventListener('contextmenu', (e) => { if (flying()) e.preventDefault(); });
cv.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
addEventListener('mouseup', (e) => { if (e.button === 2) mBoost = 0; else if (e.button === 1) { if (mmEatUp) { mmEatUp = 0; mmDn = 0; return; } if (mmGuide) { mmGuide = 0; mmDn = 0; if (performance.now() - mmG0 < 260) { trkWh = 1; trkWhT = tm + 3; return; } trkMM = 0; return; }   // a tap while boosting merges you and lets go; a hold pulls until you let go
    if (flying() && !mmHeld && (mmDn || (MSX && CFG.ctl !== 2))) { if (MSX) toolsMenu(); else if (MCX && mmDn) whPick(); } mmDn = 0; rearV = 0; trkMM = 0; } else mFire = 0; });
// v1.99 (MCX): a quick middle click picks what the wheel adjusts; holding middle still pulls onto the line (v2.00: no more rear view on middle)
let mmDn = 0, mmHeld = 0, mmTo = 0, whMode = 0, mmGuide = 0, mmG0 = 0;
// v2.17: the guide (boosting): pull onto the racing line now. The tools menu (at throttle): what you can do here, then the ship's tools.
function guideOn() { if (TRX && trk && trkRv > .3) { if (!trkMM) trkMM0 = tm; trkMM = 1; trkWh = 0; tip('Guide · onto the line', 900); } else tip('Guide · no road yet: hold a target ahead and it draws out', 1600); }
function toolsMenu() {
  const u = useWhat(), un = { accept: 'Accept the offer', hail: 'Hail', trade: 'Trade', gate: 'Open the gate' }[u], L = [];
  if (un) L.push({ name: un, kind: 'NOW', desc: 'The thing in front of you · middle click again', run: () => interact() });
  L.push({ name: 'Next weapon', kind: (WSLOT.indexOf(wpn) + 1) + '', desc: 'Or the number keys', run: () => wpnCycle(1) },
    { name: 'Next target', kind: '', desc: 'Step through what is around you', run: () => { navCycle(1); } },
    { name: 'Next song', kind: CFG.radio ? '' : 'RADIO OFF', desc: 'Another song on the Ikosagon radio', run: CFG.radio ? () => { radioNext(1); setTimeout(() => tip('Radio · ' + rdName, 1600), 60); } : null },
    { name: 'Wheel adjusts', kind: WHM[whMode], desc: 'What the scroll wheel changes: weapon, music or target', run: () => { whMode = (whMode + 1) % WHM.length; tip('Wheel · ' + WHM[whMode], 1400); } },
    { name: 'Console', kind: 'TAB', desc: 'Status, cargo, missions, gate, map, comms, log, options', run: () => pipOpen('STATUS') },
    { name: 'Star map', kind: '', desc: 'Systems you have visited and the lanes between them', run: () => starMap() },
    { name: 'Hold', kind: '', desc: 'Your cargo as tiles', run: () => invShow('hold') },
    { name: 'Cockpit view', kind: cockpit ? 'ON' : 'OFF', desc: 'The cabin, or the HUD round the screen', run: () => setCock(!cockpit) });
  panel('Tools', 'Middle click while boosting is the guide onto the road', L, '');
}
const WHM = ['WEAPON', 'MUSIC', 'TARGET'];
function mmHold() { if (TRX && trk && trkRv > .3) { if (!trkMM) trkMM0 = tm; trkMM = 1; tip('Pulling onto the line', 900); } else if (!MCX) { rearV = 1; tip('Rear view', 900); } }
function whPick() { whMode = (whMode + 1) % 3; whAcc = 0; tip('Wheel · ' + WHM.map((m, i) => i === whMode ? '[ ' + m + ' ]' : m).join('  '), 1600); }
function whTurn(d) {
  if (whMode === 1) { if (CFG.radio) { radioNext(1); setTimeout(() => tip('Radio · ' + rdName, 1600), 60); } else tip('Radio is off (Options)', 1400); return; }
  if (whMode === 2) { navCycle(d); const n = NAV.find((q) => q.id === navId); if (n) tip('Target · ' + n.name, 1400); return; }
  wpnCycle(d); }
addEventListener('mousemove', (e) => {
  if (!flying()) return;
  if (locked) { yaw += YS() * e.movementX * .0021 * CFG.sens; pitch -= IY() * e.movementY * .0021 * CFG.sens; dyaw += e.movementX * .0021 * CFG.sens; }
  else { const r = cv.getBoundingClientRect(), h = r.height / 2; mxn = (e.clientX - r.left - r.width / 2) / h; myn = (e.clientY - r.top - h) / h; }
});
cv.addEventListener('mouseleave', () => { mxn = myn = 0; });
addEventListener('wheel', (e) => { if (MSX && jpOpen && items.length) { const d = e.deltaY > 0 ? 1 : -1; let i = psel; for (let n = 0; n < items.length; n++) { i = (i + d + items.length) % items.length; if (items[i].run) break; } psel = i; jpHi(); return; }   // v2.16: the wheel walks the panel's choices
  if (!flying()) return; if (CFG.ctl !== 2) { thrMove(-e.deltaY * .0007); return; } if (jpOpen || invOpen || PIP.big) return; whAcc += e.deltaY; if (Math.abs(whAcc) >= (MCX && whMode === 1 ? 180 : 60)) { if (MCX) whTurn(whAcc > 0 ? -1 : 1); else wpnCycle(whAcc > 0 ? -1 : 1); whAcc = 0; } }, { passive: true });
// v1.36: the throttle stops at zero on the way down; reverse takes a fresh push (let go a moment, then pull again)
let thrStop = 0, thrDecT = -9, thrTip = 0, airK = 1, gateBrT = 0, gSink = 0;
// v1.39: crossing between space and a planet's air, "level" changes meaning (level with space / level with the ground). Instead of the
// view snapping to the new level in one frame, it keeps the up it had and rolls to the new level over a few seconds.
let vRoll = 0, QF = [0, 0, 0, 1];   // v1.40: QF = the frame "level" is measured in (see qfAlign)
const qcj = (q) => [-q[0], -q[1], -q[2], q[3]];
function qFromBasis(X, Y, Z) { const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], tr = m00 + m11 + m22; let q;
  if (tr > 0) { const t = Math.sqrt(tr + 1) * 2; q = [(m21 - m12) / t, (m02 - m20) / t, (m10 - m01) / t, .25 * t]; }
  else if (m00 > m11 && m00 > m22) { const t = Math.sqrt(1 + m00 - m11 - m22) * 2; q = [.25 * t, (m01 + m10) / t, (m02 + m20) / t, (m21 - m12) / t]; }
  else if (m11 > m22) { const t = Math.sqrt(1 + m11 - m00 - m22) * 2; q = [(m01 + m10) / t, .25 * t, (m12 + m21) / t, (m02 - m20) / t]; }
  else { const t = Math.sqrt(1 + m22 - m00 - m11) * 2; q = [(m02 + m20) / t, (m12 + m21) / t, .25 * t, (m10 - m01) / t]; }
  const l = Math.hypot(q[0], q[1], q[2], q[3]); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
function ypFromDir(u) { const v = qv(qcj(QF), u[0], u[1], u[2]); return [Math.atan2(v[0], -v[2]), Math.asin(Math.max(-1, Math.min(1, v[1])))]; }
function camUp() { return QAs ? qv(qmul(QAs, qax(0, 0, 1, roll + vRoll)), 0, 1, 0) : [0, 1, 0]; }
function matchRoll(T) { if (xr) return; const Q = qYP(yaw, pitch), U = qv(Q, 0, 1, 0), R = qv(Q, 1, 0, 0), a = Math.atan2(T[0] * R[0] + T[1] * R[1] + T[2] * R[2], T[0] * U[0] + T[1] * U[1] + T[2] * U[2]);
  const d = (x) => { const c = qv(qmul(Q, qax(0, 0, 1, x)), 0, 1, 0); return c[0] * T[0] + c[1] * T[1] + c[2] * T[2]; }; vRoll = (d(a) >= d(-a) ? a : -a) - roll; }
function thrMove(d) { if (!d || hl || bst > .5 || entLock || exCommit) return;   // v1.56: the throttle holds while boost or hyperlight carries you
  const prevT = thrDecT; if (d < 0) thrDecT = tm;
  if (d < 0 && thr > 0 && thr + d <= 0) { thr = 0; thrStop = 1; if (tm > thrTip) { thrTip = tm + 30; tip('Throttle at zero · let go and pull again for reverse', 2500); } return; }
  if (d < 0 && thr === 0 && thrStop && tm - prevT < .3) return;
  thrStop = 0; thr = Math.max(-.25, Math.min(1, thr + d)); }
document.addEventListener('pointerlockchange', () => {
  const was = locked; locked = document.pointerLockElement === cv;
  if (locked) steer = 0;   // a late capture (after full screen settles) takes over from cursor steering
  if (flying()) { B.className = locked ? 'g p' : 'g'; if (was && !locked && !PIP.big && !tuneOpen) menu(); }   // the aux display lets go of the mouse on purpose: that is not a pause
});
const tp = (t) => { const pr = matchMedia('(orientation:portrait) and (pointer:coarse)').matches; return pr ? [t.clientY, -t.clientX] : [t.clientX, t.clientY]; };
const touch = (e) => {
  e.preventDefault(); const n = e.touches.length;
  if (n && (!tn || e.type === 'touchstart' && n === 1)) { [tx0, ty0] = tp(e.touches[0]); tdx = tdy = 0; }
  if (n && e.type === 'touchmove') { const [x, y] = tp(e.touches[0]), k = 1 / Math.min(innerWidth, innerHeight); tdx = (x - tx0) * k; tdy = (y - ty0) * k; }
  tn = n; if (!n) tdx = tdy = 0;
};
for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) cv.addEventListener(t, touch, { passive: false });
for (const [t, v] of [['touchstart', 1], ['touchend', 0], ['touchcancel', 0]]) $('fire').addEventListener(t, (e) => { e.preventDefault(); tFire = v; }, { passive: false });

const tip = (t, ms = 7000) => { pipLog(t); evLog(t); hudTipS = t; hudTipT = performance.now() + Math.min(ms, 6000); const e = $('tip'); e.textContent = t; e.className = 'on'; clearTimeout(tip.t); tip.t = setTimeout(() => { e.className = ''; }, ms); };
function go() {
  if (!started) setTimeout(() => cue('theme', 1), 9000);     // the first flight opens with the theme
  B.className = 'g'; if (!started) setTimeout(bgBuild, 3000); started = 1; $('launch').textContent = 'Back to the dark'; audio(); cv.focus();
  const fsP = !TEST && !xr && CFG.fs !== 0 && !document.fullscreenElement && document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}) : null;   // launching goes full screen (Settings can turn it off; F11 works any time)
  if (!mob && !TEST && !xr) {
    lock();
    if (fsP) fsP.then(() => setTimeout(() => { if (!locked && flying()) lock(); }, 60));   // the browser can refuse mouse capture mid-switch to full screen: ask again once it has settled
    // no mouse capture available (e.g. inside a frame): steer with the cursor's position instead, no button needed
    setTimeout(() => { if (!locked && flying()) { steer = 1; tip('Move the mouse to steer · Space to fire · J to jump'); } }, fsP ? 1600 : 700);
  }
}
$('ver').textContent = BUILD;
function menu() { closePanel(); B.className = 'm'; if (document.pointerLockElement) document.exitPointerLock(); for (const k in K) K[k] = 0; mFire = 0; steer = 0; }
$('launch').onclick = go; $('o').onclick = menu; if ($('fresh')) $('fresh').onclick = () => { if (started) menu(); newUniverse(); };
// Installed from the Meta Horizon Store (a packaged web app): VR is the only way in, so the main button enters the headset
// and the desktop-only items (separate VR button, keyboard controls, the full-screen note) step aside.
const PWA = typeof window.getDigitalGoodsService === 'function' || QS.has('pwa');
if (PWA) {
  $('launch').textContent = 'Enter VR';
  $('launch').onclick = async () => { let ok = false; try { ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch {} if (ok) vr(1); else go(); };
  for (const id of ['vr', 'keys']) $(id).parentNode.style.display = 'none'; const fn = $('fsn'); if (fn) fn.style.display = 'none';
}
let cockpit = 1;
// v2.07: the browser test build starts with the cockpit off and keeps its own choice (the live VR build shares this site's storage)
const CKKEY = DGT ? 'esCockT' : 'esCock';
try { cockpit = DGT ? localStorage[CKKEY] === '1' : localStorage[CKKEY] !== '0'; } catch {}
const labels = () => { $('cargo').style.display = cockpit ? 'none' : ''; $('ck').lastChild.textContent = cockpit ? 'on' : 'off'; $('snd').lastChild.textContent = muted ? 'off' : 'on'; $('det').lastChild.textContent = ['high', 'medium', 'low'][LV]; };
const setMute = (v) => { muted = v; if (AG) AG.gain.setTargetAtTime(muted ? 0 : .5, AC.currentTime, .2); labels(); };
const setCock = (v) => { cockpit = v; keep(CKKEY, v ? 1 : 0); labels(); };
$('ck').onclick = () => setCock(!cockpit); $('snd').onclick = () => setMute(!muted);
$('det').onclick = () => { keep('esLevel', (LV + 1) % 3); location.reload(); };
labels();

// ============================================================================
// Sound. Nothing is recorded: a pad, a walking melody, bass and drums are synthesized, and each region has
// its own key, scale and tempo. Speed adds energy; gunfire brings in the percussion.
// ============================================================================
bootOK = 1; dgLaunchCheck();
// v1.44: what the loader doesn't build: the planet-side sky and the clouds, built after the menu is up (in the background where the
// browser can), or on the way into a planet otherwise
let SKP = P_SKY, P_SKYA = null, skyaBusy = 0;
const SKYA_F = () => SKYS.replace('#version 300 es', '#version 300 es\n#define ATM');
function skyaQ(front) { if (P_SKYA) return; bq('planet sky', () => progA(TRI_V, SKYA_F()).then((p) => { if (!P_SKYA) P_SKYA = p; }), front); }
function bgBuild() { bqGo = 1; bqRun(); if (!PSC || dgOff('bg')) return; plsQ(); skyaQ(); terBuild(); cldQ(); }   // v1.50: starts a few seconds after you launch, not on the title screen   // v1.41: the sound system exists from here: timers that touch it may run
let AC = null, AG = null, DL = null, NB = null, windG = null, windF = null, boostG = null, boostF = null, gatG = null, padF = null, padO = [], mT = 0, mStep = 0, mReg = -1, mWalk = 5, combat = 0, energy = 0;
const mf = (m) => 440 * 2 ** ((m - 69) / 12);
// the recorded score: five passages cut from the track, laid end to end in one file (start, length, level).
// They are never looped as a soundtrack; one drifts in at a moment that suits it, then leaves.
// the recorded passages that used to ride inside the page are gone: music is the generated score, or the Ikosagon radio
let cueEnd = 0, cueG = null, cueName = '', calmT = 0, fastT = 0, padG = null;
function cue() {}
function cueStop() {}
function audio() {
  if (AC) { AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  AG = AC.createGain(); AG.gain.value = 0; AG.gain.setTargetAtTime(muted ? 0 : .5, AC.currentTime, 1.5);
  // everything passes a gentle compressor, then a fast limiter, with headroom left over: nothing should clip
  const pre = AC.createGain(), lm = AC.createDynamicsCompressor(), og = AC.createGain(); pre.gain.value = .55; og.gain.value = .8;
  lm.threshold.value = -9; lm.knee.value = 6; lm.ratio.value = 8; lm.attack.value = .003; lm.release.value = .15;
  const ws = AC.createWaveShaper(), wc = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; wc[i] = Math.tanh(x * 1.1) / Math.tanh(1.1); } ws.curve = wc; ws.oversample = '2x';
  AG.connect(pre).connect(lm).connect(ws).connect(og).connect(AC.destination);
  AG.sx = AC.createGain(); AG.sx.gain.value = .9; AG.sx.connect(ws);                      // effects that must always be heard join after the limiter
  DL = AC.createDelay(2); const fb = AC.createGain(), lp = AC.createBiquadFilter();
  DL.delayTime.value = .36; fb.gain.value = .55; lp.frequency.value = 1800; DL.connect(lp).connect(fb).connect(DL); DL.connect(AG);
  padF = AC.createBiquadFilter(); padF.frequency.value = 260; padF.Q.value = 1.5; padG = AC.createGain(); padG.gain.value = .11; padF.connect(padG).connect(AG); padG.gain.value = 0;   // the old drone pad is retired: the score has its own
  arpF = AC.createBiquadFilter(); arpF.Q.value = 7; arpF.frequency.value = 500; arpG = AC.createGain(); arpG.gain.value = 1; const as = AC.createGain(); as.gain.value = .35; arpF.connect(arpG).connect(AG); arpG.connect(as).connect(DL);
  for (let i = 0; i < 6; i++) { const o = AC.createOscillator(); o.type = i < 2 ? 'sawtooth' : i < 4 ? 'triangle' : 'sawtooth'; o.detune.value = (i & 1 ? 7 : -7) + Math.random() * 4; o.connect(padF); o.start(); padO.push(o); }
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = .06; lg.gain.value = 90; lfo.connect(lg).connect(padF.frequency); lfo.start();
  NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const nd = NB.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const noise = () => { const s = AC.createBufferSource(); s.buffer = NB; s.loop = true; s.start(); return s; };
  windF = AC.createBiquadFilter(); windF.type = 'lowpass'; windF.frequency.value = 90; windF.Q.value = .5;
  subO = AC.createOscillator(); subG = AC.createGain(); subO.frequency.value = 34; subG.gain.value = 0; subO.connect(subG).connect(AG); subO.start();   // the engine's body
  windG = AC.createGain(); windG.gain.value = 0; noise().connect(windF).connect(windG).connect(AG);
  boostF = AC.createBiquadFilter(); boostF.type = 'bandpass'; boostF.frequency.value = 420; boostF.Q.value = .6;
  boostG = AC.createGain(); boostG.gain.value = 0; noise().connect(boostF).connect(boostG).connect(AG);
  // the gun: two low oscillators and a little dull noise through a low-pass, struck by a falling ramp at the firing rate,
  // so each round is a short thump with a body and almost nothing above 500 Hz
  const g1 = AC.createOscillator(), g2 = AC.createOscillator(), gf = AC.createBiquadFilter(), am = AC.createGain(), lf = AC.createOscillator(), lg2 = AC.createGain(), gn = AC.createGain(), nf = AC.createBiquadFilter();
  g1.type = 'square'; g1.frequency.value = 52; g2.type = 'triangle'; g2.frequency.value = 78; gf.frequency.value = 380; gf.Q.value = 1.2;
  nf.frequency.value = 520; gn.gain.value = .5; noise().connect(nf).connect(gn).connect(gf);
  am.gain.value = .5; lf.type = 'sawtooth'; lf.frequency.value = 11; lg2.gain.value = -.5; lf.connect(lg2).connect(am.gain);
  g1.connect(gf); g2.connect(gf); gf.connect(am); gatG = AC.createGain(); gatG.gain.value = 0; am.connect(gatG).connect(AG);
  g1.start(); g2.start(); lf.start();
  setInterval(sched, 60);
}
let arpF = null, arpG = null, bar = 0;
function retune(r, rd = 0) {                                  // the pad holds the bar's chord, built from the key's own scale
  const tones = [24 + sn(rd), 24 + sn(rd + 4), 36 + sn(rd), 36 + sn(rd + 2), 36 + sn(rd + 4), 48 + sn(rd)];
  padO.forEach((o, i) => o.frequency.setTargetAtTime(mf(tones[i]), AC.currentTime, .35 + i * .05));
}
function arp(f, t, v, cut) {                                  // two detuned saws; the shared filter snaps open and closes on every note
  const g = AC.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .19); g.connect(arpF);
  for (const d of [-7, 7]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(g); o.start(t); o.stop(t + .22); }
  arpF.frequency.setValueAtTime(cut * 3.2, t); arpF.frequency.exponentialRampToValueAtTime(cut, t + .11);
}
let padMute = false;
function swell() {
  if (radioAir()) return;                                            // arriving somewhere: a slow brass-like rise that opens and falls away
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime + .2, f = AC.createBiquadFilter(), g = AC.createGain(); f.Q.value = 1;
  f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(1500, t + 3.5); f.frequency.exponentialRampToValueAtTime(200, t + 9);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + 3); g.gain.exponentialRampToValueAtTime(.0001, t + 9.5); f.connect(g); g.connect(AG); g.connect(DL);
  for (const n of [24, 31, 36, 43, 48, 51]) for (const d of [-9, 8]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mf(n); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + 10); }
}
function note(f, t, v, type, dur, echo) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(AG); if (echo) g.connect(DL); o.start(t); o.stop(t + dur + .05);
}
function burst(t, dur, v, f0, f1, type) {                    // filtered noise: explosions, hats
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = NB; fl.type = type;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl).connect(g).connect(AG); s.start(t, Math.random()); s.stop(t + dur + .05);
}
function sched() {
  if (!AC || AC.state !== 'running' || document.hidden) return;
  const cl = mStyle() === 'classic', now = AC.currentTime;
  { const air = radioAir(); if (air !== padMute) { padMute = air; if (air && cueG) { cueG.gain.cancelScheduledValues(now); cueG.gain.setTargetAtTime(0, now, .4); cueEnd = now; } }
    padG.gain.setTargetAtTime(air || !cl || muted ? 0 : .11, now, air || !cl ? .4 : 2);
    if (cl && SC.out) { SC.out.gain.setTargetAtTime(0, now, .8); SC.t = Math.max(SC.t, now + .1); }
    if (air) { mT = Math.max(mT, now + .1); if (!cl) scTick(); return; } }   // while the radio is on the air, every part of the ship's own music is silent: sequencer, pad, recorded passages, swells       // the radio has the air: the sequenced score rests and picks up when the song ends
  if (!cl) { mT = Math.max(mT, now + .1); scTick(); return; }
  // classic: the v1.13 sequencer, as it was
  if (mReg < 0) { mReg = REG; retune(REG, chordAt(bar)); }
  const e = energy, spb = 60 / TMP() / 4, solo = AC.currentTime < cueEnd, oct = REG & 4 ? 12 : 0;
  if (mT < AC.currentTime) mT = AC.currentTime + .05;
  while (mT < AC.currentTime + .2) {
    const s = mStep++ & 15; if (s === 0) { bar++; mReg = REG; retune(REG, chordAt(bar)); }
    const rd = chordAt(bar), pat = arpAt(bar), st = pat[s], dens = e > .45 ? 1 : e > .12 ? !(s & 1) : !(s & 3);
    if (dens && st > -1) arp(mf(48 + oct + sn(rd + st)), mT, (.012 + .03 * e) * (solo ? .35 : 1) * ARPV(), 380 + 1500 * e);
    if (!solo) groove(mT, s, e, rd, spb);
    beat808(mT, s, e, rd, solo);
    mT += spb;
  }
}
// each round: a short low knock with a little body of filtered noise under it
function gunSnd() {
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.type = 'triangle';
  o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(40, t + .09); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(WPN[wpn][3], t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .14);
  o.frequency.setValueAtTime(WPN[wpn][4], t); o.frequency.exponentialRampToValueAtTime(WPN[wpn][4] * .35, t + .09);
  o.connect(g).connect(AG.sx || AG); o.start(t); o.stop(t + .16); burst(t, .07, .05, 600, 150, 'lowpass');
}
function thud(v) {
  if (!AC || AC.state !== 'running') return;
  const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), a = Math.min(.3, v / 200);
  o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + .3); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(.0001, t + .45);
  o.connect(g).connect(AG); o.start(t); o.stop(t + .5); burst(t, .3, a * .6, 400, 60, 'lowpass');
}
function boom(size, dist) {
  if (!AC || AC.state !== 'running') return;
  if (!isFinite(size)) size = 20; if (!isFinite(dist)) dist = 0; if (dist < 5000) buzz(Math.min(1, size / 50 + .15) * (1 - dist / 5000), 260); evLog('Sound · explosion' + (dist > 600 ? ' (distant)' : ''));   // v1.37: a hit on a ship with no size used to throw
  const v = Math.min(.5, .07 + size * .01) / (1 + (dist || 0) / 420); if (v < .008) return;
  const t = AC.currentTime, dur = .65 + Math.min(1.05, size * .012);
  const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(70 + Math.min(36, 280 / (size + 6)), t); o.frequency.exponentialRampToValueAtTime(24, t + dur * .75);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * .85, t + .018); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(AG); o.start(t); o.stop(t + dur + .05);
  burst(t, dur * .9, v * .42, 200, 38, 'lowpass');
  burst(t + .04, .28, v * .16, 1600, 280, 'bandpass');
  burst(t + .11, .18, v * .1, 2200, 420, 'highpass');
}
const blip = (tier) => { if (AC && AC.state === 'running') { const t = AC.currentTime, m = MUS[REG < 0 ? 0 : REG], r = m[0] + 12; note(mf(r + m[1][tier % 5]), t, .05, 'sine', .5, 1); note(mf(r + m[1][(tier + 2) % 5] + (tier > 2 ? 12 : 0)), t + .09, .04, 'sine', .7, 1); } };

// ============================================================================
// The gun, and what it does. Rubble, pickups, tracers and sparks are simulated here and drawn as free-moving
// instances. Every hit rock remembers its damage; when it gives way it splits into angular fragments that
// drift apart, and those can be split again until only ore and dust are left.
// ============================================================================
const ND = 420, dX = new Float64Array(ND * 3), dV = new Float32Array(ND * 3), dSz = new Float32Array(ND), dSeed = new Float32Array(ND), dHue = new Float32Array(ND), dHp = new Float32Array(ND), dLife = new Float32Array(ND);
const dKind = new Uint8Array(ND), dTier = new Uint8Array(ND), dType = new Uint8Array(ND);   // kind: 1 fragment, 2 mineral pickup, 3 crumb
let dCur = 0;
function spawnD(kind, x, y, z, ax, ay, az, size, hue, tier, type, life) {
  let i = -1;
  for (let k = 0; k < ND; k++) { const j = (dCur + k) % ND; if (!dKind[j]) { i = j; break; } }
  if (i < 0) { for (let k = 0; k < ND; k++) { const j = (dCur + k) % ND; if (dKind[j] === 3) { i = j; break; } } if (i < 0) { if (kind === 3) return; i = dCur; } }
  dCur = (i + 1) % ND;
  dKind[i] = kind; dX[i * 3] = x; dX[i * 3 + 1] = y; dX[i * 3 + 2] = z; dV[i * 3] = ax; dV[i * 3 + 1] = ay; dV[i * 3 + 2] = az;
  dSz[i] = size; dSeed[i] = Math.random(); dHue[i] = hue; dTier[i] = tier; dType[i] = type; dHp[i] = 2 + size * .3; dLife[i] = life;
}
const NP = 900, pX = new Float64Array(NP * 3), pV = new Float32Array(NP * 3), pC = new Float32Array(NP * 3), pL = new Float32Array(NP), pM = new Float32Array(NP), pS = new Float32Array(NP), pGr = new Float32Array(NP), pK = new Uint8Array(NP);
let pCur = 0;
function spark(x, y, z, ax, ay, az, life, size, grow, r, g, b, kind) {
  const i = pCur; pCur = (pCur + 1) % NP;
  pX[i * 3] = x; pX[i * 3 + 1] = y; pX[i * 3 + 2] = z; pV[i * 3] = ax; pV[i * 3 + 1] = ay; pV[i * 3 + 2] = az;
  pL[i] = pM[i] = life; pS[i] = size; pGr[i] = grow; pC[i * 3] = r; pC[i * 3 + 1] = g; pC[i * 3 + 2] = b; pK[i] = kind;
}
const NBU = 96, bX = new Float64Array(NBU * 3), bV = new Float32Array(NBU * 3), bL = new Float32Array(NBU), bP = new Float32Array(NBU * 6);
let muzzle = 0, bCur = 0, nLive = 0, gunSpin = 0, fireAcc = 0, shotN = 0, broken = 0;
const rd = [0, 0, 0];
const rdir = () => { let x, y, z, l; do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < .01); l = 1 / Math.sqrt(l); rd[0] = x * l; rd[1] = y * l; rd[2] = z * l; };

const bW = new Uint8Array(NBU), WCOL = [[7, 3.6, 1], [1.4, 7, 2.6], [6.5, 1.6, 9], [1.2, 4.5, 6], [8, 4, 1]], WSH = [[1, .007, 1600, 1.4], [6, .07, 1300, .45], [1, .002, 3400, 1.7], [1, .004, 3000, .26]];
let gmx = 0, gmy = 0, lastFire = -99, dryTip = 0, fullTip = 0, palEase = 0;                                         // where the guns are pointing, off the nose: they follow the cursor a little   // each weapon has its own light: amber rounds, green shot, violet lance
function shoot() {
  if (!xr) padBuzz(.04, .2, 40);
  if (wpn === 4) return seekerFire();
  const sd = shotN++ & 1 ? 1 : -1, ox = sRx * sd * 2.7 - sUx * 1.3 + sFx * 4, oy = sRy * sd * 2.7 - sUy * 1.3 + sFy * 4, oz = sRz * sd * 2.7 - sUz * 1.3 + sFz * 4;   // the guns sit well out on either side
  const [n, spr, v0, life] = WSH[wpn], col = WCOL[wpn];
  for (let k = 0; k < n; k++) {
    const sx = (Math.random() - .5) * spr, sy = (Math.random() - .5) * spr;
    let ax = (sFx + sRx * gmx + sUx * gmy) * 500 - ox, ay = (sFy + sRy * gmx + sUy * gmy) * 500 - oy, az = (sFz + sRz * gmx + sUz * gmy) * 500 - oz; const l = 1 / Math.hypot(ax, ay, az);
    ax = ax * l + sRx * sx + sUx * sy; ay = ay * l + sRy * sx + sUy * sy; az = az * l + sRz * sx + sUz * sy;
    const i = bCur; bCur = (bCur + 1) % NBU; bW[i] = wpn;
    bX[i * 3] = px + ox; bX[i * 3 + 1] = py + oy; bX[i * 3 + 2] = pz + oz; bV[i * 3] = ax * v0 + vx; bV[i * 3 + 1] = ay * v0 + vy; bV[i * 3 + 2] = az * v0 + vz; bL[i] = life;
  }
  spark(px + ox + sFx * .3, py + oy + sFy * .3, pz + oz + sFz * .3, vx, vy, vz, wpn === 2 ? .12 : .05, wpn === 2 ? 1.4 : wpn === 1 ? .9 : .5, 0, col[0] * .7, col[1] * .8, col[2] * 1.2, 0); muzzle = 1;
  trauma = Math.min(1, trauma + (wpn === 2 ? .12 : wpn === 1 ? .08 : wpn === 3 ? .006 : .035)); if (wpn !== 3 || !(shotN & 3)) gunSnd();
}
// where a rock was, leave fragments, crumbs, dust, sparks and (if it held any) minerals
function shatter(x, y, z, size, hue, tier, type, ax, ay, az, ix, iy, iz) {
  const dist = Math.hypot(x - px, y - py, z - pz), geode = type === 6; broken++;
  if (size > 4 && !geode) {
    const n = size > 20 ? 6 : size > 9 ? 5 : 4;
    for (let k = 0; k < n; k++) { rdir(); const s = size * (.3 + .22 * Math.random()), sp = 2 + Math.random() * 6 + 40 / size; spawnD(1, x + rd[0] * size * .42, y + rd[1] * size * .42, z + rd[2] * size * .42, ax + rd[0] * sp + ix * 3, ay + rd[1] * sp + iy * 3, az + rd[2] * sp + iz * 3, s, hue, tier, type, 0); }
  }
  for (let k = 0, n = 6 + Math.min(12, size * .4); k < n; k++) { rdir(); const sp = 6 + Math.random() * 22; spawnD(3, x + rd[0] * size * .5, y + rd[1] * size * .5, z + rd[2] * size * .5, ax + rd[0] * sp, ay + rd[1] * sp, az + rd[2] * sp, Math.max(.12, Math.min(2.2, size * (.03 + .06 * Math.random()))), hue, 0, geode ? 5 : type, 2.5 + Math.random() * 3.5); }
  if (SPX && size > 2 && Math.random() < .55) for (let k = 0, n = size > 12 ? 2 : 1; k < n; k++) { rdir(); const sp = 3 + Math.random() * 6; spawnD(2, x + rd[0] * size * .3, y + rd[1] * size * .3, z + rd[2] * size * .3, ax + rd[0] * sp, ay + rd[1] * sp, az + rd[2] * sp, .6, 0, 3, 21, 90); }
  const gems = geode ? 3 + (Math.random() * 4 | 0) : tier ? (size > 4 ? +(Math.random() < .45) : 1 + (Math.random() < .35)) : +(size <= 4 && Math.random() < .15);
  for (let k = 0; k < gems; k++) { rdir(); const sp = 3 + Math.random() * 7; spawnD(2, x + rd[0] * size * .3, y + rd[1] * size * .3, z + rd[2] * size * .3, ax + rd[0] * sp, ay + rd[1] * sp, az + rd[2] * sp, .55, 0, tier || 1, 0, 90); }
  const o = tier * 3, hot = type === 3, ice = type === 2, dr = hot ? .16 : ice ? .05 : .045, dg = hot ? .06 : ice ? .065 : .04, db = hot ? .02 : ice ? .08 : .034;
  for (let k = 0, n = 6 + Math.min(10, size * .2); k < n; k++) { rdir(); const sp = (2 + Math.random() * 5) * (1 + size * .03); spark(x + rd[0] * size * .4, y + rd[1] * size * .4, z + rd[2] * size * .4, ax + rd[0] * sp, ay + rd[1] * sp, az + rd[2] * sp, 1.8 + Math.random() * 2.2, size * (.5 + .6 * Math.random()), size * .4, dr, dg, db, 1); }
  for (let k = 0, n = 14 + Math.min(26, size); k < n; k++) { rdir(); const sp = 18 + Math.random() * 70, t = tier && k & 1; spark(x, y, z, ax + rd[0] * sp, ay + rd[1] * sp, az + rd[2] * sp, .3 + Math.random() * .6, .1 + .22 * Math.random(), 0, t ? TCOL[o] * 4 : 3.5, t ? TCOL[o + 1] * 4 : 1.8, t ? TCOL[o + 2] * 4 : .5, 0); }
  spark(x, y, z, ax, ay, az, .14, size * 1.6, size * 3, 2.2, 1.5, .8, 0);
  trauma = Math.min(1, trauma + Math.min(.6, size * 6 / (dist + 30)));
  boom(size, dist); combat = 1;
}
const hit = (x, y, z, ix, iy, iz) => { for (let k = 0; k < 5; k++) { rdir(); const sp = 10 + Math.random() * 45; spark(x, y, z, vx + rd[0] * sp - ix * 20, vy + rd[1] * sp - iy * 20, vz + rd[2] * sp - iz * 20, .15 + Math.random() * .3, .07 + .1 * Math.random(), 0, 3.5, 2, .7, 0); } spark(x, y, z, vx, vy, vz, .07, .9, 0, 3, 2, 1, 0); combat = 1;
  for (let k = 0; k < 2; k++) { rdir(); spawnD(3, x, y, z, rd[0] * 16 - ix * 8, rd[1] * 16 - iy * 8, rd[2] * 16 - iz * 8, .1 + .25 * Math.random(), .5, 0, 0, 1.5 + Math.random() * 1.5); }   // chips fly off
  rdir(); spark(x, y, z, rd[0] * 3 - ix * 5, rd[1] * 3 - iy * 5, rd[2] * 3 - iz * 5, 1.2 + Math.random(), 2.2, 3, .04, .036, .03, 1); };
// closest approach of a bullet's path this frame (bP: start xyz, step xyz, relative to the camera) to a sphere
let hT = 0;
function bhit(i, cx, cy, cz, r) {
  const o = i * 6, mx = cx - bP[o], my = cy - bP[o + 1], mz = cz - bP[o + 2], ex = bP[o + 3], ey = bP[o + 4], ez = bP[o + 5];
  let t = (mx * ex + my * ey + mz * ez) / (ex * ex + ey * ey + ez * ez); t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = mx - ex * t, qy = my - ey * t, qz = mz - ez * t; hT = t;
  return qx * qx + qy * qy + qz * qz < r * r;
}
function simulate(dt, fly) {
  // the gun spins up, then fires 24 rounds a second from alternating barrels
  const firing = fly && ((K.Space && !gvOn) || mFire || tFire || xFire || gpFire);
  gunSpin += ((firing ? 1 : 0) - gunSpin) * (1 - Math.exp(-dt * (firing ? 8 : 3)));
  { const tx = xr || locked ? 0 : Math.max(-1, Math.min(1, mxn)) * .14, ty = xr || locked ? 0 : -Math.max(-1, Math.min(1, myn)) * .14, k = Math.min(1, dt * 10); gmx += (tx - gmx) * k; gmy += (ty - gmy) * k; }   // guns follow the cursor a little; straight ahead in mouse-look
  if (firing) { lastFire = tm; fireAcc += dt * 11 * gunSpin * [1, .32, .2, 3.4, .12][wpn]; while (fireAcc >= 1) { fireAcc -= 1; if (ST.wen < WEN[wpn]) { fireAcc = 0; if (tm > dryTip) { dryTip = tm + 6; tip('Weapons energy spent · it recharges by itself in a few seconds once you stop firing · energy cells in the hold refill it at once', 4500); } break; } ST.wen -= WEN[wpn]; shoot(); } }
  combat *= Math.exp(-dt * .35); muzzle *= Math.exp(-dt * 30);
  // v1.86: yellow spice lies on planet ground: when you fly low, up to ten pickups at a time scattered ahead of you, from the same pickup pool
  if (SPX && fly && SYS.atm && hasTerr() && py - tGround(px, pz) < 1200 && (ygT -= dt) <= 0) { ygT = 2.5; let n = 0; for (let i = 0; i < ND; i++) if (dKind[i] === 2 && dType[i] === 22) n++;
    if (n < 10) { const a = Math.random() * 6.283, r = 250 + Math.random() * 700, fl = Math.hypot(sFx, sFz) || 1, x = px + sFx / fl * r * .7 + Math.cos(a) * r * .5, z = pz + sFz / fl * r * .7 + Math.sin(a) * r * .5; spawnD(2, x, tGround(x, z) + 5, z, 0, 0, 0, .9, 0, 2, 22, 150); } }
  nLive = 0;
  for (let i = 0; i < NBU; i++) {
    if (bL[i] <= 0) continue;
    bL[i] -= dt; nLive++;
    const o = i * 3, q = i * 6; bP[q] = bX[o] - px; bP[q + 1] = bX[o + 1] - py; bP[q + 2] = bX[o + 2] - pz; bP[q + 3] = bV[o] * dt; bP[q + 4] = bV[o + 1] * dt; bP[q + 5] = bV[o + 2] * dt;
    bX[o] += bV[o] * dt; bX[o + 1] += bV[o + 1] * dt; bX[o + 2] += bV[o + 2] * dt;
  }
  if (nLive) {
    for (let li = 0; li < SHOOT.length; li++) {
      const L = SHOOT[li], D = L.d, C = L.C, N = L.N, Hh = N / 2, geo = L === LG;
      for (let n = L.n, o = 0; n > 0; n--, o += F) {
        const size = D[o + 3]; if (!size) continue;
        const rx = ((D[o] - L.mx + Hh) % N + N) % N - Hh, ry = ((D[o + 1] - L.my + Hh) % N + N) % N - Hh, rz = ((D[o + 2] - L.mz + Hh) % N + N) % N - Hh;
        const cx = (rx + D[o + 4]) * C - L.fx, cy = (ry + D[o + 5]) * C - L.fy, cz = (rz + D[o + 6]) * C - L.fz, r = size * (geo ? 1 : .8), far = 2400 + r;
        if (cx * cx + cy * cy + cz * cz > far * far) continue;
        for (let i = 0; i < NBU; i++) {
          if (bL[i] <= 0 || !bhit(i, cx, cy, cz, r)) continue;
          const q = i * 6, il = 1 / (Math.hypot(bP[q + 3], bP[q + 4], bP[q + 5]) || 1), ix = bP[q + 3] * il, iy = bP[q + 4] * il, iz = bP[q + 5] * il;
          let hxp = bP[q] + bP[q + 3] * hT - cx, hyp = bP[q + 1] + bP[q + 4] * hT - cy, hzp = bP[q + 2] + bP[q + 5] * hT - cz; const hl = r / (Math.hypot(hxp, hyp, hzp) || 1);
          hit(px + cx + hxp * hl, py + cy + hyp * hl, pz + cz + hzp * hl, ix, iy, iz);
          bL[i] = 0;
          cellRnd(L.root.cx + rx, L.root.cy + ry, L.root.cz + rz, L.salt);
          const d = (dmg.get(gh) || 0) + 2;
          if (d >= (geo ? 9 : size < 5 ? 1 : 2 + size * .3)) {
            dead.add(gh); ST.dead.push(gh); if (ST.dead.length > 6000) ST.dead.splice(0, 1000); save(); dmg.delete(gh); D[o + 3] = 0; L.root.cx = 1e9;          // gone for good; rebuild this layer's lists
            shatter(px + cx, py + cy, pz + cz, size, D[o + 8], D[o + 9], D[o + 10], 0, 0, 0, ix, iy, iz);
          } else dmg.set(gh, d);
          break;
        }
      }
    }
  }
  // fragments drift and can be hit again; minerals are drawn in when close; crumbs fade
  DC[0].n = DC[1].n = DGm.n = DT.n = DPa.n = 0;
  for (let i = 0; i < ND; i++) {
    const kd = dKind[i]; if (!kd) continue;
    const o = i * 3; let x = dX[o] - px, y = dX[o + 1] - py, z = dX[o + 2] - pz; const d2 = x * x + y * y + z * z;
    if (kd === 1) {
      if (d2 > 9e6) { dKind[i] = 0; continue; }
      if (nLive) for (let b = 0; b < NBU; b++) if (bL[b] > 0 && bhit(b, x, y, z, dSz[i] * .75)) {
        const q = b * 6, il = 1 / (Math.hypot(bP[q + 3], bP[q + 4], bP[q + 5]) || 1), ix = bP[q + 3] * il, iy = bP[q + 4] * il, iz = bP[q + 5] * il;
        hit(px + bP[q] + bP[q + 3] * hT, py + bP[q + 1] + bP[q + 4] * hT, pz + bP[q + 2] + bP[q + 5] * hT, ix, iy, iz); bL[b] = 0;
        dV[o] += ix * 6 / dSz[i]; dV[o + 1] += iy * 6 / dSz[i]; dV[o + 2] += iz * 6 / dSz[i];
        if ((dHp[i] -= 2) <= 0) { dKind[i] = 0; shatter(dX[o], dX[o + 1], dX[o + 2], dSz[i], dHue[i], dTier[i], dType[i], dV[o], dV[o + 1], dV[o + 2], ix, iy, iz); }
        break;
      }
      if (!dKind[i]) continue;
    } else if (kd === 2) {
      const d = Math.sqrt(d2);
      if (!dNo || dNo.length !== dKind.length) dNo = new Float32Array(dKind.length);
      if (d < 6 && (dType[i] === 21 || dType[i] === 22)) { v123Collect(i); dKind[i] = 0; continue; }   // v1.86: spice pickups take no hold space
      if (d < 6) { if (!addItem('o' + dTier[i], 1)) { dNo[i] = tm + 10; const k = 30 / (d + 1); dV[o] += x * k; dV[o + 1] += y * k; dV[o + 2] += z * k; if (tm > fullTip) { fullTip = tm + 8; tip(`Hold full · ${KY('hold')} to open it: jettison, or sell to a trader · swarms turn ore into fuel and repairs`, 5000); } continue; }
        if (typeof v123Collect === 'function' && v123Collect(i)) { dKind[i] = 0; continue; }
        dKind[i] = 0; showCargo(); oreCue(dTier[i], 1); if (dTier[i] > 2) cue('outro'); collected(dTier[i]); continue; }
      if (d < 140 && !(dNo[i] > tm)) { const f = dt * (60 + 9000 / (d + 10)) / d; dV[o] += (vx - dV[o]) * dt * 3 - x * f; dV[o + 1] += (vy - dV[o + 1]) * dt * 3 - y * f; dV[o + 2] += (vz - dV[o + 2]) * dt * 3 - z * f; }
      if ((dLife[i] -= dt) <= 0 || d2 > 4e6) { dKind[i] = 0; continue; }
    } else if ((dLife[i] -= dt) <= 0) { dKind[i] = 0; continue; }
    dX[o] += dV[o] * dt; dX[o + 1] += dV[o + 1] * dt; dX[o + 2] += dV[o + 2] * dt;
    if (kd === 2) put(DGm, x, y, z, dSz[i] * (1 + .12 * dTier[i]), 0, 0, 0, dSeed[i], 0, dTier[i], 0, 0);
    else put(DC[i & 1], x, y, z, dSz[i] * (kd === 3 ? Math.min(1, dLife[i]) : 1), 0, 0, 0, dSeed[i], dHue[i], dTier[i], dType[i], 0);
  }
  for (let i = 0; i < NP; i++) {
    if (pL[i] <= 0) continue;
    pL[i] -= dt; const o = i * 3, f = Math.max(0, pL[i] / pM[i]), a = pK[i] ? f * f * (1 - f) * 4 : f;
    pX[o] += pV[o] * dt; pX[o + 1] += pV[o + 1] * dt; pX[o + 2] += pV[o + 2] * dt; pS[i] += pGr[i] * dt;
    if (pK[i]) { const k = Math.exp(-dt * 1.2); pV[o] *= k; pV[o + 1] *= k; pV[o + 2] *= k; }
    put(DPa, pX[o] - px, pX[o + 1] - py, pX[o + 2] - pz, pS[i], 0, 0, 0, i * .137, pC[o] * a, pC[o + 1] * a, pC[o + 2] * a, pK[i]);
  }
  for (let i = 0; i < NBU; i++) if (bL[i] > 0) { const o = i * 3; const w = bW[i], q = WCOL[w], tl = w === 2 ? .05 : w === 1 ? .018 : w === 3 ? .07 : .03; const fd = Math.min(1, bL[i] / ((WSH[w] || [0, 0, 0, 1])[3] * .4)); put(DT, bX[o] - px, bX[o + 1] - py, bX[o + 2] - pz, w === 2 ? .5 : w === 1 ? .15 : w === 3 ? .13 : .22, -bV[o] * tl, -bV[o + 1] * tl, -bV[o + 2] * tl, 0, q[0] * fd, q[1] * fd, q[2] * fd, 0); }   // v1.92: rounds fade out at the end of their range instead of stopping dead (the mining laser's short reach read as hitting something)
  if (fly && (Math.abs(thr) > .2 || bst > .2)) {
    const len = 4 + Math.abs(thr) * 6 + bst * 16;
    put(DT, -sFx * 3.2, -sFy * 3.2 - .4, -sFz * 3.2, .22 + bst * .2, -sFx * len, -sFy * len, -sFz * len, 0, .35 + bst, .75, 1.3, 0);
    thrustT += dt;
    if (thrustT > .045) { thrustT = 0; spark(px - sFx * 2.4, py - sFy * 2.4, pz - sFz * 2.4, vx - sFx * (40 + bst * 80), vy - sFy * (40 + bst * 80), vz - sFz * (40 + bst * 80), .18, .12 + bst * .15, 0, .4, .8, 1.4, 0); }
  }
  if (fly && bst > .32 && !jumpTo) {
    const n = Math.min(12, 4 + (bst * 8 | 0));
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963 + tm * .12, rad = 7 + (i % 4) * 3.4, back = 9 + (i * 5) % 16, cs = Math.cos(a), sn = Math.sin(a), ln = 12 + bst * 26;
      put(DT, sRx * cs * rad + sUx * sn * rad - sFx * back, sRy * cs * rad + sUy * sn * rad - sFy * back, sRz * cs * rad + sUz * sn * rad - sFz * back, .12 + bst * .12, -sFx * ln, -sFy * ln, -sFz * ln, 0, .75, .9, 1.15, 0);
    }
  }
  // a rich rock gives off a faint breathing glow of its mineral's colour: no beam
  for (let n = LG.n, o = 0, D = LG.d, N = LG.N, Hh = N / 2; n > 0; n--, o += F) {
    if (!D[o + 3]) continue;
    const rx = ((D[o] - LG.mx + Hh) % N + N) % N - Hh, ry = ((D[o + 1] - LG.my + Hh) % N + N) % N - Hh, rz = ((D[o + 2] - LG.mz + Hh) % N + N) % N - Hh, t = D[o + 9], c = t * 3, len = 60 + t * 50, k = .16 + .1 * t;
    { const gl2 = k * (.55 + .25 * Math.sin(tm * 1.3 + o)); put(DPa, (rx + D[o + 4]) * LG.C - LG.fx, (ry + D[o + 5]) * LG.C - LG.fy, (rz + D[o + 6]) * LG.C - LG.fz, 16 + t * 7, 0, 0, 0, .37, TCOL[c] * gl2, TCOL[c + 1] * gl2, TCOL[c + 2] * gl2, 0); }
  }
  const gd = gateDist(), gp = .8 + .2 * Math.sin(tm * 2.3);
  DGt.n = 0;
  if (!SYS.atm && veil < .45) {
    put(DGt, -px, -py, -pz, GATE, 0, 0, 0, .37, 0, 0, 0, 0);
    const gk = (i) => (pal[6 + i] * .5 + [.2, .5, 1][i] * .5) * gp;
    put(DPa, -px, -py, -pz, GATE * .9, 0, 0, 0, .21, .045 * gk(0), .045 * gk(1), .045 * gk(2), 1); put(DPa, -px, -py, -pz, GATE * .7, 0, 0, 0, .64, .03 * gk(0), .03 * gk(1), .03 * gk(2), 1);
    put(DPa, -px, -py, -pz, GATE * .22, 0, 0, 0, .5, .08 * gk(0), .08 * gk(1), .08 * gk(2), 0);
    if (fly && gd < GATE * .6 && !gateIn && !jumpTo) { gateIn = 1; gatePanel(); } else if (gd > GATE * 2) gateIn = 0;
  } else if (gd > GATE * 2) gateIn = 0;
  // the signal beacon: a small steady light and a thin beam until it has been found
  const bx = bcn[0] - px, by = bcn[1] - py, bz = bcn[2] - pz, bd = Math.hypot(bx, by, bz), fnd = ST.found[mkey()], bl = .5 + .5 * Math.sin(tm * 1.7);
  put(DGm, bx, by, bz, 2.5, 0, 0, 0, .4, 0, 3, 0, 0);
  if (!fnd) { { const st = Math.pow(Math.max(0, Math.sin(tm * 2.4)), 24); put(DPa, bx, by, bz, 9, 0, 0, 0, .3, .1 * bl, .22 * bl, .45 * bl, 0); put(DPa, bx, by, bz, 5 + 30 * st, 0, 0, 0, .7, 1.6 * st, 2 * st, 2.6 * st, 0); } if (fly && bd < 70) discover(); else if (fly && bd < 1800 && (pingT -= dt) < 0 && AC && AC.state === 'running') { pingT = 5; note(660, AC.currentTime, .014 * (1 - bd / 1800), 'sine', 1.4, 1); } }
  // the trader, parked off the gate
  DTr.n = 0;
  if (trader) { const tx = 430 - px, ty = -70 - py, tz = 260 - pz, td = Math.hypot(tx, ty, tz); put(DTr, tx, ty, tz, 70, 0, 0, 0, .61, 0, 0, .12, 0); if (fly && td < 190 && !tradeIn && !jumpTo) { tradeIn = 1; tradePanel(); } else if (td > 400) tradeIn = 0; }
  try { rpgSim(dt, fly); } catch (e) { console.error('rpg', e); }
  try { if (typeof v122Sim === 'function') v122Sim(dt, fly); } catch (e) { console.error('v122', e); }
  try { if (typeof v123Sim === 'function') v123Sim(dt, fly); } catch (e) { console.error('v123', e); }
  trkDraw(); flush(DC[0]); flush(DC[1]); flush(DGm); flush(DT); flush(DPa); flush(DGt); flush(DTr); flush(DRT);
}

// ============================================================================
// Drawing. eye() renders one view (the screen, half of it, or one lens of a headset) from the globals below.
// ============================================================================
let ckx = 0, cky = 0, ckz = 0, ckr = 0, stx = 0, sty = 0, ovx = 0, ovy = 0, ovz = 0, oyaw = 0, opit = 0, jk = 0;
let eRx, eRy, eRz, eUx, eUy, eUz, eFx, eFy, eFz, tL, tR, tB, tT, eox = 0, eoy = 0, eoz = 0, cex = 0, cey = 0, cez = 0;
const CKM = 2.5, CK_FLOOR = -3.64;   // cockpit units per metre in a headset (2.1 m floor to ceiling, seat ~0.65 m, bunk and counter ~0.9 m), and the cabin floor's height
function draw(P, L, m) {
  if (!L || !L.n || !m) return;
  gl.useProgram(P.p);
  const u = P.u;
  gl.uniform3f(u.uCell, L.mx, L.my, L.mz); gl.uniform3f(u.uCam, L.fx + eox, L.fy + eoy, L.fz + eoz); gl.uniform3f(u.uCN, L.C, L.N, L.R);
  gl.bindVertexArray(vaoFor(L, m)); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, L.n);
}
const fam3 = (P, Ls, ms) => { draw(P, Ls[0], ms[0]); draw(P, Ls[1], ms[1]); draw(P, Ls[2], ms[2]); };
function pass(P, dst, src) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, dst.w, dst.h);
  gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.t);
}
function eye(fb, x, y, w, h, tw, th) {
  labDep();
  ensureT(tw, th);
  // globals for every shader
  const zn = NO.includes('n') ? 6 : .4, zf = 4e5, Az = (zf + zn) / (zn - zf), p0 = 2 / (tR - tL), p8 = (tR + tL) / (tR - tL), p5 = 2 / (tT - tB), p9 = (tT + tB) / (tT - tB);
  G[0] = p0 * eRx - p8 * eFx; G[1] = p5 * eUx - p9 * eFx; G[2] = -Az * eFx; G[3] = eFx;
  G[4] = p0 * eRy - p8 * eFy; G[5] = p5 * eUy - p9 * eFy; G[6] = -Az * eFy; G[7] = eFy;
  G[8] = p0 * eRz - p8 * eFz; G[9] = p5 * eUz - p9 * eFz; G[10] = -Az * eFz; G[11] = eFz;
  G[12] = 0; G[13] = 0; G[14] = 2 * zf * zn / (zn - zf); G[15] = 0;
  G[16] = SUN[0]; G[17] = SUN[1]; G[18] = SUN[2]; G[19] = tm;
  G[20] = pal[9] * 1.1; G[21] = pal[10] * 1.1; G[22] = pal[11] * 1.1; G[23] = fogD;
  G[24] = pal[0]; G[25] = pal[1]; G[26] = pal[2]; G[27] = xr || stereo ? 0 : Math.max(bst, jk);
  G[28] = pal[3]; G[29] = pal[4]; G[30] = pal[5]; G[31] = flash;
  G[32] = pal[6]; G[33] = pal[7]; G[34] = pal[8]; G[35] = SYS.moodFx || 0;   // v1.47: the system's sky effect (was a constant 0.85 exposure, now fixed in the composite)
  G[36] = vx + sFx * jk * 2500; G[37] = vy + sFy * jk * 2500; G[38] = vz + sFz * jk * 2500; G[39] = tT;
  G[40] = eRx; G[41] = eRy; G[42] = eRz; G[43] = tL; G[44] = eUx; G[45] = eUy; G[46] = eUz; G[47] = tB; G[48] = eFx; G[49] = eFy; G[50] = eFz; G[51] = tR;
  gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, G);

  // solid things
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms || T.hdr.f); gl.viewport(0, 0, tw, th);
  gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  dgStage('cockpit');
  if (cockpit && flying() && !rearV) {                       // the cockpit goes in first, at the very front of the depth range
    const k = xr ? 1 / 6 : stereo ? .25 : 1, vib = .0015 + .004 * Math.abs(thr) + .012 * bst + trauma * .04, cg = (i) => Math.min(1, Math.log2(1 + cargo[i]) / 6);
    gl.depthRange(0, .01); pipTick(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, PIP.tex); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(VAC);
    M3[0] = sRx; M3[1] = sRy; M3[2] = sRz; M3[3] = sUx; M3[4] = sUy; M3[5] = sUz; M3[6] = -sFx; M3[7] = -sFy; M3[8] = -sFz;
    const showQ = xr || Math.abs(hlY) > .42 || Math.abs(hlP) > .28;
    const cabEnd = showQ ? mCock.n - mCock.ng : (mCock.qt || mCock.n - mCock.ng);
    for (const [C, a, b] of [[P_COCK, 0, mCock.cb], [P_CAB, mCock.cb, cabEnd]]) {
      if (b <= a) continue;
      gl.useProgram(C.p);
      gl.uniformMatrix3fv(C.u.uShip, false, M3); if (xr) gl.uniform3f(C.u.uEye, cex, cey, cez); else gl.uniform3f(C.u.uEye, eox * k, eoy * k, eoz * k); gl.uniform1f(C.u.uWd, xr ? 1 : 1.3);
      gl.uniform4f(C.u.uMo, ckx + Math.sin(tm * 53) * vib, cky + Math.sin(tm * 67 + 2) * vib, ckz, ckr);
      gl.uniform4f(C.u.uCk, thr, gunSpin, Math.max(bst, jk), muzzle); gl.uniform4f(C.u.uSt, stx, sty, Math.min(1, Math.hypot(vx, vy, vz) / 660), cg(5)); gl.uniform4f(C.u.uCg, cg(1), cg(2), cg(3), cg(4)); gl.uniform1f(C.u.uDm, 1 - ST.hull / 100); gl.uniform2f(C.u.uAt, Math.asin(Math.max(-1, Math.min(1, sFy))), Math.atan2(sRy, sUy));
      if (C.u.uHt) gl.uniform1f(C.u.uHt, Math.max(0, 1 - (tm - hitPing) / .5)); if (C.u.uPh) gl.uniform4f(C.u.uPh, v126Heat, heatFlare * TUNE.heatPeak, tm, TUNE.vigStr);
      if (C.u.uHc) gl.uniform3f(C.u.uHc, PIP.col[0], PIP.col[1], PIP.col[2]);
      if (C.u.uHk) { if (ckHkH !== CFG.hud) { ckHkH = CFG.hud; const h = HCOL[CFG.hud][1][0], v = [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)), m = Math.max(...v, 1e-3); ckHk = v.map((q) => q / m); } gl.uniform4f(C.u.uHk, ckHk[0], ckHk[1], ckHk[2], CKX ? 1 : 0); }
      gl.drawElements(gl.TRIANGLES, b - a, gl.UNSIGNED_SHORT, a * 2);
    }
    gl.depthRange(0, 1);
  }
  dgStage('solids');
  const R = P_ROCK, ru = R.u, vd = Math.min(1, veil || 0);
  gl.useProgram(R.p); if (ru.uVd) gl.uniform1f(ru.uVd, vd); gl.uniform1i(ru.uKind, 0); gl.uniform1f(ru.uFlat, 0);
  gl.uniform1f(ru.uSpin, .002); fam3(R, TV, mHi);
  gl.uniform1f(ru.uSpin, .012); fam3(R, HV, mHi);
  gl.uniform1f(ru.uSpin, .05); fam3(R, BF, mFar); fam3(R, BN, mMid);
  gl.uniform1f(ru.uSpin, .6); fam3(R, SV, mLo);
  gl.uniform1f(ru.uFlat, 1);
  gl.uniform1f(ru.uSpin, .8); draw(R, LG, mShard[0]);
  gl.uniform1f(ru.uSpin, 1.6); draw(R, DC[0], mShard[0]); draw(R, DC[1], mShard[1]);
  gl.uniform1i(ru.uKind, 3); gl.uniform1f(ru.uSpin, 4); draw(R, DGm, mDart);
  gl.uniform1f(ru.uFlat, 0);
  gl.uniform1i(ru.uKind, 2); gl.uniform1f(ru.uSpin, 1.1); draw(R, LD, mBox);
  gl.uniform1i(ru.uKind, 1); gl.uniform1f(ru.uSpin, .02);
  gl.uniform1f(ru.uSpin, 0); draw(R, DGt, mGate);
  gl.useProgram(P_CRY.p); if (P_CRY.u.uVd) gl.uniform1f(P_CRY.u.uVd, vd); gl.uniform1f(P_CRY.u.uSpin, .05); draw(P_CRY, LC, mCry);
  gl.disable(gl.CULL_FACE); gl.useProgram(P_SHIP.p); if (P_SHIP.u.uVd) gl.uniform1f(P_SHIP.u.uVd, vd);
  gl.uniform1i(P_SHIP.u.uShip, 4); for (let i = 0; i < 3; i++) draw(P_SHIP, DAgs[i], mShips[i]); draw(P_SHIP, DAf, mFrig[0]);   // traffic, steered ship by ship
  gl.uniform1i(P_SHIP.u.uShip, 2); draw(P_SHIP, LDr, mDrone); draw(P_SHIP, LDs, mSiphon); draw(P_SHIP, LDe, mSpark);
  gl.uniform1i(P_SHIP.u.uShip, 3); draw(P_SHIP, DTr, mFrig[1]);
  gl.uniform1i(P_SHIP.u.uShip, 1); draw(P_SHIP, LFr, mFrig[1]); if (FV[1]) draw(P_SHIP, FV[1], mFrig[0]);
  gl.uniform1i(P_SHIP.u.uShip, 6); draw(P_SHIP, RV[0], mRing); draw(P_SHIP, RV[1], mSpire); draw(P_SHIP, RV[2], mHubS); draw(P_SHIP, RV[3], mDockS); draw(P_SHIP, MV[0], mRing); draw(P_SHIP, MV[1], mSpire);
  dgStage('ground');
  if (typeof v122Draw === 'function') v122Draw(vd, 0);
  dgStage('sky');
  // the sky fills whatever is left
  gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
  if (NO.includes('k')) skyw.fill(0);
  // v1.81: never build the planet sky on the spot (that blocks the whole browser on Windows): until it is ready the space sky stands in
  if (SYS.atm && !P_SKYA) skyaQ(1);
  SKP = SYS.atm && P_SKYA ? P_SKYA : P_SKY;   // v1.44: the planet-side sky is its own program, built in the background after load
  gl.useProgram(SKP.p); bigStarsSet(); gl.uniform4fv(SKP.u.uSky, skyw); gl.uniform4fv(SKP.u['uPl[0]'], SYS.pl); { const dk = PLI.map((k) => { const w = SYS.pl[k * 4 + 3]; return w > 0 ? PR[k] / w : 1e18; }); PLO.forEach((_, j) => { PLO[j] = j; }); PLO.sort((a, b) => dk[b] - dk[a]); if (SKP.u['uPoA[0]']) gl.uniform1fv(SKP.u['uPoA[0]'], PLO); for (let k = 0; k < NPL; k++) PLK[k] = (SYS.pk || [])[k] == null ? 5 : SYS.pk[k]; if (SKP.u['uPkd[0]']) gl.uniform1fv(SKP.u['uPkd[0]'], PLK); } if (SKP.u.uLoop) gl.uniform3i(SKP.u.uLoop, 8, NPL, 0); if (SKP.u.uSkT) gl.uniform4f(SKP.u.uSkT, TUNE.skyPale, TUNE.skyBright, TUNE.skyTwi, TUNE.skyHaze);
  // v1.41: loop counts come in as uniforms, so the shader compiler can't copy the loop bodies out (compile time on Windows)
  // v1.52: the line below sat inside that comment from v1.41 to v1.51, so planets in space got no surface colour at all
  gl.uniform4fv(SKP.u['uPa[0]'], SYS.pa); if (SKP.u['uGx[0]']) { if (!SYS.gxA) SYS.gxA = new Float32Array(PLI.flatMap((k) => Array.from(gxOf(k)))); gl.uniform4fv(SKP.u['uGx[0]'], SYS.gxA); } gl.uniform3fv(SKP.u['uPb[0]'], SYS.pb); gl.uniform3f(SKP.u.uSd, SYS.seed[0], SYS.seed[1], SYS.seed[2]); gl.uniform4f(SKP.u.uPh, SYS.atm ? 0 : SYS.ph, SYS.phs, SYS.atm ? v126bf : 0, v126ceil); if (SKP.u.uAir) gl.uniform3f(SKP.u.uAir, ...v126Air); gl.uniform3f(SKP.u.uPq, SYS.pq[0], SYS.pq[1], SYS.pq[2]);
  { const pk = SYS.pk || [0, 3, 5, 0]; if (SKP.u.uPk) gl.uniform4f(SKP.u.uPk, pk[0], pk[1], pk[2], SYS.atm ? SYS.atm - 1 : -1); if (SKP.u['uPLd[0]']) gl.uniform3fv(SKP.u['uPLd[0]'], v126PL); if (SKP.u.uPG) { gl.uniform4f(SKP.u.uPG, v126PG[0], v126PG[1], v126PG[2], v126PG[3]); gl.uniformMatrix3fv(SKP.u.uPM, false, v126PM); gl.uniform3f(SKP.u.uPD, v126PD[0], v126PD[1], v126PD[2]); }
    const k = SYS.atm ? SYS.atm - 1 : 0, skin = SYS.atm && SYS.locs[SYS.loc] ? SYS.locs[SYS.loc].skin : 0;
    const look = !SYS.atm ? 0 : skin === 0 || skin === 4 ? 1 : skin === 5 || skin === 7 ? 3 : 2;
    gl.uniform4f(SKP.u.uOrb, look, (isCont() ? Math.max(20, v126Hh) : Math.max(700, Math.min(30000, 2600 + py * .5))), px, pz); gl.uniform3f(SKP.u.uOa, SYS.pa[k * 4], SYS.pa[k * 4 + 1], SYS.pa[k * 4 + 2]); gl.uniform3f(SKP.u.uOb, SYS.pb[k * 3], SYS.pb[k * 3 + 1], SYS.pb[k * 3 + 2]); } gl.bindVertexArray(VA0); gl.drawArrays(gl.TRIANGLES, 0, 3); cldDraw();
  // glowing things, added on top (alpha is left alone: it marks open sky for the star shafts)
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.disable(gl.CULL_FACE);
  dgStage('life');
  if (!dgOff('life')) {
  const Lf = P_LIFE, lu = Lf.u;
  gl.useProgram(Lf.p); if (lu.uVd) gl.uniform1f(lu.uVd, vd);
  if (NO.includes('l') || SYS.atm) LQ.n = LJ.n = LWh.n = 0;   // v1.26: space life stays in space
  if (SYS.atm) { LY.n = LM.n = LSp.n = LTd.n = LTb.n = 0; LDk.n = 0; if (v126bf > .3) LW.n = 0; }
  if (SYS.atm && isCont()) for (const L of [LDr, LDs, LDe, LJ, LWh, LQ, LF, LFr, LTi, LH, LB, LS, LG, LD, LR, LMg, LP]) { L.n = 0; if (L.slaves) for (const q of L.slaves) q.n = 0; }   // v1.33: a planet's sky holds the planet: no swarms, space life, fleets or rock fields   // no dust lanes in a planet's air; below the deck the sky's own stars do the night
  gl.uniform1i(lu.uKind, 0); draw(Lf, LJ, mJelly); draw(Lf, LQ, mJelly);
  gl.uniform1i(lu.uKind, 1); draw(Lf, LY, mRay);
  gl.uniform1i(lu.uKind, 2); draw(Lf, LM, mDart);
  gl.uniform1i(lu.uKind, 3); draw(Lf, LWh, mWhale);
  gl.uniform1i(lu.uKind, 4); draw(Lf, LSp, mSerp);
  gl.uniform1i(lu.uKind, 5); gl.uniform1f(lu.uSpin, .012); draw(Lf, LTd, mTen); gl.uniform1f(lu.uSpin, .05); draw(Lf, LTb, mTen);
  }
  dgStage('weather');
  if (typeof v122Draw === 'function') v122Draw(vd, 1);
  dgStage('sprites');
  if (!dgOff('sprites')) {
  const Sp = P_SPR;
  gl.useProgram(Sp.p); if (Sp.u['uPlS[0]']) gl.uniform4fv(Sp.u['uPlS[0]'], SYS.atm ? Z12 : SYS.pl);
  gl.uniform1i(Sp.u.uMode, 2); gl.uniform1f(Sp.u.uDark, 1); gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE); draw(Sp, LDk, mQuad);
  gl.uniform1f(Sp.u.uDark, 0); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (!NO.includes('w')) draw(Sp, LW, mQuad);
  if (!NO.includes('d') && !SYS.atm) { gl.uniform1i(Sp.u.uMode, 0); draw(Sp, LU, mQuad); }   // space dust stays in space; a planet's sky has weather instead
  if (!NO.includes('p')) { gl.uniform1i(Sp.u.uMode, 1); draw(Sp, LP, mQuad); }
  if (!NO.includes('t')) { gl.uniform1i(Sp.u.uMode, 3); draw(Sp, DT, mQuad); if (DRT.n) draw(Sp, DRT, mQuad); }
  if (!NO.includes('a')) { gl.uniform1i(Sp.u.uMode, 4); draw(Sp, DPa, mQuad); }
  }
  dgStage('plasma');
  if (P_PLS && !dgOff('plasma') && flying() && (v126Heat > .003 || heatFlare > .003 || exV > .003 || exF > .003)) {   // v1.46: the bow shock, behind the cockpit's depth
    const cf = gl.isEnabled(gl.CULL_FACE); gl.useProgram(P_PLS.p); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const exM = exV + exF > v126Heat + heatFlare;   // v1.56: leaving: the cloud-break (white, the air's colour, then the system's own haze); arriving: re-entry plasma
    if (exM) { const a = v126Air, k = exS ? Math.min(1, (tm - exT) / .9) : 0, pl = SYS.pal, nb = [pl[0] * .85 + .25, pl[1] * .85 + .25, pl[2] * .85 + .25], nb2 = [pl[3] * .9 + .2, pl[4] * .9 + .2, pl[5] * .9 + .2], mx = (u, w, t) => [u[0] + (w[0] - u[0]) * t, u[1] + (w[1] - u[1]) * t, u[2] + (w[2] - u[2]) * t];
      const c0 = mx([1.25, 1.3, 1.35], nb2, k * .7), c1 = mx([.75 + a[0] * .45, .78 + a[1] * .45, .82 + a[2] * .45], nb, k), c2 = mx([a[0] * .7, a[1] * .7, a[2] * .8], nb2, k);
      gl.uniform4f(P_PLS.u.uPs, Math.pow(exV, 1.2), exF, tm, tw / th); gl.uniform4f(P_PLS.u.uPq, TUNE.vigStr, 0, 0, 0); gl.uniform3f(P_PLS.u.uPc0, ...c0); gl.uniform3f(P_PLS.u.uPc1, ...c1); gl.uniform3f(P_PLS.u.uPc2, ...c2); }
    else { gl.uniform4f(P_PLS.u.uPs, Math.pow(v126Heat, 1.4), heatFlare * TUNE.heatPeak, plsT, tw / th); gl.uniform4f(P_PLS.u.uPq, TUNE.vigStr, 1, 0, 0); gl.uniform3f(P_PLS.u.uPc0, 2.6, 2.47, 2.03); gl.uniform3f(P_PLS.u.uPc1, 1.5, .63, .105); gl.uniform3f(P_PLS.u.uPc2, .55, .154, .858); } gl.bindVertexArray(VA0); gl.drawArrays(gl.TRIANGLES, 0, 3); if (cf) gl.enable(gl.CULL_FACE); }
  dgStage('glass');
  if (cockpit && flying() && !rearV) {                       // the glass, over everything outside
    gl.depthRange(0, .01); gl.useProgram(P_COCK.p); gl.bindVertexArray(VAC); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);   // glass adds its reflections and takes a little light away
    gl.drawElements(gl.TRIANGLES, mCock.ng, gl.UNSIGNED_SHORT, (mCock.n - mCock.ng) * 2); gl.depthRange(0, 1);
  }
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(VA0);
  if (T.ms) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.hdr.f);
    gl.blitFramebuffer(0, 0, tw, th, 0, 0, tw, th, gl.COLOR_BUFFER_BIT | (LBP[3] && T.dep ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
  }
  if (LBP[3] && LBP[0] > 0 && T.dep) {                         // v2.13 lab: ambient occlusion at half resolution
    dgStage('ssao'); labAo(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ao.f); gl.viewport(0, 0, T.ao.w, T.ao.h); gl.useProgram(P_AO.p);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, T.dep); gl.uniform4f(P_AO.u.uA, LBP[11], LBP[6], 1 / (tT - tB), (tT - tB) / (tR - tL)); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  // v2.13: what the glow adds this frame; when it is nothing, the bloom chain and the shafts are skipped instead of drawn and multiplied by zero
  const glowK = (labPlain.on ? 0 : CFG.fxBloom) || (labAct('bloom') ? 1 : 0), glowOn = glowK * (1 + (GR.bl - 1) * GR.ak) > 0 || LBU[17] > 0 || LBU[18] > 0;
  // bloom: blur down a chain of half-size targets, then add them back up
  dgStage('bloom');
  const bl = T.bl;
  if (!glowOn) {} else if (dgOff('bloom')) { gl.clearColor(0, 0, 0, 0); for (const b of bl) { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); gl.clear(gl.COLOR_BUFFER_BIT); } } else {
  for (let i = 0; i < bl.length; i++) { const s = i ? bl[i - 1] : T.hdr; pass(P_BLUR, bl[i], s); gl.uniform2f(P_BLUR.u.uPx, 1 / s.w, 1 / s.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = bl.length - 2; i >= 0; i--) { const s = bl[i + 1]; pass(P_BLUR, bl[i], s); gl.uniform2f(P_BLUR.u.uPx, .5 / s.w, .5 / s.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  gl.disable(gl.BLEND);
  }
  // star shafts
  dgStage('rays');
  const sw = G[3] * SUN[0] + G[7] * SUN[1] + G[11] * SUN[2], sx = G[0] * SUN[0] + G[4] * SUN[1] + G[8] * SUN[2], sy = G[1] * SUN[0] + G[5] * SUN[1] + G[9] * SUN[2];
  const sux = sw > .01 ? sx / sw * .5 + .5 : .5, suy = sw > .01 ? sy / sw * .5 + .5 : .5, sus = sm(.05, .5, sw);
  const rayS = NO.includes('r') || dgOff('bloom') ? 0 : sus * Math.min(.9, .2 + fogD * 600) * (csU[0] ? .15 : 1) * (labAct('rays') ? LAB.r.rays.str : 1);
  if (!glowOn) {} else if (rayS <= 0 && labAct('rays')) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.ray.f); gl.viewport(0, 0, T.ray.w, T.ray.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } else {
  pass(P_RAY, T.ray, T.hdr);
  gl.uniform3f(P_RAY.u.uSunS, sux, suy, rayS);   // a close star is a surface to look at, not a searchlight   // dustier space, stronger shafts
  gl.drawArrays(gl.TRIANGLES, 0, 3); }
  dgStage('composite');
  // tone-map into the destination
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(x, y, w, h);
  gl.useProgram(P_COMP.p); gl.uniform2f(P_COMP.u.uPx, 1 / tw, 1 / th); { const v = (k) => xr || labPlain.on ? 0 : CFG[k], aiK = (x) => 1 + (x - 1) * GR.ak, fb = (labAct('mb') ? (v('fxBlur') || .5) * LAB.r.mb.amt : v('fxBlur')) * 1.1, fc = labAct('eca') ? v('fxCA') || 1 : v('fxCA'), vig = xr ? (CFG.vrVig || 0) * (.4 + .6 * Math.min(1, bst)) : v('fxVig') * aiK(GR.vg); gl.uniform4f(P_COMP.u.uFx, fc ? fc * 1.9 * aiK(GR.ca) : 0, v('fxGrain') * .09, mbx * fb, mby * fb); gl.uniform1f(P_COMP.u.uFs, fb * mbs); gl.uniform4f(P_COMP.u.uFy, v('fxScan'), glowK * aiK(GR.bl), vig, o2Hyp); gl.uniform4f(P_COMP.u.uFz, v('fxGlass'), 0, 0, 0);
    gl.uniform4fv(P_COMP.u['uQ[0]'], LBU); gl.uniform4fv(P_COMP.u['uPk[0]'], LBP); gl.uniform4f(P_COMP.u.uSt, labSt, 0, 0, 0); gl.uniform4f(P_COMP.u.uGp, labAct('grade') && GR.tex ? GR.str * GR.k : 0, 0, 0, 0); if (labAct('ai')) gl.uniform3f(P_COMP.u.uGh, GR.hx[0], GR.hx[1], GR.hx[2]); else gl.uniform3f(P_COMP.u.uGh, 1, 1, 1); } gl.uniform3f(P_COMP.u.uJ, Math.max(jk, dbgJ, scE * .22, hlFx * .6) * .9, Math.max(tun, dbgT, hlFx * .26), jumpT + tm + hlT * 2.5); { const fx = sFx * eRx + sFy * eRy + sFz * eRz, fy = sFx * eUx + sFy * eUy + sFz * eUz, fz = Math.max(.15, sFx * eFx + sFy * eFy + sFz * eFz), cl = (v) => Math.max(-.5, Math.min(1.5, v));   // where the ship's nose falls in this eye's picture
    gl.uniform2f(P_COMP.u.uJc, cl((fx / fz - tL) / (tR - tL)), cl((fy / fz - tB) / (tT - tB))); } if (P_COMP.u.uFc) gl.uniform3f(P_COMP.u.uFc, v126Fc[0], v126Fc[1], v126Fc[2]); if (P_COMP.u.uHt) gl.uniform4f(P_COMP.u.uHt, v126Heat * v126Heat, heatFlare * TUNE.heatPeak, P_PLS ? -TUNE.vigStr : TUNE.vigStr, tm); gl.uniform3f(P_COMP.u.uFl, sux, suy, sux > -.2 && sux < 1.2 && suy > -.2 && suy < 1.2 ? sus * ((labPlain.on ? 0 : CFG.fxFlare) || (labAct('glare') ? 1 : 0)) * (csU[0] ? .2 : 1) : 0);
  const labTx = LBP[3] && T.dep, labG = labAct('grade') && GR.tex;
  if (labTx) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, T.dep); if (T.ao) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, T.ao.t); } }
  if (labG) { gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, GR.tex); }
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.hdr.t); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, bl[0].t); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.ray.t);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (labTx) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE2); }
  dgStage('hud');
  hudDraw(xr ? 1 / 6 : stereo ? .25 : 1);                     // the display goes on last, over the finished picture, so blur, grain and fringing never touch its text
}

// ---- VR: a headset through WebXR where there is one, otherwise a side-by-side stereo view ----
let xr = null, xrRef = null, xrFloor = 0, xrCal = null, xrNeedCal = 1, xrBlur = 0;
function xrRecenter() { xrNeedCal = 1; xrCal = null; }
function foveationLevel() { const v = CFG.vrFov || 0; return v >= .9 ? 1 : v >= .4 ? .66 : 0; }
function applyFoveation() { if (xrLayer && 'fixedFoveation' in xrLayer) { try { xrLayer.fixedFoveation = foveationLevel(); } catch (e) {} } }
function applyVrRate() {
  if (!xr || !xr.updateTargetFrameRate || !xr.supportedFrameRates) return;
  const rates = Array.from(xr.supportedFrameRates), want = CFG.vrHz || 72;
  if (!rates.length) return;
  let best = rates[0];
  for (const r of rates) if (Math.abs(r - want) < Math.abs(best - want)) best = r;
  xr.updateTargetFrameRate(best).catch(() => {});
}
function xrBuzz(strength, ms) {
  if (!xr || !CFG.vrHap) return;
  const s = Math.min(1, strength * (CFG.vrHap > 1 ? 1 : .45));
  for (const src of xr.inputSources) { try { const ha = src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]; if (ha && ha.pulse) ha.pulse(s, ms); } catch (e) {} }
}
let xrLayer = null;
async function vr(auto) {
  if (xr) { xr.end(); return; }
  let ok = 0;
  try { ok = navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch {}
  if (ok) {
    try {
      await gl.makeXRCompatible();
      const feats = ['local-floor', 'hand-tracking'];
      const fv = foveationLevel();
      if (fv >= .9) feats.push('high-fixed-foveation-level'); else if (fv >= .4) feats.push('medium-fixed-foveation-level');
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: feats });
      const rs = CFG.vrRs == null ? 1 : CFG.vrRs, layer = new XRWebGLLayer(s, gl, { antialias: false, depth: false, stencil: false, framebufferScaleFactor: rs });
      xrLayer = layer; applyFoveation();
      s.updateRenderState({ baseLayer: layer });
      xrFloor = 0; xrNeedCal = 1; xrCal = null;
      try { xrRef = await s.requestReferenceSpace('local-floor'); xrFloor = 1; }
      catch (e) { xrRef = await s.requestReferenceSpace('local'); xrFloor = 0; }
      xrRef.addEventListener('reset', () => { xrNeedCal = 1; });
      s.addEventListener('visibilitychange', () => {
        const st = s.visibilityState;
        if (st === 'hidden' || st === 'visible-blurred') xrBlur = 1;
        else if (xrBlur) { xrBlur = 0; if (flying() && !jpOpen) pausePanel(); }
      });
      s.addEventListener('end', () => { xr = null; xrLayer = null; xFire = 0; requestAnimationFrame(frame); });
      xr = s; applyVrRate(); if (document.pointerLockElement) document.exitPointerLock();
      go(); s.requestAnimationFrame(frame);
      return;
    } catch (e) { console.warn(e); if (auto) return; tip('The headset did not start: ' + e.message); }
  }
  if (auto) return;   // the store app never falls back to side-by-side 3D: it stays on the menu
  stereo = !stereo; resize(); go();
  if (stereo) { tip(ok ? 'Side-by-side 3D' : 'No VR headset found: showing side-by-side 3D. Press V to leave.'); try { const r = document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(() => {}); } catch {} }
}
$('vr').onclick = () => vr();

const SYL = ['ka', 'zu', 'ren', 'vo', 'ix', 'tal', 'mer', 'yth', 'ano', 'bel', 'qua', 'dri', 'sol', 'ven', 'ur', 'eth'];
const NO = QS.get('no') || '';
let slow = 1, tun = 0, dbgJ = 0, dbgT = 0, hlY = 0, hlP = 0, hlF = null;
let slowTip = 0, last = 0, acc = 0, nf = 0, fps = 0, hold = 0, cool = 4000, hudN = 0;
const YS = () => Math.cos(pitch) < 0 ? -1 : 1;                // past vertical the ship is on its back, so left and right swap: this keeps the stick's sense
const curve = (v) => { const a = Math.min(1, Math.abs(v)) - .08; return a > 0 ? Math.sign(v) * a * Math.sqrt(a) : 0; };

let padHl = false, padOff = 0, gpFire = 0, gpBoost = 0, thrustT = 0, snapL = 0, snapR = 0;
// ---- v1.53: controllers. Every action has a default button on a gamepad (standard mapping: a DualSense or Xbox pad) and in a headset,
// and each can be remapped in Settings. Pads rumble; headsets buzz.
const PADN = ['✕ / A', '○ / B', '□ / X', '△ / Y', 'L1 / LB', 'R1 / RB', 'L2 / LT', 'R2 / RT', 'Create / View', 'Options / Menu', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS / Home', 'Touchpad'];
const PAD_ACTS = [['fire', 'Fire', 7], ['boost', 'Boost', 6], ['hyper', 'Hyperlight', 3], ['interact', 'Interact / dock', 0], ['jump', 'Warp gate', 1], ['journal', 'Journal', 2], ['target', 'Next target', 5], ['weapon', 'Next weapon', 4],
  ['map', 'Star map', 12], ['hold', 'Hold', 13], ['log', 'Log', 14], ['radio', 'Radio: next song', 15], ['aux', 'Aux display', 17], ['menu', 'Pause menu', 9], ['thrZero', 'Throttle to zero', 10], ['cockpit', 'Cockpit view', 11]];
const VRN = { r4: 'A (right)', r5: 'B (right)', l4: 'X (left)', l5: 'Y (left)', l3: 'left stick click', r3: 'right stick click', '': 'none' };
const VR_ACTS = [['hyper', 'Hyperlight', 'r5'], ['interact', 'Interact / dock', 'r4'], ['target', 'Next target', 'l4'], ['weapon', 'Next weapon', 'l5'], ['journal', 'Journal', ''], ['thrZero', 'Throttle to zero', 'r3']];
const pb = (a) => { const v = CFG.pb && CFG.pb[a]; if (v != null) return v; const d = PAD_ACTS.find((x) => x[0] === a); return d ? d[2] : -1; };
const vb = (a) => { const v = CFG.vb && CFG.vb[a]; if (v != null) return v; const d = VR_ACTS.find((x) => x[0] === a); return d ? d[2] : ''; };
function padAct(a) {
  if (a === 'menu') { jpOpen ? closePanel() : menu(); return; }
  if (!flying()) return;
  if (a === 'hyper') hlKey(); else if (a === 'interact') interact(); else if (a === 'jump') jpOpen ? closePanel() : gatePanel();
  else if (a === 'journal') jpOpen ? closePanel() : journalPanel(); else if (a === 'target') navCycle(1); else if (a === 'weapon') wpnCycle();
  else if (a === 'map') starMap(); else if (a === 'hold') { if (!jpOpen) invShow('hold'); } else if (a === 'log') jpOpen ? closePanel() : logPanel();
  else if (a === 'radio') { if (CFG.radio) radioJump(); } else if (a === 'aux') { if (!jpOpen && !invOpen) pipOpen(); }
  else if (a === 'thrZero') thr = 0; else if (a === 'cockpit') setCock(!cockpit);
}
let padLast = null, padPrev = [], padLatch = 0, padNav = 0;
// rumble: strong (low motor) and weak (high motor), scaled by the setting. Chrome and Edge drive a DualSense or Xbox pad this way.
function padBuzz(st, wk, ms) {
  const k = [0, .45, 1][CFG.padRum == null ? 2 : CFG.padRum]; if (!k || !padLast) return; const va = padLast.vibrationActuator; if (!va || !va.playEffect) return;
  try { const r = va.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, st * k), weakMagnitude: Math.min(1, wk * k) }); if (r && r.catch) r.catch(() => {}); } catch (e) {}
}
function buzz(s, ms) { if (xr) xrBuzz(s, ms); else padBuzz(s, Math.min(1, s * .8 + .1), ms); }
const ctlF = () => CFG.ctl || (padLatch && CFG.padRoll !== 0 && !xr);   // a pad's right stick rolls: the ship turns freely about its own axes
function readPad(dt) {
  gpFire = 0; gpBoost = 0;
  if (!navigator.getGamepads || padOff) return;
  const dead = (v) => Math.abs(v || 0) < .16 ? 0 : v;
  let pads; try { pads = navigator.getGamepads(); } catch (e) { padOff = 1; console.warn('gamepads blocked here; keyboard and mouse only'); return; }   // inside a frame that forbids gamepads the call throws every time: stop asking
  for (const gp of pads) {
    if (!gp || !gp.connected) continue; padLast = gp;
    const B = (i) => { const b = gp.buttons[i]; return !!(b && (b.pressed || b.value > .45)); }, E = (i) => i >= 0 && B(i) && !padPrev[i];
    const done = () => { padPrev = gp.buttons.map((b, i) => B(i)); };
    if (rebind && rebind.startsWith('pad:')) { for (let i = 0; i < gp.buttons.length; i++) if (E(i)) { CFG.pb = CFG.pb || {}; CFG.pb[rebind.slice(4)] = i; rebind = null; setUi(); break; } done(); return; }
    const ax = dead(gp.axes[0]), ay = dead(gp.axes[1]), rx = dead(gp.axes[2]), ry = dead(gp.axes[3]);
    if (jpOpen) {   // panels: D-pad or either stick to move, ✕ to pick, ○ to close
      const v = (B(13) ? 1 : 0) - (B(12) ? 1 : 0) || (Math.abs(ay) > .6 ? Math.sign(ay) : 0) || (Math.abs(ry) > .6 ? Math.sign(ry) : 0), now = performance.now();
      if (v && items.length && (padNav === 0 || now >= padNav)) { const first = padNav === 0; psel = (psel + v + items.length) % items.length; padNav = now + (first ? 420 : 200); if (typeof setUiPanel === 'function') setUiPanel(); } else if (!v) padNav = 0;
      if (E(0)) pick(psel); else if (E(1) || E(pb('menu'))) closePanel();
      done(); continue;
    }
    if (ax || ay || rx || ry) padLatch = 1;
    const K = TUNE.turnK;
    yaw += YS() * ax * dt * 1.45 * K; pitch -= IYS() * ay * dt * 1.2 * K; dyaw += ax * dt * 1.45 * K;
    if (CFG.padRoll !== 0) rollIn += rx * dt * 1.7 * K; else { yaw += YS() * rx * dt * .8 * K; dyaw += rx * dt * .8 * K; }
    thrMove(-ry * dt * .85);
    if (B(pb('fire'))) gpFire = 1;
    if (B(pb('boost'))) gpBoost = 1;
    for (const [a] of PAD_ACTS) if (a !== 'fire' && a !== 'boost' && E(pb(a))) padAct(a);
    done();
  }
}

// v1.53: motion control. Hold the grip on the stick hand and the controller is the dashboard joystick: tilt forward and back to pitch,
// tilt sideways or twist to turn (or roll, with the space-sim stick model). Hold the other grip and push or pull to move the throttle lever.
const moGrab = { left: null, right: null };
function xrMotion(src, grip, onSteer, xf, dt) {
  const h = src.handedness; if (!grip || !xf || !src.gripSpace) { if (moGrab[h]) { moGrab[h] = null; xrBuzz(.25, 25); } return false; }
  let pose = null; try { pose = xf.getPose(src.gripSpace, xrRef); } catch (e) {} if (!pose) return false;
  const o = pose.transform.orientation, p = pose.transform.position, q = [o.x, o.y, o.z, o.w];
  let G = moGrab[h]; if (!G) { G = moGrab[h] = { q, z: p.z, thr0: thr }; xrBuzz(.5, 35); }
  if (onSteer) {
    let r = qmul(qcj(G.q), q); if (r[3] < 0) r = r.map((v) => -v);
    const sk = CFG.vrMoK || 1, dz = (v) => { const a = Math.abs(v) - .06; return a > 0 ? Math.sign(v) * Math.min(1, a / (.42 / sk)) : 0; };
    const pI = dz(2 * r[0]) * (CFG.vrMoInv ? -1 : 1), tI = dz(-2 * r[2]), wI = dz(-2 * r[1]), K = TUNE.turnK;
    pitch += pI * dt * 1.25 * K;
    if (ctlF()) { rollIn += tI * dt * 1.7 * K; yaw += YS() * wI * dt * 1.2 * K; dyaw += wI * dt * 1.2 * K; }
    else { const t = Math.max(-1, Math.min(1, tI + wI)); yaw += YS() * t * dt * 1.4 * K; dyaw += t * dt * 1.4 * K; }
    if (Math.abs(pI) + Math.abs(tI) + Math.abs(wI) > .97 && tm > (G.bz || 0)) { G.bz = tm + .25; xrBuzz(.15, 20); }   // a tick at full deflection
  } else {
    const want = Math.max(-.4, Math.min(1, G.thr0 + (G.z - p.z) / .22));   // ~22 cm of travel from stop to full
    thrMove(want - thr);
  }
  return true;
}
let frEma = 0, boostWas = 0, rumHt = 0, boostLk = 0; const Z12 = new Float32Array(NPL * 4), PLI = Array.from({ length: NPL }, (_, k) => k), PLO = new Float32Array(NPL), PLK = new Float32Array(NPL);
function frame(now, xf) {
  if (!xf !== !xr) return;                                   // a callback left over from the other display loop
  (xr || window).requestAnimationFrame(frame);
  dgFrameStart(now);
  frameDraws = draws; frameVerts = verts; draws = 0; verts = 0;
  const raw = (now - last) / 1000; last = now; frEma = frEma ? frEma * .95 + Math.min(raw, 1) * .05 : raw; if (raw > .35 && raw > frEma * 3 && bootOK && raw < 60) evLog(`Hitch · a frame took ${Math.round(raw * 1000)} ms` + (SYS.atm ? ' (in a sky)' : ''));
  const rdt = Math.min(.05, Math.max(.001, raw)); btT = Math.max(0, btT - rdt);
  btMan = SPX && flying() && !jpOpen && !PIP.big && (CFG.ctl === 2 ? K.KeyG : K.KeyY) && (ST.spice || 0) > 0 ? 1 : 0; if (btMan) ST.spice = Math.max(0, ST.spice - rdt * 10);
  slow += (((jpOpen || invOpen || PIP.big) && flying() ? .12 : btMan ? .3 : btT > 0 ? .14 + .86 * Math.pow(1 - btT / btMax, 2.4) : 1) - slow) * Math.min(1, rdt * (btT > 0 || btMan ? 14 : 4));
  const dt = rdt * slow; tm += dt;                             // with a panel open the world all but stops, and eases back when it closes
  acc += raw; nf++;
  if (nf >= 40) {                                            // hold the frame rate by trading resolution
    const a = acc / nf * 1000; fps = 1000 / a; acc = 0; nf = 0;
    if (!TEST && !document.hidden && !xr) {
      if (a > 21 && S > .45) { S = Math.max(.45, S * .86); hold = now + (cool = Math.min(cool * 2, 120000)); resize(); }
      else if (LV < 2 && !started && tm > 4 && (a > 45 || a > 30 && S <= .45)) { keep('esLevel', LV + 1); location.reload(); }   // far too slow: step the detail down while the menu is still up
      else if (LV < 2 && a > 34 && S <= .45 && !slowTip) { slowTip = 1; tip('Running slow: try a lower detail level in the menu', 8000); }
      else if (a < 17.6 && S < 1 && now > hold) { S = Math.min(1, S * 1.1); hold = now + 3000; resize(); }
    }
  }
  const fly = flying(); hudTick(now);

  // steer and throttle
  const eff = (.48 + .52 * Math.min(1, ST.hull / 78)) * (ST.hull < 32 ? .74 : 1);          // a damaged hull gives less thrust, and a failing one slurs the controls
  let ms = 0, mu = 0, boost = 0, fwd = 9;
  if (fly) {
    const fw = K.KeyW || K.ArrowUp ? 1 : 0, bk = K.KeyS || K.ArrowDown ? 1 : 0, rt = K.KeyD || K.ArrowRight ? 1 : 0, lf = K.KeyA || K.ArrowLeft ? 1 : 0;
    if (gvOn) mu = 0;                                               // v1.88: driving: the ground vehicle reads the keys itself
    else if (CFG.ctl === 2) {                                        // v1.82 pilot: mouse steers, A D roll, W S throttle, Shift full, Ctrl zero (hold: reverse), Z X sink and rise
      const ctl = K.ControlLeft || K.ControlRight;
      if (ctl && performance.now() - ctlT > 350) thr = Math.max(-.25, Math.min(0, thr) - dt * .6);
      else if (!ctl && thr < 0 && ctlT) { thr = 0; ctlT = 0; }
      if (!ctl && !gvOn) thrMove((fw - bk) * dt * .75);
      if (!gvOn) rollIn += (rt - lf) * dt * 1.9; mu = (K.KeyX ? 1 : 0) - (K.KeyZ ? 1 : 0);
    } else if (CFG.ctl) {                                            // space sim: W S pitch, A D roll, Q E throttle, Z X altitude
      thrMove(((K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0)) * dt * .75);
      pitch -= IY() * (fw - bk) * dt * 1.2; rollIn += (rt - lf) * dt * 1.9; mu = (K.KeyX ? 1 : 0) - (K.KeyZ ? 1 : 0);
    } else {                                                         // standard: W S throttle, A D slide, Q E down and up
      thrMove((fw - bk) * dt * .75);
      ms = rt - lf; mu = (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0);
    }
    boost = K.ShiftLeft || K.ShiftRight || (CFG.ctl === 2 && mBoost) ? 1 : 0;
    if (tn) { thr = 1; boost = tn > 1 ? 1 : 0; yaw += YS() * tdx * dt * 2.4; pitch -= IY() * tdy * dt * 2.4; dyaw += tdx * dt * 2.4; }
    if (steer && !locked) { const sx = curve(mxn) * dt * 1.9; yaw += YS() * sx; pitch -= IY() * curve(myn) * dt * 1.6; dyaw += sx; }
    gpFire = 0; gpBoost = 0; if (!xr) readPad(dt);
    if (xr) { xFire = 0; for (const src of xr.inputSources) {             // Touch Plus. Sticks are axes 2 and 3. Triggers fire, grips boost. The steer hand never gives up the nose.
      const gp = src.gamepad; if (!gp || (src.handedness !== 'left' && src.handedness !== 'right')) continue;
      const consumed = xrPad(src, gp);
      const ax = Math.abs(gp.axes[2] || 0) < .12 ? 0 : gp.axes[2], ay = Math.abs(gp.axes[3] || 0) < .12 ? 0 : gp.axes[3];
      const trig = gp.buttons[0] && (gp.buttons[0].pressed || gp.buttons[0].value > .65);
      const grip = gp.buttons[1] && (gp.buttons[1].pressed || gp.buttons[1].value > .4);
      const moOn = CFG.vrMo !== 0;   // v1.53: right trigger fires, left trigger boosts; the grips take hold of the dashboard stick and throttle
      if (trig && !jpOpen) { if (!moOn || src.handedness === 'right') xFire = 1; else boost = 1; }
      if (grip && !jpOpen && !moOn) boost = 1;
      if (consumed) continue;
      const onSteer = src.handedness === (CFG.vrHand ? 'right' : 'left');
      if (moOn && !jpOpen && xrMotion(src, grip, onSteer, xf, dt)) continue;
      if (onSteer) {
        if ((CFG.vrTurn || 0) > 0) {
          const step = CFG.vrTurn === 2 ? .78 : .52, held = src.handedness === 'left' ? snapL : snapR;
          if (ax > .65 && !held) { yaw += YS() * step; if (src.handedness === 'left') snapL = 1; else snapR = 1; xrBuzz(.4, 28); }
          else if (ax < -.65 && !held) { yaw -= YS() * step; if (src.handedness === 'left') snapL = 1; else snapR = 1; xrBuzz(.4, 28); }
          else if (Math.abs(ax) < .3) { if (src.handedness === 'left') snapL = 0; else snapR = 0; }
          pitch -= IYS() * ay * dt * 1.05;
        } else { yaw += YS() * ax * dt * 1.35; pitch -= IYS() * ay * dt * 1.15; dyaw += ax * dt * 1.35; }
      } else { thrMove(-ay * dt * .85); ms += ax; }
    } if (typeof xrPauseWatch === 'function') xrPauseWatch(dt); }
    if (gpBoost) boost = 1;
    if (entLock || exCommit) boost = boostLk; else boostLk = boost;   // v1.59: boost holds as it was through a planet transition
    if (boost && !boostWas) buzz(.35, 170); boostWas = boost;   // v1.53: rumble as boost bites
    if (v126Heat > .04 && tm > rumHt) { rumHt = tm + .13; if (xr) xrBuzz(Math.min(1, v126Heat * .45 + heatFlare * .5), 120); else padBuzz(v126Heat * .5 + heatFlare * .5, v126Heat * .8, 150); }   // re-entry shakes the stick
    fwd = thr * TUNE.thrSpd * eff * (1 + .12 * upLv('eng'));
    airK = SYS.atm && isCont() ? 1 + (TUNE.airMax - 1) * tss(10800, 22000, v126Hh) : 1; fwd *= airK;
    if (SYS.atm && isCont() && thr >= 0 && thr < .12 && !boost) { const cur = vx * sFx + vy * sFy + vz * sFz, g = Math.max(TUNE.glideMin * airK, cur - (cur * TUNE.glideDrag + TUNE.glideGrav * sFy) * dt); fwd = Math.max(fwd, Math.min(g, 900 * airK)); }   // v1.38: throttle off in the air, the ship glides: nose down it gathers speed, nose up it bleeds it   // v1.36: the higher and thinner the air, the faster you go: the top of the sky is crossed in seconds, up or down
  } else { yaw += dt * .018; gpFire = 0; if (rebind && rebind.startsWith('pad:') && !xr) readPad(0); }   // v1.53: Settings is open from the pause menu: still listen for the button being bound
  if (ST.hull < 25 || ST.fuel <= 0) boost = 0;
  if (fly && ST.fuel <= 0) fwd *= .18;                              // dry tanks: emergency thrusters only
  bst += (boost - bst) * (1 - Math.exp(-dt * (boost > bst ? TUNE.boostBite : 2.5)));   // v1.36: boost bites at once, eases off on release
  bHold = boost && fly ? bHold + dt : 0; bRamp = Math.min(1, Math.max(0, (bHold - 1) / 5));   // keep holding boost and it keeps building, to the top of the range
  bOd = SYS.atm ? 0 : Math.min(1, Math.max(0, (bHold - 7) / 18)); if (bOd > 0 && !odOn && !drift) { odOn = 1; pop('OVERDRIVE · ASSIST OFF', '#ffb347'); } if (!boost) odOn = 0;   // hold on past full boost: faster and faster, and the rocks are yours to dodge
  // the ship's attitude is a free rotation: every input turns it about its own axes, so it can roll, loop and fly inverted; code that points the ship sets yaw and pitch and raises snap
  roll += ((ctlF() ? 0 : -dyaw / dt * .1 - ms * .14) - roll) * (1 - Math.exp(-dt * 4)); roll = Math.max(-.5, Math.min(.5, roll));   // standard flight banks into turns
  dyaw = 0; trauma = Math.max(0, trauma - dt * 1.6);
  if (!QA || snap || !ctlF()) { QA = qmul(QF, qYP(yaw, pitch)); if (!QAs || snap) QAs = QA.slice(); rollIn = 0; yawL = yaw; pitchL = pitch; }
  else { const dY = yaw - yawL, dP = pitch - pitchL; if (dY || dP || rollIn) QA = qn(qmul(qmul(qmul(QA, qax(0, 1, 0, -dY)), qax(1, 0, 0, dP)), qax(0, 0, 1, -rollIn))); }
  if (ctlF()) { rollIn = 0; const F = qv(qcj(QF), ...qv(QA, 0, 0, -1)); pitch = Math.asin(Math.max(-1, Math.min(1, F[1]))); yaw = Math.atan2(F[0], -F[2]); yawL = yaw; pitchL = pitch; }
  // Below the clouds the wings ease level, shortest way, without pitching the long way round or reversing mid-turn.
  // On entry this takes several seconds, like a plane settling. In a headset it keeps a gentle hand on the roll.
  if (fly && SYS.atm && QA) {
    if (!atmWas && rightT <= 0 && (!isCont() || xr)) { rightT = 9; rollBias = 0; }   // v1.38: on a continuous planet you keep the attitude you came in with (VR still levels: no roll there)
    if (rightT > 0 || xr) {
      const F = qv(QA, 0, 0, -1), y = Math.atan2(F[0], -F[2]);
      let p = Math.asin(Math.max(-1, Math.min(1, F[1])));
      const pCap = rightT > 0 ? .95 : 1.15;
      const pWant = rightT > 0 ? p + (levelAim - p) * .18 : p;
      const pT = Math.max(-pCap, Math.min(pCap, pWant));
      let target = qYP(y, pT);
      let dot = QA[0] * target[0] + QA[1] * target[1] + QA[2] * target[2] + QA[3] * target[3];
      if (dot < 0) { target = [-target[0], -target[1], -target[2], -target[3]]; dot = -dot; }
      if (dot < .08) { if (!rollBias) rollBias = 1; target = qn(qmul(target, qax(0, 0, 1, rollBias * .2))); }
      const rate = rightT > 0 ? .42 + .25 * (1 - rightT / 9) : .38;   // starts very gently, firms up as you settle
      QA = qslerp(QA, target, 1 - Math.exp(-dt * rate));
      const F2 = qv(QA, 0, 0, -1);
      pitch = Math.asin(Math.max(-1, Math.min(1, F2[1]))); yaw = Math.atan2(F2[0], -F2[2]); yawL = yaw; pitchL = pitch; rollIn = 0;
    }
  }
  rightT = Math.max(0, rightT - dt); atmWas = fly && SYS.atm ? 1 : 0;
  { const tk = 1 - Math.exp(-dt * (rightT > 0 ? 2.6 : 6.5)); QAs = qslerp(QAs, QA, tk); }                              // the ship turns with a little lag: it has mass (more gently while righting)
  vRoll *= Math.exp(-dt * .3); if (Math.abs(vRoll) < .002) vRoll = 0;
  const sh = trauma * trauma * .02 + (xr ? 0 : bst * bst * .0035), rr = roll + vRoll, Qb = rr ? qmul(QAs, qax(0, 0, 1, rr)) : QAs, Qv = sh > 0 ? qmul(Qb, qmul(qax(0, 1, 0, Math.sin(tm * 71) * sh), qax(1, 0, 0, Math.sin(tm * 93 + 1) * sh))) : Qb;
  { const R = qv(Qv, 1, 0, 0), U = qv(Qv, 0, 1, 0), F = qv(Qv, 0, 0, -1); sRx = R[0]; sRy = R[1]; sRz = R[2]; sUx = U[0]; sUy = U[1]; sUz = U[2]; sFx = F[0]; sFy = F[1]; sFz = F[2];
    spit = Math.asin(Math.max(-1, Math.min(1, F[1]))); syaw = Math.atan2(F[0], -F[2]); }
  fwd = fwd * (1 - bst) + bst * TUNE.boostTop * eff * (1 + .2 * bRamp + .25 * bOd * (2 - bOd) * (drift ? 0 : 1)) * (SYS.atm && isCont() ? airK : 1);   // v1.36: boost is its own tier: straight to top speed, whatever the throttle says (and the throttle stays where you left it)                                            // local rush tops out near 620; overdrive (held 7 s+) climbs toward ~960 over the next 18 s; the long-range drive carries you across the system                                          // Shift is thrust on its own: no need to hold forward
  if (!SYS.atm && !jumpTo && fly) { const gd2 = Math.hypot(px, py, pz) || 1, toward = -(sFx * px + sFy * py + sFz * pz) / gd2;   // v1.36: the gate brakes you in: you come to rest in front of the ring instead of shooting past
    if (TUNE.gateBrake > 0 && gd2 < 3200 && toward > .55 && (navId === 'gate' || gd2 < 1500)) { const cap = Math.max(20, (gd2 - 110) * (.9 - 1.2 * TUNE.gateBrake)); if (fwd > cap) { fwd = cap; if (tm > gateBrT) { gateBrT = tm + 25; tip('Gate approach · braking', 2200); } } } }
  const k = 1 - Math.exp(-dt * (bst > .3 ? 1.6 : 1.05));   // v1.73: boost builds rather than slams
  vx += (sFx * fwd + (sRx * ms + sUx * mu) * 45 - vx) * k; vy += (sFy * fwd + (sRy * ms + sUy * mu) * 45 - vy) * k; vz += (sFz * fwd + (sRz * ms + sUz * mu) * 45 - vz) * k;
  if (fly) rockAssist(dt);
  trkTick(dt, fly);
  px += vx * dt; py += vy * dt; pz += vz * dt;
  // v1.76: gravity in a planet's sky. Below the break-free angle the world pulls you down (0.9 g by default); speed gives lift,
  // so you settle into a glide, and a cushion near the ground lets you skim the surface instead of hitting it.
  // Pitch up past the break-free angle and the pull lets go, so you can climb out. (Not during the committed entry or exit.)
  if (fly && SYS.atm && isCont() && TUNE.grav > 0 && !entLock && !exCommit && !gvOn) {
    const sp = Math.hypot(vx, vy, vz), esc = spit > TUNE.gravEsc * Math.PI / 180;
    if (esc) gSink *= Math.exp(-dt * 1.6);
    else { gSink += 9.81 * TUNE.grav * dt; gSink /= 1 + dt * (.15 + TUNE.gravLift * sp * sp * 4e-5); }
    const alt = hasTerr() ? py - tGround(px, pz) : v126Hh;
    if (TUNE.gravCush > 0 && alt < TUNE.gravCush) gSink *= Math.exp(-dt * 4 * (1 - Math.max(0, alt) / TUNE.gravCush));
    py -= gSink * dt;
  } else gSink *= Math.exp(-dt * 3);
  // v1.88: the ground vehicle. Touch down slowly on a world with ground and the ship drives: it hovers at a fixed clearance on a
  // spring and damper, under strong gravity (74 m/s²) so a hop means something. W accelerates, S brakes then reverses, A D steer,
  // Shift boosts, Space hops. Q launches back into flight. Flight is untouched while not landed.
  if (GVX && fly && SYS.atm && hasTerr() && !entLock && !exCommit) {
    const g = tGround(px, pz);
    if (!gvOn && py - g < 30 && Math.hypot(vx, vy, vz) < 260 && tm > gvNo) { gvOn = 1; const hl0 = Math.hypot(sFx, sFz) || 1; gvSpd = Math.max(0, (vx * sFx + vz * sFz) / hl0); gvVy = Math.min(0, vy); tip(`Landed · ${KN('KeyW')} ${KN('KeyS')} drive · ${KN('KeyA')} ${KN('KeyD')} steer · Shift boost · Space hop · ${KY('hyper')} launch`, 6000); }
    if (gvOn) {
      px -= vx * dt; py -= vy * dt; pz -= vz * dt;
      const W = K.KeyW || K.ArrowUp, S = K.KeyS || K.ArrowDown, Lt = K.KeyA || K.ArrowLeft ? 1 : 0, Rt = K.KeyD || K.ArrowRight ? 1 : 0, B = K.ShiftLeft || K.ShiftRight || mBoost, top = B ? 275 : 189;
      if (W && gvSpd < top) gvSpd = Math.min(top, gvSpd + (gvSpd < 0 ? 160 : B ? 95 : 70) * dt); else if (S) gvSpd -= (gvSpd > 0 ? 150 : 45) * dt; else gvSpd -= gvSpd * .4 * dt;
      gvSpd = gvSpd > top ? Math.max(top, gvSpd - 80 * dt) : Math.max(-84, gvSpd);
      yaw += (Rt - Lt) * dt * (gvSpd < 0 ? -1 : 1) * (.5 + .9 * Math.min(1, Math.abs(gvSpd) / 70)); pitch = Math.max(-.6, Math.min(.45, pitch)); snap = 1;
      const disp = py - (g + 4), grounded = disp < 2;
      if (K.Space && grounded && tm > gvHopT) { gvVy = 86; gvHopT = tm + .5; buzz(.5, 160); }
      gvVy += (-74 + (disp < 6 && gvVy < 20 ? -120 * disp - 22 * gvVy : 0)) * dt;   // the suspension only works on the way down, so a hop flies free
      const hl = Math.hypot(sFx, sFz) || 1; vx = sFx / hl * gvSpd; vz = sFz / hl * gvSpd; vy = gvVy;
      px += vx * dt; pz += vz * dt; py += gvVy * dt;
      const g2 = tGround(px, pz); if (py < g2 + 1) { py = g2 + 1; if (gvVy < 0) gvVy = 0; }
    }
  } else if (gvOn) gvOn = 0;
  cHit = 0; collide(LTi, titanAt); collide(LH, hugeAt); collide(LB, bigAt); if (RAMX && fly && !SYS.atm) ramGeode();
  if (cHit) {                                                // a real knock: the ship rebounds, shakes, and above a gentle touch the hull pays for it
    const vn = vx * cNx + vy * cNy + vz * cNz;
    if (vn < 0) {
      vx -= cNx * vn * 1.45; vy -= cNy * vn * 1.45; vz -= cNz * vn * 1.45; vx *= .82; vy *= .82; vz *= .82; trauma = Math.min(1, trauma - vn / 90);
      if (vn < -16) { hurtSrc = 'rock'; hurtSrcT = tm; hitFromX = px - cNx * 30; hitFromY = py - cNy * 30; hitFromZ = pz - cNz * 30; hurt(Math.min(35, (-vn - 16) * .12)); thud(-vn); for (let i = 0; i < 12; i++) { rdir(); spark(px - cNx * 3, py - cNy * 3, pz - cNz * 3, vx + rd[0] * 30, vy + rd[1] * 30, vz + rd[2] * 30, .3 + Math.random() * .5, .1 + .15 * Math.random(), 0, 3.5, 1.8, .5, 0); } }
    }
  }
  if (ST.hull < 50) ST.hull = Math.min(50, ST.hull + dt * .045); // a quiet ship creeps back toward half; real plate comes from ferrite or a yard
  const speed = Math.hypot(vx, vy, vz);

  simulate(dt, fly);
  try { labTick(dt); } catch (e) { console.warn(e); }

  // the jump: the drive winds up, space stretches, and the new system is there when the flash clears
  if (jumpTo) {
    // wind-up (the view stretches and the stars smear), the tunnel (the new place is loaded behind it), and the drop out
    jumpT += rdt; jk = sm(0, 2.8, jumpT) * (1 - sm(5.8, 7.2, jumpT)); tun = sm(2.4, 3.4, jumpT) * (1 - sm(5.4, 6.5, jumpT));   // v1.36: a longer, heavier jump: wind-up, a full tunnel, then out
    trauma = Math.min(1, trauma + rdt * (.9 * jk + 1.6 * tun)); thr = Math.max(thr, .5 * jk); if (tun > .5) flash = Math.max(flash, .06 * tun * (.5 + .5 * Math.sin(jumpT * 31)));
    if (jumpT > 2.6 && jumpT - rdt <= 2.6) buzz(.8, 900);
    if (jumpT > 4.4 && !jumped) { buzz(1, 500); jumped = 1; QF = [0, 0, 0, 1]; arrive(jumpTo.sec, jumpTo.loc); flash = TEST ? 0 : .3; trauma = 1; if (AC && AC.state === 'running') { note(32, AC.currentTime, .18, 'sine', 2.5, 0); burst(AC.currentTime, 1.4, .2, 700, 50, 'lowpass'); } }
    if (jumpT > 7.2) { jumpTo = null; jk = 0; tun = 0; }
  }
  // the cockpit rides on the ship: it lags behind hard acceleration, leans into turns, and the stick follows your hand
  const il = 1 / dt, axl = ((vx - ovx) * sRx + (vy - ovy) * sRy + (vz - ovz) * sRz) * il, ayl = ((vx - ovx) * sUx + (vy - ovy) * sUy + (vz - ovz) * sUz) * il, azl = ((vx - ovx) * sFx + (vy - ovy) * sFy + (vz - ovz) * sFz) * il;
  const yr = Math.max(-3, Math.min(3, (syaw - oyaw) * il)), pr = Math.max(-3, Math.min(3, (spit - opit) * il)), ck = Math.min(1, dt * 5), cl = (v, a) => Math.max(-a, Math.min(a, v));
  ovx = vx; ovy = vy; ovz = vz; oyaw = syaw; opit = spit;
  ckx += (cl(-axl * .0015, .12) - yr * .05 - ckx) * ck; cky += (cl(-ayl * .0015, .1) + pr * .04 - cky) * ck; ckz += (cl(-azl * .0009, .22) - jk * .25 - ckz) * ck;
  ckr += (cl(-yr * .035, .09) - ckr) * ck; stx += (cl(-yr * .35, .45) - stx) * Math.min(1, dt * 9); sty += (cl(-pr * .35, .4) - sty) * Math.min(1, dt * 9);
  palEase = Math.max(0, palEase - rdt * .25); const pk = snap && !palEase ? 1 : Math.min(1, dt * (palEase ? .55 : 2));   // after a climb-out the colours drift over a few seconds instead of cutting
  REG = SYS.t;
  for (let i = 0; i < 12; i++) pal[i] += (SYS.pal[i] - pal[i]) * pk;
  for (let i = 0; i < 4; i++) skyw[i] += (SYS.sky[i] - skyw[i]) * pk;
  fogD += ((.00024 + .0012 * sm(.42, .75, fG(px, py, pz))) * SYS.a.fog + fogX - fogD) * pk; snap = 0;
  flash *= Math.exp(-dt * 2.2);
  energy += (Math.min(1, speed / 420) * .8 + combat * .3 - energy) * Math.min(1, dt * 2);

  for (let i = 0; i < LAYERS.length; i++) upd(LAYERS[i]);

  // views
  const fov = Math.tan((64 + 6 * Math.abs(thr) * (1 - bst) + 30 * bst * bst + 22 * hlFx + 6 * bRamp + 34 * jk) * Math.PI / 360);
  if (xr) {
    const pose = xf.getViewerPose(xrRef), bl = xr.renderState.baseLayer;
    if (pose) for (const v of pose.views) {
      const vp = bl.getViewport(v), m = v.transform.matrix, p = v.projectionMatrix, hp = pose.transform.position, ep = v.transform.position;
      // the headset's orientation rides on the ship's: its axes are expressed in the ship's right / up / back
      eRx = sRx * m[0] + sUx * m[1] - sFx * m[2]; eRy = sRy * m[0] + sUy * m[1] - sFy * m[2]; eRz = sRz * m[0] + sUz * m[1] - sFz * m[2];
      eUx = sRx * m[4] + sUx * m[5] - sFx * m[6]; eUy = sRy * m[4] + sUy * m[5] - sFy * m[6]; eUz = sRz * m[4] + sUz * m[5] - sFz * m[6];
      eFx = -(sRx * m[8] + sUx * m[9] - sFx * m[10]); eFy = -(sRy * m[8] + sUy * m[9] - sFy * m[10]); eFz = -(sRz * m[8] + sUz * m[9] - sFz * m[10]);
      tL = (p[8] - 1) / p[0]; tR = (p[8] + 1) / p[0]; tB = (p[9] - 1) / p[5]; tT = (p[9] + 1) / p[5];
      const ipd = CFG.vrIpd == null ? 1 : CFG.vrIpd, ox = (ep.x - hp.x) * 6 * ipd, oy = (ep.y - hp.y) * 6 * ipd, oz = (ep.z - hp.z) * 6 * ipd;   // eyes set wide apart, so the asteroids nearby have depth. View scale stays near 1 so it never fights the headset's IPD.
      eox = sRx * ox + sUx * oy - sFx * oz; eoy = sRy * ox + sUy * oy - sFy * oz; eoz = sRz * ox + sUz * oy - sFz * oz;
      { if (xrNeedCal || !xrCal) { xrCal = { x: hp.x, y: hp.y, z: hp.z }; xrNeedCal = 0; }
        const lift = (CFG.vrH || 0) * CKM;
        const dx = (ep.x - xrCal.x) * CKM, dy = (ep.y - xrCal.y) * CKM, dz = (ep.z - xrCal.z) * CKM;
        const cx = Math.max(-2.6, Math.min(2.6, dx)), cz = Math.max(-1.4, Math.min(3.4, .12 + dz));
        const cy = Math.max(-.72, Math.min(1.28, .22 + dy + lift));
        cex = sRx * cx + sUx * cy - sFx * cz; cey = sRy * cx + sUy * cy - sFy * cz; cez = sRz * cx + sUz * cy - sFz * cz; }
      eye(bl.framebuffer, vp.x, vp.y, vp.width, vp.height, Math.round(vp.width * .8), Math.round(vp.height * .8));
    }
  } else {
    eRx = sRx; eRy = sRy; eRz = sRz; eUx = sUx; eUy = sUy; eUz = sUz; eFx = sFx; eFy = sFy; eFz = sFz;
    if (rearV) { hlY = Math.PI; hlP = 0; } else if (rearP) { hlY = 0; hlP = 0; } rearP = rearV;
    { const ty = hlF != null ? hlF[0] : rearV ? Math.PI : K.Slash ? 3.1 : ((K.Period ? 1 : 0) - (K.Comma ? 1 : 0)) * 1.75, tp = hlF != null ? hlF[1] : 0, k = Math.min(1, rdt * 6); hlY += (ty - hlY) * k; hlP += (tp - hlP) * k;   // glance round the cabin
      if (Math.abs(hlY) + Math.abs(hlP) > .002) { const cy2 = Math.cos(hlY), sy2 = Math.sin(hlY), cp2 = Math.cos(hlP), sp2 = Math.sin(hlP);
        eFx = sFx * cy2 * cp2 + sRx * sy2 * cp2 + sUx * sp2; eFy = sFy * cy2 * cp2 + sRy * sy2 * cp2 + sUy * sp2; eFz = sFz * cy2 * cp2 + sRz * sy2 * cp2 + sUz * sp2;
        eRx = sRx * cy2 - sFx * sy2; eRy = sRy * cy2 - sFy * sy2; eRz = sRz * cy2 - sFz * sy2;
        eUx = eRy * eFz - eRz * eFy; eUy = eRz * eFx - eRx * eFz; eUz = eRx * eFy - eRy * eFx; } }
    if (stereo) {
      const hw = W >> 1, a = hw / H, t = Math.tan(45 * Math.PI / 180); tT = t; tB = -t; tR = t * a; tL = -t * a;
      for (let e = 0; e < 2; e++) { const o = (e ? .25 : -.25); eox = sRx * o; eoy = sRy * o; eoz = sRz * o; eye(null, e * hw, 0, hw, H, Math.round(hw * S), Math.round(H * S)); }
    } else { tT = fov; tB = -fov; tR = fov * W / H; tL = -tR; eox = eoy = eoz = 0; eye(null, 0, 0, W, H, W, H); }
  }
  dgFrameEnd();

  // moments for the recorded score: a long quiet drift, and a long fast run (which ends when you slow down)
  if (fly && speed < 30 && combat < .1) { if ((calmT += dt) > 45) { calmT = 0; cue('calm'); } } else calmT = 0;
  if (speed > 380) { if ((fastT += dt) > 9) { fastT = 0; cue('surge'); } } else { fastT = 0; if (cueName === 'surge') { cueStop(); cueName = ''; } }
  {                                                          // a small marker shows where the gate is, and how far
    const e = $('gm'), X = -px, Y = -py, Z = -pz, d = Math.hypot(X, Y, Z);
    if (!fly || xr || stereo || jpOpen || SYS.atm || veil > .4 || d < GATE * 1.6) e.style.opacity = 0;
    else {
      let w = G[3] * X + G[7] * Y + G[11] * Z, x = G[0] * X + G[4] * Y + G[8] * Z, y = G[1] * X + G[5] * Y + G[9] * Z;
      if (w > 0) { x /= w; y /= w; }
      if (w <= 0 || Math.abs(x) > .92 || Math.abs(y) > .86) { const k = 1 / Math.max(Math.abs(x) / .92, Math.abs(y) / .86, 1e-6) * (w <= 0 ? 1 : 1); x *= k; y *= k; if (w <= 0) { const l = Math.max(Math.abs(x) / .92, Math.abs(y) / .86) || 1; x /= l; y /= l; } }
      e.style.opacity = .85; e.style.left = (x * 50 + 50) + '%'; e.style.top = (50 - y * 50) + '%'; e.textContent = d > 1000 ? 'GATE ' + (d / 1000).toFixed(1) + ' km' : 'GATE ' + Math.round(d) + ' m';
    }
  }
  if (windG) {
    const t = AC.currentTime;
    const at = fly ? Math.abs(thr) : 0;                      // thrust is a low rumble that swells with throttle and boost; no whine
    windG.gain.setTargetAtTime(Math.min(.9, .1 * at + .75 * bst) * CFG.vEng, t, .25); windF.frequency.setTargetAtTime(70 + 50 * at + 170 * bst, t, .3);
    if (boostG) { boostG.gain.setTargetAtTime(Math.min(.2, bst * bst * .26) * CFG.vEng, t, .16); boostF.frequency.setTargetAtTime(260 + bst * 980, t, .2); }
    subG.gain.setTargetAtTime((.035 * at + .22 * bst) * CFG.vEng, t, .3); subO.frequency.setTargetAtTime(34 + 18 * bst, t, .4);
    padF.frequency.setTargetAtTime(240 + energy * 1100, t, .5);
  }
  if (++hudN >= 12) {
    hudN = 0;
    $('sec').innerHTML = `<span>${SYS.name} · ${SYS.star}</span><b>${SYS.locs[SYS.loc].name}</b>${Math.round(speed)} u/s${ST.hull < 99.5 ? ' · hull ' + (ST.hull | 0) + '%' : ''}`;
    $('tf').style.transform = `scaleY(${Math.abs(thr)})`; $('tf').className = thr < 0 ? 'rev' : bst > .3 ? 'bst' : '';
    if (stats) $('i').textContent = `${fps.toFixed(0)} fps  ${frameDraws} draws  ${(frameVerts / 1000).toFixed(0)}k verts  ${T.w}×${T.h}  scale ${S.toFixed(2)}  detail ${['High', 'Medium', 'Low'][LV]}\nasteroids ${TV[0].n + TV[1].n + TV[2].n} titans + ${HV[0].n + HV[1].n + HV[2].n} + ${BF[0].n + BF[1].n + BF[2].n + BN[0].n + BN[1].n + BN[2].n} + ${SV[0].n + SV[1].n + SV[2].n}  crystals ${LC.n}  tendrils ${LTd.n + LTb.n}  geodes ${LG.n}\njellyfish ${LJ.n + LQ.n}  rays ${LY.n}  minnows ${LM.n}  leviathans ${LWh.n}  serpents ${LSp.n}\nstations ${RV[0].n + RV[1].n} + ${MV[0].n + MV[1].n} mega  rubble ${DC[0].n + DC[1].n}  broken ${broken}\nposition ${px.toFixed(0)} ${py.toFixed(0)} ${pz.toFixed(0)}`;
  }
}

arrive(ST.sec, ST.loc, 1); if (SYS.atm) arrive(ST.sec, 0, 1);   // v1.42: a session always starts in space (a save made in a planet's sky resumes at the system's gate)
resize();
window.ES = { warpLook: (a, b) => { dbgJ = a; dbgT = b; }, zero: (i) => { const L = LAYERS[i]; L.n = 0; for (const s of L.slaves) s.n = 0; return LAYERS.length; }, dbg: (z) => { if (z) for (let i = 0; i < NPL; i++) SYS.pl[i * 4 + 3] = 0; return Array.from(SYS.pl).map((v) => +v.toFixed(2)).concat(Array.from(SYS.pa).map((v) => +v.toFixed(2))); },
  build: () => BUILD, perf: () => ({ fps: +fps.toFixed(1), draws: frameDraws, verts: frameVerts, w: W, h: H, scale: +S.toFixed(2), lv: LV }), gen: () => ({ name: SYS.name, star: SYS.star, temp: SYS.temp | 0, fac: SYS.fac, danger: SYS.danger, belt: SYS.belt, dead: !!SYS.dead, planets: (SYS.planets || []).filter((p) => p.type !== 'none').map((p) => ({ name: p.name, type: p.type, rare: p.rare, au: p.orbit, moons: p.moons, anomaly: p.anomaly || '' })) }), cabin: () => ({ nv: mCock.nv, cb: mCock.cb, qt: mCock.qt, n: mCock.n, ng: mCock.ng }), newGame: newUniverse, goto: (sec, loc) => arrive(sec, loc || 0, 1), market: marketPanel, ph: (t) => { SYS.ph = t; SYS.pq = [sFx, sFy, sFz]; }, bh: () => { SYS.sky[0] = 1; pitch = Math.asin(-.22); yaw = Math.atan2(.58, -.78); snap = 1; }, seeNpc: (i) => { const a = NPCS.filter((q) => !q.big && q.var === i)[0]; if (!a) return -1; px = a.x + 22; py = a.y + 7; pz = a.z + 22; const dx = a.x - px, dy = a.y - py, dz = a.z - pz, l = Math.hypot(dx, dy, dz); pitch = Math.asin(dy / l); yaw = Math.atan2(dx, -dz); snap = 1; vx = vy = vz = 0; thr = 0; return a.var; }, linger: () => { for (let i = 0; i < 90; i++) lingerTick(.05); return [lingT, lingId, jpOpen]; }, tp: (x, y, z) => { px = x; py = y; pz = z; vx = vy = vz = 0; thr = 0; }, navCur, interact, map: starMap, drift: driftToggle, near: (k, f) => { const P = sysP[k]; sysS = [P[0] * f, P[1] * f, P[2] * f]; }, dsys: () => [sysS.map((v) => v | 0), driftV | 0, +SYS.pl[3].toFixed(3), SYS.atm, +veil.toFixed(2)], aim: (k, s) => { const d = SYS.pl, q = s || 1; pitch = Math.asin(q * d[k * 4 + 1]); yaw = Math.atan2(q * d[k * 4], -q * d[k * 4 + 2]); snap = 1; }, good: goodPanel, sc: (k, t) => { scP = k; scT = t; }, scOut: (t) => { scOut = t; vy = 120; thr = 1; }, host: (v) => { hostLv = v; npcSpawn(); }, rp: () => ST.rp, head: (y, p) => { hlF = y == null ? null : [y, p || 0]; }, nav: () => NAV.map((n) => n.id), npcs: () => NPCS.length, journal: journalPanel, board: boardPanel, hail: () => hailPanel(NPCS[0]), cycle: navCycle, atm: () => arrive(SYS.sec, SYS.locs.findIndex((l) => l.atm), 1), vrPanel: (v) => { hudForce = v; }, jt: () => [jumpT, !!jumpTo, SYS.loc, SYS.name, slow], system: describe, on: (f) => hooks.push(f), kind: (t) => { for (let x = 1; x < 400; x++) if ((sysIdAt(x, 0, 0) & 7) === t) return arrive([x, 0, 0], 0, 1); }, place: (t) => { const l = SYS.locs.find((q) => q.t === t); if (l) arrive(SYS.sec, l.i, 1); return !!l; }, startJump, gatePanel, logPanel, tradePanel, closePanel, hull: () => ST.hull, beacon: () => { px = bcn[0] + 200; py = bcn[1]; pz = bcn[2]; }, trader: () => trader, go, vr, cock: setCock, thr: (v) => { thr = v; }, key: (c, v) => { K[c] = v; }, look: (y, p) => { yaw = y; pitch = p; snap = 1; }, at: (x, y, z) => { px = x; py = y; pz = z; snap = 1; }, stereo: (v) => { stereo = v; resize(); },
  jelly: (d = 60, s = 0) => seek(LJ, swarmAt, d, s), rock: (d) => seek(LH, hugeAt, d), big: (d) => seek(LB, bigAt, d), titan: (d) => seek(LTi, titanAt, d), geode: (d = 40) => seek(LG, geodeAt, d),
  fleet: (d = 60) => seek(LF, cellHas(20, SYS.a.fl * .6), d), frig: (d = 1) => seek(LFr, cellHas(21, SYS.a.fr * .7), d), siph: (d = 40) => seek(LDs, cellHas(24, SYS.a.dr * .13 + .008), d), spark: (d = 40) => seek(LDe, cellHas(25, SYS.a.dr * .13 + .008), d), inv: (m) => invShow(m), closeStar: (sc, giant, rad) => { bigStarsSet(); csU = [rad || .2, sc, 1.3, giant ? 1 : 0]; csC = giant ? [1, .34, .1] : CSC[sc]; yaw = Math.atan2(SUN[0], -SUN[2]); pitch = Math.asin(SUN[1]); snap = 1; }, bigLook: (i, ty) => { bigStarsSet(); if (ty != null) bsS[i * 4 + 3] = ty; const x = bsS[i * 4], y = bsS[i * 4 + 1], z = bsS[i * 4 + 2]; yaw = Math.atan2(x, -z); pitch = Math.asin(y); snap = 1; return [bsS[i * 4 + 3], bsC[i * 4 + 3]]; }, musMeter: () => { if (!SC.an) { SC.an = AC.createAnalyser(); SC.an.fftSize = 2048; SC.lim.connect(SC.an); } if (!SC.mi) { const b = new Float32Array(2048); SC.mm = { pk: 0, ss: 0, n: 0 }; SC.mi = setInterval(() => { SC.an.getFloatTimeDomainData(b); for (const x of b) { SC.mm.pk = Math.max(SC.mm.pk, Math.abs(x)); SC.mm.ss += x * x; SC.mm.n++; } }, 20); } const r = { pk: +SC.mm.pk.toFixed(3), rms: +Math.sqrt(SC.mm.ss / Math.max(1, SC.mm.n)).toFixed(3), sec: SC.sec }; SC.mm = { pk: 0, ss: 0, n: 0 }; return r; }, musSec: (s) => { SC.sec = s; SC.secBar = 0; SC.secLen = SECS[s].len; }, jumpTest: (l) => startJump({ sec: SYS.sec, loc: l == null ? (SYS.loc + 1) % SYS.locs.length : l }), mus: () => { if (!SC.an && SC.lim) { SC.an = AC.createAnalyser(); SC.an.fftSize = 2048; SC.lim.connect(SC.an); } const T = SC.trk, b = new Float32Array(2048); let pk = 0, rms = 0; if (SC.an) { SC.an.getFloatTimeDomainData(b); for (const x of b) { pk = Math.max(pk, Math.abs(x)); rms += x * x; } rms = Math.sqrt(rms / 2048); } return { sec: SC.sec, bar: SC.bar, secBar: SC.secBar, e: +energy.toFixed(2), bpm: T && T.bpm, mode: T && T.mode, style: T && T.style, root: T && T.root, pk: +pk.toFixed(3), rms: +rms.toFixed(3), ac: AC && AC.state }; }, vel: (s) => { vx = sFx * s; vy = sFy * s; vz = sFz * s; bst = 1; }, bloomNow: () => { bloomT = 0; }, life: (cmd) => { if (cmd === 'call') { cmT = 0; } if (cmd === 'near' && CM) { const rx = sFy * sUz - sFz * sUy, rz = sFx * sUy - sFy * sUx; CM.a.x = px + rx * 75 + sFx * 150; CM.a.y = py + 12 + sFy * 150; CM.a.z = pz + rz * 75 + sFz * 150; CM.a.fx = sFx; CM.a.fy = sFy; CM.a.fz = sFz; } if (cmd === 'talk' && CM && CM.ph !== 'offer') CM.t = 99; if (cmd === 'esc' && CM) { for (let i = 0; i < 60 && CM.off.ty !== 'escort'; i++) CM.off = mkOffer(CM.ch); } if (cmd === 'accept') cmAccept(); if (CM && /^arc:/.test(cmd)) { const [, id, st] = cmd.split(':'); CM.ch.arc = { id, step: +st }; if (id === 'rival') CM.ch.raider = 1; CM.off = mkOffer(CM.ch); } if (CM && /^ty:/.test(cmd)) { const w = cmd.slice(3); for (let i = 0; i < 200 && !(CM.off.ty === w && (w !== 'job' || /scan|bounty|crate/i.test(CM.off.text))); i++) CM.off = mkOffer(CM.ch); } if (cmd === 'hurt') for (const a of NPCS) if (a.role === 5 && !a.dead) a.hp = a.hpM * .2; if (cmd === 'raid') cmAmbush(2, 'player'); if (cmd === 'amb' && ESC) { ESC.amb = 0; } return JSON.stringify({ cm: CM && { ph: CM.ph, ty: CM.off.ty, who: CM.ch.n, ship: CM.ch.sh, d: Math.round(Math.hypot(CM.a.x - px, CM.a.y - py, CM.a.z - pz)) }, esc: ESC && { n: ESC.ships.filter((s) => !s.dead).length, wave: ESC.wave, raiders: ESC.raiders.filter((r) => !r.dead).length, wait: ESC.wait }, off: CM && CM.off.text, npc: NPCS.filter((a) => a.role === 5 && !a.dead).map((a) => a.name + (a.fled ? '(fled)' : '') + (a.rival ? '(rival)' : '')).join(','), ally: NPCS.filter((a) => a.ally).length, cast: Object.keys(ST.cast || {}).length, comm: commS }); }, o2: (h) => { if (h != null) { o2Hyp = h; o2Out = 30; ST.o2 = 0; } return [ST.o2, o2Hyp, o2Out, flying()]; }, pip: (tab) => { if (tab != null) { PIP.tab = tab; if (!PIP.big) pipOpen(); } return [flying(), jpOpen, invOpen, PIP.big]; }, bh: (h) => { bHold = h; return [bRamp, bOd]; }, sys: () => ({ bl: BLOOMS.length, grv: grooveAt(bar), arp: ARPS.indexOf(arpAt(bar)), chord: chordAt(bar), ac: AC && AC.state, spd: Math.round(Math.hypot(vx, vy, vz)), thr: raThr && { t: raThr.t | 0, m: raThr.m | 0, R: raThr.R | 0 }, hull: ST.hull, fuel: ST.fuel, wen: ST.wen, spice: ST.spice, cargo: ST.cargo.slice(), warn: sysWarn, sw: swOn, slow, btT }), setSys: (o) => { if (o.cargo) { o.cargo.forEach((v, i) => cargo[i] = v); delete o.cargo; } Object.assign(ST, o); }, drone: (d = 40) => seek(LDr, cellHas(22, SYS.a.dr * .16 + .008), d),
  whale: (d = 900) => seek(LWh, cellHas(17, .55), d), serpent: (d = 250) => seek(LSp, cellHas(18, .4), d), colossus: (d = 900) => seek(LQ, cellHas(16, .4), d), ray: (d = 300) => seek(LY, cellHas(7, .65), d),
  info: () => ({ cue: cueName, up: [sUx, sUy, sUz].map((v) => +v.toFixed(2)), fw: [sFx, sFy, sFz].map((v) => +v.toFixed(2)), fps, W, H, S, pos: [px, py, pz], reg: REG, sys: SYS.name, broken, cargo, live: nLive, dyn: DC[0].n + DC[1].n + DGm.n, n: LAYERS.map((l) => l.n) }),
};
if (typeof v122Hooks === 'function') v122Hooks();
if (typeof v123Hooks === 'function') v123Hooks();
requestAnimationFrame((t) => { last = t; frame(t); });
await step(1, 'The dark is ready');
B.className = 'm';
// Installed from the Meta Horizon Store (a packaged web app): open straight into the headset. Launching the app counts as the user's
// tap, so the session is allowed without one. Ordinary website visits never auto-enter. If the headset won't start, the menu stays up.
if (PWA && !TEST) (async () => { try { if (navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')) await vr(1); } catch {} })();
if (TEST) go();

// ---- v1.45: the tuning console (F9, test builds). Sliders for the numbers in TUNE_DEF, grouped; values persist; "Copy settings" gives the
// changed values as one block to paste back, to become the defaults. The event log lists what the game just did.
const tuneFmt = (v) => Math.abs(v) >= 1000 ? Math.round(v) : +(+v).toPrecision(3);
function tuneSave() { const o = {}; for (const d of TUNE_DEF) if (TUNE[d[0]] !== d[6]) o[d[0]] = TUNE[d[0]]; try { localStorage.ieTune = JSON.stringify(o); } catch {} }
function tuneSet(k, v) { TUNE[k] = v; const r = tuneEl && tuneEl.querySelector(`input[data-k="${k}"]`); if (r) r.value = v; const o = tuneEl && tuneEl.querySelector('#tv_' + k); if (o) o.textContent = tuneFmt(v); }
function tuneCopy() {
  const o = {}; for (const d of TUNE_DEF) if (TUNE[d[0]] !== d[6]) o[d[0]] = TUNE[d[0]];
  const txt = `Infinite End tuning · ${BUILD}\n` + (Object.keys(o).length ? JSON.stringify(o, null, 1) : '(all defaults)') + (() => { const L = EVLOG.filter((e) => /^(Load|Hitch|Graphics)/.test(e[1])).slice(0, 30).map((e) => e[1]); return L.length ? '\nLoad and hitches:\n' + L.join('\n') : ''; })();
  const fall = () => { const ta = tuneEl.querySelector('#tcopy'); ta.value = txt; ta.style.display = 'block'; ta.select(); tip('Select-all is done: copy it with Ctrl+C', 3000); };
  try { navigator.clipboard.writeText(txt).then(() => tip('Tuning copied: paste it to Claude', 3000), fall); } catch { fall(); }
}
function tuneBuild() {
  const el = document.createElement('div'); el.id = 'tune'; const groups = [...new Set(TUNE_DEF.map((d) => d[1]))];
  let h = '<div class=th><b>TUNING</b><span>F9 closes · values save as you go</span></div><div class=tb><button data-a=copy>Copy settings</button><button data-a=reset>Reset all</button></div><textarea id=tcopy></textarea>';
  for (const g of groups) { h += `<details${g === 'Re-entry' || g === 'Clouds' ? ' open' : ''}><summary>${g}<button data-g="${g}">reset</button></summary>`;
    for (const d of TUNE_DEF.filter((x) => x[1] === g)) h += `<label title="${d[0]} · default ${d[6]}"><span>${d[2]}</span><input type=range min=${d[3]} max=${d[4]} step=${d[5]} value=${TUNE[d[0]]} data-k=${d[0]}><output id=tv_${d[0]}>${tuneFmt(TUNE[d[0]])}</output></label>`;
    h += '</details>'; }
  h += '<details open><summary>Event log<i>newest first</i></summary><div id=tlog></div></details>';
  el.innerHTML = h; document.body.appendChild(el);
  el.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; tuneSet(k, +e.target.value); tuneSave(); });
  el.addEventListener('click', (e) => { const g = e.target.dataset && e.target.dataset.g, a = e.target.dataset && e.target.dataset.a;
    if (g) { e.preventDefault(); for (const d of TUNE_DEF) if (d[1] === g) tuneSet(d[0], d[6]); tuneSave(); }
    if (a === 'reset') { for (const d of TUNE_DEF) tuneSet(d[0], d[6]); tuneSave(); }
    if (a === 'copy') tuneCopy(); });
  for (const t of ['keydown', 'keyup']) el.addEventListener(t, (e) => { if (e.code !== 'F9') e.stopPropagation(); });
  tuneEl = el;
}
function tuneLog() { if (!tuneOpen || !tuneEl) return; const now = performance.now(), L = tuneEl.querySelector('#tlog');
  L.innerHTML = EVLOG.slice(0, 60).map(([t, s]) => `<p><i>${Math.round((now - t) / 1000)}s</i>${s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</p>`).join('') || '<p>Nothing yet.</p>'; }
function tuneToggle() {
  if (!tuneEl) tuneBuild(); tuneOpen = !tuneOpen; tuneEl.classList.toggle('on', tuneOpen);
  if (tuneOpen) { if (document.pointerLockElement) document.exitPointerLock(); tuneLog(); }
  else if (flying() && !xr && matchMedia('(pointer:fine)').matches) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch {} }
}
setInterval(tuneLog, 1000);
