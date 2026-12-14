/*
 * IkoLearn EPUB (IkoEpub): the learner's lessons as one EPUB 3 book, made in the browser from what is already on this
 * device (0 calls, no server, no account). Plain e-ink friendly XHTML, one small stylesheet, no script, no embedded fonts
 * (the reader's own font and size apply; sizes are in em and no text colour is forced).
 *
 *   IkoEpub.fromState({ cloud, lessons }, { id, now, png, ok }) -> { bytes, count, title, modified }   (count 0: nothing to read yet)
 *   IkoEpub.pngs({ cloud, lessons }, { now, ok })               -> Promise<{ cover, cloud }>  PNG bytes of the cover and of the
 *                                                                  "Your cloud" page (SVG drawn on a canvas, grayscale, 16 levels, so
 *                                                                  each stays small); {} where there is no canvas: the book then
 *                                                                  carries those two pictures as inline SVG instead
 *   IkoEpub.eligible(cloud, lessons)                            -> the topics that go in the book, in reading order
 *   IkoEpub.zip(files)                                          -> Uint8Array (STORE, CRC-32; files[0] is written first)
 *
 * Layout: mimetype (first, stored, no extra field), META-INF/container.xml, OEBPS/content.opf, nav.xhtml, style.css,
 * cover.xhtml (+ cover.png), intro.xhtml (how to use the book with IkoLearn), cloud.xhtml (+ cloud.png), then one
 * l<N>.xhtml per lesson, grouped by subject in the contents. A chapter opens with a vector close-up of its topic, drawn
 * from the cloud's own layout and colours (IkoCloud.layout / colorOf); it ends with a callout holding the lesson's check
 * questions (no answers: those are answered back in IkoLearn, which is where the card is earned) and a link to IkoLearn
 * (the app has no per-lesson deep link yet). The identifier is the caller's stable per-learner UUID; dcterms:modified and the
 * title change on every export. Pure apart from TextEncoder and, for pngs(), a canvas.
 */
