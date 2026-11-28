/* The Infinite End: offline trainer for the learned colour grade and post parameters (v2.01).
   A tiny tanh network maps the scene state (20 numbers) to 17 numbers: a colour grade (shadow lift, midtone curve, highlight gain, saturation, contrast, all per channel
   where it matters), and the post parameters (bloom, fringing and vignette scale, hyperlight tint). The game bakes the grade into a 16x16x16 lookup table when the world or
   the state drifts, and reads it back with one texture tap in the composite pass. Nothing runs per pixel except that tap.
   What the network is trained on: a procedural art-direction rule set (the "teacher" below: split-toning from the world's own palette, golden hour and night, a cooler
   deeper look in space, more colour for iridescent worlds, more glow and fringing with speed and hyperlight), sampled over thousands of generated worlds and flight states.
   It is distilled, not learned from people yet: the next step is to replace or blend the teacher with ratings from play. The weights are the only thing the game needs.
   No dependencies. Node 18 or newer.
     node train-grade.mjs                          writes grade-model.json
     node train-grade.mjs --patch index.html       also writes the weights into index.html between the GRM markers
   Options: --hidden 24 --layers 2 --epochs 120 --lr 0.004 --n 24000 --seed 7 --out grade-model.json */
import fs from 'node:fs';
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
export const NI = 20, NOUT = 17;
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let rs = (+arg('seed', 7) >>> 0) || 1; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283185 * rnd());

