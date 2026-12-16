/*
 * IkoLearn mastery (IkoMastery): light, mastery-based gamification, all on this device. No XP, no ranks, no streaks.
 *   - Lit-up cloud: each topic node reads as dim (unseen), lit (read), gold (check passed) or fading gold (review due).
 *     cloud-view.js asks look(id) as it draws; the answer is a precomputed object, so a frame costs one lookup per node.
 *   - Collection: the cards by subject with empty slots for topics not earned yet, "N of M" per subject (opened from the deck).
 *   - Review glow: a passed topic is due again 1, 3, 7, 14, then every 30 days after its last pass or refresh. A due card fades;
 *     a quick re-check (the lesson's own saved questions, no calls) makes it bright and moves it to the next interval.
 *   - Small celebrations: a check passed, a review done, a subject fully lit. Calm text with a short spark; still with
 *     prefers-reduced-motion.
 * Storage: one NEW key, ikolearn.mastery.v1, per learner name: { v:1, learners: { <name>: { n: { <topic id>: [stage, lastAt] },
 * sub: { <subject id>: 1 }, at } } }. Nothing existing is read for writing or changed. The first time a learner is seen, the passed
 * topics already on the cloud get stage 0 with today as their last pass (so nothing is overdue the day this arrives).
 * app.js hands over its state through window.IkoMasteryHost and calls sync / home / deck; this file does the rest.
 */