(function (root) {
  "use strict";
  /* eslint-disable @typescript-eslint/no-require-imports -- UMD: Node tests load the modules, the browser has globals */
  var node_ = typeof module !== "undefined" && module.exports;
  var L = node_ ? require("./lesson.js") : root.IkoLesson;
  var C = node_ ? require("./cloud-model.js") : root.IkoCloud;
  /* eslint-enable @typescript-eslint/no-require-imports */
  var HOME = "https://ikosagon.com/ikolearn";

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

  /* ---------- pictures: the cloud's own layout and colours, as SVG ---------- */
  /* IkoLearn's own palette (styles.css :root) and Iko the guide (the iko-pebble svg in index.html), at fixed colours so it reads in grayscale */
  var PAPER = "#f3ead8", SOFT = "#5f4e3c", INK = "#2b2118", RULE = "#d8c9ac";
  function iko(w) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 56" width="' + w + '" height="' + Math.round(w * 56 / 64) + '" role="img"><title>Iko</title><path d="M32 4C49 4 60 14 60 29C60 44 48 52 31 52C15 52 4 44 4 30C4 15 16 4 32 4Z" fill="#e8dabd" stroke="#8f7754" stroke-width="1.8"/><path d="M17 15C21 11 26 10 30 10" fill="none" stroke="#fbf6ea" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="28" r="2.4" fill="#3b2e22"/><circle cx="40" cy="28" r="2.4" fill="#3b2e22"/><path d="M28 36Q32 39 36 36" fill="none" stroke="#3b2e22" stroke-width="1.8" stroke-linecap="round"/></svg>';
  }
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
  function dot(cloud, n, xy, r, bold) {
    var ghost = n.ghost;
    return '<circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="' + ro(r) + '" fill="' + (ghost ? "#fff" : esc(C.colorOf(cloud, n))) + '" stroke="#222" stroke-width="' + (bold ? 2.4 : 1.2) + '"' + (ghost ? ' stroke-dasharray="2 2"' : "") + "/>";
  }
  /* the whole cloud: every connection and topic, the topics with a lesson in the book drawn large, the subjects named */
  function cloudSvg(cloud, have, pts, w, h, o) {
    var nodes = cloud.nodes || {}, ids = Object.keys(nodes), at = fit(pts, ids.concat(["root"]), w, h, o.pad), g = "", d = "";
    ids.forEach(function (id) { var n = nodes[id], a = pts[n.parent || "root"], b = pts[id]; if (!a || !b) return; var p = at(a), q = at(b); d += "M" + p[0] + " " + p[1] + "L" + q[0] + " " + q[1]; });
    g += '<path d="' + d + '" fill="none" stroke="#777" stroke-width="' + o.line + '"/>';
    ids.sort(function (a, b) { return pts[a].z - pts[b].z; });
    ids.forEach(function (id) {
      var n = nodes[id], p = pts[id], r = (have[id] ? o.big : o.small) * (1 + 0.22 * Math.max(-1, Math.min(1, p.z)));
      g += dot(cloud, n, at(p), r, have[id]);
    });
    ids.forEach(function (id) {
      var n = nodes[id], xy = at(pts[id]);
      if (n.parent || n.ghost) return;
      g += '<text x="' + xy[0] + '" y="' + ro(xy[1] + o.big + o.font) + '" text-anchor="middle" font-family="Georgia,serif" font-size="' + o.font + '" fill="#111" stroke="#fff" stroke-width="' + ro(o.font / 4) + '" paint-order="stroke">' + esc(cut(n.label, 18)) + "</text>";
    });
    return g;
  }
  function svgOpen(w, h, extra) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + " " + h + '"' + (extra || "") + ">"; }
  /* the cover: the cloud inside a double rule, the title above, the count and the date below */
  function coverSvg(cloud, have, pts, count, dateText) {
    var W = 1200, H = 1600;
    return svgOpen(W, H, ' width="' + W + '" height="' + H + '"') + '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>' +
      '<rect x="40" y="40" width="1120" height="1520" rx="28" fill="none" stroke="' + INK + '" stroke-width="4"/><rect x="58" y="58" width="1084" height="1484" rx="20" fill="none" stroke="' + RULE + '" stroke-width="2"/>' +
      '<g transform="translate(0,260)">' + cloudSvg(cloud, have, pts, W, 1000, { pad: 110, big: 15, small: 5, line: 1.4, font: 26 }) + "</g>" +
      '<text x="600" y="235" text-anchor="middle" font-family="Georgia,serif" font-size="150" font-weight="bold" fill="' + INK + '">IkoLearn</text>' +
      '<path d="M300 1325c60-30 100-30 150 0s100 30 150 0 100-30 150 0" fill="none" stroke="' + SOFT + '" stroke-width="5" stroke-linecap="round"/>' +
      '<g transform="translate(86,1340) scale(2.2)">' + iko(64).replace(/^<svg[^>]*>/, "").replace(/<title>.*?<\/title>/, "").replace(/<\/svg>$/, "") + "</g>" +
      '<text x="600" y="1415" text-anchor="middle" font-family="Georgia,serif" font-size="64" fill="' + INK + '">' + count + (count === 1 ? " lesson" : " lessons") + "</text>" +
      '<text x="600" y="1485" text-anchor="middle" font-family="Georgia,serif" font-size="44" fill="' + SOFT + '">' + esc(dateText) + '</text><text x="600" y="1530" text-anchor="middle" font-family="Georgia,serif" font-size="30" fill="' + SOFT + '">free learning, no account needed, guided by Iko</text></svg>';
  }
  function cloudPageSvg(cloud, have, pts) {
    var W = 1200, H = 1400;
    return svgOpen(W, H, ' width="' + W + '" height="' + H + '"') + '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>' + cloudSvg(cloud, have, pts, W, H, { pad: 70, big: 13, small: 4.5, line: 1.2, font: 24 }) + "</svg>";
  }
  /* a close-up of one topic: it, its parent, its siblings and its children (a few of each), from the cloud's layout.
     Vector, high contrast, no script; the <title> is its text alternative. */
  function closeUp(cloud, id, pts) {
    var nodes = cloud.nodes, n = nodes[id], W = 360, H = 170, ids = [id], kids = [], sibs = [];
    Object.keys(nodes).forEach(function (k) {
      var m = nodes[k];
      if (m.parent === id && kids.length < 6) kids.push(k);
      else if (n.parent && m.parent === n.parent && k !== id && sibs.length < 4) sibs.push(k);
    });
    if (n.parent) ids.push(n.parent);
    ids = ids.concat(kids, sibs);
    var at = fit(pts, ids, W, H, 34), g = "", near = sibs.concat(kids, n.parent ? [n.parent] : []);
    function line(a, b) { var p = at(pts[a]), q = at(pts[b]); return '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="#555" stroke-width="1.6"/>'; }
    if (n.parent) { g += line(n.parent, id); sibs.forEach(function (k) { g += line(n.parent, k); }); }
    kids.forEach(function (k) { g += line(id, k); });
    function lab(k, bold) { var xy = at(pts[k]); return '<text x="' + xy[0] + '" y="' + ro(xy[1] + (bold ? 28 : 19)) + '" text-anchor="middle" font-family="Georgia,serif" font-size="' + (bold ? 13 : 10.5) + '" fill="#111"' + (bold ? ' font-weight="bold"' : "") + ' stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(cut(nodes[k].label, bold ? 28 : 15)) + "</text>"; }
    near.forEach(function (k) { g += dot(cloud, nodes[k], at(pts[k]), 6, false); });
    g += dot(cloud, n, at(pts[id]), 13, true);
    near.forEach(function (k) { g += lab(k, false); });
    g += lab(id, true);
    return svgOpen(W, H, ' width="100%" role="img"') + "<title>" + esc("Close-up of " + n.label + " in your cloud") + '</title><rect width="' + W + '" height="' + H + '" fill="#fff" stroke="#222" stroke-width="1.5"/>' + g + "</svg>";
  }

  /* IkoLearn's look (styles.css): serif body in the reader's own font, 600-weight tight headings, a small-caps level pill, rounded cards.
     Sizes are em; only borders carry IkoLearn's ink and rule colours, text keeps the reader's. */
  var CSS = "body{line-height:1.5;margin:0 .5em}h1{font-size:1.65em;font-weight:600;letter-spacing:-.01em;line-height:1.15;margin:.3em 0}h2{font-size:1.15em;font-weight:600;line-height:1.2;margin:1.2em 0 .3em}" +
    "p{margin:.55em 0}ol,ul{margin:.4em 0 .4em 1.3em;padding:0}li{margin:.3em 0}pre{white-space:pre-wrap;font-family:monospace;font-size:.9em;border:1px solid " + SOFT + ";border-radius:.6em;padding:.4em;margin:.6em 0}code{font-family:monospace}" +
    ".num{font-size:3.4em;line-height:1;margin:.3em 0 0;font-weight:600}.lab{margin:.3em 0}.pill{display:inline-block;font-family:'Avenir Next',Avenir,Futura,sans-serif;font-variant:small-caps;letter-spacing:.1em;font-size:.85em;border:1px solid " + SOFT + ";border-radius:999px;padding:.05em .8em}" +
    "hr{border:0;border-top:1px solid " + RULE + ";margin:1em 0}figure{margin:.8em 0;padding:0;text-align:center}figure img,figure svg{max-width:100%;height:auto}figcaption{font-size:.85em;margin-top:.3em}" +
    ".check{border:2px solid " + INK + ";border-radius:.7em;padding:.4em .9em .7em;margin:1.6em 0 .5em}.check h2{margin-top:.3em;font-variant:small-caps;letter-spacing:.08em}.check ul{list-style:none;margin-left:.3em}.check svg{vertical-align:middle;margin-right:.4em}" +
    ".go{border-top:1px solid " + RULE + ";margin:.8em 0 0;padding-top:.6em}.step{margin:.9em 0;border:1px solid " + RULE + ";border-radius:.7em;padding:.1em .8em}.step b{font-size:1.15em}.cov{margin:0;text-align:center}.cov img{max-width:100%;max-height:100%}.mid{text-align:center}";

  function page(title, body) {
    return '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>' +
      esc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>' + body + "</body></html>";
  }

  function goLine() { return '<p class="go">Ready? <a href="' + HOME + '">Take the learning check and earn your card</a> in IkoLearn.</p>'; }
  /* one lesson as the body of a chapter: opener (number, label, close-up), the teaching, then the callout with the questions */
  function lessonBody(e, no, les, svg) {
    var p = L.parse(les.text), h = '<p class="num">' + two(no) + '</p><p class="lab"><span class="pill">' + esc((e.trail || e.group).replace(/ > /g, " \u203A ")) + "</span></p><h1>" + esc(e.title) + "</h1>" + (svg ? "<figure>" + svg + "</figure>" : "") + "<hr/>";
    p.intro.forEach(function (t) { h += item("p", t); });
    (p.explain || []).forEach(function (t) { h += item("p", t); });
    if (p.steps.length) {
      h += "<h2>" + (p.explain && p.explain.length ? "How to do it" : "Step by step") + "</h2><ol>";
      p.steps.forEach(function (t) { h += t && t.code != null ? "<li>" + item("p", t) + "</li>" : item("li", t); });
      h += "</ol>";
    }
    if (p.example.length) { h += "<h2>Worked example</h2>"; p.example.forEach(function (t) { h += item("p", t); }); }
    if (les.key) h += "<h2>Key idea</h2><p>" + inline(les.key) + "</p>";
    if (p.next) h += "<h2>What next</h2>" + item("p", p.next);
    var qs = (Array.isArray(les.qs) ? les.qs : []).filter(function (q) { return q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length >= 2; }).slice(0, 3);
    h += '<div class="check"><h2>' + iko(30) + "Learning check</h2>";
    if (qs.length) qs.forEach(function (q, i) {
      h += "<p><b>" + (i + 1) + ".</b> " + inline(q.q) + "</p>" + (q.code ? "<pre><code>" + esc(q.code) + "</code></pre>" : "") + "<ul>";
      q.options.forEach(function (o, j) { h += "<li>" + String.fromCharCode(65 + j) + ". " + inline(o) + "</li>"; });
      h += "</ul>";
    });
    else if (p.check) h += item("p", p.check);
    return h + goLine() + "</div>";
  }

  function introBody(count, dateText) {
    return '<p class="mid">' + iko(96) + '</p><h1 class="mid">Read here, earn in IkoLearn</h1>' +
      '<p class="mid">Hi, I\'m Iko. This book has ' + count + (count === 1 ? " lesson" : " lessons") + " from your IkoLearn cloud, as of " + esc(dateText) + ".</p><hr/>" +
      '<div class="step"><p class="num">1</p><p><b>Read</b> a lesson here, anywhere, with no screen glare and no connection.</p></div>' +
      '<div class="step"><p class="num">2</p><p><b>Come back</b> to IkoLearn at <a href="' + HOME + '">ikosagon.com/ikolearn</a> and take that lesson\'s learning check.</p></div>' +
      '<div class="step"><p class="num">3</p><p><b>Earn the card.</b> Passing the check is what adds the card to your deck. Reading alone doesn\'t.</p></div><hr/>' +
      "<p>Learn something new? Open IkoLearn, go to Settings, and use Read on your e-reader to download a fresh copy. It keeps the same book identity, so your reader treats it as an update.</p>" +
      "<p>Your lessons stay on your device. This file was made in your browser and nothing was sent anywhere.</p>";
  }

  function colophonBody(count, dateText) {
    return '<p class="mid">' + iko(80) + '</p><h1 class="mid">Made with IkoLearn</h1><p class="mid"><span class="pill">free \u00B7 no account needed \u00B7 guided by Iko</span></p><hr/>' +
      '<p class="mid">' + count + (count === 1 ? " lesson" : " lessons") + ", exported " + esc(dateText) + ".</p>" +
      '<p class="mid">Your learning cloud grows around your name, on your device. Come back any time:</p><p class="mid"><a href="' + HOME + '">ikosagon.com/ikolearn</a></p>';
  }

  /* the topics that have a whole lesson, by subject then trail, in reading order -> [{ id, title, group, trail }] */
  function eligible(cloud, lessons) {
    var nodes = (cloud && cloud.nodes) || {}, out = [];
    Object.keys(lessons || {}).forEach(function (id) {
      var les = lessons[id], n = nodes[id], chain = [], seen = {}, c = n;
      if (!n || !les || typeof les.text !== "string" || !les.text.trim()) return;
      while (c && !seen[c.id]) { seen[c.id] = 1; chain.unshift(c.label); c = c.parent ? nodes[c.parent] : null; }
      out.push({ id: id, title: n.label, group: chain[0] || n.label, trail: chain.slice(0, -1).join(" > "), key: chain.join(" > ").toLowerCase() });
    });
    out.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
    return out;
  }
  function stamp(now) {
    var d = new Date(now || Date.now());
    return { date: d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), modified: d.toISOString().replace(/\.\d+Z$/, "Z") };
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
  /* -> Promise<{ cover, cloud }> (a missing key: that picture couldn't be drawn here) */
  function pngs(data, opts) {
    opts = opts || {};
    var list = listOf(data, opts), have = haveOf(list), st = stamp(opts.now), pts = project(C.layout(data.cloud));
    if (typeof document === "undefined" || !list.length) return Promise.resolve({});
    return Promise.all([rasterize(coverSvg(data.cloud, have, pts, list.length, st.date), 1200, 1600), rasterize(cloudPageSvg(data.cloud, have, pts), 1200, 1400)]).then(function (r) {
      var out = {};
      if (r[0]) out.cover = r[0];
      if (r[1]) out.cloud = r[1];
      return out;
    });
  }

  /* data: { cloud, lessons }; opts: { id: stable UUID, now: ms, ok(id, lesson): optional filter, png: { cover, cloud } from pngs() } */
  function fromState(data, opts) {
    opts = opts || {};
    var now = opts.now || Date.now(), st = stamp(now), png = opts.png || {}, list = listOf(data, opts), cloud = data.cloud;
    var title = "IkoLearn \u2013 " + list.length + (list.length === 1 ? " lesson" : " lessons") + " \u2013 " + st.date;
    if (!list.length) return { bytes: null, count: 0, title: title, modified: st.modified };
    var have = haveOf(list), pts = project(C.layout(cloud)), nodes = cloud.nodes || {}, topics = 0, subjects = 0;
    Object.keys(nodes).forEach(function (k) { if (!nodes[k].ghost) { topics++; if (!nodes[k].parent) subjects++; } });
    var files = [], man = '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>' +
      '<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"' + (png.cover ? "" : ' properties="svg"') + '/><item id="intro" href="intro.xhtml" media-type="application/xhtml+xml" properties="svg"/><item id="colophon" href="colophon.xhtml" media-type="application/xhtml+xml" properties="svg"/>' +
      '<item id="cloud" href="cloud.xhtml" media-type="application/xhtml+xml"' + (png.cloud ? "" : ' properties="svg"') + "/>";
    if (png.cover) man += '<item id="cover-image" href="cover.png" media-type="image/png" properties="cover-image"/>';
    if (png.cloud) man += '<item id="cloud-image" href="cloud.png" media-type="image/png"/>';
    var spine = '<itemref idref="cover"/><itemref idref="intro"/><itemref idref="cloud"/>', nav = '<li><a href="intro.xhtml">Read here, earn in IkoLearn</a></li><li><a href="cloud.xhtml">Your cloud</a></li>', last = null;
    var coverPic = png.cover ? '<img src="cover.png" alt="IkoLearn cover: your cloud, ' + list.length + ' lessons, ' + st.date + '"/>' : coverSvg(cloud, have, pts, list.length, st.date);
    var cap = "Your cloud on " + st.date + ": " + list.length + (list.length === 1 ? " lesson" : " lessons") + " in this book, " + topics + (topics === 1 ? " topic" : " topics") + " across " + subjects + (subjects === 1 ? " subject" : " subjects") + ". Large dots have a chapter here.";
    var cloudPic = png.cloud ? '<img src="cloud.png" alt="' + esc("Your IkoLearn cloud: " + topics + " topics") + '"/>' : cloudPageSvg(cloud, have, pts);
    files.push({ name: "OEBPS/cover.xhtml", data: page("Cover", '<div class="cov">' + coverPic + "</div>") });
    files.push({ name: "OEBPS/intro.xhtml", data: page("Read here, earn in IkoLearn", introBody(list.length, st.date)) });
    files.push({ name: "OEBPS/cloud.xhtml", data: page("Your cloud", "<h1>Your cloud</h1><figure>" + cloudPic + "<figcaption>" + esc(cap) + "</figcaption></figure>") });
    list.forEach(function (e, i) {
      var f = "l" + (i + 1) + ".xhtml";
      files.push({ name: "OEBPS/" + f, data: page(e.title, lessonBody(e, i + 1, data.lessons[e.id], closeUp(cloud, e.id, pts))) });
      man += '<item id="l' + (i + 1) + '" href="' + f + '" media-type="application/xhtml+xml" properties="svg"/>';
      spine += '<itemref idref="l' + (i + 1) + '"/>';
      if (e.group !== last) { nav += (last === null ? "" : "</ol></li>") + "<li><span>" + esc(e.group) + "</span><ol>"; last = e.group; }
      nav += '<li><a href="' + f + '">' + esc(e.title) + "</a></li>";
    });
    nav += '</ol></li><li><a href="colophon.xhtml">Made with IkoLearn</a></li>';
    spine += '<itemref idref="colophon"/>';
    files.push({ name: "OEBPS/colophon.xhtml", data: page("Made with IkoLearn", colophonBody(list.length, st.date)) });
    var navDoc = page("Contents", '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + nav + '</ol></nav><nav epub:type="landmarks" hidden="hidden"><ol><li><a epub:type="cover" href="cover.xhtml">Cover</a></li><li><a epub:type="bodymatter" href="intro.xhtml">Start</a></li></ol></nav>');
    var opf = '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:identifier id="bookid">urn:uuid:' + esc(opts.id || "00000000-0000-4000-8000-000000000000") + "</dc:identifier><dc:title>" + esc(title) + "</dc:title><dc:language>en</dc:language>" +
      "<dc:creator>IkoLearn</dc:creator><dc:publisher>IkoLearn</dc:publisher><dc:description>" + esc(list.length + " lessons from your IkoLearn cloud, exported " + st.date) + "</dc:description>" +
      '<meta property="dcterms:modified">' + st.modified + "</meta>" + (png.cover ? '<meta name="cover" content="cover-image"/>' : "") + "</metadata><manifest>" + man + "</manifest><spine>" + spine + "</spine></package>";
    var all = [
      { name: "mimetype", data: "application/epub+zip" },
      { name: "META-INF/container.xml", data: '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
      { name: "OEBPS/content.opf", data: opf }, { name: "OEBPS/nav.xhtml", data: navDoc }, { name: "OEBPS/style.css", data: CSS }
    ];
    if (png.cover) all.push({ name: "OEBPS/cover.png", data: png.cover });
    if (png.cloud) all.push({ name: "OEBPS/cloud.png", data: png.cloud });
    return { bytes: zip(all.concat(files), now), count: list.length, title: title, modified: st.modified };
  }

  var api = { fromState: fromState, pngs: pngs, eligible: eligible, zip: zip, crc32: crc32 };
  if (node_) module.exports = api;
  else root.IkoEpub = api;
})(typeof window !== "undefined" ? window : globalThis);