/* the sky colours of a generated world, drawn the way the game draws them (hue wheel, spread, gloom) */
function world() {
  const hv = (hh, sa, va) => { hh = ((hh % 1) + 1) % 1; const f = (n) => { const k = (n + hh * 6) % 6; return va - va * sa * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
  const u = rnd(), h = u < .46 ? -.04 + u / .46 * .2 : (u - .46) / .54, sp = Math.pow(rnd(), 1.6), o1r = (rnd() - .5) * (.08 + sp * .95), o1 = sp > .38 ? (o1r < 0 ? -1 : 1) * (.2 + .3 * sp) : o1r, o2 = (rnd() - .5) * (.08 + sp * .95), gl = Math.pow(rnd(), 2.6);
  const C = [hv(h, .35 + rnd() * .6, .55 + rnd() * .45), hv(h + o1, .35 + rnd() * .6, .45 + rnd() * .5), hv(h + o2, .15 + rnd() * .6, .7 + rnd() * .3)];
  const moodB = 1.45 - gl * 1 + rnd() * .15, moodS = 1.2 - gl * .6, rb = Math.max(0, Math.min(1, rnd() * 2.2 - 1.85)), ir = rnd() < .13 ? .45 + rnd() * .55 : 0;
  const sun = hv(.04 + rnd() * .14, .1 + rnd() * .5, .8 + rnd() * .5).map((v) => v * (.8 + rnd() * .5));
  const sc = (c) => c.map((v) => v * moodB * (.8 + rnd() * .3));
  return { pa: sc(C[0]), pb: sc(C[1]), ps: sun, moodB, moodS, rb, ir };
}
/* the 20 inputs, exactly as the game builds them (see GR.feat in index.html) */
function sample() {
  const w = world(), x = new Float32Array(NI), q2 = (v) => cl(v, 0, 2) / 2;
  for (let i = 0; i < 3; i++) { x[i] = q2(w.pa[i]); x[3 + i] = q2(w.pb[i]); x[6 + i] = q2(w.ps[i]); }
  x[9] = cl((w.moodB - .45) / 1.15, 0, 1); x[10] = cl((w.moodS - .6) / .6, 0, 1); x[11] = w.rb; x[12] = w.ir;
  const atm = rnd() < .42 ? 1 : 0; x[13] = atm; x[14] = atm ? Math.tanh(Math.pow(rnd(), 1.5) * 4) : 0;
  x[15] = atm ? cl((rnd() < .5 ? rnd() * 2 - 1 : (rnd() - .5) * .7), -1, 1) : 0;
  const hl = rnd() < .1 ? Math.pow(rnd(), .7) : 0; x[17] = hl; x[16] = hl ? .55 + .45 * rnd() : Math.pow(rnd(), 1.8);
  x[18] = rnd() * 2 - 1; x[19] = rnd() * 2 - 1;
  return x;
}
const lum = (c) => c[0] * .3 + c[1] * .5 + c[2] * .2;
/* the unit chroma of a colour: its deviation from grey, normalised, so a dull world and a vivid one get the same direction and the amount comes from elsewhere */
const chroma = (c) => { const m = (c[0] + c[1] + c[2]) / 3, d = [c[0] - m, c[1] - m, c[2] - m], n = Math.hypot(...d); return { d: n > 1e-4 ? d.map((v) => v / n) : [0, 0, 0], a: cl(n / Math.max(m, .05), 0, 1.5) }; };
/* the art direction. Output is in -1..1 per channel; the game scales each by its own range (see RNG in index.html). */
export function teacher(x) {
  const pa = [...x.slice(0, 3)].map((v) => v * 2), pb = [...x.slice(3, 6)].map((v) => v * 2), ps = [...x.slice(6, 9)].map((v) => v * 2);
  const bri = x[9], sat = x[10], rb = x[11], ir = x[12], atm = x[13], alt = x[14], sel = x[15], spd = x[16], hl = x[17], t1 = x[18], t2 = x[19];
  const gloom = 1 - bri, day = atm * sstep(-.05, .45, sel), night = atm * sstep(.05, -.35, sel), gold = atm * Math.sin(Math.PI * cl((sel + .08) / .5, 0, 1)) * (sel > -.08 && sel < .42 ? 1 : 0), space = 1 - atm;
  const cA = chroma(pa), cB = chroma(pb), cS = chroma(ps), o = new Float32Array(NOUT);
  /* shadows lean toward the world's second colour, highlights toward its star, midtones barely toward its sky: a different split for each world */
  for (let k = 0; k < 3; k++) {
    o[k] = cl(cB.d[k] * (.55 + .3 * cB.a) * (.7 + .5 * gloom) + (k === 2 ? .35 * night + .15 * space : 0) - .1 * day, -1, 1);
    o[3 + k] = cl(cA.d[k] * .35 * cA.a + (t1 * .12) * (k === 0 ? 1 : k === 2 ? -1 : 0), -1, 1);
    o[6 + k] = cl(cS.d[k] * (.5 + .3 * cS.a) + gold * [.55, .12, -.5][k] + (t2 * .18) * (k === 0 ? 1 : k === 2 ? -1 : 0) + night * [-.2, -.05, .25][k] + hl * (k === 2 ? .2 : 0), -1, 1);
  }
  o[9] = cl(.12 + .5 * gloom * .4 + .55 * ir + .35 * rb - .22 * day * .6 + .15 * space + .3 * hl + .15 * spd - .35 * night - (sat - .5) * .2, -1, 1);
  o[10] = cl(.1 + .35 * space + .25 * gloom + .3 * alt * atm + .35 * gold * .5 + .4 * hl + .2 * t2 - .15 * day * (1 - alt), -1, 1);
  o[11] = cl(.1 * gloom + .35 * spd + .6 * hl + .25 * ir + .15 * night - .3 * day - .2 * atm * alt * 0 + .1 * t1, -1, 1);
  o[12] = cl(-.3 + .6 * spd + .9 * hl + .15 * rb + .1 * t2, -1, 1);
  o[13] = cl(-.1 + .5 * gloom + .35 * spd + .4 * hl - .3 * day, -1, 1);
  const acc = [0, 1, 2].map((k) => ((pa[k] + pb[k]) / 2 + ps[k] * .4)), am = (acc[0] + acc[1] + acc[2]) / 3 || 1;
  for (let k = 0; k < 3; k++) o[14 + k] = cl((acc[k] / am - 1) * 1.1 + (k === 2 ? .15 * (1 - ir) : 0), -1, 1);   /* the hyperlight tunnel borrows the world's accent colour */
  return o;
}

/* a small tanh network, trained with Adam */
function net(sizes) { const w = [], b = []; for (let l = 0; l < sizes.length - 1; l++) { const ni = sizes[l], no = sizes[l + 1], s = Math.sqrt(1 / ni); w.push(Float64Array.from({ length: ni * no }, () => gauss() * s)); b.push(new Float64Array(no)); } return { sizes, w, b }; }
function fwd(m, x, acts) { let a = Float64Array.from(x); acts[0] = a; for (let l = 0; l < m.sizes.length - 1; l++) { const ni = m.sizes[l], no = m.sizes[l + 1], z = new Float64Array(no); for (let r = 0; r < no; r++) { let v = m.b[l][r]; const o = r * ni; for (let c = 0; c < ni; c++) v += m.w[l][o + c] * a[c]; z[r] = Math.tanh(v); } a = z; acts[l + 1] = a; } return a; }
function mse(m, D) { let e = 0; const acts = []; for (const [x, y] of D) { const o = fwd(m, x, acts); for (let k = 0; k < NOUT; k++) e += (o[k] - y[k]) ** 2; } return e / (D.length * NOUT || 1); }
export function train(D, opt = {}) {
  const hid = opt.hidden || 24, nl = opt.layers || 2, sizes = [NI, ...Array(nl).fill(hid), NOUT], m = net(sizes), ep = opt.epochs || 120, lr = opt.lr || .004, bs = 64, L2 = 1e-6;
  const nv = Math.max(1, Math.floor(D.length * .1)), V = D.slice(0, nv), Tr = D.slice(nv);
  const mw = m.w.map((a) => new Float64Array(a.length)), vw = m.w.map((a) => new Float64Array(a.length)), mb = m.b.map((a) => new Float64Array(a.length)), vb = m.b.map((a) => new Float64Array(a.length));
  let t = 0, best = null, bestV = 1e9; const acts = [];
  const mean = new Float64Array(NOUT); for (const [, y] of Tr) for (let k = 0; k < NOUT; k++) mean[k] += y[k] / Tr.length;
  let base = 0; for (const [, y] of V) for (let k = 0; k < NOUT; k++) base += (mean[k] - y[k]) ** 2; base /= V.length * NOUT;
  for (let e = 0; e < ep; e++) {
    for (let i = Tr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [Tr[i], Tr[j]] = [Tr[j], Tr[i]]; }
    const lre = lr * (e < ep * .7 ? 1 : .3);
    for (let s = 0; s < Tr.length; s += bs) {
      const gw = m.w.map((a) => new Float64Array(a.length)), gb = m.b.map((a) => new Float64Array(a.length)), nb = Math.min(bs, Tr.length - s);
      for (let q = 0; q < nb; q++) { const [x, y] = Tr[s + q], o = fwd(m, x, acts); let d = new Float64Array(NOUT); for (let k = 0; k < NOUT; k++) d[k] = 2 * (o[k] - y[k]) * (1 - o[k] * o[k]) / NOUT;
        for (let l = m.sizes.length - 2; l >= 0; l--) { const ni = m.sizes[l], no = m.sizes[l + 1], a = acts[l], nd = new Float64Array(ni);
          for (let r = 0; r < no; r++) { gb[l][r] += d[r]; const o2 = r * ni; for (let c = 0; c < ni; c++) { gw[l][o2 + c] += d[r] * a[c]; nd[c] += d[r] * m.w[l][o2 + c]; } }
          if (l > 0) for (let c = 0; c < ni; c++) nd[c] *= 1 - a[c] * a[c]; d = nd; } }
      t++; const b1 = .9, b2 = .999, c1 = 1 - b1 ** t, c2 = 1 - b2 ** t;
      for (let l = 0; l < m.w.length; l++) { for (let i = 0; i < m.w[l].length; i++) { const g = gw[l][i] / nb + L2 * m.w[l][i]; mw[l][i] = b1 * mw[l][i] + (1 - b1) * g; vw[l][i] = b2 * vw[l][i] + (1 - b2) * g * g; m.w[l][i] -= lre * (mw[l][i] / c1) / (Math.sqrt(vw[l][i] / c2) + 1e-8); }
        for (let i = 0; i < m.b[l].length; i++) { const g = gb[l][i] / nb; mb[l][i] = b1 * mb[l][i] + (1 - b1) * g; vb[l][i] = b2 * vb[l][i] + (1 - b2) * g * g; m.b[l][i] -= lre * (mb[l][i] / c1) / (Math.sqrt(vb[l][i] / c2) + 1e-8); } }
    }
    if (e % 4 === 3 || e === ep - 1) { const v = mse(m, V); if (v < bestV) { bestV = v; best = { w: m.w.map((a) => Array.from(a)), b: m.b.map((a) => Array.from(a)) }; } if (opt.log && (e % 20 === 19 || e === ep - 1)) console.log(`epoch ${e + 1}  train ${mse(m, Tr.slice(0, 2000)).toFixed(5)}  val ${v.toFixed(5)}  (predict-the-mean ${base.toFixed(5)})`); }
  }
  const r4 = (a) => a.map((v) => Math.round(v * 1e4) / 1e4);
  return { model: { v: 1, sizes, w: best.w.map(r4), b: best.b.map(r4) }, val: bestV, base };
}

function main() {
  const n = +arg('n', 24000), D = []; for (let i = 0; i < n; i++) { const x = sample(); D.push([x, teacher(x)]); }
  console.log(`worlds and states sampled ${n}`);
  const r = train(D, { hidden: +arg('hidden', 24), layers: +arg('layers', 2), epochs: +arg('epochs', 120), lr: +arg('lr', .004), log: true });
  const out = arg('out', 'grade-model.json'), s = JSON.stringify(r.model); fs.writeFileSync(out, s);
  const np = r.model.sizes.slice(1).reduce((a, v, i) => a + v * r.model.sizes[i] + v, 0);
  console.log(`wrote ${out}: sizes ${r.model.sizes.join('-')}, ${np} weights, ${s.length} bytes. validation error ${r.val.toFixed(5)} vs ${r.base.toFixed(5)} for predicting the mean (${(r.val / r.base * 100).toFixed(1)}%)`);
  const P = arg('patch', ''); if (P && P !== true) {
    const h = fs.readFileSync(P, 'utf8'), i = h.indexOf('/*GRM*/'), j = h.indexOf('/*GRM-end*/'); if (i < 0 || j < i) { console.error('markers not found in ' + P); process.exit(1); }
    fs.writeFileSync(P, h.slice(0, i) + '/*GRM*/' + s + h.slice(j)); console.log('patched ' + P);
  }
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) main();
