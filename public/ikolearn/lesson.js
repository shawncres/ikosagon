/*
 * IkoLearn lessons: parses the tagged lesson text the server streams (INTRO / EXPLAIN / STEP / EXAMPLE / CHECK / ANSWER / NEXT)
 * and renders the teaching half of a calm lesson ("Learn"); the app renders the questions after it ("Check yourself"). A fenced
 * block is a quiet monospace listing: code, or a plain diagram when the language is text, diagram or fig. Works on partial text
 * while it streams. No DOM needed for parsing, so the check script can test it in Node (module.exports); the browser gets window.IkoLesson.
 */
(function (root) {
  "use strict";

  var TAGS = { intro: "intro", explain: "explain", step: "steps", example: "example", check: "check", answer: "answer", next: "next", why: "why" };
  var TAG_RE = /^\s*(?:[-*•]\s*)?(?:\d+[.)]\s*)?(intro|explain|step|example|check|answer|next|why)\s*(?:\d+)?\s*[:.-]\s*/i;

  /*
   * Code (PR 107): a fenced block (```lang ... ```) is kept exactly, indentation and line breaks, as { code, lang } in the
   * section it follows (a string section's code goes with the worked example); while streaming, an open block shows
   * what has arrived. Single backticks stay in the text and render as inline code. Nothing is ever parsed as HTML.
   */
  /* An all-caps WORD: (5+ letters) that is one typo away from a tag of 5+ letters (a wrong, missing or extra letter, or
     two adjacent letters swapped) reads as that tag: "EXPSAIN:" is EXPLAIN. NEXT and STEP are left out, because real
     words sit one edit from them (TEXT:, NEST:, STOP:), and a 4-letter prefix is never corrected (INTO:). */
  function typoTag(line) {
    var t = /^([A-Z]{5,9}):\s*/.exec(line), hit;
    t && "intro explain example check answer".replace(/[a-z]+/g, function (k) {
      for (var w = t[1], g = k.toUpperCase(), i = 0, j = 0, s = 0; (w[i] || g[j]) && s < 2;) w[i] === g[j] ? (i++, j++) : (s++, w.length > g.length ? i++ : g.length > w.length ? j++ : w[i] === g[j + 1] && w[i + 1] === g[j] ? (i += 2, j += 2) : (i++, j++));
      if (s === 1) hit = k;
    });
    return hit ? [t[0], hit] : null;
  }
  var FENCE = /^\s*```\s*([A-Za-z0-9+#._-]{0,24})\s*$/;
  /* -> { intro: [], explain: [], steps: [], example: [], check: "", answer: "", next: "" }; untagged lines join the section above. */
  function parse(text) {
    var out = { intro: [], explain: [], steps: [], example: [], check: "", answer: "", next: "", why: "" };
    var cur = "intro", code = null;
    var put = function () {
      if (code && code.lines.length) (Array.isArray(out[cur]) ? out[cur] : out.example).push({ code: code.lines.join("\n").replace(/^\n+|\s+$/g, ""), lang: code.lang });
      code = null;
    };
    String(text || "").replace(/\r/g, "").split("\n").forEach(function (raw) {
      var fm = FENCE.exec(raw);
      if (code) { if (fm && !fm[1]) put(); else code.lines.push(raw.replace(/\t/g, "    ").replace(/\s+$/, "")); return; }
      if (fm) { code = { lang: fm[1].toLowerCase(), lines: [] }; return; }
      var line = raw.replace(/\*\*|__/g, "").replace(/^#+\s*/, "").trim();
      if (!line) return;
      var m = TAG_RE.exec(line) || typoTag(line);
      if (m) {
        cur = TAGS[m[1].toLowerCase()];
        line = line.slice(m[0].length).trim();
        if (!line) return;
        if (Array.isArray(out[cur])) { out[cur].push(line); return; }
        out[cur] = out[cur] ? out[cur] + " " + line : line;
        return;
      }
      if (Array.isArray(out[cur])) {
        if (cur === "steps" && typeof out.steps[out.steps.length - 1] === "string") out.steps[out.steps.length - 1] += " " + line;
        else out[cur].push(line);
      } else out[cur] = out[cur] ? out[cur] + " " + line : line;
    });
    put();
    return out;
  }

  /* Text with code, for any plain text (a clarification, a question): [{ text } | { code, lang }] in order. */
  function segments(text) {
    var out = [], buf = [], code = null;
    var flush = function () { if (buf.length) { out.push({ text: buf.join("\n") }); buf = []; } };
    String(text || "").replace(/\r/g, "").split("\n").forEach(function (raw) {
      var fm = FENCE.exec(raw);
      if (code) { if (fm && !fm[1]) { out.push({ code: code.lines.join("\n").replace(/\s+$/, ""), lang: code.lang }); code = null; } else code.lines.push(raw.replace(/\t/g, "    ").replace(/\s+$/, "")); return; }
      if (fm) { flush(); code = { lang: fm[1].toLowerCase(), lines: [] }; return; }
      buf.push(raw);
    });
    if (code && code.lines.length) out.push({ code: code.lines.join("\n"), lang: code.lang });
    flush();
    return out;
  }
  /* inline `code` inside a line of text: text nodes and <code> elements, built with textContent only */
  function inline(doc, el, text) {
    var parts = String(text == null ? "" : text).split(/`([^`\n]{1,80})`/);
    parts.forEach(function (t, i) {
      if (!t) return;
      if (i % 2) { var c = doc.createElement("code"); c.className = "ic"; c.textContent = t; el.appendChild(c); }
      else el.appendChild(doc.createTextNode(t.replace(/`/g, "")));
    });
    return el;
  }
  /* a quiet monospace block: indentation and line breaks kept, scrolls sideways, comment lines a little softer.
     text / diagram / fig uses the same block and is named as a diagram (no new renderer, no size change). */
  function isDiagram(lang) { return lang === "text" || lang === "diagram" || lang === "fig"; }
  function codeBlock(doc, code, lang) {
    var pre = doc.createElement("pre"), c = doc.createElement("code"), diagram = isDiagram(lang);
    pre.className = diagram ? "code fig" : "code"; pre.tabIndex = 0;
    pre.setAttribute("aria-label", diagram ? "diagram" : (lang ? lang + " " : "") + "code");
    if (lang && !diagram) pre.setAttribute("data-lang", lang);
    String(code).split("\n").forEach(function (ln, i) {
      if (i) c.appendChild(doc.createTextNode("\n"));
      if (/^\s*(#|\/\/|--)/.test(ln)) { var s = doc.createElement("span"); s.className = "cm"; s.textContent = ln; c.appendChild(s); }
      else c.appendChild(doc.createTextNode(ln));
    });
    pre.appendChild(c);
    return pre;
  }
  /* any text into el: paragraphs (class cls) with inline code, and code blocks between them */
  function richText(el, text, cls) {
    var doc = el.ownerDocument;
    segments(text).forEach(function (sg) {
      if (sg.code != null) { el.appendChild(codeBlock(doc, sg.code, sg.lang)); return; }
      sg.text.split(/\n{2,}/).forEach(function (para) { para = para.replace(/\s*\n\s*/g, " ").trim(); if (para) { var p = doc.createElement("p"); if (cls) p.className = cls; el.appendChild(inline(doc, p, para)); } });
    });
    return el;
  }

  /* A lesson is usable once it has an intro and some teaching: an explanation or a step (enough to draw while it streams). */
  function usable(p) { return Boolean(p && p.intro.length && (p.steps.length || (p.explain && p.explain.length))); }
  /* A section tag at the start of a line (INTRO, EXAMPLE, ...), the same shape the parser accepts. */
  function sectionTag(text, tag) { return new RegExp("(?:^|\\n)\\s*(?:[-*•]\\s*)?(?:\\d+[.)]\\s*)?" + tag + "\\s*(?:\\d+)?\\s*[:.-]", "i").test(String(text || "")); }
  function fencesBalanced(text) {
    var n = 0;
    String(text || "").replace(/\r/g, "").split("\n").forEach(function (l) { if (/^\s*```/.test(l)) n += 1; });
    return n % 2 === 0;
  }
  /* opts.check: the hidden block already supplied the check questions. Otherwise a CHECK section in the text counts. */
  function complete(text, opts) {
    opts = opts || {};
    var src = String(text || "");
    var end = src.replace(/\s+$/, "").replace(/\n```[A-Za-z0-9+#._-]*\s*$/i, "").trim();
    var check = Boolean(opts.check) || sectionTag(src, "check");
    return sectionTag(src, "intro") && (sectionTag(src, "explain") || sectionTag(src, "step")) && sectionTag(src, "example") && sectionTag(src, "next") && check && fencesBalanced(src) && /[.!?…]["')\]]*$/.test(end);
  }

  /* Renders into `el`. opts: { streaming, revealed, onReveal } */
  function render(el, p, opts) {
    opts = opts || {};
    var doc = el.ownerDocument;
    var mk = function (tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) inline(doc, e, text); return e; };
    var item = function (tag, cls, t) { return t && t.code != null ? codeBlock(doc, t.code, t.lang) : mk(tag, cls, t); };
    el.textContent = "";
    p.intro.forEach(function (t) { el.appendChild(item("p", "l-intro", t)); });
    (p.explain || []).forEach(function (t) { el.appendChild(item("p", "l-explain", t)); });
    if (p.steps.length) {
      el.appendChild(mk("h3", "l-head", p.explain && p.explain.length ? "How to do it" : "Step by step"));
      var ol = mk("ol", "l-steps");
      p.steps.forEach(function (t) { if (t && t.code != null) { var last = ol.lastElementChild || ol.appendChild(mk("li")); last.appendChild(codeBlock(doc, t.code, t.lang)); } else ol.appendChild(mk("li", null, t)); });
      el.appendChild(ol);
    }
    if (p.example.length) {
      var ex = mk("div", "l-example");
      ex.appendChild(mk("h3", "l-head", "Worked example"));
      p.example.forEach(function (t) { ex.appendChild(item("p", null, t)); });
      el.appendChild(ex);
    }
    if (p.check) {
      var ck = mk("div", "l-check");
      ck.appendChild(mk("p", "l-head", "Check yourself"));
      ck.appendChild(mk("p", null, p.check));
      if (p.answer) {
        if (opts.revealed) ck.appendChild(mk("p", "l-answer", p.answer));
        else if (!opts.streaming) {
          var b = mk("button", "link", "Show the answer");
          b.type = "button";
          b.addEventListener("click", function () { if (opts.onReveal) opts.onReveal(); });
          ck.appendChild(b);
        }
      }
      el.appendChild(ck);
    }
    if (p.next) {
      el.appendChild(mk("h3", "l-head", "What next"));
      el.appendChild(mk("p", "l-next", p.next));
    }
    if (opts.streaming) {
      var last = el.lastElementChild;
      if (last && last.tagName === "OL") last = last.lastElementChild;
      (last || el.appendChild(mk("p", "l-intro", ""))).classList.add("caret");
    }
  }

  /*
   * Further reading & viewing. The model gives only a title and a search phrase per item (never a link). Links are
   * built here, and only to these search pages; the phrase is URL-encoded and every link is labelled as a search.
   * "watch" uses a video search with SafeSearch on, limited to YouTube (YouTube's own search has no safe-search
   * setting in its address; its Restricted Mode is an account or network setting).
   */
  var SEARCH = {
    wiki: { label: "Wikipedia", base: "https://en.wikipedia.org/w/index.php?fulltext=1&search=" },
    khan: { label: "Khan Academy", base: "https://www.khanacademy.org/search?page_search_query=" },
    library: { label: "Open Library", base: "https://openlibrary.org/search?q=" },
    video: { label: "YouTube videos (SafeSearch on)", base: "https://www.google.com/search?tbm=vid&safe=active&q=", tail: " site:youtube.com" }
  };
  var SEARCH_HOSTS = ["en.wikipedia.org", "www.khanacademy.org", "openlibrary.org", "www.google.com"];
  var LINKY = /(https?:|www\.|:\/\/|\b[a-z0-9-]+\.(com|org|net|edu|gov|io|co|uk|ca|tv|be|ly)\b|@|\/)/i;
  function clip(v, n) { return String(v == null ? "" : v).replace(/[<>{}[\]`*_#|\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, n).trim(); }
  /* Re-checked on the device too (cached lessons, older servers): titles and phrases only, at most 3. */
  function cleanReading(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (r) {
      if (!r || typeof r !== "object" || out.length >= 3) return;
      var title = clip(r.title, 70), q = clip(r.q, 60);
      if (title.length < 3 || q.length < 3 || LINKY.test(title) || LINKY.test(q)) return;
      if (out.some(function (x) { return x.q.toLowerCase() === q.toLowerCase(); })) return;
      out.push({ title: title, q: q, kind: r.kind === "watch" ? "watch" : "read" });
    });
    return out;
  }
  /* -> [{ href, label }]: read items search Wikipedia, Khan Academy and Open Library; watch items search videos */
  function searchLinks(item) {
    var keys = item.kind === "watch" ? ["video", "khan"] : ["wiki", "khan", "library"];
    return keys.map(function (k) {
      var s = SEARCH[k];
      return { href: s.base + encodeURIComponent(item.q + (s.tail || "")), label: "Search " + s.label };
    });
  }
  /* true only for a link this module would build (scheme https, an allowlisted search host) */
  function allowedHref(href) {
    var m = /^https:\/\/([^/?#]+)\//.exec(String(href || ""));
    return Boolean(m) && SEARCH_HOSTS.indexOf(m[1].toLowerCase()) >= 0;
  }
  /* The collapsed "Further reading & viewing" fold (null when there is nothing). doc: the document. */
  function renderReading(doc, list) {
    var items = cleanReading(list);
    if (!items.length) return null;
    var d = doc.createElement("details"); d.className = "further";
    var sm = doc.createElement("summary"); sm.textContent = "Further reading & viewing"; d.appendChild(sm);
    var ul = doc.createElement("ul");
    items.forEach(function (it) {
      var li = doc.createElement("li");
      var t = doc.createElement("span"); t.className = "fr-title"; t.textContent = it.title + (it.kind === "watch" ? " (to watch)" : ""); li.appendChild(t);
      var row = doc.createElement("span"); row.className = "fr-links";
      searchLinks(it).forEach(function (l, i) {
        if (!allowedHref(l.href)) return;
        if (i) row.appendChild(doc.createTextNode(" · "));
        var a = doc.createElement("a");
        a.href = l.href; a.target = "_blank"; a.rel = "noopener noreferrer nofollow";
        a.textContent = l.label;
        a.setAttribute("aria-label", l.label + " for \u201c" + it.q + "\u201d (opens a search in a new tab)");
        row.appendChild(a);
      });
      li.appendChild(row);
      ul.appendChild(li);
    });
    d.appendChild(ul);
    var fine = doc.createElement("p"); fine.className = "fine"; fine.textContent = "These open searches on other sites, not pages we chose.";
    d.appendChild(fine);
    return d;
  }

  /*
   * QA #9: safety notes the generator once added to lessons they are not about. One table, shared with the EPUB export
   * (epub.js reads IkoLesson.SAFETY), so the export cleanup and the old-lesson check agree.
   */
  var SAFETY = [
    { note: /never open the cap on a hot engine/i, about: /\b(coolants?|radiators?|antifreeze)\b/i, what: "engine coolant" },
    { note: /let the engine and the brakes cool/i, about: /\b(engines?|oil changes?|brake pads?|brakes?|cars?|automobiles?|vehicles?|spark plugs?|driving|mechanics?)\b/i, what: "cars and engines" },
    { note: /keep hands clear of the blade or bit/i, about: /\b(power tools?|circular saws?|table saws?|drills?|angle grinders?|tools?|woodwork\w*|carpentry)\b/i, what: "power tools" },
    { note: /do not mix chemicals or breathe them in/i, about: /\b(chemicals?|solvents?|bleach|caustic|reagents?|acids?)\b/i, what: "chemicals" },
    { note: /switch the power off before you touch a wire/i, about: /\b(electric\w*|wiring|mains|live wire|circuit breaker)\b/i, what: "electricity" },
    { note: /keep raw meat away from food/i, about: /\b(food|meat|cooking|kitchen\w*|hygiene|baking)\b/i, what: "food handling" }
  ];
  function ancestorsOf(cloud, id) {
    var nodes = (cloud && cloud.nodes) || {}, out = [], n = nodes[id], guard = 0;
    while (n && n.parent && nodes[n.parent] && guard++ < 20) { n = nodes[n.parent]; out.push(n); }
    return out;
  }
  function num(t) { return Number(String(t).replace(/,/g, "")); }
  var EQ = /(^|[^\w.,])(-?\d[\d,]*(?:\.\d+)?)\s*([+\-\u2212\u00d7x*\u00f7/])\s*(-?\d[\d,]*(?:\.\d+)?)\s*=\s*(-?\d[\d,]*(?:\.\d+)?)(?![\d.,]*\d)\s*(%|percent|[a-z]+)?/gi;
  /* worked-example arithmetic: only an explicit "a op b = c" on plain numbers, and only when c is clearly wrong.
     A trailing unit word, or a chained equation (a + b = c + d), is skipped: no false alarms on prose. */
  function badMath(example) {
    var bad = [], text = (Array.isArray(example) ? example : []).filter(function (t) { return typeof t === "string"; }).join("\n");
    text.replace(EQ, function (m, pre, a, op, b, c, unit, at, src) {
      var after = src.slice(at + m.length);
      if (unit && /^(?:in|mod|modulo|base|to|is|plus|minus|times)$/i.test(unit)) return m; /* "1 + 1 = 10 in binary", "7 + 5 = 0 mod 12" */
      if (/(?:binary|modulo|mod|clock|base|remainder|roman)/i.test(text)) return m;
      if (/^\s*[+\-\u2212\u00d7x*\u00f7/=]/.test(after)) return m;
      var x = num(a), y = num(b), z = num(c), r;
      if (op === "+") r = x + y; else if (op === "-" || op === "\u2212") r = x - y; else if (op === "\u00d7" || op === "x" || op === "*") r = x * y; else { if (y === 0) return m; r = x / y; }
      if (Math.abs(r - z) > 1e-9 * Math.max(1, Math.abs(r))) bad.push(m.replace(/^[^\-\d]*/, "").trim());
      return m;
    });
    return bad;
  }
  function normOpt(t) { return String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
  function editNear(a, b) {
    if (a === b) return true;
    if ((a.match(/\d+/g) || []).join() !== (b.match(/\d+/g) || []).join()) return false; /* different numbers are different answers */
    if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 2) return false;
    var lim = 1, sing = function (t) { return t.split(" ").map(function (w) { return w.replace(/ves$/, "f").replace(/(es|s)$/, ""); }).join(" "); };
    if (sing(a) === sing(b)) return true; /* plurals: one half / one halves */
    var i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++d > lim) return false;
      if (a.length > b.length) i++; else if (b.length > a.length) j++; else if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else { i++; j++; }
    }
    return d + (a.length - i) + (b.length - j) <= lim;
  }
  var KNOWN = /^\s*(?:[-*\u2022]\s*)?(?:\d+[.)]\s*)?(intro|explain|step|example|check|answer|next|why)\s*\d*\s*[:.-]/i;
  /*
   * QA #9: on-device check of stored lessons (0 calls). lessons: state.lessons; cloud: the cloud; learnerName: the name.
   * -> { flagged: [{ id, topic, reasons: [...] }], count }
   */
  function auditStoredLessons(lessons, cloud, learnerName) {
    var flagged = [], nodes = (cloud && cloud.nodes) || {};
    var name = String(learnerName || (cloud && cloud.name) || "").replace(/\s+/g, " ").trim();
    Object.keys(lessons || {}).forEach(function (id) {
      var les = lessons[id], reasons = [];
      if (!les || typeof les !== "object" || typeof les.text !== "string" || !les.text.trim()) return;
      var nd = nodes[id] || {}, topic = nd.label || id;
      var about = [nd.label, nd.blurb].concat(ancestorsOf(cloud, id).map(function (x) { return x.label; })).join(" ");
      var body = les.text + "\n" + (typeof les.key === "string" ? les.key : "");
      SAFETY.forEach(function (r) { if (r.note.test(body) && !r.about.test(about)) reasons.push("A safety line about " + r.what + " doesn't belong in this topic."); });
      if (name && !/^you$/i.test(name) && /\bWelcome,\s*You\b/.test(body)) reasons.push("Still says \u201cWelcome, You.\u201d instead of your name.");
      var p = parse(les.text), fence = false;
      les.text.replace(/\r/g, "").split("\n").forEach(function (line) {
        if (/^\s*\x60\x60\x60/.test(line)) { fence = !fence; return; }
        if (fence) return;
        var clean = line.replace(/\*\*/g, ""), m = /^\s*([A-Z]{4,10}):\s/.exec(clean);
        if (m && !KNOWN.test(clean) && !typoTag(clean.trim())) reasons.push("A section tag looks broken (" + m[1] + ":).");
      });
      var sets = [les.qs, les.cur, les.rq].filter(function (x) { return Array.isArray(x) && x.length; });
      sets.forEach(function (qs) {
        qs.forEach(function (q) {
          if (!q || typeof q.q !== "string" || !Array.isArray(q.options)) { reasons.push("A check question is malformed."); return; }
          if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length)) reasons.push("A check question has no right answer marked.");
          if (q.options.length < 2) reasons.push("A check question has too few options.");
          for (var i = 0; i < q.options.length; i++) for (var j = i + 1; j < q.options.length; j++) {
            var a = normOpt(q.options[i]), b = normOpt(q.options[j]);
            if (a && b && editNear(a, b)) { reasons.push("Two options in a check question are the same or nearly the same."); i = j = 99; }
          }
        });
      });
      if (!sets.length && !p.check && !sectionTag(les.text, "check")) reasons.push("This lesson has no check questions.");
      badMath(p.example).forEach(function (e) { reasons.push("The worked example's arithmetic looks wrong (" + e + ")."); });
      reasons = reasons.filter(function (r, i) { return reasons.indexOf(r) === i; });
      if (reasons.length) flagged.push({ id: id, topic: topic, reasons: reasons });
    });
    return { flagged: flagged, count: flagged.length };
  }

  var api = { SAFETY: SAFETY, auditStoredLessons: auditStoredLessons, parse: parse, usable: usable, complete: complete, render: render, segments: segments, inline: inline, codeBlock: codeBlock, richText: richText, FENCE: FENCE, SEARCH: SEARCH, SEARCH_HOSTS: SEARCH_HOSTS, cleanReading: cleanReading, searchLinks: searchLinks, allowedHref: allowedHref, renderReading: renderReading };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IkoLesson = api;
})(typeof window !== "undefined" ? window : this);
