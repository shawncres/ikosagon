/*
 * IkoLearn background sound (IkoAmbient): an optional, very quiet ambient bed that follows the active theme.
 * Loaded lazily by theme.js (only when it is switched on, or when Settings is first opened).
 *   - Generative Web Audio drone: the palette sets it. Hue of the accent -> musical key and mode; lightness of the paper ->
 *     register and brightness (dark themes deeper, light themes airier); saturation -> texture and movement (slow LFO detune,
 *     gentle filtered noise, sparse soft plucks). Slow attacks, no sudden events.
 *   - Track library: ambient/manifest.json maps moods to optional mp3 loops and gives each mood a reference colour. The closest
 *     mood to the palette is used only if its file is listed in "present"; otherwise the drone plays. Loops are seamless
 *     (decoded AudioBuffer, loop = true).
 *   - Theme changes crossfade to the new sound over a few seconds.
 * Off by default. Settings: "Background sound" on/off and a volume slider near Theme. A small mute button in the main UI
 * appears only while it is on. Starts only after a user gesture; pauses while the tab is hidden.
 * Storage: one NEW key, ikolearn.ambient.v1 = { v:1, on:false, vol:0.5, muted:false }. No network calls beyond local files.
 */
(function (root) {
  "use strict";
  var KEY = "ikolearn.ambient.v1", doc = root.document, de = doc.documentElement;
  var FADE = 3.5, AC = root.AudioContext || root.webkitAudioContext;
  var S = load(), ctx = null, master = null, voices = [], manifest = null, manifestP = null, gesture = false, sig = "", timer = 0, pluckT = 0;
  var buffers = {}, lastVoice = null, lastMood = null, gen = 0, NOISE = null;

  function load() {
    var d = { v: 1, on: false, vol: 0.5, muted: false };
    try { var o = JSON.parse(root.localStorage.getItem(KEY)); if (o && typeof o === "object") { d.on = o.on === true; if (typeof o.vol === "number") d.vol = Math.max(0, Math.min(1, o.vol)); d.muted = o.muted === true; } } catch (e) { /* none */ }
    return d;
  }
  function save() { try { root.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* this visit only */ } }
  function reduced() { return Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function mk(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---------- palette -> sound ---------- */
  function rgb(c) {
    c = String(c || "").trim();
    var m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) { var n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return [0, 1, 2].map(function (i) { return parseInt(m[1][i] + m[1][i], 16); });
    m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
    if (m) return [+m[1], +m[2], +m[3]];
    m = /^(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})$/.exec(c);
    if (m) return [+m[1], +m[2], +m[3]];
    return null;
  }
  function hsl(c) {
    var v = rgb(c) || [128, 128, 128], r = v[0] / 255, g = v[1] / 255, b = v[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h: h, s: s, l: l, rgb: v };
  }
  var MODES = [[0, 2, 4, 7, 9], [0, 2, 3, 7, 10], [0, 3, 5, 7, 10], [0, 4, 7, 11], [0, 3, 5, 7, 8], [0, 2, 5, 7, 9]];
  var MODE_NAMES = ["lydian", "dorian", "mixolydian", "major", "aeolian", "pentatonic"];
  function params() {
    var cs = root.getComputedStyle(de);
    var paper = hsl(cs.getPropertyValue("--paper")), accent = hsl(cs.getPropertyValue("--accent") || cs.getPropertyValue("--ink"));
    var hueSrc = accent.s > 0.06 ? accent : hsl(cs.getPropertyValue("--ink"));
    var key = Math.floor(hueSrc.h / 30) % 12, mi = Math.floor(((hueSrc.h % 60) / 60) * MODES.length) % MODES.length;
    var light = paper.l;
    var sat = Math.min(1, Math.max(accent.s, paper.s) * 1.4);
    var base = 55 * Math.pow(2, key / 12) * (light < 0.35 ? 0.5 : 1) * (light > 0.8 ? 2 : 1);
    return {
      paper: paper.rgb, accent: accent.rgb, key: key, mode: MODE_NAMES[mi], scale: MODES[mi],
      root: Math.round(base * 100) / 100, cutoff: Math.round(260 + light * 1500 + sat * 300), light: light, sat: sat,
      lfoDepth: 2 + sat * 14, lfoRate: 0.03 + sat * 0.09, noise: 0.015 + sat * 0.06, pluckEvery: 14 - sat * 9
    };
  }

  /* ---------- moods ---------- */
  function getManifest() {
    if (manifestP) return manifestP;
    manifestP = root.fetch("/ikolearn/ambient/manifest.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) { manifest = m && Array.isArray(m.moods) ? m : { moods: [], present: [] }; return manifest; }).catch(function () { manifest = { moods: [], present: [] }; return manifest; });
    return manifestP;
  }
  function mood(p, m) {
    var best = null, bd = Infinity, th = de.getAttribute("data-theme");
    /* a preset theme named like a mood (forest-dusk, ocean-deep, ...) uses that mood's track */
    (m.moods || []).forEach(function (x) { if (!best && th && x.id === th) best = x; });
    if (best) { var pr0 = Array.isArray(m.present) ? m.present : []; return { id: best.id, file: best.file, track: pr0.indexOf(best.file) >= 0 }; }
    (m.moods || []).forEach(function (x) {
      var c = rgb(x.color); if (!c) return;
      var d = 0; for (var i = 0; i < 3; i++) d += Math.pow(c[i] - p.accent[i], 2) * 0.7 + Math.pow(c[i] - p.paper[i], 2) * 0.3;
      if (d < bd) { bd = d; best = x; }
    });
    if (!best) return null;
    var present = Array.isArray(m.present) ? m.present : [];
    return { id: best.id, file: best.file, track: present.indexOf(best.file) >= 0 };
  }
  function getBuffer(file) {
    if (buffers[file]) return buffers[file];
    buffers[file] = root.fetch("/ikolearn/ambient/" + encodeURIComponent(file)).then(function (r) { if (!r.ok) throw new Error("missing"); return r.arrayBuffer(); }).then(function (b) { return new Promise(function (res, rej) { var q = ctx.decodeAudioData(b, res, rej); if (q && q.then) q.then(res, rej); }); }).catch(function () { return null; });
    return buffers[file];
  }

  /* ---------- voices ---------- */
  function noiseBuffer() {
    var len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    return b;
  }
  function drone(p, out) {
    var nodes = [], filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = p.cutoff; filter.Q.value = 0.6;
    filter.connect(out);
    var lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = p.lfoRate; lfoG.gain.value = p.lfoDepth; lfo.connect(lfoG); lfo.start();
    [1, 1.5, Math.pow(2, (p.scale[2] || 4) / 12), 2].forEach(function (ratio, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i === 3 ? "sine" : "triangle";
      o.frequency.value = p.root * ratio;
      o.detune.value = i % 2 ? 4 : -4;
      lfoG.connect(o.detune);
      g.gain.value = [0.22, 0.1, 0.08, 0.05][i];
      o.connect(g); g.connect(filter); o.start();
      nodes.push(o);
    });
    NOISE = NOISE || noiseBuffer();
    var n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
    n.buffer = NOISE; n.loop = true; nf.type = "bandpass"; nf.frequency.value = p.cutoff * 1.5; nf.Q.value = 0.8; ng.gain.value = p.noise;
    n.connect(nf); nf.connect(ng); ng.connect(out); n.start();
    nodes.push(n, lfo);
    return { nodes: nodes, out: out, pluck: p };
  }
  function pluck(v) {
    if (!ctx || !v.pluck || v.dead || !running() || ctx.state !== "running") return;
    var p = v.pluck, t = ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    var deg = p.scale[Math.floor(Math.random() * p.scale.length)] + 12 * (Math.random() < 0.5 ? 2 : 3);
    o.type = "sine"; o.frequency.value = p.root * Math.pow(2, deg / 12);
    f.type = "lowpass"; f.frequency.value = p.cutoff * 2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
    o.connect(f); f.connect(g); g.connect(v.out);
    o.start(t); o.stop(t + 5.2);
  }
  function schedulePlucks() {
    clearTimeout(pluckT); pluckT = 0;
    if (!running()) return;
    var v = voices[voices.length - 1];
    if (v && v.pluck) pluck(v);
    var every = v && v.pluck ? v.pluck.pluckEvery : 10;
    pluckT = setTimeout(schedulePlucks, (every + Math.random() * every) * 1000);
  }
  function track(buf, out) {
    var s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(out); s.start();
    return { nodes: [s], out: out };
  }
  function target() { return S.on && !S.muted ? S.vol * 0.16 : 0; }
  function applyMaster(sec) {
    if (!master) return;
    var t = ctx.currentTime;
    master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(target(), t, (sec || 0.6) / 3);
  }
  function retire(v, sec) {
    var t = ctx.currentTime;
    v.dead = true;
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, sec / 3);
    setTimeout(function () { v.nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* stopped */ } }); try { v.gain.disconnect(); } catch (e) { /* gone */ } }, sec * 1500 + 200);
  }
  function refresh(force) {
    if (!ctx) return;
    var p = params(), s = JSON.stringify([p.key, p.mode, p.root, p.cutoff, p.paper, p.accent]);
    if (!force && s === sig) return;
    sig = s;
    var my = ++gen;
    getManifest().then(function (m) {
      lastMood = mood(p, m);
      return lastMood && lastMood.track ? getBuffer(lastMood.file) : Promise.resolve(null);
    }).then(function (buf) {
      if (my !== gen || !ctx) return;
      var g = ctx.createGain(); g.gain.value = 0; g.connect(master);
      var v = buf ? track(buf, g) : drone(p, g);
      v.gain = g; v.kind = buf ? "track" : "drone"; v.params = p;
      var t = ctx.currentTime, first = !voices.length;
      g.gain.setTargetAtTime(1, t, (first ? 2.5 : FADE) / 3);
      voices.forEach(function (old) { retire(old, FADE); });
      voices = [v];
      lastVoice = v;
      schedulePlucks();
    });
  }

  function ensureCtx() {
    if (ctx || !AC) return Boolean(ctx);
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    root.__ikoAmbientCtx = ctx;
    return true;
  }
  function running() { return Boolean(ctx && S.on && !doc.hidden); }
  function start() {
    if (!S.on || !gesture || doc.hidden) return;
    if (!ensureCtx()) return;
    if (ctx.state === "suspended" && ctx.resume) ctx.resume().catch(function () {});
    applyMaster(2.5);
    refresh(false);
    if (!pluckT) schedulePlucks();
  }
  function stop(sec) {
    if (!ctx) return;
    applyMaster(sec || 0.8);
    clearTimeout(pluckT); pluckT = 0;
  }

  /* ---------- user gesture (autoplay rules) ---------- */
  function onGesture() { if (gesture) return; gesture = true; if (S.on) start(); }
  ["pointerdown", "keydown", "touchend"].forEach(function (t) { doc.addEventListener(t, onGesture, { capture: true, passive: true }); });
  doc.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    if (doc.hidden) { stop(0.4); setTimeout(function () { if (doc.hidden && ctx && ctx.state === "running" && ctx.suspend) ctx.suspend().catch(function () {}); }, 700); }
    else if (S.on && gesture) start();
  });

  function themeChanged() { clearTimeout(timer); timer = setTimeout(function () { if (ctx && S.on) refresh(false); }, 150); }
  root.addEventListener("ikotheme", themeChanged);
  if (root.MutationObserver) new MutationObserver(themeChanged).observe(de, { attributes: true, attributeFilter: ["style", "data-theme"] });
  root.addEventListener("storage", function (e) { if (e.key === KEY) { S = load(); syncUi(); if (S.on) start(); else stop(); } });

  /* ---------- UI ---------- */
  function style() {
    if (doc.getElementById("amb-style")) return;
    var s = mk("style"); s.id = "amb-style";
    s.textContent = ".amb-vol{display:flex;align-items:center;gap:10px;margin-top:6px;color:var(--ink)}.amb-vol input{flex:1;max-width:240px;accent-color:var(--accent)}" +
      ".amb-mute{min-width:36px;min-height:36px;padding:4px 8px}.amb-mute[aria-pressed=true]{opacity:.75}" +
      "@media (prefers-reduced-motion:no-preference){.amb-mute{transition:opacity .2s}}" +
      "@media (pointer:coarse){.amb-mute{min-height:44px}}";
    doc.head.appendChild(s);
  }
  function setOn(on) { S.on = Boolean(on); if (S.on) S.muted = false; save(); if (S.on) { gesture = true; start(); } else stop(1); syncUi(); }
  function setVol(v) { S.vol = Math.max(0, Math.min(1, v)); save(); applyMaster(0.3); }
  function setMuted(m) { S.muted = Boolean(m); save(); if (!S.muted && S.on) start(); else applyMaster(0.5); syncUi(); }

  function settings() {
    var s = doc.getElementById("settings-menu");
    if (!s || s.hidden || s.querySelector(".amb-panel")) return;
    var hs = s.querySelectorAll("p.hc-ph"), at = null;
    hs.forEach(function (h) { if (!at && h.textContent === "Theme") at = h; });
    if (!at) return;
    style();
    var panel = mk("div", "amb-panel");
    panel.appendChild(mk("p", "hc-ph", "Background sound"));
    var g = mk("div", "place-opts"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Background sound");
    [["on", "On"], ["off", "Off"]].forEach(function (x) {
      var b = mk("button", "btn sm age-opt", x[1]); b.type = "button"; b.setAttribute("data-v", x[0]);
      b.addEventListener("click", function (e) { e.stopPropagation(); setOn(x[0] === "on"); });
      g.appendChild(b);
    });
    panel.appendChild(g);
    var row = mk("label", "amb-vol"), sl = mk("input");
    sl.type = "range"; sl.min = "0"; sl.max = "100"; sl.step = "1"; sl.className = "amb-slider";
    sl.setAttribute("aria-label", "Background sound volume");
    sl.addEventListener("input", function () { setVol(Number(sl.value) / 100); });
    row.appendChild(mk("span", "fine", "Volume")); row.appendChild(sl);
    panel.appendChild(row);
    panel.appendChild(mk("p", "hc-hint fine", "A very quiet sound that follows your theme. Off unless you turn it on."));
    var n = at.nextSibling;
    while (n && !(n.nodeType === 1 && n.classList && n.classList.contains("hc-ph"))) n = n.nextSibling;
    at.parentNode.insertBefore(panel, n);
    syncUi();
  }
  function muteBtn() {
    var host = doc.querySelector("#cloud .top-r");
    if (!host) return;
    var b = host.querySelector(".amb-mute");
    if (!S.on) { if (b) b.remove(); return; }
    if (b) return;
    style();
    b = mk("button", "btn sm amb-mute"); b.type = "button";
    host.insertBefore(b, host.firstChild);
    b.addEventListener("click", function (e) { e.stopPropagation(); setMuted(!S.muted); });
  }
  function syncUi() {
    doc.querySelectorAll(".amb-panel").forEach(function (pn) {
      pn.querySelectorAll("button[data-v]").forEach(function (b) { var on = (b.getAttribute("data-v") === "on") === S.on; if (b.getAttribute("aria-pressed") !== String(on)) b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); });
      var sl = pn.querySelector(".amb-slider"); if (sl && doc.activeElement !== sl) sl.value = String(Math.round(S.vol * 100));
      var row = pn.querySelector(".amb-vol"); if (row && row.hidden !== !S.on) row.hidden = !S.on;
    });
    muteBtn();
    var b = doc.querySelector(".amb-mute");
    if (b) {
      var tx = S.muted ? "Muted" : "Sound"; if (b.textContent !== tx) b.textContent = tx;
      if (b.getAttribute("aria-pressed") !== String(S.muted)) b.setAttribute("aria-pressed", String(S.muted));
      b.setAttribute("aria-label", S.muted ? "Background sound is muted. Unmute" : "Mute background sound");
      b.title = b.getAttribute("aria-label");
    }
  }

  var tickT = 0;
  function tick() { clearTimeout(tickT); tickT = setTimeout(function () { try { settings(); syncUi(); } catch (e) { /* never break the page */ } }, 50); }
  if (root.MutationObserver && doc.body) new MutationObserver(tick).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", tick); else tick();

  root.IkoAmbient = {
    KEY: KEY, params: params, mood: function (p) { return manifest ? mood(p, manifest) : null; }, set: setOn,
    state: function () { return { on: S.on, vol: S.vol, muted: S.muted, gesture: gesture, ctx: ctx ? ctx.state : null, kind: lastVoice ? lastVoice.kind : null, mood: lastMood, params: lastVoice ? lastVoice.params : null, reduced: reduced() }; }
  };
})(typeof window !== "undefined" ? window : globalThis);