(function (root) {
  "use strict";
  var KEY = "ikolearn.mastery.v1", DAY = 86400000, STEPS = [1, 3, 7, 14, 30], DIM = 0.5;
  var M = {}, S = null, rec = null, who = "", sig = "", nudges = [], toastT = 0, dlg = null, body = null, opener = null, toastEl = null;
  var doc = root.document;

  function host() { return root.IkoMasteryHost || null; }
  function C() { return root.IkoCloud; }
  function reduced() { return Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function night() { return Boolean(root.IkoTheme && root.IkoTheme.night && root.IkoTheme.night()); }
  function load() {
    try { var o = JSON.parse(root.localStorage.getItem(KEY)); if (o && typeof o === "object" && o.learners && typeof o.learners === "object") return o; } catch (e) { /* none yet */ }
    return { v: 1, learners: {} };
  }
  function persist() { try { root.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* a full store: it is derived again next time */ } }
  function mk(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* ---------- what a topic has done ---------- */
  function passedOf(s, n) {
    if ((n.correct || 0) > 0) return true; /* a check is only confirmed on a full pass (cloud-model confirm) */
    var les = s.lessons && s.lessons[n.id];
    return Boolean(les && les.ck && les.ck.p);
  }
  function readOf(n) { return Boolean(n.opened || (n.engaged || 0) > 0); }
  function topics(cloud) { return Object.keys(cloud.nodes).map(function (id) { return cloud.nodes[id]; }).filter(function (n) { return n.parent && !n.ghost; }); }
  /* the topics under a node; the cards are the ones not merged into a parent card (all = merged ones too) */
  function below(cloud, id, out, all) { C().childrenOf(cloud, id).forEach(function (k) { if (!k.ghost && (all || !k.absorbedInto)) { out.push(k); below(cloud, k.id, out, all); } }); return out; }

  /* ---------- state: derive, remember new passes, celebrate ---------- */
  function ensure(s) {
    var name = String(s.name || (s.cloud && s.cloud.name) || "").trim().toLowerCase() || "you";
    if (!S) S = load();
    if (who === name && rec) return false;
    who = name; M = {}; sig = "";
    var fresh = !S.learners[who];
    if (fresh) S.learners[who] = { n: {}, sub: {}, at: Date.now() };
    rec = S.learners[who];
    rec.n = rec.n || {}; rec.sub = rec.sub || {};
    return fresh;
  }
  function sync() {
    var h = host(), s = h && h.s;
    if (!s || !s.cloud || !C()) return false;
    var cloud = s.cloud, fresh = ensure(s), T = Date.now(), changed = fresh, news = [], lit = [];
    var seen = {}, out = {}, held = [];
    topics(cloud).forEach(function (n) {
      if (n.absorbedInto) { held.push(n); return; } /* merged into a parent card: it is reviewed with that card */
      seen[n.id] = 1;
      if (passedOf(s, n)) {
        if (!rec.n[n.id]) { rec.n[n.id] = [0, T]; changed = true; if (!fresh) news.push(n); }
        var r = rec.n[n.id];
        out[n.id] = { k: "gold", st: r[0], due: r[1] + STEPS[r[0]] * DAY };
      } else out[n.id] = { k: readOf(n) ? "read" : "unseen" };
    });
    held.forEach(function (n) {
      var pr = out[n.absorbedInto];
      out[n.id] = pr && pr.k === "gold" ? { k: "gold", st: pr.st, due: pr.due, ab: 1 } : passedOf(s, n) ? { k: "gold", st: 0, due: Infinity, ab: 1 } : { k: readOf(n) ? "read" : "unseen" };
    });
    Object.keys(rec.n).forEach(function (id) { if (!seen[id] && cloud.nodes && Object.keys(cloud.nodes).length) { delete rec.n[id]; changed = true; } });
    C().subjects(cloud).forEach(function (sj) {
      var ts = below(cloud, sj.id, [], true);
      if (ts.length >= 2 && ts.every(function (n) { return out[n.id] && out[n.id].k === "gold"; })) {
        if (!rec.sub[sj.id]) { rec.sub[sj.id] = 1; changed = true; if (!fresh) lit.push(sj); }
      }
    });
    var last = sig, s2 = Object.keys(out).map(function (id) { return id + out[id].k + (out[id].st || 0) + (out[id].due || ""); }).join(",");
    if (s2 !== sig) { sig = s2; var old = M; M = {}; Object.keys(out).forEach(function (id) { var o = out[id], m = old[id] || {}; m.k = o.k; m.st = o.st; m.due = o.due; m.ab = o.ab; m.a = o.k === "unseen" ? DIM : 1; m.g = 0; m.d = false; m.c = ""; M[id] = m; }); }
    if (changed) persist();
    if (lit.length) cheer("subject", lit[0].label + " is fully lit.", news.length ? news[news.length - 1].label + " was the last check passed." : "Every topic in it has a passed check.");
    else if (news.length) cheer("check", news.length === 1 ? news[0].label + " is gold: check passed." : news.length + " topics are gold.", "Passed checks fade gently and come back for a quick refresh.");
    paint();
    return s2 !== last;
  }
  /* time-dependent bits (gold ring strength) for the nodes that are gold; cheap, runs at sync and on look */
  function paint() {
    var T = Date.now(), gold = night() ? "#f2c14e" : "#8f6400", n = 0;
    Object.keys(M).forEach(function (id) {
      var m = M[id];
      if (m.k !== "gold") return;
      var over = (T - m.due) / DAY;
      m.c = gold;
      if (over < 0) { m.g = 0.95; m.d = false; m.a = 1; } else { m.d = true; m.g = Math.max(0.35, 0.8 - 0.06 * over); m.a = Math.max(0.78, 0.95 - 0.02 * over); n++; }
    });
    return n;
  }
  function look(id) { var m = M[id]; if (!m) return null; if (m.k === "gold" && (Date.now() >= m.due) !== m.d) paint(); return m; }
  function dueIds() { var T = Date.now(); return Object.keys(M).filter(function (id) { return M[id].k === "gold" && !M[id].ab && T >= M[id].due; }); }
  function stateOf(id) { var m = look(id); return m ? { kind: m.k === "gold" && m.d ? "due" : m.k, stage: m.st, dueAt: m.due || 0, alpha: m.a, ring: m.g, dashed: m.d } : null; }
  function repaint() { var h = host(); if (h && h.redraw) h.redraw(); }

  /* ---------- celebrations (a status line, plus a short spark unless reduced motion) ---------- */
  function cheer(kind, line, sub) {
    if (!doc) return;
    if (!toastEl) { toastEl = mk("div", "mc-toast"); toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite"); toastEl.hidden = true; doc.body.appendChild(toastEl); }
    style();
    toastEl.textContent = "";
    toastEl.className = "mc-toast mc-" + kind + (reduced() ? "" : " fx");
    var sp = mk("span", "mc-spark"); sp.setAttribute("aria-hidden", "true"); toastEl.appendChild(sp);
    toastEl.appendChild(mk("strong", null, line));
    if (sub) toastEl.appendChild(mk("span", "mc-sub", sub));
    toastEl.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.hidden = true; }, kind === "subject" ? 5200 : 3600);
  }

  /* ---------- the nudge and the collection button ---------- */
  function nudgeBtn(where, ref) {
    var b = nudges.filter(function (x) { return x.where === where; })[0];
    if (b && !b.isConnected) { nudges.splice(nudges.indexOf(b), 1); b = null; }
    if (!b) { b = mk("button", "mc-nudge"); b.type = "button"; b.where = where; b.addEventListener("click", function () { open(b); }); nudges.push(b); }
    if (ref && b.parentNode !== ref.parentNode) ref.parentNode.insertBefore(b, ref);
    var n = dueIds().length;
    b.hidden = !n; b.textContent = plural(n, "card", "cards") + " to refresh";
    b.setAttribute("aria-label", plural(n, "card", "cards") + " to refresh. Open your collection");
    return b;
  }
  function home() { if (sync()) repaint(); style(); var tr = doc.querySelector("#cloud .top-r"); if (tr && tr.firstChild) nudgeBtn("home", tr.firstChild).classList.add("mc-home"); }
  function deck() {
    sync(); style();
    var lede = doc.getElementById("d-lede"), s = host() && host().s;
    if (!lede || !s || !s.cloud) return;
    var bar = doc.getElementById("mc-tools");
    if (!bar) { bar = mk("div", "mc-tools"); bar.id = "mc-tools"; lede.parentNode.insertBefore(bar, lede.nextSibling); }
    var g = groups(s.cloud), N = 0, T = 0;
    g.forEach(function (x) { N += x.got.length; T += x.all.length; });
    var b = bar.querySelector(".mc-open");
    if (!b) { b = mk("button", "btn sm mc-open"); b.type = "button"; b.addEventListener("click", function () { open(b); }); bar.appendChild(b); }
    b.textContent = "Collection · " + N + " of " + T;
    b.setAttribute("aria-label", "Open your collection: " + N + " of " + T + " cards earned");
    bar.appendChild(nudgeBtn("deck", null));
  }

  /* ---------- the collection ---------- */
  function groups(cloud) {
    return C().subjects(cloud).map(function (sj) {
      var all = below(cloud, sj.id, []);
      if (C().inDeck(cloud, sj.id)) all.unshift(sj);
      var got = all.filter(function (n) { return C().inDeck(cloud, n.id); });
      return { sj: sj, all: all, got: got, empty: all.filter(function (n) { return !C().inDeck(cloud, n.id); }) };
    }).filter(function (g) { return g.all.length; });
  }
  function shell() {
    if (dlg) return;
    dlg = doc.createElement("dialog"); dlg.className = "mc-dlg"; dlg.setAttribute("aria-labelledby", "mc-t");
    var head = mk("div", "mc-head"), t = mk("h2", null, "Your collection"); t.id = "mc-t";
    var x = mk("button", "btn sm mc-x", "Close"); x.type = "button"; x.addEventListener("click", function () { dlg.close(); });
    head.appendChild(t); head.appendChild(x);
    body = mk("div", "mc-body");
    dlg.appendChild(head); dlg.appendChild(body);
    dlg.addEventListener("keydown", function (e) { if (e.key === "Escape") e.stopPropagation(); }); /* Escape closes only this, not the screen under it */
    dlg.addEventListener("close", function () {
      var t = opener && opener.isConnected ? opener : doc.querySelector("#mc-tools .mc-open");
      if (t) t.focus();
    });
    doc.body.appendChild(dlg);
  }
  function open(from) {
    var h = host(); if (!h || !h.s || !h.s.cloud) return;
    sync(); style(); shell(); opener = from || null;
    list();
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
    var t = doc.getElementById("mc-t"); t.tabIndex = -1; t.focus();
  }
  function days(m) { var d = Math.max(1, Math.round((m.due - Date.now()) / DAY)); return d === 1 ? "tomorrow" : "in " + d + " days"; }
  function list() {
    var s = host().s, cloud = s.cloud, D = root.IkoDeck, due = dueIds();
    body.textContent = "";
    body.appendChild(mk("p", "fine mc-legend", "On the cloud: dim = not read yet, lit = read, gold ring = check passed, dashed gold = ready to refresh."));
    if (due.length) {
      var ban = mk("p", "mc-due-banner", plural(due.length, "card is", "cards are") + " ready to refresh. A quick re-check makes it bright again.");
      body.appendChild(ban);
    }
    var gs = groups(cloud);
    if (!gs.length) body.appendChild(mk("p", "album-empty", "No topics yet. Grow your cloud and the slots appear here."));
    var wrap = mk("div", "album mc-album");
    gs.forEach(function (g) {
      var page = mk("section", "album-page mc-page"), hue = C().hueOf(cloud, g.sj.id);
      page.setAttribute("data-subject", g.sj.label);
      page.style.setProperty("--page-ink", "hsl(" + hue + ", 42%, " + (night() ? 62 : 36) + "%)");
      var hd = mk("div", "ap-head"); hd.appendChild(mk("h3", null, g.sj.label));
      hd.appendChild(mk("span", "ap-count mc-count", g.got.length + " of " + g.all.length));
      page.appendChild(hd);
      var bar = mk("div", "ap-bar"); bar.style.setProperty("--p", String(g.got.length / g.all.length)); page.appendChild(bar);
      var grid = mk("div", "ap-grid");
      g.got.forEach(function (n) {
        var sp = D.cardFace ? D.cardFace(cloud, n.id) : D.cardSpec(cloud, n.id); if (!sp) return;
        var m = look(n.id), isDue = Boolean(m && m.k === "gold" && m.d);
        var cell = mk("div", "mc-cell" + (isDue ? " mc-due" : "")), c = D.render(doc, sp, { onOpen: function (id) { dlg.close(); host().open(id); } });
        c.setAttribute("data-thumb", "1");
        cell.appendChild(c);
        if (m && m.k === "gold") {
          var st = mk("p", "mc-state", isDue ? "Needs review" : "Bright · review " + days(m));
          cell.appendChild(st);
          if (isDue) { var rb = mk("button", "btn sm mc-refresh", "Refresh"); rb.type = "button"; rb.setAttribute("aria-label", "Refresh " + n.label + ": quick re-check"); rb.addEventListener("click", function () { recheck(n.id); }); cell.appendChild(rb); }
        }
        grid.appendChild(cell);
      });
      g.empty.forEach(function (n) { grid.appendChild(D.renderSlot(doc, cloud, n.id, { onOpen: function (id) { dlg.close(); host().open(id); } })); });
      page.appendChild(grid); wrap.appendChild(page);
    });
    body.appendChild(wrap);
  }

  /* ---------- the quick re-check: the lesson's own saved questions, no calls ---------- */
  function questionsOf(s, id) {
    var les = s.lessons && s.lessons[id], qs = les && Array.isArray(les.qs) ? les.qs : [];
    return qs.filter(function (q) { return q && typeof q.q === "string" && Array.isArray(q.options) && q.options.length >= 3 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length; }).slice(0, 3);
  }
  function shuffled(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = a[j]; a[j] = a[k]; a[k] = t; } return a; }
  function text(el, t) { var L = root.IkoLesson; if (L && L.inline) L.inline(doc, el, t); else el.textContent = String(t).replace(/`/g, ""); return el; }
  function recheck(id) {
    var s = host().s, n = s.cloud.nodes[id], qs = questionsOf(s, id);
    body.textContent = "";
    var back = mk("button", "link back", "Back to your collection"); back.type = "button"; back.addEventListener("click", list);
    body.appendChild(back);
    body.appendChild(mk("h3", "mc-rt", "Quick re-check: " + (n ? n.label : "")));
    if (!qs.length) {
      body.appendChild(mk("p", "fine", "This lesson's questions aren't saved on this device any more. Open the lesson to bring its check back, then refresh from here."));
      var ob = mk("button", "btn sm primary", "Open lesson"); ob.type = "button"; ob.addEventListener("click", function () { dlg.close(); host().open(id); }); body.appendChild(ob);
      return;
    }
    body.appendChild(mk("p", "fine", "The same questions as your check. Get them all right and the card is bright again. Nothing is lost if you miss."));
    var ans = [], res = mk("div", "mc-res"); res.setAttribute("role", "status"); res.setAttribute("aria-live", "polite");
    qs.forEach(function (q, qi) {
      var set = mk("fieldset", "q mc-q"), lg = mk("legend"); text(lg, q.q); set.appendChild(lg);
      var fb = mk("p", "q-fb"); fb.hidden = true;
      var btns = shuffled(q.options.length).map(function (oi) {
        var b = mk("button", "mc-opt"); b.type = "button"; text(b, String(q.options[oi]));
        b.addEventListener("click", function () {
          if (ans[qi] != null) return;
          ans[qi] = oi;
          btns.forEach(function (x) { x.b.disabled = true; if (x.oi === q.answer) x.b.classList.add("right"); });
          if (oi !== q.answer) b.classList.add("wrong");
          fb.textContent = oi === q.answer ? "Right." : "Not quite. It's " + String.fromCharCode(65 + q.answer) + ": " + q.options[q.answer] + ".";
          fb.hidden = false;
          if (qs.every(function (_, i) { return ans[i] != null; })) done(qs.every(function (x, i) { return ans[i] === x.answer; }));
        });
        set.appendChild(b);
        return { b: b, oi: oi };
      });
      set.appendChild(fb); body.appendChild(set);
    });
    body.appendChild(res);
    function done(ok) {
      res.textContent = "";
      if (ok) {
        var r = review(id), when = r ? STEPS[r[0]] : 1;
        res.appendChild(mk("p", "mc-ok", "Bright again. Next review in " + plural(when, "day", "days") + "."));
      } else {
        res.appendChild(mk("p", "mc-miss", "Not quite this time. Your card stays as it is, and you can try again whenever."));
        var tb = mk("button", "btn sm", "Try again"); tb.type = "button"; tb.addEventListener("click", function () { recheck(id); }); res.appendChild(tb);
      }
      var bb = mk("button", "btn sm primary", "Back to your collection"); bb.type = "button"; bb.addEventListener("click", list); res.appendChild(bb);
      bb.focus();
    }
    var first = body.querySelector(".mc-opt"); if (first) first.focus();
  }
  function review(id) {
    var r = rec && rec.n[id]; if (!r) return null;
    r = rec.n[id] = [Math.min(STEPS.length - 1, r[0] + 1), Date.now()];
    persist(); sig = ""; sync();
    var n = host().s.cloud.nodes[id];
    cheer("review", (n ? n.label : "Card") + " is bright again.", "Next review in " + plural(STEPS[r[0]], "day", "days") + ".");
    nudges.forEach(function (b) { nudgeBtn(b.where, null); });
    repaint();
    return r;
  }

  /* ---------- styles, kept with the module so the app's stylesheet and weight stay as they are ---------- */
  function style() {
    if (!doc || doc.getElementById("mc-style")) return;
    var st = mk("style"); st.id = "mc-style";
    st.textContent = [
      ".mc-tools{display:flex;flex-wrap:wrap;align-items:center;gap:var(--s-2,8px);margin:var(--s-3,12px) 0}",
      ".mc-nudge{font:inherit;font-size:var(--t-sm,13.5px);padding:4px 12px;border-radius:999px;border:1px dashed #8f6400;background:transparent;color:var(--ink);cursor:pointer;min-height:32px}",
      "html:is([data-theme=dark],[data-theme=forest-dusk],[data-theme=ocean-deep],[data-theme=ember-glow],[data-theme=aurora]) .mc-nudge,html[data-theme=ikosagon] .mc-nudge{border-color:#f2c14e}",
      ".mc-nudge[hidden]{display:none}.mc-nudge:hover,.mc-nudge:focus-visible{background:rgba(var(--ink-rgb),.07)}",
      ".mc-nudge{white-space:nowrap}.mc-nudge.mc-home{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;background:var(--paper)}",
      ".mc-dlg{width:min(760px,96vw);max-height:90vh;padding:0;border:1px solid var(--rule);border-radius:var(--radius,10px);background:var(--paper);color:var(--ink);overflow:hidden;flex-direction:column}",
      ".mc-dlg[open]{display:flex}.mc-dlg::backdrop{background:var(--scrim,rgba(0,0,0,.4))}",
      ".mc-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--rule)}.mc-head h2{margin:0;font-size:var(--t-lg,19px)}",
      ".mc-body{overflow:auto;padding:12px 16px 20px;-webkit-overflow-scrolling:touch}",
      ".mc-due-banner{margin:8px 0;padding:8px 12px;border:1px dashed #8f6400;border-radius:var(--radius,10px)}",
      "html:is([data-theme=dark],[data-theme=forest-dusk],[data-theme=ocean-deep],[data-theme=ember-glow],[data-theme=aurora]) .mc-due-banner,html[data-theme=ikosagon] .mc-due-banner{border-color:#f2c14e}",
      ".mc-cell{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0}",
      ".mc-dlg .mc-cell.mc-due .gcard,.mc-dlg .mc-cell.mc-due .gcard.earned{filter:grayscale(.55) opacity(.7)}",
      ".mc-state{margin:0;font-size:var(--t-xs,12px);color:var(--soft)}.mc-due .mc-state{color:var(--ink);font-weight:600}",
      ".mc-opt{display:block;width:100%;text-align:left;margin:6px 0;padding:10px 12px;min-height:44px;font:inherit;color:var(--ink);background:var(--sheet);border:1px solid var(--rule);border-radius:var(--radius,10px);cursor:pointer}",
      ".mc-opt:disabled{cursor:default;color:var(--ink);opacity:1}.mc-opt.right{border-color:var(--ink);box-shadow:inset 4px 0 0 var(--ink)}.mc-opt.wrong{border-style:dashed}",
      ".mc-q{margin:12px 0;padding:0;border:0}.mc-q legend{padding:0;margin-bottom:6px;font-weight:600}",
      ".mc-res{margin-top:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mc-res p{flex:1 0 100%;margin:0}",
      ".mc-toast{position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;display:flex;flex-direction:column;gap:2px;max-width:min(92vw,380px);padding:10px 16px;border-radius:var(--radius,10px);border:1px solid #8f6400;background:var(--sheet);color:var(--ink);box-shadow:var(--lift,0 4px 14px rgba(0,0,0,.15));text-align:center;font-size:var(--t-sm,13.5px);pointer-events:none}",
      "html:is([data-theme=dark],[data-theme=forest-dusk],[data-theme=ocean-deep],[data-theme=ember-glow],[data-theme=aurora]) .mc-toast,html[data-theme=ikosagon] .mc-toast{border-color:#f2c14e}",
      ".mc-toast[hidden]{display:none}.mc-toast .mc-sub{color:var(--soft);font-size:var(--t-xs,12px)}",
      ".mc-spark{position:absolute;left:50%;top:-6px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:#c99700;opacity:0}",
      ".mc-toast.fx{animation:mc-pop .45s var(--ease,ease-out)}",
      ".mc-toast.fx .mc-spark{animation:mc-spark 1.1s ease-out}.mc-toast.mc-subject.fx .mc-spark{animation-duration:1.6s;box-shadow:-34px 6px 0 #c99700,34px 6px 0 #c99700,-18px -8px 0 #c99700,18px -8px 0 #c99700}",
      "@keyframes mc-pop{from{opacity:0;transform:translateX(-50%) translateY(10px) scale(.96)}to{opacity:1;transform:translateX(-50%)}}",
      "@keyframes mc-spark{0%{opacity:.9;transform:scale(.4)}100%{opacity:0;transform:translateY(-22px) scale(2.4)}}",
      "@media (prefers-reduced-motion:reduce){.mc-toast.fx,.mc-toast.fx .mc-spark{animation:none!important}.mc-spark{display:none}}",
      "@media (pointer:coarse){.mc-nudge{min-height:44px;padding:4px 14px}}",
      "@media (max-width:520px){.mc-dlg{width:100vw;max-height:94vh}}"
    ].join("\n");
    doc.head.appendChild(st);
  }

  var api = { sync: sync, home: home, deck: deck, look: look, open: open, stateOf: stateOf, dueIds: dueIds, STEPS: STEPS, KEY: KEY };
  root.IkoMastery = api;
  if (doc && host()) { if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", function () { home(); }); else home(); }
})(typeof window !== "undefined" ? window : this);
