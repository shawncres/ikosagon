/*
 * IkoLearn Learners Overview (IkoOverview): reusable read-only SVG mini-cloud renderer and "All clouds" overlay.
 * Pure DOM + SVG nodes only (no innerHTML, no network calls). Every profile is a first-class learner with their own
 * isolated cloud; switching always goes through IkoProfiles.switchTo().
 */
(function (root) {
  "use strict";
  var SVG_NS = "http://www.w3.org/2000/svg";
  var overlay = null, returnFocus = null, escBound = false;

  function el(doc, tag, cls, txt) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function svgEl(doc, tag, attrs) {
    var e = doc.createElementNS(SVG_NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (attrs[k] != null) e.setAttribute(k, String(attrs[k])); });
    return e;
  }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }

  function subjectHueOf(cloud, node) {
    var cur = node, guard = 0;
    while (cur && cur.parent && cloud.nodes[cur.parent] && guard++ < 16) cur = cloud.nodes[cur.parent];
    return cur && Number.isFinite(cur.hue) ? cur.hue : 32;
  }

  /* Read-only SVG mini-cloud cluster for one learner (clean starter ring when 0 topics). */
  function renderMiniCloud(doc, cloud, opts) {
    opts = opts || {};
    var C = opts.Cloud || root.IkoCloud;
    var W = 260, H = 152, CX = W / 2, CY = H / 2;
    var svg = svgEl(doc, "svg", { class: "ov-svg", viewBox: "0 0 " + W + " " + H, "aria-hidden": "true", focusable: "false" });

    var nodes = cloud && cloud.nodes ? cloud.nodes : null;
    var order = cloud && Array.isArray(cloud.order) ? cloud.order : (nodes ? Object.keys(nodes) : []);
    var live = order.map(function (id) { return nodes && nodes[id]; }).filter(function (n) { return n && !n.ghost; });

    /* Subtle ambient orbital guide rings */
    svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 44, class: "ov-orbit" }));
    svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 66, class: "ov-orbit ov-orbit-out" }));

    if (!live.length) {
      /* Clean starter constellation for a newly added learner */
      [[CX - 40, CY - 14], [CX + 38, CY - 18], [CX + 12, CY + 34]].forEach(function (pt) {
        svg.appendChild(svgEl(doc, "line", { x1: CX, y1: CY, x2: pt[0], y2: pt[1], class: "ov-edge ov-edge-seed" }));
        svg.appendChild(svgEl(doc, "circle", { cx: pt[0], cy: pt[1], r: 4, class: "ov-dot-seed" }));
      });
      svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 10, class: "ov-core-halo" }));
      svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 6.5, class: "ov-core" }));
      return svg;
    }

    var deckSet = {};
    if (Array.isArray(cloud.deck)) {
      cloud.deck.forEach(function (e) { var id = e && typeof e === "object" ? e.id : e; if (id) deckSet[id] = 1; });
    }

    /* Project real 3D layout coordinates (with gentle yaw/pitch) or deterministic radial fallback */
    var rawPos = (C && C.layout) ? C.layout(cloud) : null;
    var pts = {}, maxR = 0.001;
    var yaw = 0.42, pitch = 0.24, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

    if (rawPos) {
      live.forEach(function (n) {
        var p = rawPos[n.id];
        if (!p) return;
        var rx = p.x * cy - p.z * sy;
        var rz = p.x * sy + p.z * cy;
        var ry = p.y * cp - rz * sp;
        pts[n.id] = { x: rx, y: ry, z: rz };
        var d = Math.hypot(rx / 1.45, ry);
        if (d > maxR) maxR = d;
      });
    } else {
      var subs = live.filter(function (n) { return !n.parent; });
      subs.forEach(function (s, i) {
        var a = (i / Math.max(1, subs.length)) * Math.PI * 2 - Math.PI / 2;
        pts[s.id] = { x: Math.cos(a) * 1.15, y: Math.sin(a) * 0.85, z: 0 };
      });
      live.filter(function (n) { return n.parent; }).forEach(function (n, i) {
        var par = pts[n.parent] || { x: 0, y: 0 };
        var a = i * 2.39996;
        pts[n.id] = { x: par.x + Math.cos(a) * 0.45, y: par.y + Math.sin(a) * 0.4, z: 0 };
      });
      Object.keys(pts).forEach(function (id) {
        var d = Math.hypot(pts[id].x / 1.45, pts[id].y);
        if (d > maxR) maxR = d;
      });
    }

    var sx = (W * 0.4) / maxR, sy2 = (H * 0.39) / maxR, sc = Math.min(sx, sy2);
    var mapped = {};
    Object.keys(pts).forEach(function (id) {
      mapped[id] = {
        x: Math.max(14, Math.min(W - 14, CX + pts[id].x * sc * 1.12)),
        y: Math.max(14, Math.min(H - 14, CY + pts[id].y * sc))
      };
    });

    /* Edges: centre -> subjects, parent -> child */
    var edgesG = svgEl(doc, "g", { class: "ov-edges" });
    live.forEach(function (n) {
      var p = mapped[n.id];
      if (!p) return;
      var par = n.parent && mapped[n.parent] ? mapped[n.parent] : { x: CX, y: CY };
      var isSub = !n.parent;
      edgesG.appendChild(svgEl(doc, "line", {
        x1: par.x.toFixed(1), y1: par.y.toFixed(1), x2: p.x.toFixed(1), y2: p.y.toFixed(1),
        class: isSub ? "ov-edge ov-edge-sub" : "ov-edge"
      }));
    });
    svg.appendChild(edgesG);

    /* Nodes: back-to-front, subjects larger, earned cards with accent halo */
    var nodesG = svgEl(doc, "g", { class: "ov-nodes" });
    var sorted = live.slice().sort(function (a, b) {
      var za = pts[a.id] ? pts[a.id].z : 0, zb = pts[b.id] ? pts[b.id].z : 0;
      return za - zb;
    });
    sorted.forEach(function (n) {
      var p = mapped[n.id];
      if (!p) return;
      var hue = subjectHueOf(cloud, n);
      var isSub = !n.parent;
      var earned = Boolean(deckSet[n.id]);
      var r = isSub ? 5.6 : (earned ? 4.1 : 3.0);
      var fill = "hsl(" + Math.round(hue) + ", 54%, 52%)";
      if (earned) {
        nodesG.appendChild(svgEl(doc, "circle", { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: (r + 2.8).toFixed(1), class: "ov-earned-ring" }));
      }
      nodesG.appendChild(svgEl(doc, "circle", {
        cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: r.toFixed(1),
        class: isSub ? "ov-node ov-node-sub" : "ov-node",
        fill: fill
      }));
    });
    svg.appendChild(nodesG);

    /* Centre hub representing the learner */
    svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 9.5, class: "ov-core-halo" }));
    svg.appendChild(svgEl(doc, "circle", { cx: CX, cy: CY, r: 5.5, class: "ov-core" }));
    return svg;
  }

  /* Reusable learner cluster card for both the /ikolearn overlay and /ikolearn/learners. */
  function createClusterCard(doc, summary, opts) {
    opts = opts || {};
    var card = el(doc, "article", "ov-card" + (summary.active ? " is-active" : ""));
    card.dataset.id = summary.id;

    var openBtn = el(doc, "button", "ov-open lrn-pick");
    openBtn.type = "button";
    openBtn.dataset.id = summary.id;
    if (summary.active) openBtn.setAttribute("aria-current", "true");
    openBtn.setAttribute("aria-label", summary.active ? summary.name + " (learning now). Return to cloud" : "Switch to " + summary.name + "'s cloud");

    var stage = el(doc, "div", "ov-stage");
    stage.appendChild(renderMiniCloud(doc, summary.cloud, { Cloud: opts.Cloud }));
    openBtn.appendChild(stage);

    var meta = el(doc, "div", "ov-meta");
    var top = el(doc, "div", "ov-top");
    top.appendChild(el(doc, "span", "ov-name", summary.name));
    top.appendChild(el(doc, "span", summary.active ? "ov-badge is-active" : "ov-badge", summary.active ? "Learning now" : "Open"));
    meta.appendChild(top);

    var statText = summary.topics
      ? plural(summary.subjects, "subject") + " · " + plural(summary.topics, "topic") + " · " + plural(summary.cards, "card")
      : "Ready to start";
    meta.appendChild(el(doc, "p", "ov-stats", statText));

    if (summary.subjectNames && summary.subjectNames.length) {
      var tags = el(doc, "div", "ov-tags");
      summary.subjectNames.forEach(function (label) { tags.appendChild(el(doc, "span", "ov-tag", label)); });
      meta.appendChild(tags);
    }

    openBtn.appendChild(meta);
    openBtn.addEventListener("click", function () { if (opts.onSelect) opts.onSelect(summary); });
    card.appendChild(openBtn);

    if (opts.manage) {
      var bar = el(doc, "div", "ov-manage");
      var renBtn = el(doc, "button", "link ov-act", "Rename"); renBtn.type = "button";
      bar.appendChild(renBtn);

      var status = el(doc, "p", "fine ov-msg"); status.setAttribute("role", "status");

      renBtn.addEventListener("click", function () {
        if (card.querySelector(".ov-rename-form")) return;
        var form = el(doc, "form", "ov-rename-form"); form.setAttribute("autocomplete", "off");
        var inp = el(doc, "input", "ov-rename-in"); inp.type = "text"; inp.maxLength = 30; inp.required = true; inp.value = summary.name;
        inp.setAttribute("aria-label", "New name for " + summary.name);
        var save = el(doc, "button", "btn sm", "Save"); save.type = "submit";
        var cancel = el(doc, "button", "link ov-act", "Cancel"); cancel.type = "button";
        form.appendChild(inp); form.appendChild(save); form.appendChild(cancel);
        bar.hidden = true;
        card.insertBefore(form, status);
        inp.focus(); inp.select();
        cancel.addEventListener("click", function () { form.remove(); bar.hidden = false; status.textContent = ""; renBtn.focus(); });
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          var res = opts.onRename ? opts.onRename(summary.id, inp.value) : null;
          if (!res) { status.textContent = "Use a unique first name."; inp.focus(); }
        });
      });

      if (opts.total > 1) {
        var remBtn = el(doc, "button", "link ov-act ov-danger", "Remove"); remBtn.type = "button";
        bar.appendChild(remBtn);
        remBtn.addEventListener("click", function () {
          if (card.querySelector(".ov-confirm-row")) return;
          var row = el(doc, "div", "ov-confirm-row");
          row.appendChild(el(doc, "span", "fine", "Remove " + summary.name + " from this device?"));
          var yes = el(doc, "button", "btn sm ov-danger-btn", "Remove"); yes.type = "button";
          var no = el(doc, "button", "link ov-act", "Cancel"); no.type = "button";
          row.appendChild(yes); row.appendChild(no);
          bar.hidden = true;
          card.insertBefore(row, status);
          no.focus();
          no.addEventListener("click", function () { row.remove(); bar.hidden = false; remBtn.focus(); });
          yes.addEventListener("click", function () { if (opts.onRemove) opts.onRemove(summary.id); });
        });
      }

      card.appendChild(bar);
      card.appendChild(status);
    }

    return card;
  }

  function isOpen() { return Boolean(overlay && !overlay.hidden); }

  function closeOverlay() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    var rf = returnFocus;
    returnFocus = null;
    if (rf && rf.focus) { try { rf.focus(); } catch { /* ignore */ } }
  }

  /* Open the in-app "All clouds" overview overlay (only called when 2+ learners exist). */
  function openOverlay(opts) {
    opts = opts || {};
    var doc = opts.doc || document;
    var PR = opts.Profiles || root.IkoProfiles;
    var C = opts.Cloud || root.IkoCloud;
    var S = opts.storage || root.localStorage;
    if (!PR) return false;
    var items = PR.summaries(S, C);
    if (items.length < 2) return false;

    returnFocus = doc.activeElement;
    if (!overlay) {
      overlay = el(doc, "div", "ov-backdrop");
      overlay.id = "all-clouds";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-labelledby", "ov-title");
      overlay.addEventListener("click", function (e) { if (e.target === overlay) closeOverlay(); });
      doc.body.appendChild(overlay);
    }
    if (!escBound) {
      escBound = true;
      doc.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) { e.preventDefault(); closeOverlay(); } });
    }

    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);

    var panel = el(doc, "div", "ov-dialog");
    var head = el(doc, "header", "ov-head");
    var hgroup = el(doc, "div", "ov-hgroup");
    hgroup.appendChild(el(doc, "p", "ov-kicker", "Learners overview"));
    var title = el(doc, "h2", "ov-title", "All clouds"); title.id = "ov-title";
    hgroup.appendChild(title);
    hgroup.appendChild(el(doc, "p", "ov-sub", "Each learner has their own cloud, Deck and progress on this device."));
    var closeBtn = el(doc, "button", "card-x ov-close", "×");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close All clouds");
    closeBtn.addEventListener("click", closeOverlay);
    head.appendChild(hgroup);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    var grid = el(doc, "div", "ov-grid");
    items.forEach(function (summary) {
      grid.appendChild(createClusterCard(doc, summary, {
        Cloud: C,
        onSelect: function (s) {
          if (s.active) { closeOverlay(); return; }
          PR.switchTo(S, s.id);
          if (opts.onSwitch) opts.onSwitch(s.id);
        }
      }));
    });
    panel.appendChild(grid);

    var foot = el(doc, "footer", "ov-foot");
    var addForm = el(doc, "form", "ov-add"); addForm.setAttribute("autocomplete", "off");
    var addIn = el(doc, "input", "ov-add-in");
    addIn.type = "text"; addIn.maxLength = 30; addIn.required = true; addIn.placeholder = "Add learner (first name)";
    addIn.setAttribute("aria-label", "Add learner first name");
    var addBtn = el(doc, "button", "btn sm", "+ Add learner"); addBtn.type = "submit";
    var addMsg = el(doc, "p", "fine ov-add-msg"); addMsg.setAttribute("role", "status");
    addForm.appendChild(addIn); addForm.appendChild(addBtn);
    addForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var r;
      try { r = PR.add(S, addIn.value); } catch { r = { ok: false, why: "full-store" }; }
      if (r.ok) { if (opts.onSwitch) opts.onSwitch(r.id); return; }
      addMsg.textContent = r.why === "taken" ? "That name is already on this device." : r.why === "full" ? "Maximum learners reached (" + PR.MAX + ")." : r.why === "full-store" ? "Device storage is full." : "Please enter a first name.";
      addIn.focus();
    });
    foot.appendChild(addForm);

    var manage = el(doc, "a", "link ov-manage-link", "Manage learners");
    manage.href = "/ikolearn/learners";
    foot.appendChild(manage);
    foot.appendChild(addMsg);
    panel.appendChild(foot);

    overlay.appendChild(panel);
    overlay.hidden = false;
    var first = panel.querySelector(".ov-open");
    if (first) first.focus();
    return true;
  }

  var api = { renderMiniCloud: renderMiniCloud, createClusterCard: createClusterCard, openOverlay: openOverlay, closeOverlay: closeOverlay, isOpen: isOpen };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.IkoOverview = api;
})(typeof window !== "undefined" ? window : this);
