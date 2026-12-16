/*
 * IkoLearn custom colours (IkoCustomTheme). A custom theme is one of the 3 themes (light, dark, Ikosagon) as the base,
 * plus overrides of colour variables only: layout, type, spacing and radii stay as they are.
 *   - Iko: "make it feel like a forest at dusk" in Iko's chat (or the box in Settings) -> one short call to
 *     /api/ikolearn/theme, which answers {base, colors}. Only known keys and #rrggbb values are kept.
 *   - Accent picker: one colour; hover, glow, pebble and state tints follow it.
 *   - Guardrails: text on background and surface >= 4.5:1, muted >= 4.5:1, accent >= 3:1, light or dark to match the
 *     base. Lightness is nudged in HSL until each passes.
 * Storage: one NEW key, ikolearn.theme.custom.v1 = { v:1, base, src:"iko"|"accent", req:{...}, vars:{--x:value} }.
 * The <head> applies vars before the first paint; this file keeps them in step and draws the controls.
 */
(function (root) {
  "use strict";
  var KEY = "ikolearn.theme.custom.v1", doc = root.document, de = doc.documentElement;
  var BASES = ["light", "dark", "ikosagon"];
  var KEYS = ["background", "surface", "text", "muted", "accent", "rule", "glow"];
  var HEX = /^#[0-9a-f]{6}$/i;
  var VARS = ["--paper", "--sheet", "--ink", "--soft", "--rule", "--fold", "--ink-rgb", "--soft-rgb", "--paper-rgb", "--sheet-rgb", "--hi-rgb", "--tray", "--tray-a", "--tray-b",
    "--pebble", "--pebble-hover", "--pebble-edge", "--pebble-shine", "--pebble-face", "--glow-a", "--glow-b", "--accent", "--accent-ink", "--state-sketch", "--state-inked", "--state-tinted", "--state-achieved"];
  var applying = false, cur = null, toastEl = null, toastT = 0;

  /* ---------- colour maths ---------- */
  function rgb(h) { h = h.slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function hex(c) { return "#" + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function hsl(h) {
    var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = mx - mn, l = (mx + mn) / 2, s = 0, hh = 0;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      hh = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
      hh *= 60;
    }
    return [hh, s, l];
  }
  function fromHsl(h, s, l) {
    h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, t =
      h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return hex(t.map(function (v) { return (v + m) * 255; }));
  }
  function setL(h, l) { var a = hsl(h); return fromHsl(a[0], a[1], l); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function trip(h) { return rgb(h).join(", "); }
  /* move c's lightness, away from the grounds, until it reads at `min` on every ground */
  function fix(c, grounds, min, dark) {
    var okAll = function (x) { return grounds.every(function (g) { return ratio(x, g) >= min; }); };
    if (okAll(c)) return c;
    var l = hsl(c)[1 + 1], step = dark ? 0.02 : -0.02, x = c, i;
    for (i = 0; i < 50 && !okAll(x); i++) { l += step; if (l < 0 || l > 1) break; x = setL(c, l); }
    if (okAll(x)) return x;
    /* the other way, then plain black or white */
    l = hsl(c)[2]; x = c;
    for (i = 0; i < 50 && !okAll(x); i++) { l -= step; if (l < 0 || l > 1) break; x = setL(c, l); }
    if (okAll(x)) return x;
    return okAll("#000000") && ratio("#000000", grounds[0]) >= ratio("#ffffff", grounds[0]) ? "#000000" : "#ffffff";
  }
  function bestInk(bg) { return ratio("#ffffff", bg) >= ratio("#000000", bg) ? "#ffffff" : "#000000"; }

  /* ---------- the base theme's own colours ---------- */
  function baseNow() { var t = de.getAttribute("data-theme"); return BASES.indexOf(t) >= 0 ? t : "light"; }
  function baseVars(base) {
    var keep = VARS.map(function (v) { return de.style.getPropertyValue(v); }), was = de.getAttribute("data-theme"), out = {}, cs;
    VARS.forEach(function (v) { de.style.removeProperty(v); });
    de.setAttribute("data-theme", base);
    cs = root.getComputedStyle(de);
    VARS.forEach(function (v) { out[v] = cs.getPropertyValue(v).trim(); });
    de.setAttribute("data-theme", was);
    VARS.forEach(function (v, i) { if (keep[i]) de.style.setProperty(v, keep[i]); });
    return out;
  }

  /* ---------- validation: known keys, #rrggbb only ---------- */
  function cleanColors(c) {
    var out = {}, n = 0;
    if (!c || typeof c !== "object" || Array.isArray(c)) return out;
    KEYS.forEach(function (k) { if (typeof c[k] === "string" && HEX.test(c[k].trim())) { out[k] = c[k].trim().toLowerCase(); n++; } });
    return out;
  }
  function cleanBase(b, fallback) { return BASES.indexOf(b) >= 0 ? b : fallback; }

  /* ---------- build the overrides ---------- */
  function derive(base, colors, accentOnly) {
    var b = baseVars(base), dark = base !== "light", v = {}, bg, sheet, ink, soft, accent, rule;
    bg = colors.background || b["--paper"];
    /* dark or light to match the base */
    if (dark ? lum(bg) > 0.2 : lum(bg) < 0.5) bg = b["--paper"];
    sheet = colors.surface || (colors.background ? mix(bg, dark ? "#ffffff" : "#000000", dark ? 0.06 : 0.04) : b["--sheet"]);
    if (dark ? lum(sheet) > 0.25 : lum(sheet) < 0.5) sheet = mix(bg, dark ? "#ffffff" : "#000000", dark ? 0.06 : 0.04);
    ink = fix(colors.text || b["--ink"], [bg, sheet], 4.5, dark);
    if (dark ? lum(ink) < lum(bg) : lum(ink) > lum(bg)) ink = fix(b["--ink"], [bg, sheet], 4.5, dark);
    soft = fix(colors.muted || (colors.text || colors.background ? mix(ink, bg, 0.3) : b["--soft"]), [bg, sheet], 4.5, dark);
    accent = fix(colors.accent || b["--accent"], [bg, sheet], 3, dark);
    rule = colors.rule || (colors.background ? mix(bg, ink, 0.25) : b["--rule"]);
    if (accentOnly) { /* keep the base's paper and ink; only the accent family moves */ bg = b["--paper"]; sheet = b["--sheet"]; ink = b["--ink"]; soft = b["--soft"]; rule = b["--rule"]; }
    accent = fix(accent, [bg, sheet], 3, dark);
    var glow = colors.glow || (colors.accent ? accent : null);
    v["--paper"] = bg; v["--sheet"] = sheet; v["--ink"] = ink; v["--soft"] = soft; v["--rule"] = rule; v["--accent"] = accent;
    v["--fold"] = mix(bg, ink, 0.14);
    v["--ink-rgb"] = trip(ink); v["--soft-rgb"] = trip(soft); v["--paper-rgb"] = trip(bg); v["--sheet-rgb"] = trip(sheet);
    v["--hi-rgb"] = trip(dark ? mix(ink, "#ffffff", 0.3) : mix(sheet, "#ffffff", 0.6));
    v["--accent-ink"] = bestInk(accent);
    if (ratio(v["--accent-ink"], accent) < 4.5) v["--accent-ink"] = bestInk(accent);
    v["--tray"] = mix(bg, accent, dark ? 0.3 : 0.32); v["--tray-a"] = mix(bg, accent, dark ? 0.34 : 0.3); v["--tray-b"] = mix(bg, accent, dark ? 0.22 : 0.4);
    v["--pebble"] = mix(bg, accent, dark ? 0.22 : 0.18); v["--pebble-hover"] = mix(bg, accent, dark ? 0.3 : 0.12);
    v["--pebble-edge"] = fix(accent, [bg], 3, dark); v["--pebble-shine"] = dark ? mix(ink, "#ffffff", 0.2) : mix(sheet, "#ffffff", 0.5);
    v["--pebble-face"] = dark && base === "ikosagon" ? ink : dark ? bg : ink;
    if (glow) { v["--glow-a"] = trip(glow); v["--glow-b"] = trip(mix(glow, "#ffffff", 0.2)); }
    else if (colors.accent) { v["--glow-a"] = trip(accent); v["--glow-b"] = trip(mix(accent, "#ffffff", 0.2)); }
    v["--state-sketch"] = soft; v["--state-inked"] = ink; v["--state-tinted"] = accent; v["--state-achieved"] = fix(accent, [bg, sheet], 3, dark);
    if (accentOnly) { /* paper family untouched */ ["--paper", "--sheet", "--ink", "--soft", "--rule", "--fold", "--ink-rgb", "--soft-rgb", "--paper-rgb", "--sheet-rgb", "--hi-rgb"].forEach(function (k) { delete v[k]; }); }
    return v;
  }

  /* ---------- apply, store, reset ---------- */
  function read() { try { var o = JSON.parse(root.localStorage.getItem(KEY) || "null"); return o && o.v === 1 && BASES.indexOf(o.base) >= 0 && o.vars && typeof o.vars === "object" ? o : null; } catch (e) { return null; } }
  function write(o) { try { if (o) root.localStorage.setItem(KEY, JSON.stringify(o)); else root.localStorage.removeItem(KEY); } catch (e) { /* this visit only */ } }
  function clearVars() { VARS.forEach(function (k) { de.style.removeProperty(k); }); de.removeAttribute("data-custom-theme"); }
  function paint(o) {
    applying = true;
    clearVars();
    if (o) {
      if (de.getAttribute("data-theme") !== o.base) de.setAttribute("data-theme", o.base);
      VARS.forEach(function (k) { var x = o.vars[k]; if (typeof x === "string" && /^(#[0-9a-f]{6}|\d{1,3}, \d{1,3}, \d{1,3})$/i.test(x)) de.style.setProperty(k, x); });
      de.setAttribute("data-custom-theme", o.src || "iko");
      var tc = doc.querySelector('meta[name="theme-color"]:not([media])'); if (tc && o.vars["--paper"]) tc.setAttribute("content", o.vars["--paper"]);
    }
    try { root.dispatchEvent(new root.CustomEvent("ikotheme", { detail: { theme: baseNow(), custom: Boolean(o) } })); } catch (e) { /* old */ }
    applying = false;
    cur = o || null;
    syncUi();
  }
  function save(o) { write(o); paint(o); }
  function reset() { if (!cur && !read()) { syncUi(); return; } save(null); if (root.IkoTheme) root.IkoTheme.set(root.IkoTheme.saved()); say("Back to the " + baseNow() + " theme."); }

  /* a palette from Iko -> stored, guarded overrides */
  function applyPalette(p, words) {
    if (!p || typeof p !== "object") return null;
    var colors = cleanColors(p.colors);
    if (!Object.keys(colors).length) return null;
    var base = cleanBase(p.base, baseNow());
    /* a light or dark wish in the words picks the base when Iko didn't */
    if (!BASES.includes(p.base) && /\b(dark|night|dusk|midnight)\b/i.test(words || "") && base === "light") base = "dark";
    var o = { v: 1, base: base, src: "iko", req: { colors: colors }, vars: derive(base, colors, false) };
    save(o);
    return o;
  }
  function applyAccent(hexColor) {
    if (!HEX.test(String(hexColor || ""))) return null;
    var base = cur ? cur.base : baseNow();
    var o = { v: 1, base: base, src: "accent", req: { accent: hexColor.toLowerCase() }, vars: derive(base, { accent: hexColor.toLowerCase() }, true) };
    save(o);
    return o;
  }

  /* ---------- Iko ---------- */
  var WISH = /\b(theme|colou?rs?|colou?r scheme|palette|restyle|recolou?r)\b|\b(make|turn|change|set|paint|style)\b[^.?!]{0,40}\b(feel|look|like|into)\b|\bfeel like\b|\blook like\b/i;
  var RESET = /\b(reset|restore|undo|remove|clear|default|original|normal)\b[^.?!]{0,30}\b(theme|colou?rs?|palette)\b|\b(theme|colou?rs?)\b[^.?!]{0,20}\b(back to (normal|default|original)|reset)\b/i;
  var PLAIN = /^\s*(?:please\s+)?(?:switch|turn|go|change|set|make|use|put)?\s*(?:it\s+|to\s+)?(?:the\s+)?(dark|light|night|day|ikosagon)(?:\s+(?:mode|theme))?(?:\s+please)?\s*[.!]?\s*$/i;
  function wants(t) { t = String(t || ""); if (t.length > 240 || PLAIN.test(t)) return ""; if (RESET.test(t)) return "reset"; return WISH.test(t) ? "theme" : ""; }
  function ask(words) {
    return root.fetch("/api/ikolearn/theme", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wish: String(words).slice(0, 240), base: cur ? cur.base : baseNow() }) })
      .then(function (r) { return r.json().then(function (j) { return r.ok ? j : null; }, function () { return null; }); }, function () { return null; });
  }

  /* chat lines, shown in Iko's log and the whole conversation (not saved to the thread) */
  function line(role, text, withReset) {
    ["thread", "iko-log"].forEach(function (id) {
      var box = doc.getElementById(id); if (!box) return;
      if (id === "iko-log" && doc.getElementById("iko-sheet") && doc.getElementById("iko-sheet").hidden) return;
      var d = doc.createElement(role === "user" ? "div" : "p");
      d.className = (id === "iko-log" ? "iko-msg " : "msg ") + role + " ct-line";
      d.textContent = text;
      if (withReset && cur) { d.appendChild(doc.createTextNode(" ")); d.appendChild(resetBtn("link")); }
      box.appendChild(d); box.scrollTop = box.scrollHeight;
    });
  }
  function fromChat(text, kind) {
    line("user", text);
    if (kind === "reset") { var had = Boolean(cur); reset(); line("model", had ? "Done, your colours are back to the " + baseNow() + " theme." : "You're already on the " + baseNow() + " theme."); return; }
    line("model", "Mixing those colours…");
    var pend = [].slice.call(doc.querySelectorAll(".ct-line.model")).filter(function (d) { return /Mixing/.test(d.textContent); });
    ask(text).then(function (j) {
      var o = j && j.ok ? applyPalette(j, text) : null;
      var msg = o ? "Done. I gave IkoLearn colours for that, on the " + o.base + " theme's layout. Say \"reset theme\" or tap" : "I couldn't make those colours just now. You can pick an accent in Settings instead.";
      pend.forEach(function (d) { d.textContent = msg; if (o) { d.appendChild(doc.createTextNode(" ")); d.appendChild(resetBtn("link")); } });
    });
  }
  function hookForms() {
    doc.addEventListener("submit", function (e) {
      var f = e.target; if (!f || (f.id !== "iko-form" && f.id !== "composer")) return;
      var inp = doc.getElementById(f.id === "iko-form" ? "iko-in" : "input"); if (!inp) return;
      var t = inp.value.trim(), k = wants(t);
      if (!k) return;
      e.preventDefault(); e.stopImmediatePropagation();
      inp.value = ""; inp.style.height = "auto";
      fromChat(t, k);
    }, true);
  }

  /* ---------- controls in Settings and Appearance ---------- */
  function resetBtn(cls) { var b = doc.createElement("button"); b.type = "button"; b.className = (cls || "btn sm") + " ct-reset"; b.textContent = "Reset to theme"; b.addEventListener("click", function (e) { e.preventDefault(); reset(); }); return b; }
  function say(t) {
    if (!toastEl) { toastEl = doc.createElement("p"); toastEl.className = "ct-toast"; toastEl.setAttribute("role", "status"); doc.body.appendChild(toastEl); }
    toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 3200);
  }
  function panel() {
    var w = doc.createElement("div"); w.className = "ct-panel";
    var f = doc.createElement("form"); f.className = "ct-ask";
    var i = doc.createElement("input"); i.type = "text"; i.maxLength = 240; i.placeholder = "Describe colours, e.g. forest at dusk"; i.setAttribute("aria-label", "Describe colours for Iko"); i.className = "ct-in";
    var go = doc.createElement("button"); go.type = "submit"; go.className = "btn sm"; go.textContent = "Ask Iko";
    f.appendChild(i); f.appendChild(go);
    var st = doc.createElement("p"); st.className = "fine ct-status"; st.setAttribute("role", "status");
    f.addEventListener("submit", function (e) {
      e.preventDefault(); var t = i.value.trim(); if (!t) return;
      go.disabled = true; st.textContent = "Mixing those colours…";
      ask(t).then(function (j) { go.disabled = false; var o = j && j.ok ? applyPalette(j, t) : null; var s = doc.querySelectorAll(".ct-status"); s.forEach(function (x) { x.textContent = o ? "Done. Say \"reset theme\" to Iko or tap Reset to theme." : "I couldn't make those colours just now."; });  });
    });
    var row = doc.createElement("p"); row.className = "ct-row";
    var lab = doc.createElement("label"); lab.className = "ct-accent"; lab.appendChild(doc.createTextNode("Accent "));
    var pk = doc.createElement("input"); pk.type = "color"; pk.className = "ct-pick"; pk.setAttribute("aria-label", "Accent colour");
    pk.value = (cur && cur.vars["--accent"]) || root.getComputedStyle(de).getPropertyValue("--accent").trim() || "#9a5a2a";
    pk.addEventListener("change", function () { applyAccent(pk.value); });
    lab.appendChild(pk); row.appendChild(lab);
    var rb = resetBtn("btn sm"); rb.disabled = !cur; row.appendChild(rb);
    w.appendChild(f); w.appendChild(row); w.appendChild(st);
    return w;
  }
  function mount() {
    var s = doc.getElementById("settings-menu");
    if (s && !s.querySelector(".ct-panel")) {
      var hs = s.querySelectorAll("p.hc-ph"), at = null;
      hs.forEach(function (h) { if (!at && h.textContent === "Theme") at = h; });
      if (at) { var n = at.nextSibling; at.parentNode.insertBefore(panel(), n && n.nextSibling ? n.nextSibling : null); }
    }
    var p = doc.querySelector(".hc-theme");
    if (p && p.parentNode && !p.parentNode.querySelector(".ct-panel")) p.parentNode.insertBefore(panel(), p.nextSibling);
  }
  function syncUi() {
    doc.querySelectorAll(".ct-reset").forEach(function (b) { if (!b.classList.contains("link")) b.disabled = !cur; });
    mount();
  }
  function style() {
    if (doc.getElementById("ct-style")) return;
    var s = doc.createElement("style"); s.id = "ct-style";
    s.textContent = ".ct-panel{margin:6px 0 2px}.ct-ask{display:flex;gap:6px;align-items:center}.ct-in{flex:1;min-width:0;min-height:36px;font:inherit;font-size:var(--t-sm,13.5px);color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:var(--radius,10px);padding:4px 8px}" +
      ".ct-row{display:flex;gap:10px;align-items:center;margin:6px 0 0}.ct-accent{display:inline-flex;align-items:center;gap:6px;font-size:var(--t-sm,13.5px)}.ct-pick{width:44px;height:32px;padding:0;border:1px solid var(--rule);border-radius:6px;background:none;cursor:pointer}" +
      ".ct-toast{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:61;margin:0;padding:8px 14px;border:1px solid var(--rule);border-radius:var(--radius,10px);background:var(--sheet);color:var(--ink);font-size:var(--t-sm,13.5px)}.ct-toast[hidden]{display:none}";
    doc.head.appendChild(s);
  }

  /* the learner picked a theme: that choice wins, the custom colours go */
  doc.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest(".theme-tg, [data-mode], #settings-menu .age-opt[data-v]") : null;
    if (!b || !cur || b.classList.contains("font-opt")) return;
    if (b.hasAttribute("data-v") && BASES.indexOf(b.getAttribute("data-v")) < 0) return;
    setTimeout(function () { if (cur) { write(null); paint(null); } }, 0);
  }, true);
  root.addEventListener("ikotheme", function () {
    /* the base changed under a custom theme (another tab, the device): follow it on the new base */
    if (applying || !cur || de.getAttribute("data-theme") === cur.base) return;
    var base = baseNow(), o;
    if (cur.src === "accent") o = { v: 1, base: base, src: "accent", req: cur.req, vars: derive(base, { accent: cur.req.accent }, true) };
    else o = { v: 1, base: cur.base, src: "iko", req: cur.req, vars: cur.vars };
    if (o.base !== base && cur.src !== "accent") { o.base = base; o.vars = derive(base, cleanColors(cur.req.colors), false); }
    write(o); paint(o);
  });
  root.addEventListener("storage", function (e) { if (e.key === KEY) paint(read()); });

  function start() {
    style();
    cur = read();
    if (cur) paint(cur); /* re-apply in full (the head set what it could) */
    hookForms();
    mount();
    new root.MutationObserver(mount).observe(doc.body, { childList: true, subtree: true });
  }
  root.IkoCustomTheme = { KEY: KEY, KEYS: KEYS, VARS: VARS, current: function () { return cur; }, applyPalette: applyPalette, applyAccent: applyAccent, reset: reset, cleanColors: cleanColors, ratio: ratio, derive: derive, wants: wants };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : this);
