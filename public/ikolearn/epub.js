/*
 * IkoLearn EPUB (IkoEpub): the learner's lessons as one EPUB 3 book, made in the browser from what is already on this
 * device (0 calls, no server, no account). A standalone book: it has no links to the site. E-ink friendly XHTML, one
 * small stylesheet, no script, no embedded fonts (the reader's own font and size apply; sizes are in em). The reader's
 * text colour and page background are left alone: the learner's theme colours go on the art, pills, rules and frames only.
 *
 *   IkoEpub.fromState({ cloud, lessons }, { id, now, png, ok, look }) -> { bytes, count, title, modified }   (count 0: nothing to read yet)
 *   IkoEpub.pngs({ cloud, lessons }, { now, ok, look })               -> Promise<{ cover, cloud }>  PNG bytes of the cover and of the
 *                                                                       "Your cloud" page (SVG drawn on a canvas, grayscale, 16 levels,
 *                                                                       so each stays small); {} where there is no canvas: the book then
 *                                                                       carries those two pictures as inline SVG instead
 *   IkoEpub.eligible(cloud, lessons)                                  -> the topics that go in the book (unordered set)
 *   IkoEpub.zip(files)                                                -> Uint8Array (STORE, CRC-32; files[0] is written first)
 *
 * look (all optional, read only from the learner's saved Settings): { theme: light|dark|ikosagon, level: simple|standard|deeper
 *   (an old age band u10|10-13|14-17|18+ is read too), font: a Settings font name }. The theme picks the art palette, the level
 *   sets the tone (younger or simpler: rounder frames, a cheerful Iko, more ornaments; deeper: cleaner), the font sets the
 *   book's typeface stack (no font is embedded).
 *
 * Parts: one per subject of the cloud (a subject's whole branch). Inside a part the lessons follow the graph: a topic before
 * its children and side paths, prerequisites before what depends on them, the parent's own path order among siblings, core
 * steps before side paths. Reading order of the parts: the order the subjects sit on the cloud.
 *
 * Layout: mimetype (first, stored, no extra field), META-INF/container.xml, OEBPS/content.opf, nav.xhtml (nested: Parts, then
 * lessons), style.css, cover (+ cover.png), a welcome from Iko, "Your cloud" (+ cloud.png), the Contents page, then for each
 * Part a divider page (title, a close-up of that part's nodes, the count, one line on what it covers) and its chapters, then a
 * colophon. A chapter opens with a vector close-up of its topic, its part name and its level pill, and ends with a "Check
 * yourself" box: the check questions with their options and no answers. The identifier is the caller's stable per-learner
 * UUID; dcterms:modified and the title change on every export. Pure apart from TextEncoder and, for pngs(), a canvas.
 */
