/*
 * IkoLearn book suggestions (IkoBooks): rare, optional "here's a deeper path" moments with real books from Open Library.
 * Fires only when a subject is fully lit, or one branch (a topic and its descendants) has 6 or more passed checks; never sooner.
 * Rarity: at most one suggestion every 14 days per learner, one per subject ever, never in the learner's first 7 days or before
 * about 10 passed checks, one card at a time with at most 3 books. "Not now" dismisses it and starts the 14-day cooldown.
 * A "Book suggestions" toggle in Settings turns it off entirely.
 * Storage: one NEW key, ikolearn.books.v1: { v:1, on: true|false, learners: { <name>: { last, sub: { <subject id>: at },
 * shown: { <branch id>: at }, dismissed: { <branch id>: at } } }. Results are cached per branch in sessionStorage. No LLM, no Gemini.
 * Book data comes straight from Open Library's search API (client-side, no key); Iko never names books.
 */
(function (root) {
  "use strict";
  var KEY = "ikolearn.books.v1", CACHE = "ikolearn.books.cache.", DAY = 86400000, COOL = 14 * DAY, FIRST_DAYS = 7, FIRST_PASSES = 10, BRANCH_MIN = 6, MAX = 3, TIMEOUT = 7000;
  var doc = root.document, mem = {}, busy = {}, loading = 0;
  function host() { return root.IkoBooksHost || null; }
  function C() { return root.IkoCloud; }
  function st() { var h = host(); return h && h.s; }
  function mk(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load() { try { var o = JSON.parse(root.localStorage.getItem(KEY)); if (o && typeof o === "object") { o.learners = o.learners && typeof o.learners === "object" ? o.learners : {}; return o; } } catch (e) { /* none */ } return { v: 1, learners: {} }; }
  function save(S) { try { root.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* full store */ } }
  function who(s) { return String(s.name || (s.cloud && s.cloud.name) || "").trim().toLowerCase() || "you"; }
  function rec(S, s) { var w = who(s), r = S.learners[w]; if (!r) r = S.learners[w] = { last: 0, sub: {}, shown: {}, dismissed: {} }; r.sub = r.sub || {}; r.shown = r.shown || {}; r.dismissed = r.dismissed || {}; return r; }
  function enabled() { return load().on !== false; }
  function setEnabled(on) { var S = load(); S.on = Boolean(on); save(S); if (!on) removeAll(); }
  function reduced() { return Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }

  /* ---------- mastery: which topics have a passed check ---------- */
  function passedSet(s) {
    var out = {}, cloud = s.cloud, m = null;
    try { m = JSON.parse(root.localStorage.getItem("ikolearn.mastery.v1")); } catch (e) { /* none */ }
    var r = m && m.learners && m.learners[who(s)];
    Object.keys(cloud.nodes).forEach(function (id) {
      var n = cloud.nodes[id];
      if (!n.parent || n.ghost) return;
      var les = s.lessons && s.lessons[id];
      if ((r && r.n && r.n[id]) || (n.correct || 0) > 0 || (les && les.ck && les.ck.p)) out[id] = 1;
    });
    return out;
  }
  function below(cloud, id, out) { C().childrenOf(cloud, id).forEach(function (k) { if (!k.ghost) { out.push(k); below(cloud, k.id, out); } }); return out; }
  function countIn(cloud, id, P) { var n = cloud.nodes[id]; return (n && P[id] ? 1 : 0) + below(cloud, id, []).filter(function (k) { return P[k.id]; }).length; }

  /* the suggestion for a topic, or null: { branch, subject, label } */
  function candidate(id) {
    var s = st(); if (!s || !s.cloud || !C() || !id || !s.cloud.nodes[id]) return null;
    var cloud = s.cloud, S = load();
    if (S.on === false) return null;
    var r = rec(S, s), now = Date.now(), P = passedSet(s);
    var total = Object.keys(P).length;
    if (!cloud.created || now - cloud.created < FIRST_DAYS * DAY) return null;
    if (total < FIRST_PASSES) return null;
    if (r.last && now - r.last < COOL) return null;
    var subj = C().subjectOf(cloud, id);
    if (!subj || r.sub[subj.id]) return null;
    var ts = below(cloud, subj.id, []);
    if (ts.length >= 2 && ts.every(function (n) { return P[n.id]; })) return { branch: subj.id, subject: subj.id, label: subj.label };
    /* deepest branch on the way up from this topic with 6+ passed checks */
    var chain = [id], p = cloud.nodes[id].parent;
    while (p && cloud.nodes[p] && p !== subj.id) { chain.push(p); p = cloud.nodes[p].parent; }
    chain.push(subj.id);
    for (var i = 0; i < chain.length; i++) if (countIn(cloud, chain[i], P) >= BRANCH_MIN) return { branch: chain[i], subject: subj.id, label: cloud.nodes[chain[i]].label };
    return null;
  }
  function markShown(c) {
    var s = st(), S = load(), r = rec(S, s), t = Date.now();
    r.last = t; r.sub[c.subject] = t; r.shown[c.branch] = t; save(S);
  }
  function dismiss(c, card) {
    var s = st(), S = load(), r = rec(S, s), t = Date.now();
    r.last = t; r.sub[c.subject] = r.sub[c.subject] || t; r.dismissed[c.branch] = t; save(S);
    if (card) card.remove();
  }

  /* ---------- Open Library ---------- */
  function pick(docs) {
    var seen = {}, out = [];
    (docs || []).forEach(function (d) {
      if (!d || !d.title || !d.author_name || !d.author_name.length || !d.key) return;
      if (d.language && d.language.length && d.language.indexOf("eng") < 0) return;
      var k = String(d.title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (seen[k]) return; seen[k] = 1;
      var free = d.ebook_access === "public" || d.ebook_access === "borrowable" || Boolean(d.has_fulltext);
      var year = d.first_publish_year || 0;
      var score = Math.log(1 + (d.edition_count || 0)) * 2 + (year ? Math.max(0, Math.min(1, (year - 1980) / 45)) * 2 : 0) + (free ? 1.5 : 0) + (d.cover_i ? 0.5 : 0);
      out.push({ key: d.key, title: String(d.title).slice(0, 140), author: d.author_name[0], year: year, cover: d.cover_i || 0, free: free, score: score });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, MAX);
  }
  function fetchBooks(c, label, subject) {
    var ck = CACHE + c.branch;
    if (mem[ck]) return Promise.resolve(mem[ck]);
    try { var v = JSON.parse(root.sessionStorage.getItem(ck)); if (v) { mem[ck] = v; return Promise.resolve(v); } } catch (e) { /* none */ }
    if (root.navigator && root.navigator.onLine === false) return Promise.resolve(null);
    var q = label + (subject && subject !== label ? " " + subject : "");
    var url = "https://openlibrary.org/search.json?limit=25&fields=key,title,author_name,first_publish_year,edition_count,ebook_access,has_fulltext,cover_i,language&q=" + encodeURIComponent(q);
    var ctl = root.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, TIMEOUT);
    return root.fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (res) { if (!res.ok) throw new Error("http"); return res.json(); }).then(function (j) {
      clearTimeout(timer);
      var list = pick(j && j.docs);
      if (list.length) { mem[ck] = list; try { root.sessionStorage.setItem(ck, JSON.stringify(list)); } catch (e) { /* full */ } }
      return list.length ? list : null;
    }).catch(function () { clearTimeout(timer); return null; });
  }

  /* ---------- the card ---------- */
  function style() {
    if (doc.getElementById("bk-style")) return;
    var css = [
      ".bk-card{margin:18px 0 8px;padding:14px 16px;border:1px solid var(--rule);border-radius:var(--radius,12px);background:var(--sheet,var(--paper));color:var(--ink)}",
      ".bk-card h3{margin:0 0 4px;font-size:1rem;font-weight:600}.bk-card .bk-lead{margin:0 0 10px;color:var(--ink)}",
      ".bk-list{list-style:none;margin:0;padding:0;display:grid;gap:12px}",
      ".bk-book{display:grid;grid-template-columns:48px 1fr;gap:12px;align-items:start}",
      ".bk-cover{width:48px;height:70px;object-fit:cover;border-radius:3px;background:var(--fold,var(--paper));border:1px solid var(--rule)}",
      ".bk-t{margin:0;font-weight:600}.bk-m{margin:2px 0 4px;color:var(--soft);font-size:.88rem}",
      ".bk-free{display:inline-block;margin-left:6px;padding:0 6px;border:1px solid var(--rule);border-radius:999px;font-size:.75rem;color:var(--ink)}",
      ".bk-links{margin:0;font-size:.9rem}.bk-links a{color:var(--ink);text-decoration:underline}",
      ".bk-note{margin:10px 0 0;color:var(--soft);font-size:.82rem}",
      ".bk-foot{margin-top:8px;display:flex;justify-content:flex-end}.bk-foot button{min-height:36px}",
      "@media (prefers-reduced-motion:no-preference){.bk-card.bk-in{animation:bk-in .3s ease-out}}",
      "@keyframes bk-in{from{opacity:0}to{opacity:1}}",
      "@media (pointer:coarse){.bk-foot button{min-height:44px}}"
    ].join("\n");
    var s = mk("style"); s.id = "bk-style"; s.textContent = css; doc.head.appendChild(s);
  }
  function googleUrl(b) { return "https://www.google.com/search?q=" + encodeURIComponent(b.title + " " + b.author + " ebook"); }
  function card(c, books) {
    style();
    var el = mk("section", "bk-card" + (reduced() ? "" : " bk-in"));
    el.setAttribute("data-branch", c.branch); el.setAttribute("aria-label", "Book suggestions from Iko for " + c.label);
    el.appendChild(mk("h3", null, "From Iko"));
    el.appendChild(mk("p", "bk-lead", "If you ever want to go deeper on " + c.label + ", these are well-loved books."));
    var ul = mk("ul", "bk-list");
    books.forEach(function (b) {
      var li = mk("li", "bk-book");
      var img = mk("img", "bk-cover");
      img.loading = "lazy"; img.decoding = "async"; img.width = 48; img.height = 70;
      img.alt = "Cover of " + b.title;
      if (b.cover) img.src = "https://covers.openlibrary.org/b/id/" + b.cover + "-M.jpg"; else img.removeAttribute("src");
      li.appendChild(img);
      var d = mk("div");
      d.appendChild(mk("p", "bk-t", b.title));
      var m = mk("p", "bk-m", b.author + (b.year ? " \u00b7 " + b.year : ""));
      if (b.free) m.appendChild(mk("span", "bk-free", "Free/borrowable"));
      d.appendChild(m);
      var links = mk("p", "bk-links");
      var g = mk("a", null, "Find buying options"); g.href = googleUrl(b); g.target = "_blank"; g.rel = "noopener noreferrer";
      g.setAttribute("aria-label", "Find buying options for " + b.title + " (Google search, opens in a new tab)");
      var o = mk("a", null, "Open Library"); o.href = "https://openlibrary.org" + b.key; o.target = "_blank"; o.rel = "noopener noreferrer";
      o.setAttribute("aria-label", b.title + " on Open Library (opens in a new tab)");
      links.appendChild(g); links.appendChild(doc.createTextNode(" \u00b7 ")); links.appendChild(o);
      d.appendChild(links); li.appendChild(d); ul.appendChild(li);
    });
    el.appendChild(ul);
    el.appendChild(mk("p", "bk-note", "These are real books found on Open Library. Iko doesn't sell anything."));
    var foot = mk("div", "bk-foot"), no = mk("button", "btn sm quiet", "Not now"); no.type = "button";
    no.setAttribute("aria-label", "Not now: hide these book suggestions");
    no.addEventListener("click", function () { dismiss(c, el); });
    foot.appendChild(no); el.appendChild(foot);
    return el;
  }
  function removeAll() { Array.prototype.forEach.call(doc.querySelectorAll(".bk-card"), function (e) { e.remove(); }); }

  /* lesson end: below the Continue sections (#l-next) */
  function lesson() {
    var s = st(), h = host();
    if (!s || !h) return;
    var next = doc.getElementById("l-next");
    if (!next) return;
    var id = s.lessonNode;
    var atEnd = h.atEnd && h.atEnd();
    var have = next.parentNode.querySelector(".bk-card");
    if (!atEnd || !id) { if (have) have.remove(); return; }
    if (have && have.getAttribute("data-topic") === id) return;
    if (have) have.remove();
    var c = candidate(id);
    if (!c || busy[id]) return;
    busy[id] = 1;
    var subj = C().subjectOf(s.cloud, id);
    fetchBooks(c, c.label, subj && subj.label).then(function (books) {
      busy[id] = 0;
      var s2 = st();
      if (!books || !s2 || s2.lessonNode !== id || !(h.atEnd && h.atEnd())) return; /* offline or failed: no card, nothing marked */
      if (!candidate(id)) return;
      if (doc.querySelector(".bk-card[data-topic]")) return;
      var el = card(c, books); el.setAttribute("data-topic", id);
      next.parentNode.insertBefore(el, next.nextSibling);
      markShown(c);
    });
  }

  /* the Collection: one card for a qualifying subject, under that subject's heading */
  function collection() {
    var s = st(); if (!s || !s.cloud) return;
    var dlg = doc.querySelector("dialog.mc-dlg[open]"); if (!dlg) return;
    if (dlg.querySelector(".bk-card")) return;
    var pages = dlg.querySelectorAll(".mc-page[data-subject]");
    for (var i = 0; i < pages.length; i++) {
      var label = pages[i].getAttribute("data-subject");
      var subj = C().subjects(s.cloud).filter(function (x) { return x.label === label; })[0];
      if (!subj) continue;
      var c = candidate(subj.id);
      if (!c) continue;
      (function (page, c, subj) {
        if (busy["c" + c.branch]) return; busy["c" + c.branch] = 1;
        fetchBooks(c, c.label, subj.label).then(function (books) {
          busy["c" + c.branch] = 0;
          if (!books || !page.isConnected || !doc.querySelector("dialog.mc-dlg[open]") || doc.querySelector("dialog.mc-dlg .bk-card") || !candidate(subj.id)) return;
          var el = card(c, books); el.setAttribute("data-topic", "collection");
          var hd = page.querySelector(".ap-head");
          if (hd) hd.parentNode.insertBefore(el, hd.nextSibling); else page.appendChild(el);
          markShown(c);
        });
      })(pages[i], c, subj);
      return; /* one card per moment */
    }
  }

  /* Settings: a Book suggestions toggle right after "Read on your e-reader" */
  function settings() {
    var box = doc.getElementById("settings-menu") || (host() && host().settings);
    if (!box || box.querySelector(".bk-toggle")) return;
    var ph = Array.prototype.filter.call(box.querySelectorAll(".hc-ph"), function (p) { return p.textContent === "Read on your e-reader"; })[0];
    var anchor = ph;
    if (ph) { var n = ph.nextSibling; while (n && !(n.classList && n.classList.contains("hc-ph"))) { anchor = n; n = n.nextSibling; } }
    var wrap = mk("div", "bk-toggle");
    wrap.appendChild(mk("p", "hc-ph", "Book suggestions"));
    var g = mk("div", "place-opts"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Book suggestions");
    [["on", "On"], ["off", "Off"]].forEach(function (x) {
      var b = mk("button", "btn sm age-opt", x[1]); b.type = "button"; b.setAttribute("data-v", x[0]);
      b.addEventListener("click", function (e) { e.stopPropagation(); setEnabled(x[0] === "on"); paint(); });
      g.appendChild(b);
    });
    var paint = function () { var on = enabled(); g.querySelectorAll("button").forEach(function (b) { var v = (b.getAttribute("data-v") === "on") === on; b.setAttribute("aria-pressed", String(v)); b.classList.toggle("on", v); }); };
    paint();
    wrap.appendChild(g);
    wrap.appendChild(mk("p", "hc-hint fine", "Now and then, after you go deep in a subject, Iko shows a few real books from Open Library."));
    if (anchor) anchor.parentNode.insertBefore(wrap, anchor.nextSibling); else box.appendChild(wrap);
  }

  var t = 0;
  function tick() { clearTimeout(t); t = setTimeout(function () { try { lesson(); collection(); settings(); } catch (e) { /* never break the page */ } }, 60); }
  root.IkoBooks = { tick: tick, candidate: candidate, KEY: KEY, pick: pick, setEnabled: setEnabled, enabled: enabled };
  if (doc) {
    var start = function () { new MutationObserver(tick).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "open", "data-done"] }); tick(); };
    if (doc.body) start(); else doc.addEventListener("DOMContentLoaded", start);
  }
})(typeof window !== "undefined" ? window : this);