(function (root) {
  "use strict";
  /* eslint-disable @typescript-eslint/no-require-imports -- UMD: Node tests load the modules, the browser has globals */
  var node_ = typeof module !== "undefined" && module.exports;
  var L = node_ ? require("./lesson.js") : root.IkoLesson;
  var C = node_ ? require("./cloud-model.js") : root.IkoCloud;
  /* eslint-enable @typescript-eslint/no-require-imports */

  var TABLE = (function () {
    var t = [], n, k, c;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF, i; for (i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { return typeof s === "string" ? new TextEncoder().encode(s) : s; }

  /* A zip of stored (uncompressed) entries. files: [{ name, data: string | Uint8Array }], written in the order given. */
  function zip(files, now) {
    var d = new Date(now || Date.now()), parts = [], central = [], offset = 0;
    var dt = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var name = utf8(f.name), data = utf8(f.data), crc = crc32(data);
      var common = [].concat(u16(20), u16(0x0800), u16(0), u16(tm), u16(dt), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array([0x50, 0x4B, 3, 4].concat(common)), name, data);
      central.push(new Uint8Array([0x50, 0x4B, 1, 2].concat(u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(offset))), name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = 0;
    central.forEach(function (c) { cdSize += c.length; });
    var end = new Uint8Array([0x50, 0x4B, 5, 6, 0, 0, 0, 0].concat(u16(files.length), u16(files.length), u32(cdSize), u32(offset), u16(0)));
    var all = parts.concat(central, [end]), total = 0, pos = 0, out;
    all.forEach(function (p) { total += p.length; });
    out = new Uint8Array(total);
    all.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  /* text safe inside XML 1.0: control characters out, the five entities escaped */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  /* inline text: plain text with backtick code spans */
  function inline(t) { return String(t == null ? "" : t).split(/\x60([^\x60\n]{1,80})\x60/).map(function (s, i) { return i % 2 ? "<code>" + esc(s) + "</code>" : esc(s.replace(/\x60/g, "")); }).join(""); }
  function item(tag, t) { return t && t.code != null ? "<pre><code>" + esc(t.code) + "</code></pre>" : "<" + tag + ">" + inline(t) + "</" + tag + ">"; }
  function two(n) { return n < 10 ? "0" + n : String(n); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* ---------- the learner's look ---------- */
  /* Art palettes from styles.css. Dark and Ikosagon pages are dark, which prints badly on e-ink, so their art keeps a light
     ground and takes the theme's ink, rule and accent: the colours stay recognisable and the page stays readable. */
  var THEMES = {
    light: { paper: "#f3ead8", sheet: "#f9f3e6", ink: "#2b2118", soft: "#5f4e3c", rule: "#d8c9ac", accent: "#9a5a2a", pebble: "#e8dabd", edge: "#8f7754", face: "#3b2e22" },
    dark: { paper: "#f1e6d2", sheet: "#f7efe0", ink: "#3a2c20", soft: "#6b5642", rule: "#b9a483", accent: "#a86b3c", pebble: "#e6d3b2", edge: "#8c775b", face: "#2a2018" },
    ikosagon: { paper: "#f2fbf9", sheet: "#ffffff", ink: "#0d2b28", soft: "#2f6f68", rule: "#9fd3cc", accent: "#0f8f82", pebble: "#e3f6f2", edge: "#1f7d72", face: "#0d2b28" },
    "forest-dusk": { paper: "#e1eae5", sheet: "#eff3f0", ink: "#373936", soft: "#565d52", rule: "#b3bcb4", accent: "#7b643a", pebble: "#deded8", edge: "#868370", face: "#373936" },
    "ocean-deep": { paper: "#d9e6f2", sheet: "#eaf1f8", ink: "#36393a", soft: "#4d585f", rule: "#acb8c3", accent: "#3e6d78", pebble: "#d6dde1", edge: "#70858c", face: "#36393a" },
    "ember-glow": { paper: "#eee1dd", sheet: "#f6efec", ink: "#3a3633", soft: "#63554b", rule: "#c1b5ae", accent: "#905636", pebble: "#e2dad5", edge: "#947b6a", face: "#3a3633" },
    "aurora": { paper: "#dce1ef", sheet: "#eceef6", ink: "#333336", soft: "#525662", rule: "#afb3c0", accent: "#3d6c58", pebble: "#d8dedf", edge: "#718484", face: "#333336" },
    "sakura-garden": { paper: "#fbeef1", sheet: "#fdf7f8", ink: "#3a232c", soft: "#6e4a57", rule: "#d4c5ca", accent: "#a83e62", pebble: "#e8dadd", edge: "#97848b", face: "#49333c" },
    "quiet-library": { paper: "#ece6d6", sheet: "#f5f1e6", ink: "#2a261d", soft: "#574f3f", rule: "#c5c0b1", accent: "#3f5e46", pebble: "#d9d3c4", edge: "#878276", face: "#3a352c" }
  };
  var FONTS = {
    futura: "Futura,'Century Gothic','Avenir Next',Avenir,'Trebuchet MS',sans-serif", sans: "system-ui,'Segoe UI',Roboto,'Helvetica Neue',sans-serif",
    inter: "Inter,system-ui,'Segoe UI',sans-serif", georgia: "Georgia,'Iowan Old Style','Palatino Linotype',serif",
    serif: "'Source Serif 4','Source Serif Pro','Iowan Old Style',Georgia,serif", palatino: "'Palatino Linotype',Palatino,'Iowan Old Style',Georgia,serif"
  };
  function lookOf(look) {
    look = look || {};
    var lv = String(look.level || "");
    return {
      t: THEMES[look.theme] || THEMES.light,
      tone: lv === "simple" || lv === "u10" || lv === "10-13" ? "playful" : lv === "deeper" ? "clean" : "standard",
      font: FONTS[look.font] || ""
    };
  }
  /* Iko the guide (the iko-pebble svg in index.html); mood "happy" gets a wider smile and rosy cheeks */
  var KD = null; /* Kindle-friendly pictures while a Kindle book is written: { iko, orn, "part:<id>", "lesson:<id>" } -> PNG bytes */
  function iko(w, lk, mood) {
    if (KD && KD.iko) return '<img class="iko" src="iko.png" alt="Iko" width="' + w + '" height="' + Math.round(w * 56 / 64) + '"/>';
    var t = lk.t, happy = mood === "happy";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 56" width="' + w + '" height="' + Math.round(w * 56 / 64) + '" role="img"><title>Iko</title>' +
      '<path d="M32 4C49 4 60 14 60 29C60 44 48 52 31 52C15 52 4 44 4 30C4 15 16 4 32 4Z" fill="' + t.pebble + '" stroke="' + t.edge + '" stroke-width="1.8"/>' +
      '<path d="M17 15C21 11 26 10 30 10" fill="none" stroke="#fbf6ea" stroke-width="2.2" stroke-linecap="round"/>' +
      (happy ? '<circle cx="17" cy="33" r="3" fill="' + t.accent + '" opacity=".35"/><circle cx="47" cy="33" r="3" fill="' + t.accent + '" opacity=".35"/>' : "") +
      '<circle cx="24" cy="28" r="2.4" fill="' + t.face + '"/><circle cx="40" cy="28" r="2.4" fill="' + t.face + '"/>' +
      '<path d="' + (happy ? "M26 35Q32 41 38 35" : "M28 36Q32 39 36 36") + '" fill="none" stroke="' + t.face + '" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }
  /* a rule with an ornament in the middle: a wave and dots when playful, a small diamond otherwise, a plain line when clean */
  function ornamentSvg(lk) {
    return lk.tone === "playful"
      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 20" width="120" height="20" role="presentation"><circle cx="18" cy="10" r="2.5" fill="' + lk.t.accent + '"/><path d="M30 10c8-8 12-8 20 0s12 8 20 0 12-8 20 0" fill="none" stroke="' + lk.t.soft + '" stroke-width="1.8" stroke-linecap="round"/><circle cx="102" cy="10" r="2.5" fill="' + lk.t.accent + '"/></svg>'
      : lk.tone === "clean" ? "" : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 16" width="60" height="16" role="presentation"><path d="M30 2l6 6-6 6-6-6z" fill="none" stroke="' + lk.t.accent + '" stroke-width="1.6"/><circle cx="12" cy="8" r="1.8" fill="' + lk.t.soft + '"/><circle cx="48" cy="8" r="1.8" fill="' + lk.t.soft + '"/></svg>';
  }
  function ornament(lk) { return '<div class="orn">' + (KD && KD.orn ? '<img class="orni" src="orn.png" alt=""/>' : ornamentSvg(lk)) + "</div>"; }

  /* ---------- pictures: the cloud's own layout and colours, as SVG ---------- */
  function ro(n) { return Math.round(n * 10) / 10; }
  /* the layout's 3D points turned a little so depth shows: { id: { x, y, z } } (a larger z is nearer) */
  function project(pos) {
    var ca = Math.cos(0.6), sa = Math.sin(0.6), cb = Math.cos(-0.35), sb = Math.sin(-0.35), out = {};
    Object.keys(pos).forEach(function (id) {
      var p = pos[id], x = p.x * ca + p.z * sa, z = -p.x * sa + p.z * ca;
      out[id] = { x: x, y: p.y * cb - z * sb, z: p.y * sb + z * cb };
    });
    return out;
  }
  /* a fit of the points of ids into a w x h box with a pad: a function from a point to [px, py] */
  function fit(pts, ids, w, h, pad) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    ids.forEach(function (id) { var p = pts[id]; if (!p) return; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
    var sx = Math.max(x1 - x0, 0.6), sy = Math.max(y1 - y0, 0.6), k = Math.min((w - 2 * pad) / sx, (h - 2 * pad) / sy);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return function (p) { return [ro(w / 2 + (p.x - cx) * k), ro(h / 2 + (p.y - cy) * k)]; };
  }
  function cut(t, n) { t = String(t || ""); return t.length > n ? t.slice(0, n - 1) + "\u2026" : t; }
  function dot(cloud, n, xy, r, bold, lk) {
    var ghost = n.ghost && !bold;
    return '<circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="' + ro(r) + '" fill="' + (ghost ? "#fff" : esc(C.colorOf(cloud, n))) + '" stroke="' + lk.t.ink + '" stroke-width="' + (bold ? 2.4 : 1.2) + '"' + (ghost ? ' stroke-dasharray="2 2"' : "") + "/>";
  }
  function svgOpen(w, h, extra) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + " " + h + '"' + (extra || "") + ">"; }
  function label(x, y, size, text, bold, lk) {
    return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="Georgia,serif" font-size="' + size + '" fill="' + lk.t.ink + '"' + (bold ? ' font-weight="bold"' : "") + ' stroke="' + lk.t.paper + '" stroke-width="' + ro(size / 4) + '" paint-order="stroke">' + esc(text) + "</text>";
  }
  /* the whole cloud: every connection and topic, the topics with a lesson in the book drawn large, the subjects named */
  function cloudSvg(cloud, have, pts, w, h, o, lk) {
    var nodes = cloud.nodes || {}, ids = Object.keys(nodes), at = fit(pts, ids.concat(["root"]), w, h, o.pad), g = "", d = "";
    ids.forEach(function (id) { var n = nodes[id], a = pts[n.parent || "root"], b = pts[id]; if (!a || !b) return; var p = at(a), q = at(b); d += "M" + p[0] + " " + p[1] + "L" + q[0] + " " + q[1]; });
    g += '<path d="' + d + '" fill="none" stroke="' + lk.t.soft + '" stroke-width="' + o.line + '" opacity=".75"/>';
    ids.sort(function (a, b) { return pts[a].z - pts[b].z; });
    ids.forEach(function (id) {
      var n = nodes[id], p = pts[id], r = (have[id] ? o.big : o.small) * (1 + 0.22 * Math.max(-1, Math.min(1, p.z)));
      g += dot(cloud, n, at(p), r, have[id], lk);
    });
    var labs = [];
    ids.forEach(function (id) {
      var n = nodes[id], xy = at(pts[id]);
      if (n.parent || n.ghost) return;
      labs.push({ x: xy[0], y: ro(xy[1] + o.big + o.font), t: cut(titleCase(n.label), 18) });
    });
    if (o.spread) labs = spreadLabels(labs, o.font, w, h, o.top);
    labs.forEach(function (b) { g += label(b.x, b.y, o.font, b.t, false, lk); });
    return g;
  }
  /* Cover labels (item 11): each label gets a generous box (up to 0.62 em per character plus the halo stroke, from
     0.95 em above the baseline to 0.32 em below), so wider fallback fonts still fit inside it. Labels are placed in
     order; one that hits a placed label or the title band looks for a free spot on a spiral (down, up, then sideways),
     and a label with no free spot is left out, then tried again shorter. A last check drops any label still touching
     another, so no two label boxes overlap. */
  function labelWidth(t, size) {
    var w = 0;
    String(t).split("").forEach(function (c) { w += /[MW@%]/.test(c) ? 0.95 : /[A-Z]/.test(c) ? 0.74 : /[mw]/.test(c) ? 0.8 : /[iljtfrI.,:;'!| ]/.test(c) ? 0.34 : /[0-9]/.test(c) ? 0.52 : 0.56; });
    return Math.max(w, t.length * 0.5) * size;
  }
  function spreadLabels(labs, size, w, h, top) {
    var placed = [], out = [], step = size * 0.45, pad = size * 0.16;
    top = top || size;
    function box(b) { var hw = labelWidth(b.t, size) / 2 + pad; return { x0: b.x - hw, x1: b.x + hw, y0: b.y - size * 0.95 - pad / 2, y1: b.y + size * 0.32 + pad / 2 }; }
    function fits(b) { var A = box(b); return A.x0 >= 4 && A.x1 <= w - 4 && A.y0 >= top && A.y1 <= h - 4 && !placed.some(function (B) { return A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1; }); }
    function place(b0) {
      var hw = labelWidth(b0.t, size) / 2 + pad, cx = Math.max(hw + 6, Math.min(w - hw - 6, b0.x));
      var b = { x: cx, y: b0.y, t: b0.t };
      if (fits(b)) return b;
      for (var k = 1; k <= 40; k++) {
        var cands = [{ x: cx, y: ro(b0.y + k * step) }, { x: cx, y: ro(b0.y - k * step) }];
        for (var m = 1; m <= k; m++) { cands.push({ x: ro(cx + m * step * 2), y: ro(b0.y + k * step) }, { x: ro(cx - m * step * 2), y: ro(b0.y + k * step) }, { x: ro(cx + m * step * 2), y: ro(b0.y - k * step) }, { x: ro(cx - m * step * 2), y: ro(b0.y - k * step) }); }
        for (var m2 = 1; m2 <= k; m2++) cands.push({ x: ro(cx + m2 * step * 2), y: b0.y }, { x: ro(cx - m2 * step * 2), y: b0.y });
        for (var c = 0; c < cands.length; c++) { var t = { x: cands[c].x, y: cands[c].y, t: b0.t }; if (fits(t)) return t; }
      }
      return null;
    }
    var missed = [];
    labs.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (b0) {
      var b = place(b0);
      if (!b) { missed.push(b0); return; }
      placed.push(box(b)); out.push(b);
    });
    missed.forEach(function (b0) {
      if (b0.t.length < 9) return;
      var b = place({ x: b0.x, y: b0.y, t: cut(b0.t, Math.max(6, Math.ceil(b0.t.length * 0.6))) });
      if (b) { placed.push(box(b)); out.push(b); }
    });
    for (var i = out.length - 1; i >= 0; i--) {
      var A = box(out[i]);
      for (var j = 0; j < i; j++) { var B = box(out[j]); if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1) { out.splice(i, 1); break; } }
    }
    return out;
  }
  /* a frame: double rule; playful gets rounder corners and dots at the corners */
  function frame(W, H, lk) {
    var rx = lk.tone === "playful" ? 70 : lk.tone === "clean" ? 6 : 28, g = '<rect x="40" y="40" width="' + (W - 80) + '" height="' + (H - 80) + '" rx="' + rx + '" fill="none" stroke="' + lk.t.ink + '" stroke-width="4"/>' +
      '<rect x="58" y="58" width="' + (W - 116) + '" height="' + (H - 116) + '" rx="' + Math.max(2, rx - 8) + '" fill="none" stroke="' + lk.t.rule + '" stroke-width="2"/>';
    if (lk.tone === "playful") [[92, 92], [W - 92, 92], [92, H - 92], [W - 92, H - 92]].forEach(function (c) { g += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="9" fill="' + lk.t.accent + '"/>'; });
    return g;
  }
  /* the cover: the cloud inside the frame, the title above, Iko, the count and the date below */
  function coverSvg(cloud, have, pts, count, dateText, lk, title) {
    var W = 1200, H = 1600, t = lk.t;
    return svgOpen(W, H, ' width="' + W + '" height="' + H + '"') + '<rect width="' + W + '" height="' + H + '" fill="' + t.paper + '"/>' + frame(W, H, lk) +
      '<g transform="translate(0,260)">' + cloudSvg(cloud, have, pts, W, 1000, { pad: 110, big: 15, small: 5, line: 1.4, font: 26, spread: true, top: 24 }, lk) + "</g>" +
      coverTitleSvg(title || "IkoLearn", t) +
      '<path d="M330 1325c60-30 100-30 150 0s100 30 150 0 100-30 150 0" fill="none" stroke="' + t.soft + '" stroke-width="5" stroke-linecap="round"/>' +
      '<g transform="translate(110,1338) scale(2.2)">' + iko(64, lk, lk.tone === "playful" ? "happy" : "").replace(/^<svg[^>]*>/, "").replace(/<title>.*?<\/title>/, "").replace(/<\/svg>$/, "") + "</g>" +
      '<text x="600" y="1415" text-anchor="middle" font-family="Georgia,serif" font-size="64" fill="' + t.ink + '">' + plural(count, "lesson", "lessons") + "</text>" +
      '<text x="600" y="1485" text-anchor="middle" font-family="Georgia,serif" font-size="44" fill="' + t.soft + '">' + esc(dateText) + "</text>" +
      '<text x="600" y="1530" text-anchor="middle" font-family="Georgia,serif" font-size="30" fill="' + t.soft + '">your lessons, guided by Iko</text></svg>';
  }
  /* the cover title on one line, or two (the book name, then the month) when it is long; sized to fit the frame */
  function coverTitleSvg(title, t) {
    var parts = String(title).split(SEP), lines = title.length > 26 && parts.length > 1 ? parts : [String(title)];
    var longest = Math.max.apply(null, lines.map(function (x) { return x.length; }));
    var size = Math.max(44, Math.min(lines.length > 1 ? 104 : 150, Math.floor(1000 / (longest * 0.56))));
    return lines.map(function (x, i) {
      var y = lines.length > 1 ? 128 + i * Math.round(size * 1.08) : 235;
      return '<text x="600" y="' + y + '" text-anchor="middle" font-family="Georgia,serif" font-size="' + size + '" font-weight="bold" fill="' + t.ink + '">' + esc(x) + "</text>";
    }).join("");
  }
  function cloudPageSvg(cloud, have, pts, lk) {
    var W = 1200, H = 1400;
    return svgOpen(W, H, ' width="' + W + '" height="' + H + '"') + '<rect width="' + W + '" height="' + H + '" fill="' + lk.t.paper + '"/>' + cloudSvg(cloud, have, pts, W, H, { pad: 70, big: 13, small: 4.5, line: 1.2, font: 24 }, lk) + "</svg>";
  }
  /* a close-up of one topic: it, its parent, its siblings and its children (a few of each), from the cloud's layout.
     Vector, high contrast, no script; the <title> is its text alternative. */
  function closeUp(cloud, id, pts, lk) {
    var nodes = cloud.nodes, n = nodes[id], W = 360, H = 170, ids = [id], kids = [], sibs = [];
    Object.keys(nodes).forEach(function (k) {
      var m = nodes[k];
      if (m.parent === id && kids.length < 6) kids.push(k);
      else if (n.parent && m.parent === n.parent && k !== id && sibs.length < 4) sibs.push(k);
    });
    if (n.parent) ids.push(n.parent);
    ids = ids.concat(kids, sibs);
    var at = fit(pts, ids, W, H, 34), g = "", near = sibs.concat(kids, n.parent ? [n.parent] : []);
    function line(a, b) { var p = at(pts[a]), q = at(pts[b]); return '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + lk.t.soft + '" stroke-width="1.6"/>'; }
    if (n.parent) { g += line(n.parent, id); sibs.forEach(function (k) { g += line(n.parent, k); }); }
    kids.forEach(function (k) { g += line(id, k); });
    function lab(k, bold) { var xy = at(pts[k]); return label(xy[0], ro(xy[1] + (bold ? 28 : 19)), bold ? 13 : 10.5, cut(nodes[k].label, bold ? 28 : 15), bold, lk); }
    near.forEach(function (k) { g += dot(cloud, nodes[k], at(pts[k]), 6, false, lk); });
    g += dot(cloud, n, at(pts[id]), 13, true, lk);
    near.forEach(function (k) { g += SEP.trim() + lab(k, false); });
    g += SEP.trim() + lab(id, true);
    return svgOpen(W, H, ' width="100%" role="img"') + "<title>" + esc("Close-up of " + n.label + " in your cloud") + '</title><rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="' + (lk.tone === "playful" ? 22 : 8) + '" fill="' + lk.t.sheet + '" stroke="' + lk.t.ink + '" stroke-width="1.5"/>' + g + "</svg>";
  }
  /* a Part's own cluster: the subject and every topic under it (up to 40), the lessons in the book drawn large and named */
  function partSvg(cloud, subjectId, have, pts, lk) {
    var nodes = cloud.nodes, W = 560, H = 250, ids = [subjectId], set = {};
    set[subjectId] = 1;
    function under(id) { Object.keys(nodes).forEach(function (k) { if (nodes[k].parent === id && ids.length < 40) { ids.push(k); set[k] = 1; under(k); } }); }
    under(subjectId);
    var at = fit(pts, ids, W, H, 40), g = "";
    ids.forEach(function (id) { var p = nodes[id].parent; if (id === subjectId || !set[p] || !pts[p] || !pts[id]) return; var a = at(pts[p]), b = at(pts[id]); g += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + lk.t.soft + '" stroke-width="1.4" opacity=".8"/>'; });
    ids.forEach(function (id) { g += dot(cloud, nodes[id], at(pts[id]), id === subjectId ? 12 : have[id] ? 9 : 4.5, Boolean(have[id]) || id === subjectId, lk); });
    ids.forEach(function (id) { if (have[id] || id === subjectId) { var xy = at(pts[id]); g += label(xy[0], ro(xy[1] + (id === subjectId ? 28 : 23)), id === subjectId ? 14 : 12, cut(nodes[id].label, 20), id === subjectId, lk); } });
    return svgOpen(W, H, ' width="100%" role="img"') + "<title>" + esc("The " + nodes[subjectId].label + " part of your cloud") + '</title><rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" rx="' + (lk.tone === "playful" ? 30 : 10) + '" fill="' + lk.t.sheet + '" stroke="' + lk.t.ink + '" stroke-width="1.5"/>' + g + "</svg>";
  }

  /* ---------- stylesheet: IkoLearn's look, tinted by the learner's theme ---------- */
  function cssOf(lk, kindle) {
    var t = lk.t, rad = lk.tone === "playful" ? "1.3em" : lk.tone === "clean" ? ".3em" : ".7em";
    var ink = "#1a1a1a"; /* rules and borders: dark, so they stay visible on e-ink */
    return "body{font-family:Georgia,\"Times New Roman\",serif}" +
      "body{line-height:1.5;margin:0 .5em}h1{font-size:1.65em;font-weight:600;letter-spacing:-.01em;line-height:1.15;margin:.3em 0}h2{font-size:1.15em;font-weight:600;line-height:1.2;margin:1.2em 0 .3em}" +
      "p{margin:.55em 0}ol,ul{margin:.4em 0 .4em 1.3em;padding:0}li{margin:.3em 0}pre{white-space:pre-wrap;font-family:monospace;font-size:.9em;border:1px solid " + ink + ";border-radius:.6em;padding:.4em;margin:.6em 0}code{font-family:monospace}" +
      ".num{font-size:3.2em;line-height:1;margin:.3em 0 0;font-weight:600}.lab{margin:.3em 0}.pill{display:inline-block;font-family:'Avenir Next',Avenir,Futura,sans-serif;font-variant:small-caps;letter-spacing:.1em;font-size:.8em;border:1px solid " + t.soft + ";border-radius:999px;padding:.05em .8em;margin:0 .25em .2em 0}.pill.lv{border-color:" + t.accent + ";border-width:2px}" +
      "body{hyphens:auto;-webkit-hyphens:auto}p,li{orphans:2;widows:2}h1,h2{page-break-after:avoid;break-after:avoid}pre,.check{page-break-inside:avoid;break-inside:avoid}h1,h2,p,li{color:" + t.ink + "}" +
      "hr{border:0;border-top:1px solid " + ink + ";margin:1em 0}.orn{text-align:center;margin:.9em 0;border-top:1px solid " + ink + ";line-height:0}.orn svg{margin-top:-.55em;background:transparent}" +
      "figure{margin:.8em 0;padding:0;text-align:center}figure img,figure svg{max-width:100%;height:auto}figcaption{font-size:.85em;margin-top:.3em}" +
      ".check{border:2px solid " + t.ink + ";border-radius:" + rad + ";padding:.4em .9em .7em;margin:1.6em 0 .5em}.check h2{margin-top:.3em;font-variant:small-caps;letter-spacing:.08em}.check ul{list-style:none;margin-left:.3em}.check svg{vertical-align:middle;margin-right:.4em}" +
      ".part{text-align:center;margin-top:1.2em}.part .num{font-size:1em;letter-spacing:.2em;font-variant:small-caps}.part h1{font-size:2.1em}.part .about{font-style:italic;margin:1em 1.2em}" +
      ".toc ol{list-style:none;margin-left:0}.toc li{margin:.35em 0}.toc .ph{font-weight:600;font-size:1.1em;margin:1em 0 .3em;border-bottom:1px solid " + ink + "}.toc .pill{font-size:.7em}" +
      ".cov{margin:0;text-align:center}.cov img{max-width:100%;max-height:100%}.mid{text-align:center}" +
      "h1,h2,h3,.lab,.pill,.num,.near,.meta,.rt,.toc,.part .num,nav,figcaption,.orn{font-family:'Avenir Next',Avenir,Futura,'Segoe UI',Helvetica,Arial,sans-serif}" +
      ".key{border-left:4px solid " + ink + ";background:#f1f1f1;padding:.3em .9em .4em;margin:1em 0}.key h2{margin-top:.3em}.key p{margin-bottom:.3em}" +
      ".guess{border-left:4px dashed " + ink + ";background:#f8f8f8;padding:.3em .9em .4em;margin:1em 0}.guess h2{margin-top:.3em}.guess p{margin-bottom:.3em}" +
      ".key-pair{margin:1em 0}.key-pair .guess{margin:0 0 .7em}.key-pair .key{margin:0}" +
      ".nx{margin-top:1.4em;text-align:right;font-family:'Avenir Next',Avenir,Futura,'Segoe UI',Helvetica,Arial,sans-serif}.nx a{color:inherit}" +
      ".near,.meta{font-size:.9em}.gl dt{font-weight:600;margin-top:.6em}.gl dd{margin:0 0 .2em 1.2em}.checks li{margin:.5em 0}.ded{font-style:italic;margin-top:1.2em}" +
      /* Kindle: plain rules, no negative margins or rounded corners it renders unevenly; pictures sized in em */
      (kindle ? ".orn{line-height:normal}.orn img{margin:0;vertical-align:middle}img.iko{vertical-align:middle}.check img.iko{margin-right:.4em}pre,.check{border-radius:0}" : "");
  }

  function page(title, body) {
    return '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>' +
      esc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' + body + "</body></html>";
  }

  /* ---------- pages ---------- */
  var SEP = " \u00B7 ";
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var SMALL = " a an the and but or nor for of in on at to by with from as vs via per ";
  var ACRONYMS = " HTML CSS AI API EPUB JSON SQL HTTP HTTPS URL UI UX DOM XML SVG CSS3 JS PDF LLM CPU GPU RAM OSI TCP IP DNS AWS PHP IOS IDE CLI OOP REST YAML NPM ";
  /* Title Case for part and lesson names: "flowers" -> "Flowers", "main ideas" -> "Main Ideas"; small words stay lower inside,
     acronyms (HTML, AI) and words that already carry capitals (iPhone, JavaScript) are kept as they are */
  function titleCase(t) {
    var words = String(t || "").split(/(\s+)/), idx = -1, last = 0;
    words.forEach(function (w) { if (w.trim()) last++; });
    return words.map(function (w) {
      if (!w.trim()) return w;
      idx++;
      var core = w.replace(/^[^\w]+|[^\w]+$/g, "");
      if (ACRONYMS.indexOf(" " + core.toUpperCase() + " ") >= 0 && core.length > 1) return w.replace(core, core.toUpperCase());
      if (/[A-Z]/.test(core.slice(1)) || (/^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core) && core.length > 1)) return w;
      var low = w.toLowerCase();
      if (idx > 0 && idx < last && SMALL.indexOf(" " + core.toLowerCase() + " ") >= 0) return low;
      return low.replace(/[a-z\u00C0-\u024F]/, function (c) { return c.toUpperCase(); });
    }).join("");
  }
  /* the learner's name for the title: the cloud's name, unless it is the placeholder "You" */
  function bookName(cloud) {
    var n = String((cloud && cloud.name) || "").replace(/\s+/g, " ").trim();
    if (!n || /^you$/i.test(n)) { try { n = String(localStorage.getItem("ikolearn.v1.name") || "").trim(); } catch (e) { n = ""; } }
    return !n || /^you$/i.test(n) ? "" : n.slice(0, 30);
  }
  function bookTitle(cloud, now) { var d = new Date(now || Date.now()), n = bookName(cloud); return (n ? n + "'s Learning Book" : "My Learning Book") + SEP + MONTHS[d.getMonth()] + " " + d.getFullYear(); }
  function longDate(now) { var d = new Date(now || Date.now()); return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  /* export-time cleanup of stored lessons (0 calls): safety notes the generator once added to lessons they are not about,
     and "Welcome, You." */
  var LES = node_ ? require("./lesson.js") : root.IkoLesson; /* QA #9: the safety table lives in lesson.js (one source of truth) */
  var SAFETY = LES && LES.SAFETY || [
    { note: /never open the cap on a hot engine/i, about: /\b(coolants?|radiators?|antifreeze)\b/i },
    { note: /let the engine and the brakes cool/i, about: /\b(engines?|oil changes?|brake pads?|brakes?|cars?|automobiles?|vehicles?|spark plugs?|driving|mechanics?)\b/i },
    { note: /keep hands clear of the blade or bit/i, about: /\b(power tools?|circular saws?|table saws?|drills?|angle grinders?|tools?|woodwork\w*|carpentry)\b/i },
    { note: /do not mix chemicals or breathe them in/i, about: /\b(chemicals?|solvents?|bleach|caustic|reagents?|acids?)\b/i },
    { note: /switch the power off before you touch a wire/i, about: /\b(electric\w*|wiring|mains|live wire|circuit breaker)\b/i },
    { note: /keep raw meat away from food/i, about: /\b(food|meat|cooking|kitchen\w*|hygiene|baking)\b/i }
  ];
  function cleanStored(les, about, name) {
    var out = Object.assign({}, les);
    ["text", "key"].forEach(function (k) {
      if (typeof out[k] !== "string") return;
      var t = out[k];
      SAFETY.forEach(function (r) {
        if (!r.note.test(t) || r.about.test(about)) return;
        t = t.split("\n").map(function (line) {
          if (!r.note.test(line)) return line;
          var kept = line.split(/(?<=[.!?])\s+/).filter(function (x) { return !r.note.test(x); }).join(" ");
          return /^(?:[A-Z]+\s*\d*\s*:\s*)?$/.test(kept.trim()) ? "" : kept;
        }).join("\n");
      });
      t = t.replace(/\bWelcome,\s*You\b/g, name ? "Welcome, " + name : "Welcome");
      out[k] = t;
    });
    return out;
  }
  function levelPill(e) { return '<span class="pill lv">Level ' + e.level + "</span>" + (e.side ? SEP + '<span class="pill">Side path</span>' : ""); }
  function trailRest(e, partName) {
    var t = String(e.trail || ""), low = t.toLowerCase(), pn = String(partName || "").toLowerCase();
    var r = low.indexOf(pn) === 0 ? t.slice(pn.length).replace(/^ > /, "") : low === pn ? "" : t;
    return r.split(" > ").map(titleCase).join(" > ");
  }
  /* "~4 min": the lesson's words at about 180 a minute, at least 1 */
  function readMin(les) { var w = (String(les.text || "") + " " + String(les.key || "")).replace(/\x60{3}[\s\S]*?\x60{3}/g, " ").split(/\s+/).filter(Boolean).length; return Math.max(1, Math.round(w / 180)); }
  /* a saved lesson that opens "You, flying drones is ...": the vocative "You, " is dropped and the next word capitalised. Only at the very start, only before a lowercase letter. */
  function tidyOpen(t) { return String(t).replace(/^(\s*(?:INTRO:\s*)?)You,\s+(?=[a-z])/, "$1").replace(/^(\s*(?:INTRO:\s*)?)([a-z])/, function (m, a, c) { return a + c.toUpperCase(); }); }
  function nearby(cloud, id) {
    var nodes = cloud.nodes || {}, n = nodes[id], out = [], seen = {};
    if (!n) return out;
    Object.keys(nodes).forEach(function (k) {
      var m = nodes[k];
      if (k === id || seen[m.label]) return;
      if (m.parent === id || (n.parent && m.parent === n.parent && k !== id)) { if (m.label !== n.label && !(n.parent && nodes[n.parent] && m.label === nodes[n.parent].label)) { seen[m.label] = 1; out.push(titleCase(m.label)); } }
    });
    return out.slice(0, 8);
  }
  /* one lesson as a chapter: opener (number, part and level pills, title, close-up), the teaching, then the "Check yourself" box */
  function lessonBody(e, no, les, svg, partName, lk, cloudOf, partNo, next) {
    les = Object.assign({}, les, { text: tidyOpen(les.text) });
    var p = L.parse(les.text), rest = trailRest(e, partName), near = nearby(cloudOf, e.id);
    var h = '<p class="num">' + two(no) + '</p><p class="lab"><span class="pill">Part ' + partNo + "</span>" + SEP + '<span class="pill">' + esc(partName) + "</span>" + SEP + levelPill(e) + (rest ? SEP + '<span class="pill">' + esc(rest.replace(/ > /g, " \u203A ")) + "</span>" : "") + (e.isNew ? SEP + '<span class="pill nw">New</span>' : "") + SEP + '<span class="rt">~' + readMin(les) + " min</span></p><h1>" + esc(e.title) + "</h1>" + (svg ? "<figure>" + svg + "</figure>" : "") +
      (near.length ? '<p class="near mid">Nearby in your cloud: ' + near.map(esc).join(SEP) + "</p>" : "") + ornament(lk);
    p.intro.forEach(function (t) { h += item("p", t); });
    (p.explain || []).forEach(function (t) { h += item("p", t); });
    if (p.steps.length) {
      h += "<h2>" + (p.explain && p.explain.length ? "How to do it" : "Step by step") + "</h2><ol>";
      p.steps.forEach(function (t) { h += t && t.code != null ? "<li>" + item("p", t) + "</li>" : item("li", t); });
      h += "</ol>";
    }
    if (p.example.length) { h += "<h2>Worked example</h2>"; p.example.forEach(function (t) { h += item("p", t); }); }
    var gText = typeof les.guess === "string" ? les.guess.trim() : "";
    if (gText && les.key) h += '<div class="key-pair"><div class="guess"><h2>Your first guess</h2><p>' + inline(gText) + '</p></div><div class="key"><h2>Key idea</h2><p>' + inline(les.key) + "</p></div></div>";
    else if (les.key) h += '<div class="key"><h2>Key idea</h2><p>' + inline(les.key) + "</p></div>";
    else if (gText) h += '<div class="guess"><h2>Your first guess</h2><p>' + inline(gText) + "</p></div>";
    if (p.next) h += "<h2>What next</h2>" + item("p", p.next);
    var qs = (Array.isArray(les.qs) ? les.qs : []).filter(function (q) { return q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length >= 2; }).slice(0, 3);
    var tail = next ? '<p class="nx"><a href="' + next.f + '">Next: ' + esc(next.title) + " \u2192</a></p>" : "";
    if (!qs.length && !p.check) return h + tail;
    h += '<div class="check"><hr/><h2>' + iko(30, lk, lk.tone === "playful" ? "happy" : "") + "Check yourself</h2>";
    if (qs.length) qs.forEach(function (q, i) {
      h += "<p><b>" + (i + 1) + ".</b> " + inline(q.q) + "</p>" + (q.code ? "<pre><code>" + esc(q.code) + "</code></pre>" : "") + "<ul>";
      q.options.forEach(function (o, j) { h += "<li>\u2610 " + String.fromCharCode(65 + j) + ". " + inline(o) + "</li>"; });
      h += "</ul>";
    });
    else h += item("p", p.check);
    return h + "<hr/></div>" + tail;
  }

  function introBody(count, parts, dateText, lk, ded) {
    var young = lk.tone === "playful";
    return '<p class="mid">' + iko(96, lk, young ? "happy" : "") + '</p><h1 class="mid">' + (young ? "Hi, I'm Iko!" : "Welcome") + "</h1>" + ornament(lk) +
      "<p>" + (young ? "Hi, I'm Iko! " : "I'm Iko. ") + "This book holds " + plural(count, "lesson", "lessons") + " from your learning cloud, gathered into " + plural(parts, "part", "parts") + ", as they stood on " + esc(dateText) + ".</p>" +
      "<p>Each part opens with a picture of its corner of your cloud and a line on what it covers. Inside a part, the lessons follow the order they build on each other: the basics first, then what grows from them.</p>" +
      "<p>Every lesson ends with a <b>Check yourself</b> box. Read the questions, pick your answers in your head, and see how much stayed with you.</p>" +
      "<p>" + (young ? "Take it at your own pace, and have fun! " : "Take it at your own pace. ") + "The contents page lists every part and lesson.</p>" + (ded ? '<p class="mid ded">Made for ' + esc(ded) + "</p>" : "") + ornament(lk) +
      '<p class="mid">made on your device \u00B7 nothing was sent anywhere</p>';
  }
  function colophonBody(count, dateText, lk) {
    return '<p class="mid">' + iko(80, lk, lk.tone === "playful" ? "happy" : "") + '</p><h1 class="mid">Made with IkoLearn</h1><p class="mid">ikolearn.com</p>' + ornament(lk) + '<p class="mid">free \u00B7 no account needed \u00B7 guided by Iko</p>' +
      '<p class="mid">' + plural(count, "lesson", "lessons") + ", " + esc(dateText) + ".</p><p class=\"mid\">Your learning cloud grows around your name, on your device.</p>";
  }

  /* ---------- which lessons, and in what order ---------- */
  function ancestors(cloud, id) {
    var nodes = cloud.nodes || {}, chain = [], seen = {}, c = nodes[id];
    while (c && !seen[c.id]) { seen[c.id] = 1; chain.unshift(c); c = c.parent ? nodes[c.parent] : null; }
    return chain;
  }
  /* the topics that have a lesson text -> [{ id, title, group, trail, level, side }] */
  function eligible(cloud, lessons) {
    var nodes = (cloud && cloud.nodes) || {}, out = [];
    Object.keys(lessons || {}).forEach(function (id) {
      var les = lessons[id], n = nodes[id];
      if (!n || !les || typeof les.text !== "string" || !les.text.trim()) return;
      var chain = ancestors(cloud, id);
      out.push({ id: id, title: n.label, group: chain[0].label, subject: chain[0].id, trail: chain.slice(0, -1).map(function (x) { return x.label; }).join(" > "), level: chain.length, side: n.role === "optional" });
    });
    return out;
  }
  /* the cloud walked depth first: siblings in the parent's path order, core steps before side paths, creation order otherwise */
  function treeOrder(cloud) {
    var nodes = cloud.nodes || {}, kids = {}, out = [], order = {};
    (cloud.order || Object.keys(nodes)).forEach(function (id, i) { order[id] = i; });
    Object.keys(nodes).forEach(function (id) { var k = nodes[id].parent || ""; (kids[k] = kids[k] || []).push(id); });
    function sorted(pid) {
      var list = (kids[pid] || []).slice(), path = pid && nodes[pid] && nodes[pid].path ? nodes[pid].path.ids || [] : [];
      return list.sort(function (a, b) {
        var sa = nodes[a].role === "optional" ? 1 : 0, sb = nodes[b].role === "optional" ? 1 : 0, pa = path.indexOf(a), pb = path.indexOf(b);
        if (sa !== sb) return sa - sb;
        if (pa >= 0 && pb >= 0 && pa !== pb) return pa - pb;
        if ((pa >= 0) !== (pb >= 0)) return pa >= 0 ? -1 : 1;
        return order[a] - order[b];
      });
    }
    function walk(id) { out.push(id); sorted(id).forEach(walk); }
    sorted("").forEach(walk);
    return out;
  }
  /* Parts in reading order: [{ id, name, no, items: [entry] }] with items in graph order and prerequisites first */
  function partsOf(cloud, list) {
    var nodes = cloud.nodes || {}, rank = {}, parts = [], bySubject = {};
    treeOrder(cloud).forEach(function (id, i) { rank[id] = i; });
    list = list.slice().sort(function (a, b) { return rank[a.id] - rank[b.id]; });
    list.forEach(function (e) {
      var p = bySubject[e.subject];
      if (!p) { p = bySubject[e.subject] = { id: e.subject, name: e.group, items: [] }; parts.push(p); }
      p.items.push(e);
    });
    parts.forEach(function (p, i) {
      p.no = i + 1;
      /* stable topological pass: a lesson moves after any prerequisite that is in the same part */
      var ids = {}, done = {}, out = [], guard = 0;
      p.items.forEach(function (e) { ids[e.id] = e; });
      function put(e) {
        if (done[e.id] || guard++ > 5000) return;
        ((nodes[e.id] && nodes[e.id].pre) || []).forEach(function (q) { if (ids[q] && !done[q]) put(ids[q]); });
        if (!done[e.id]) { done[e.id] = 1; out.push(e); }
      }
      p.items.forEach(put);
      p.items = out;
    });
    return parts;
  }
  /* Active parts first: once there is an earlier export, parts holding lessons new since that export lead the book,
     then parts by their most recently added or updated lesson (born, touched, the lesson's own time), newest first.
     Ties keep the existing order, so with no earlier export (or nothing new and no times) the order is unchanged.
     Inside a part the prerequisite order set above is never touched. */
  function recentOf(cloud, lessons, p) {
    var t = 0;
    p.items.forEach(function (e) {
      var n = (cloud.nodes || {})[e.id] || {}, les = (lessons || {})[e.id] || {};
      [n.born, n.touched, les.at].forEach(function (v) { v = Number(v); if (isFinite(v) && v > t) t = v; });
    });
    return t;
  }
  function activeFirst(parts, cloud, lessons, prev) {
    if (!prev || parts.length < 2) return parts;
    parts.forEach(function (p, i) {
      p.was = i;
      p.fresh = p.items.some(function (e) { return e.isNew; }) ? 1 : 0;
      p.recent = recentOf(cloud, lessons, p);
    });
    parts.sort(function (a, b) { return (b.fresh - a.fresh) || (b.recent - a.recent) || (a.was - b.was); });
    parts.forEach(function (p, i) { p.no = i + 1; delete p.was; delete p.fresh; delete p.recent; });
    return parts;
  }
  /* one line on what a part covers, from its lesson titles and their summaries (the key idea, else the card's line) */
  function aboutOf(cloud, part, lessons) {
    var names = part.items.map(function (e) { return e.title; }), listText = names.length <= 1 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    if (names.length > 5) listText = names.slice(0, 4).join(", ") + " and " + (names.length - 4) + " more";
    var sum = "";
    part.items.some(function (e) { var les = lessons[e.id] || {}, n = cloud.nodes[e.id] || {}; sum = String(les.key || n.blurb || "").trim(); return Boolean(sum); });
    if (sum.length > 140) sum = sum.slice(0, 137).replace(/\s+\S*$/, "") + "\u2026";
    return (names.length > 1 ? "Covers " : "About ") + listText + "." + (sum ? " " + sum : "");
  }

  function stamp(now) {
    var d = new Date(now || Date.now());
    return { date: d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), modified: d.toISOString().replace(/\.\d+Z$/, "Z") };
  }
  function prevIds(cloud) {
    try {
      var o = JSON.parse(localStorage.getItem("ikolearn.epub.v1")), who = String((cloud && cloud.name) || "").trim().toLowerCase() || "you", rec = o && o.learners && o.learners[who];
      return rec && Array.isArray(rec.ids) ? rec.ids : null;
    } catch (e) { return null; }
  }
  function dedication() { try { return String(localStorage.getItem(DED_KEY) || "").replace(/\s+/g, " ").trim().slice(0, 60); } catch (e) { return ""; } }
  var DED_KEY = "ikolearn.epub.dedication.v1";
  function qsOf(les) { return (Array.isArray(les && les.qs) ? les.qs : []).filter(function (q) { return q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length >= 2; }).slice(0, 3); }
  /* glossary: the lesson's key idea is the definition of its topic; plus terms the lesson itself marks in backticks or **bold** */
  function glossary(parts, lessons) {
    var out = [], seen = {};
    parts.forEach(function (p) { p.items.forEach(function (e) {
      var les = lessons[e.id] || {}, key = String(les.key || "").trim();
      if (key && !seen[e.title.toLowerCase()]) { seen[e.title.toLowerCase()] = 1; out.push({ term: e.title, def: key, from: e.title }); }
      var txt = String(les.text || ""), re = /\x60([^\x60\n]{2,40})\x60|\*\*([^*\n]{2,40})\*\*/g, m;
      while ((m = re.exec(txt))) {
        var term = (m[1] || m[2]).trim();
        if (!term || seen[term.toLowerCase()] || /[{}=;()\[\]<>]|\s\S+\s\S+\s\S+/.test(term)) continue;
        var at = txt.indexOf(m[0]) + m[0].length, tail = txt.slice(at, at + 220).replace(/^\s*(is|are|means|:)\s*/, "");
        var sent = (/^(.{10,200}?[.!?])(\s|$)/.exec(tail) || [])[1];
        if (!/^\s*(is|are|means|:)/.test(txt.slice(at, at + 8)) || !sent) continue;
        seen[term.toLowerCase()] = 1; out.push({ term: term, def: sent, from: e.title });
      }
    }); });
    return out.sort(function (a, b) { return a.term.toLowerCase() < b.term.toLowerCase() ? -1 : a.term.toLowerCase() > b.term.toLowerCase() ? 1 : 0; });
  }
  function listOf(data, opts) { return eligible(data.cloud, data.lessons).filter(function (e) { return !opts.ok || opts.ok(e.id, data.lessons[e.id]); }); }
  function haveOf(list) { var h = {}; list.forEach(function (e) { h[e.id] = true; }); return h; }

  /* an SVG drawn on a canvas -> grayscale PNG bytes (16 levels keep it small); null where that isn't possible */
  function rasterize(svg, w, h) {
    return new Promise(function (resolve) {
      try {
        var img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
        img.onload = function () {
          try {
            var cv = document.createElement("canvas"), cx;
            cv.width = w; cv.height = h; cx = cv.getContext("2d");
            cx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
            var im = cx.getImageData(0, 0, w, h), d = im.data, i, g;
            for (i = 0; i < d.length; i += 4) { g = Math.round((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 17) * 17; d[i] = d[i + 1] = d[i + 2] = g; d[i + 3] = 255; }
            cx.putImageData(im, 0, 0);
            cv.toBlob(function (b) { if (!b) { resolve(null); return; } b.arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); }, function () { resolve(null); }); }, "image/png");
          } catch { resolve(null); }
        };
        img.src = url;
      } catch { resolve(null); }
    });
  }

  /* ---------- Kindle-friendly: every SVG picture as a small grayscale palette PNG ----------
     Send to Kindle may drop inline SVG, so in this mode each picture is drawn on an offscreen canvas and written as a
     4-bit indexed (16 gray levels) PNG: about 600 px wide, a few KB each. The book then has no <svg> at all. */
  function sized(svg, w, h) { return svg.replace(/^<svg\b([^>]*)>/, function (m, a) { return "<svg" + a.replace(/\s(width|height)="[^"]*"/g, "") + ' width="' + w + '" height="' + h + '">'; }); }
  /* -> Promise<{ px: palette indices 0..15, w, h } | null> */
  function drawGray(svg, w, h) {
    return new Promise(function (resolve) {
      try {
        var img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
        img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
        img.onload = function () {
          try {
            var cv = document.createElement("canvas"), cx;
            cv.width = w; cv.height = h; cx = cv.getContext("2d");
            cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h);
            cx.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
            var d = cx.getImageData(0, 0, w, h).data, px = new Uint8Array(w * h), i;
            for (i = 0; i < px.length; i++) px[i] = Math.round((0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 17);
            resolve({ px: px, w: w, h: h });
          } catch { resolve(null); }
        };
        img.src = url;
      } catch { resolve(null); }
    });
  }
  function chunk(type, data) {
    var t = utf8(type), body = new Uint8Array(4 + data.length), out = new Uint8Array(12 + data.length), crc;
    body.set(t, 0); body.set(data, 4); crc = crc32(body);
    out[0] = data.length >>> 24; out[1] = (data.length >>> 16) & 255; out[2] = (data.length >>> 8) & 255; out[3] = data.length & 255;
    out.set(body, 4);
    out[out.length - 4] = crc >>> 24; out[out.length - 3] = (crc >>> 16) & 255; out[out.length - 2] = (crc >>> 8) & 255; out[out.length - 1] = crc & 255;
    return out;
  }
  /* a zlib stream of stored deflate blocks, for browsers without CompressionStream */
  function zlibStored(raw) {
    var parts = [new Uint8Array([0x78, 0x01])], i, n, a = 1, b = 0, out, pos = 0;
    for (i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
    for (i = 0; i < raw.length || i === 0; i += 65535) {
      n = Math.min(65535, raw.length - i);
      parts.push(new Uint8Array([i + n >= raw.length ? 1 : 0, n & 255, n >>> 8, ~n & 255, (~n >>> 8) & 255]), raw.subarray(i, i + n));
    }
    parts.push(new Uint8Array([b >>> 8, b & 255, a >>> 8, a & 255]));
    parts.forEach(function (p) { pos += p.length; });
    out = new Uint8Array(pos); pos = 0;
    parts.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }
  function deflate(raw) {
    if (typeof CompressionStream === "undefined") return Promise.resolve(zlibStored(raw));
    try {
      var cs = new CompressionStream("deflate"), w = cs.writable.getWriter();
      w.write(raw); w.close();
      return new Response(cs.readable).arrayBuffer().then(function (ab) { return new Uint8Array(ab); }, function () { return zlibStored(raw); });
    } catch { return Promise.resolve(zlibStored(raw)); }
  }
  /* 4-bit indexed PNG, 16-entry grayscale palette */
  function palettePng(im) {
    var w = im.w, h = im.h, stride = (w + 1) >> 1, raw = new Uint8Array((stride + 1) * h), y, x, o;
    for (y = 0; y < h; y++) {
      o = y * (stride + 1) + 1;
      for (x = 0; x < w; x++) { if (x & 1) raw[o + (x >> 1)] |= im.px[y * w + x]; else raw[o + (x >> 1)] = im.px[y * w + x] << 4; }
    }
    var ihdr = new Uint8Array([w >>> 24, (w >>> 16) & 255, (w >>> 8) & 255, w & 255, h >>> 24, (h >>> 16) & 255, (h >>> 8) & 255, h & 255, 4, 3, 0, 0, 0]);
    var plte = new Uint8Array(48), k;
    for (k = 0; k < 16; k++) plte[k * 3] = plte[k * 3 + 1] = plte[k * 3 + 2] = k * 17;
    return deflate(raw).then(function (z) {
      var sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), cs = [chunk("IHDR", ihdr), chunk("PLTE", plte), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
      var n = 8 + cs.reduce(function (t, c) { return t + c.length; }, 0), out = new Uint8Array(n), pos = 8;
      out.set(sig, 0); cs.forEach(function (c) { out.set(c, pos); pos += c.length; });
      return out;
    });
  }
  function rasterKindle(svg, w, h) { return drawGray(svg, w, h).then(function (im) { return im ? palettePng(im) : null; }); }

  /* -> Promise<{ cover, cloud }> (a missing key: that picture couldn't be drawn here);
     opts.kindle: also every other picture (iko, ornament, part clusters, chapter close-ups) as palette PNGs under
     out.k = { iko, orn, "part:<subject id>", "lesson:<id>" }; out.kindle is true when they were made */
  function pngs(data, opts) {
    opts = opts || {};
    var list = listOf(data, opts), have = haveOf(list), st = stamp(opts.now), pts = project(C.layout(data.cloud)), lk = lookOf(opts.look);
    if (typeof document === "undefined" || !list.length) return Promise.resolve({});
    if (!opts.kindle) return Promise.all([rasterize(coverSvg(data.cloud, have, pts, list.length, longDate(opts.now), lk, bookTitle(data.cloud, opts.now)), 1200, 1600), rasterize(cloudPageSvg(data.cloud, have, pts, lk), 1200, 1400)]).then(function (r) {
      var out = {};
      if (r[0]) out.cover = r[0];
      if (r[1]) out.cloud = r[1];
      return out;
    });
    var jobs = [["cover", sized(coverSvg(data.cloud, have, pts, list.length, longDate(opts.now), lk, bookTitle(data.cloud, opts.now)), 600, 800)], ["cloud", sized(cloudPageSvg(data.cloud, have, pts, lk), 600, 700)],
      ["k:iko", sized(iko(192, lk, lk.tone === "playful" ? "happy" : ""), 192, 168)]];
    if (lk.tone !== "clean") jobs.push(["k:orn", lk.tone === "playful" ? sized(ornamentSvg(lk).replace(/^<div class="orn">|<\/div>$/g, ""), 240, 40) : sized(ornamentSvg(lk).replace(/^<div class="orn">|<\/div>$/g, ""), 180, 48)]);
    partsOf(data.cloud, list).forEach(function (p) { jobs.push(["k:part:" + p.id, sized(partSvg(data.cloud, p.id, have, pts, lk), 600, 268)]); });
    list.forEach(function (e) { jobs.push(["k:lesson:" + e.id, sized(closeUp(data.cloud, e.id, pts, lk), 600, 283)]); });
    return Promise.all(jobs.map(function (j) { return rasterKindle(j[1], +/width="(\d+)"/.exec(j[1])[1], +/height="(\d+)"/.exec(j[1])[1]); })).then(function (r) {
      var out = { k: {} }, okAll = true;
      jobs.forEach(function (j, i) {
        if (!r[i]) { okAll = false; return; }
        if (j[0].indexOf("k:") === 0) out.k[j[0].slice(2)] = r[i]; else out[j[0]] = r[i];
      });
      out.kindle = okAll;
      return out;
    });
  }

  /* data: { cloud, lessons }; opts: { id: stable UUID, now: ms, ok(id, lesson): optional filter, png: { cover, cloud } from pngs(), look } */
  function fromState(data, opts) {
    opts = opts || {};
    var now = opts.now || Date.now(), st = stamp(now), png = opts.png || {}, list = listOf(data, opts), cloud = data.cloud, lk = lookOf(opts.look);
    var title = bookTitle(data.cloud, now), who = bookName(data.cloud), dateLong = longDate(now);
    if (!list.length) return { bytes: null, count: 0, title: title, modified: st.modified };
    var have = haveOf(list), pts = project(C.layout(cloud)), nodes = cloud.nodes || {}, topics = 0, subjects = 0, parts = partsOf(cloud, list);
    parts.forEach(function (p) { p.name = titleCase(p.name); p.items.forEach(function (e) { e.title = titleCase(e.title); }); });
    var kd = Boolean(opts.kindle && png.kindle && png.cover && png.cloud);
    var prev = prevIds(cloud), was = {}, newN = 0, ded = dedication();
    if (prev) { prev.forEach(function (i) { was[i] = 1; }); list.forEach(function (e) { e.isNew = !was[e.id]; if (e.isNew) newN++; }); }
    activeFirst(parts, cloud, data.lessons, prev);
    var fresh = []; /* [{ no, f, title, part }] the new chapters, for the jump list at the top of Contents */
    var lessons = {};
    Object.keys(data.lessons || {}).forEach(function (id) {
      var les = data.lessons[id], nd = nodes[id] || {};
      if (!les || typeof les !== "object") { lessons[id] = les; return; }
      var about = [nd.label, nd.blurb].concat(ancestors(cloud, id).map(function (x) { return x.label; })).join(" ");
      lessons[id] = cleanStored(les, about, who);
    });
    KD = kd ? png.k : null;
    try { return build(); } finally { KD = null; }
    function build() {
    Object.keys(nodes).forEach(function (k) { if (!nodes[k].ghost) { topics++; if (!nodes[k].parent) subjects++; } });
    var svgProp = lk.tone === "clean" || kd ? "" : ' properties="svg"';
    var art = [], used = {};
    function artItem(name, data) { if (used[name]) return; used[name] = 1; art.push({ name: "OEBPS/" + name, data: data }); man += '<item id="img-' + name.replace(/\W/g, "-") + '" href="' + name + '" media-type="image/png"/>'; }
    function kpic(key, file, svg, alt) { if (kd && KD[key]) { artItem(file, KD[key]); return '<img src="' + file + '" alt="' + esc(alt) + '"/>'; } return svg; }
    var files = [], man = '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>' +
      '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"' + (png.cover ? "" : ' properties="svg"') + '/><item id="intro" href="intro.xhtml" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + '/><item id="toc" href="contents.xhtml" media-type="application/xhtml+xml"' + svgProp + "/>" +
      '<item id="colophon" href="colophon.xhtml" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + '/><item id="cloud" href="cloud.xhtml" media-type="application/xhtml+xml"' + (png.cloud ? svgProp : ' properties="svg"') + "/>"
    if (png.cover) man += '<item id="cover-image" href="cover.png" media-type="image/png" properties="cover-image"/>';
    if (png.cloud) man += '<item id="cloud-image" href="cloud.png" media-type="image/png"/>';
    var spine = '<itemref idref="cover"/><itemref idref="intro"/><itemref idref="cloud"/><itemref idref="toc"/>';
    var nav = '<li><a href="intro.xhtml">Welcome</a></li><li><a href="cloud.xhtml">Your cloud</a></li><li><a href="contents.xhtml">Contents</a></li>', toc = "";
    var coverPic = png.cover ? '<img src="cover.png" alt="' + esc(title + ", " + dateLong) + ': your cloud, ' + plural(list.length, "lesson", "lessons") + '"/>' : coverSvg(cloud, have, pts, list.length, dateLong, lk, title);
    var cap = "Your cloud on " + st.date + ": " + plural(list.length, "lesson", "lessons") + " in this book, " + plural(topics, "topic", "topics") + " across " + plural(subjects, "subject", "subjects") + ". Large dots have a chapter here.";
    var cloudPic = png.cloud ? '<img src="cloud.png" alt="' + esc("Your IkoLearn cloud: " + plural(topics, "topic", "topics")) + '"/>' : cloudPageSvg(cloud, have, pts, lk);
    files.push({ name: "OEBPS/cover.xhtml", data: page("Cover", '<div class="cov">' + coverPic + "</div>") });
    files.push({ name: "OEBPS/intro.xhtml", data: page("Welcome", introBody(list.length, parts.length, st.date, lk, ded)) });
    files.push({ name: "OEBPS/cloud.xhtml", data: page("Your cloud", '<h1 class="mid">Your cloud</h1>' + ornament(lk) + "<figure>" + cloudPic + "<figcaption>" + esc(cap) + "</figcaption></figure>") });
    var no = 0, seq = []; /* seq: lessons in reading order, for the "Next" links */
    parts.forEach(function (p) {
      var pf = "p" + p.no + ".xhtml", about = aboutOf(cloud, p, lessons), head = "Part " + p.no + " \u00B7 " + p.name;
      files.push({ name: "OEBPS/" + pf, data: page(head, '<div class="part"><p class="num">Part ' + p.no + "</p><h1>" + esc(p.name) + "</h1>" + ornament(lk) + "<figure>" + kpic("part:" + p.id, "part-" + p.no + ".png", partSvg(cloud, p.id, have, pts, lk), "The " + p.name + " part of your cloud") + "</figure>" +
        '<p class="meta">' + plural(p.items.length, "lesson", "lessons") + SEP + "~" + p.items.reduce(function (t, e) { return t + readMin(lessons[e.id]); }, 0) + ' min</p><p class="about">' + esc(about) + "</p>" + ornament(lk) + "</div>") });
      man += '<item id="p' + p.no + '" href="' + pf + '" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + "/>";
      spine += '<itemref idref="p' + p.no + '"/>';
      nav += '<li><a href="' + pf + '">' + esc(head) + "</a><ol>";
      toc += '<p class="ph">' + esc(head) + SEP + plural(p.items.length, "lesson", "lessons") + SEP + "~" + p.items.reduce(function (t, e) { return t + readMin(lessons[e.id]); }, 0) + " min</p><ol>";
      p.items.forEach(function (e) {
        no += 1;
        var f = "l" + no + ".xhtml";
        seq.push({ f: f, title: e.title, e: e, no: no, pno: p.no, pname: p.name, svg: kpic("lesson:" + e.id, "node-" + no + ".png", closeUp(cloud, e.id, pts, lk), "Close-up of " + e.title + " in your cloud") });
        man += '<item id="l' + no + '" href="' + f + '" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + "/>";
        spine += '<itemref idref="l' + no + '"/>';
        nav += '<li><a href="' + f + '">' + esc(e.title) + "</a></li>";
        if (e.isNew) fresh.push({ no: no, f: f, title: e.title, part: p.name });
        toc += '<li><span class="n">' + two(no) + '</span> <a href="' + f + '">' + esc(e.title) + "</a>" + SEP + "Level " + e.level + (e.side ? SEP + "Side path" : "") + (e.isNew ? SEP + "<b>New</b>" : "") + SEP + "~" + readMin(lessons[e.id]) + " min</li>";
      });
      var qf = "q" + p.no + ".xhtml", qh = "", qn = 0;
      p.items.forEach(function (e) {
        var qs = qsOf(lessons[e.id]);
        if (!qs.length) return;
        qh += "<h2>" + esc(e.title) + "</h2><ul>";
        qs.forEach(function (q) { qn++; qh += "<li>\u2610 " + inline(q.q) + "</li>"; });
        qh += "</ul>";
      });
      if (qn) {
        files.push({ name: "OEBPS/" + qf, data: page("Your checks: " + p.name, '<div class="checks"><h1>Your checks' + SEP + esc(p.name) + "</h1>" + ornament(lk) + "<p>Answer these in IkoLearn to earn your cards and see why each answer is right.</p>" + qh + "</div>") });
        man += '<item id="q' + p.no + '" href="' + qf + '" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + "/>";
        spine += '<itemref idref="q' + p.no + '"/>';
        nav += '<li><a href="' + qf + '">Your checks</a></li>';
      }
      nav += "</ol></li>";
      toc += "</ol>";
    });
    /* each lesson ends with "Next: <next lesson>"; the last one points to the Glossary, or to the end page */
    var gl = glossary(parts, lessons), endF = gl.length ? "glossary.xhtml" : "colophon.xhtml", endT = gl.length ? "Glossary" : "Made with IkoLearn";
    seq.forEach(function (x, i) {
      var nx = seq[i + 1] ? { f: seq[i + 1].f, title: seq[i + 1].title } : { f: endF, title: endT };
      files.push({ name: "OEBPS/" + x.f, data: page(x.title, lessonBody(x.e, x.no, lessons[x.e.id], x.svg, x.pname, lk, cloud, x.pno, nx)) });
    });
    if (gl.length) {
      files.push({ name: "OEBPS/glossary.xhtml", data: page("Glossary", '<div class="gl"><h1 class="mid">Glossary</h1>' + ornament(lk) + "<dl>" + gl.map(function (g) { return "<dt>" + esc(g.term) + "</dt><dd>" + inline(g.def) + (g.from !== g.term ? " <i>(from " + esc(g.from) + ")</i>" : " <i>(from the lesson " + esc(g.from) + ")</i>") + "</dd>"; }).join("") + "</dl></div>") });
      man += '<item id="glossary" href="glossary.xhtml" media-type="application/xhtml+xml"' + (kd ? "" : ' properties="svg"') + "/>";
      spine += '<itemref idref="glossary"/>';
      nav += '<li><a href="glossary.xhtml">Glossary</a></li>';
    }
    nav += '<li><a href="colophon.xhtml">Made with IkoLearn</a></li>';
    spine += '<itemref idref="colophon"/>';
    files.push({ name: "OEBPS/contents.xhtml", data: page("Contents", '<div class="toc"><h1 class="mid">Contents</h1>' + ornament(lk) + (newN ? '<p class="mid">' + plural(newN, "new lesson", "new lessons") + " since your last book.</p>" : "") + (fresh.length ? '<p class="ph">New since your last book</p><ol>' + fresh.map(function (x) { return '<li><span class="n">' + two(x.no) + '</span> <a href="' + x.f + '">' + esc(x.title) + "</a>" + SEP + esc(x.part) + "</li>"; }).join("") + "</ol>" : "") + toc + "</div>") });
    files.push({ name: "OEBPS/colophon.xhtml", data: page("Made with IkoLearn", colophonBody(list.length, st.date, lk)) });
    var navDoc = page("Contents", '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + nav + '</ol></nav><nav epub:type="landmarks" hidden="hidden"><ol><li><a epub:type="cover" href="cover.xhtml">Cover</a></li><li><a epub:type="toc" href="contents.xhtml">Contents</a></li><li><a epub:type="bodymatter" href="intro.xhtml">Start</a></li></ol></nav>');
    if (kd) { if (KD.iko) artItem("iko.png", KD.iko); if (KD.orn) artItem("orn.png", KD.orn); }
    var opf = '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:identifier id="bookid">urn:uuid:' + esc(opts.id || "00000000-0000-4000-8000-000000000000") + "</dc:identifier><dc:title>" + esc(title) + "</dc:title><dc:language>en</dc:language>" +
      "<dc:creator>IkoLearn</dc:creator><dc:publisher>IkoLearn</dc:publisher><dc:description>" + esc(plural(list.length, "lesson", "lessons") + " from your IkoLearn cloud, " + st.date) + "</dc:description>" +
      '<meta property="dcterms:modified">' + st.modified + "</meta>" + (png.cover ? '<meta name="cover" content="cover-image"/>' : "") + "</metadata><manifest>" + man + "</manifest><spine>" + spine + "</spine></package>";
    var all = [
      { name: "mimetype", data: "application/epub+zip" },
      { name: "META-INF/container.xml", data: '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
      { name: "OEBPS/content.opf", data: opf }, { name: "OEBPS/nav.xhtml", data: navDoc }, { name: "OEBPS/style.css", data: cssOf(lk, kd) }
    ];
    if (png.cover) all.push({ name: "OEBPS/cover.png", data: png.cover });
    if (png.cloud) all.push({ name: "OEBPS/cloud.png", data: png.cloud });
    return { bytes: zip(all.concat(art, files), now), count: list.length, title: title, modified: st.modified, parts: parts.length, kindle: kd };
    }
  }


  /* ---------- Settings: the "Kindle-friendly (images as PNG)" checkbox, kept in one NEW key of its own ---------- */
  var KINDLE_KEY = "ikolearn.epub.kindle.v1";
  function kindleOn() { try { return typeof localStorage !== "undefined" && localStorage.getItem(KINDLE_KEY) === "1"; } catch { return false; } }
  function kindleBox(box) {
    var d = document, kl = d.createElement("label"), kc = d.createElement("input"), kh = d.createElement("p");
    kl.className = "fine epub-kindle"; kh.className = "hc-hint fine"; kh.textContent = "For Kindle, send this file via Send to Kindle.";
    kc.type = "checkbox"; kc.checked = kindleOn(); kc.id = "epub-kindle"; kl.htmlFor = "epub-kindle";
    kc.addEventListener("change", function () { try { if (kc.checked) localStorage.setItem(KINDLE_KEY, "1"); else localStorage.removeItem(KINDLE_KEY); } catch { /* holds for this visit */ } kh.hidden = !kc.checked; });
    kc.addEventListener("click", function (e) { e.stopPropagation(); });
    kl.appendChild(kc); kl.appendChild(d.createTextNode(" Kindle-friendly (images as PNG)"));
    kh.hidden = !kc.checked;
    box.appendChild(kl); box.appendChild(kh);
    /* "See how it reads": a link to the pocket e-reader demo, right after Download EPUB (and Share) in the same row */
    var dl = Array.prototype.filter.call(box.querySelectorAll("button"), function (b) { return b.textContent === "Download EPUB"; })[0];
    if (dl && dl.parentNode && !box.querySelector(".epub-reader")) {
      var a = d.createElement("a");
      a.className = "btn sm quiet epub-reader"; a.href = "/ikolearn/reader"; a.textContent = "See how it reads";
      dl.parentNode.appendChild(d.createTextNode(" ")); dl.parentNode.appendChild(a);
    }
    /* optional "Made for" line on the welcome page, kept in one NEW key of its own */
    var dl = d.createElement("label"), di = d.createElement("input");
    dl.className = "fine epub-ded"; dl.htmlFor = "epub-ded"; dl.appendChild(d.createTextNode("Made for (optional) "));
    di.type = "text"; di.id = "epub-ded"; di.maxLength = 60; di.placeholder = "a name"; di.autocomplete = "off"; di.value = dedication();
    di.addEventListener("change", function () { try { var v = di.value.replace(/\s+/g, " ").trim().slice(0, 60); if (v) localStorage.setItem(DED_KEY, v); else localStorage.removeItem(DED_KEY); } catch { /* holds for this visit */ } });
    di.addEventListener("click", function (e) { e.stopPropagation(); });
    dl.appendChild(di); box.appendChild(dl);
  }

  /* ---------- the book widget in the header, its quick EPUB sheet, and EPUB low in Settings (all added here: app.js untouched) ---------- */
  if (!node_ && typeof document !== "undefined" && root.location && /\/ikolearn\/?$/.test(root.location.pathname)) (function () {
    var d = document, EPUB_KEY = "ikolearn.epub.v1", sheet = null, opener = null, moT = 0;
    function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
    function who() { var c = cloud(); return String(localStorage.getItem("ikolearn.v1.name") || (c && c.name) || "").trim().toLowerCase() || "you"; }
    function cloud() { try { return C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); } catch { return null; } }
    function count() {
      var c = cloud(), l = read("ikolearn.v1.lessons");
      if (!c || !c.nodes) return 0;
      try { return eligible(c, l && typeof l === "object" ? l : {}).length; } catch { return 0; }
    }
    function summary() {
      var n = count(), s = read(EPUB_KEY), rec = s && s.learners && s.learners[who()];
      if (!n) return "No lessons yet. Open a topic to start one, then come back.";
      var all = n + (n === 1 ? " lesson" : " lessons");
      if (!rec) return all + " ready for your first EPUB.";
      var seen = {}, l = read("ikolearn.v1.lessons") || {}, ids = eligible(cloud(), l).map(function (e) { return e.id; });
      (rec.ids || []).forEach(function (i) { seen[i] = 1; });
      var k = ids.filter(function (i) { return !seen[i]; }).length;
      return k + (k === 1 ? " new lesson" : " new lessons") + " since your last EPUB (" + n + " in all).";
    }
    function uuid() {
      if (root.crypto && crypto.randomUUID) return crypto.randomUUID();
      var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
      return Array.prototype.map.call(b, function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    }
    /* the same book app.js makes from Settings: same keys, same stable id, same "new since last export" record */
    function build() {
      var c = cloud(), l = read("ikolearn.v1.lessons") || {}, data = { cloud: c, lessons: l }, s = read(EPUB_KEY);
      s = s && s.learners && typeof s.learners === "object" ? s : { learners: {} };
      var w = who(), rec = s.learners[w] || {}, g = function (k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
      var o = { id: rec.id || uuid(), now: Date.now(), look: { theme: g("ikolearn-theme"), font: g("ikolearn-font"), level: c && c.profile ? String(c.profile.band || "") : "" }, kindle: kindleOn() };
      return pngs(data, o).then(function (png) {
        o.png = png;
        var res = fromState(data, o);
        if (!res.bytes) return null;
        var s2 = read(EPUB_KEY); s2 = s2 && s2.learners && typeof s2.learners === "object" ? s2 : { learners: {} };
        s2.learners[w] = { id: o.id, ids: eligible(c, l).map(function (e) { return e.id; }), at: o.now, n: res.count };
        try { localStorage.setItem(EPUB_KEY, JSON.stringify(s2)); } catch { /* a full store: the file is already made */ }
        return res;
      });
    }
    function mk(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
    function style() {
      if (d.getElementById("epub-ui-css")) return;
      var s = mk("style"); s.id = "epub-ui-css";
      s.textContent = ".epub-book{position:relative;width:46px;height:56px;padding:0;border:0;background:none;cursor:pointer;flex:none;color:var(--ink)}" +
        ".epub-book svg{position:absolute;left:50%;bottom:5px;width:32px;height:42px;margin-left:-16px;overflow:visible}" +
        ".epub-book .eb-cover{fill:var(--sheet);stroke:var(--rule);stroke-width:1.2}.epub-book .eb-spine{fill:none;stroke:var(--soft);stroke-width:1.2}" +
        ".epub-book .eb-line{stroke:var(--soft);stroke-width:1.3;stroke-linecap:round}.epub-book .eb-mark{fill:var(--accent,var(--ink))}.epub-book .eb-txt{fill:var(--ink);font:700 7px system-ui,-apple-system,Segoe UI,Roboto,sans-serif}" +
        ".epub-book:hover .eb-cover,.epub-book:focus-visible .eb-cover,.epub-book[aria-expanded=true] .eb-cover{stroke:var(--ink)}" +
        ".epub-book:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:4px}" +
        ".epub-n{position:absolute;right:0;top:0;min-width:16px;padding:0 4px;border-radius:8px;background:var(--paper);border:1px solid var(--rule);font-size:11px;line-height:15px;color:var(--soft);z-index:1}" +
        ".epub-sheet{position:fixed;z-index:40;box-sizing:border-box;width:min(320px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;background:var(--paper);color:var(--ink);border:1px solid var(--rule);border-radius:14px;padding:12px 14px 14px;box-shadow:0 8px 28px rgba(var(--shadow-rgb),.16);font-family:var(--font-ui)}" +
        ".epub-sheet h2{margin:0 0 6px;font-size:17px}.epub-sheet p{margin:6px 0}.epub-sheet .epub-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}" +
        ".epub-sheet label{display:flex;align-items:center;gap:6px;min-height:36px}.epub-sheet .epub-ded input{flex:1;min-width:0;min-height:36px}" +
        ".epub-sheet .epub-x{position:absolute;top:6px;right:8px;min-width:36px;min-height:36px;border:0;background:none;color:var(--soft);font-size:20px;cursor:pointer}" +
        ".epub-back{display:none}" +
        "@media (max-width:699px){.epub-book{width:44px}.epub-back{display:block;position:fixed;inset:0;z-index:39;background:rgba(var(--shadow-rgb),.28)}" +
        ".epub-sheet{left:8px!important;right:8px;top:auto!important;bottom:calc(8px + env(safe-area-inset-bottom));width:auto;border-radius:16px}}" +
        ".settings-menu .epub-late{margin-top:4px}";
      d.head.appendChild(s);
    }
    var ICON = '<svg viewBox="0 0 32 42" aria-hidden="true" focusable="false"><path class="eb-cover" d="M4 2h25v38H6a3 3 0 0 1-3-3V2Z"/><path class="eb-spine" d="M7 2v38M3.5 35.5h25"/><path class="eb-mark" d="M21 2h4v9l-2-1.6L21 11Z"/><text class="eb-txt" x="18" y="27.5" text-anchor="middle" textLength="17" lengthAdjust="spacingAndGlyphs">EPUB</text></svg>';
    function paintBtn(b) {
      var n = count(), badge = b.querySelector(".epub-n");
      if (n && !badge) { badge = mk("span", "epub-n"); badge.setAttribute("aria-hidden", "true"); b.appendChild(badge); }
      if (!n && badge) badge.remove();
      if (n && badge.textContent !== String(n)) badge.textContent = String(n);
      var lab = n ? "Your book, " + n + (n === 1 ? " lesson" : " lessons") + ". Make your EPUB" : "Your book (no lessons yet). Make your EPUB";
      if (b.getAttribute("aria-label") !== lab) { b.setAttribute("aria-label", lab); b.title = n ? "Your book \u00b7 " + n : "Your book"; }
    }
    function mount() {
      var cloud = d.getElementById("cloud"), thumb = d.getElementById("thumb");
      var spots = [];
      var cd = d.getElementById("cloud-deck"); if (cd) spots.push([cd.parentNode, cd]);
      var md = thumb && thumb.parentNode.querySelector(":scope > .minideck"); if (thumb) spots.push([thumb.parentNode, md || thumb.nextSibling]);
      var on = cloud && !cloud.hidden;
      spots.forEach(function (sp) {
        var host = sp[0]; if (!host) return;
        var b = host.querySelector(":scope > .epub-book");
        if (b && b.nextSibling !== sp[1] && sp[1]) host.insertBefore(b, sp[1]);
        if (!b) {
          b = mk("button", "epub-book"); b.type = "button"; b.innerHTML = ICON;
          b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false");
          b.addEventListener("click", function (e) { e.stopPropagation(); if (sheet && opener === b) close(); else open(b); });
          host.insertBefore(b, sp[1]);
        }
        var home = host.classList.contains("top-r");
        b.hidden = on ? !home : home;
        paintBtn(b);
      });
    }
    function syncControls() {
      if (!sheet) return;
      sheet.querySelector(".epub-sum").textContent = summary();
      sheet.querySelector(".epub-k").checked = kindleOn();
      sheet.querySelector(".epub-kh").hidden = !kindleOn();
      var di = sheet.querySelector(".epub-d"); if (d.activeElement !== di) di.value = dedication();
    }
    function place() {
      if (!sheet || !opener) return;
      var r = opener.getBoundingClientRect();
      sheet.style.top = Math.round(r.bottom + 8) + "px";
      sheet.style.left = Math.round(Math.max(8, Math.min(root.innerWidth - sheet.offsetWidth - 8, r.right - sheet.offsetWidth))) + "px";
    }
    function close() {
      if (!sheet) return;
      sheet.remove(); var bk = d.querySelector(".epub-back"); if (bk) bk.remove();
      if (opener) { opener.setAttribute("aria-expanded", "false"); if (opener.isConnected && !opener.hidden) opener.focus(); }
      sheet = null; opener = null;
    }
    function open(b) {
      close(); style(); opener = b;
      var back = mk("div", "epub-back"); back.addEventListener("click", close); d.body.appendChild(back);
      sheet = mk("div", "epub-sheet"); sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-label", "Read on your e-reader");
      var x = mk("button", "epub-x", "\u00d7"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
      sheet.appendChild(x);
      sheet.appendChild(mk("h2", null, "Read on your e-reader"));
      sheet.appendChild(mk("p", "fine epub-sum"));
      var row = mk("p", "epub-row"), dl = mk("button", "btn sm primary", "Download EPUB"); dl.type = "button";
      var st = mk("p", "fine ct-status"); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite");
      var busy = false;
      dl.addEventListener("click", function () {
        if (busy) return; busy = true; st.textContent = "Making your book\u2026";
        build().then(function (res) {
          if (!res) { st.textContent = "No lessons yet. Open a topic to start one, then come back."; return; }
          var blob = new Blob([res.bytes], { type: "application/epub+zip" }), name = res.kindle ? "ikolearn-kindle.epub" : "ikolearn.epub", size = (res.bytes.length / 1048576).toFixed(1) + " MB";
          var url = URL.createObjectURL(blob), a = mk("a");
          a.setAttribute("href", url); a.download = name; a.hidden = true; a.className = "epub-dl";
          d.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
          st.textContent = "Saved " + name + ": " + res.count + (res.count === 1 ? " lesson" : " lessons") + ", " + size + ".";
        }).catch(function () { st.textContent = "Couldn't make the EPUB just now."; }).then(function () { busy = false; syncControls(); badges(); });
      });
      row.appendChild(dl);
      var see = mk("a", "btn sm quiet epub-reader", "See how it reads"); see.href = "/ikolearn/reader"; row.appendChild(see);
      sheet.appendChild(row);
      var kl = mk("label", "fine"), kc = mk("input", "epub-k"), kh = mk("p", "hc-hint fine epub-kh", "For Kindle, send this file via Send to Kindle.");
      kc.type = "checkbox";
      kc.addEventListener("change", function () { try { if (kc.checked) localStorage.setItem(KINDLE_KEY, "1"); else localStorage.removeItem(KINDLE_KEY); } catch { /* holds for this visit */ } kh.hidden = !kc.checked; var sc = d.getElementById("epub-kindle"); if (sc && sc.checked !== kc.checked) { sc.checked = kc.checked; sc.dispatchEvent(new Event("change")); } });
      kl.appendChild(kc); kl.appendChild(d.createTextNode("Kindle-friendly (images as PNG)"));
      sheet.appendChild(kl); sheet.appendChild(kh);
      var dl2 = mk("label", "fine epub-ded"), di = mk("input", "epub-d");
      dl2.appendChild(d.createTextNode("Made for (optional) "));
      di.type = "text"; di.maxLength = 60; di.placeholder = "a name"; di.autocomplete = "off";
      di.addEventListener("change", function () { try { var v = di.value.replace(/\s+/g, " ").trim().slice(0, 60); if (v) localStorage.setItem(DED_KEY, v); else localStorage.removeItem(DED_KEY); } catch { /* holds for this visit */ } var sd = d.getElementById("epub-ded"); if (sd) sd.value = dedication(); });
      dl2.appendChild(di); sheet.appendChild(dl2);
      sheet.appendChild(st);
      d.body.appendChild(sheet);
      b.setAttribute("aria-expanded", "true");
      syncControls(); place();
      dl.focus();
    }
    d.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet) { e.stopPropagation(); close(); } }, true);
    d.addEventListener("click", function (e) { if (sheet && !sheet.contains(e.target) && !(opener && opener.contains(e.target)) && !(e.target.closest && e.target.closest(".epub-back, a.epub-dl"))) close(); /* the download's own link click is not an outside click */ }, true);
    root.addEventListener("resize", function () { place(); mount(); });
    /* Settings: the EPUB section sits low, right before "About" (the header book widget is the main way in); Book suggestions follows it. Nodes are moved, never rebuilt, so the other panels keep their listeners. */
    function forefront() {
      var s = d.getElementById("settings-menu"); if (!s) return;
      var hs = s.querySelectorAll("p.hc-ph"), h = null, about = null;
      for (var i = 0; i < hs.length; i++) { if (hs[i].textContent === "Read on your e-reader") h = hs[i]; if (!about && hs[i].textContent === "About") about = hs[i]; }
      if (!h || !about || h === about) return;
      var nodes = [h], n = h.nextSibling;
      while (n && !(n.nodeType === 1 && n.classList.contains("hc-ph"))) { nodes.push(n); n = n.nextSibling; }
      if (n && n !== about && n.classList.contains("bk-toggle")) { nodes.push(n); n = n.nextSibling; while (n && !(n.nodeType === 1 && n.classList.contains("hc-ph"))) { nodes.push(n); n = n.nextSibling; } }
      h.classList.remove("epub-first"); h.classList.add("epub-late");
      if (n === about) return; /* already right before About */
      nodes.forEach(function (x) { s.insertBefore(x, about); });
    }
    function badges() { d.querySelectorAll(".epub-book").forEach(paintBtn); if (sheet) sheet.querySelector(".epub-sum").textContent = summary(); }
    /* header polish: tiny captions under the cloud and deck widgets, and the Settings burger kept at the far right of every screen */
    function hstyle() {
      if (d.getElementById("epub-hdr-css")) return;
      var s = mk("style"); s.id = "epub-hdr-css";
      s.textContent = ".hdr-cap{position:absolute;font:600 9px/10px var(--font-ui,system-ui,sans-serif);letter-spacing:.02em;color:var(--soft);text-align:center;white-space:nowrap;pointer-events:none}" +
        ".top-r,.bar-r{position:relative}" +
        ".top-r{padding-bottom:13px}#chat > .bar > .bar-r{padding-bottom:12px}#chat > .bar:has(> .bar-r > .hdr-cap){padding-bottom:13px}" +
        ".top-r > .burger,.bar-r > .hdr-burger{margin-left:2px}" +
        ".hdr-burger[hidden]{display:none}" +
        "#settings-menu.hdr-float{position:fixed;z-index:30;top:calc(62px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right))}" +
        "@media (max-width:699px){.bar-r{gap:8px}.hdr-cap{font-size:8.5px}.top-r > .burger,.bar-r > .hdr-burger{margin-left:0}}";
      d.head.appendChild(s);
    }
    function cap(host, target, key, text) {
      var c = host.querySelector(':scope > .hdr-cap[data-for="' + key + '"]');
      var show = target && target.getClientRects().length && (cloudShown() ? !!target.closest("#cloud") : !target.closest("#cloud"));
      if (!show) { if (c) c.remove(); return; }
      if (!c) { c = mk("span", "hdr-cap", text); c.setAttribute("data-for", key); c.setAttribute("aria-hidden", "true"); host.appendChild(c); }
      var hr = host.getBoundingClientRect(), tr = target.getBoundingClientRect();
      var left = Math.round(tr.left - hr.left + tr.width / 2 - c.offsetWidth / 2) + "px", top = Math.round(tr.bottom - hr.top + 1) + "px";
      if (c.style.left !== left) c.style.left = left;
      if (c.style.top !== top) c.style.top = top;
    }
    var burger = null;
    function settingsMenu() { return d.getElementById("settings-menu"); }
    function cloudShown() { var c = d.getElementById("cloud"); return !!(c && !c.hidden); }
    function floatMenu() {
      var m = settingsMenu(), c = d.getElementById("cloud"); if (!m || !c) return;
      if (!cloudShown() && !m.hidden) { if (m.parentNode !== d.body) d.body.appendChild(m); m.classList.add("hdr-float"); }
      else if (m.parentNode !== c || m.classList.contains("hdr-float")) { m.classList.remove("hdr-float"); if (m.parentNode !== c) c.appendChild(m); }
    }
    function syncBurger() {
      var sb = d.getElementById("settings-btn"), bar = d.querySelector("#chat > .bar > .bar-r");
      if (!sb || !bar) return;
      if (sb.nextSibling) sb.parentNode.appendChild(sb); /* far right of the cloud header */
      if (!burger) {
        burger = sb.cloneNode(true); burger.removeAttribute("id"); burger.classList.add("hdr-burger");
        burger.addEventListener("pointerdown", function (e) { e.stopPropagation(); }); /* else the outside-close on pointerdown shuts the menu before the click toggles it */
        burger.addEventListener("click", function (e) {
          e.stopPropagation();
          sb.click();
          floatMenu();
          burger.setAttribute("aria-expanded", sb.getAttribute("aria-expanded") || "false");
        });
      }
      if (bar.lastElementChild !== burger) bar.appendChild(burger);
      var hide = cloudShown();
      if (burger.hidden !== hide) burger.hidden = hide;
      var ex = sb.getAttribute("aria-expanded") || "false";
      if (burger.getAttribute("aria-expanded") !== ex) burger.setAttribute("aria-expanded", ex);
      floatMenu();
    }
    function header() {
      hstyle();
      var tr = d.querySelector("#cloud .top-r"), br = d.querySelector("#chat > .bar > .bar-r");
      if (tr) cap(tr, d.getElementById("cloud-deck"), "deck", "YourDeck");
      if (br) { cap(br, d.getElementById("thumb"), "cloud", "IkoCloud"); cap(br, br.querySelector(":scope > .minideck"), "deck", "YourDeck"); }
      syncBurger();
    }
    d.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#settings-btn, .hdr-burger")) setTimeout(function () { try { syncBurger(); } catch (x) { /* never break the page */ } }, 0); }, true);
    d.addEventListener("keydown", function (e) { if (e.key === "Escape") setTimeout(function () { try { syncBurger(); if (burger && !burger.hidden && d.activeElement === d.getElementById("settings-btn")) burger.focus(); } catch (x) { /* never break the page */ } }, 0); }, true);
    function tick() { moT = 0; try { style(); mount(); forefront(); header(); } catch (e) { /* never break the page */ } }
    d.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#settings-btn")) setTimeout(forefront, 0); }, true); /* move it before the menu paints */
    function start() {
      if (root.MutationObserver && d.body) new MutationObserver(function () { forefront(); if (!moT) moT = setTimeout(tick, 80); } /* the move runs at once, before the menu is painted */).observe(d.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
      tick();
    }
    if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start); else start();
  })();


  var api = { fromState: fromState, pngs: pngs, kindleOn: kindleOn, kindleBox: kindleBox, eligible: eligible, zip: zip, crc32: crc32 };
  if (node_) module.exports = api;
  else root.IkoEpub = api;
})(typeof window !== "undefined" ? window : globalThis);
