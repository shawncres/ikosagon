/*
 * The Learners overview page (/ikolearn/learners): visual mini-clouds for every learner on this device, 1-click switch,
 * rename/remove management, add a learner, and learning for yourself <-> guiding.
 * Everything goes through IkoProfiles (additive storage). Text/SVG nodes only; 0 calls.
 */
(function () {
  "use strict";
  var PR = window.IkoProfiles, OV = window.IkoOverview, C = window.IkoCloud, doc = document, host = doc.getElementById("lrn"), S = window.localStorage;
  if (!PR || !host) return;
  try { PR.reconcile(S); } catch { /* keep going */ }
  var APP = "/ikolearn/";
  function el(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function go() { window.location.href = APP; }

  function addForm(label, note) {
    var f = el("form", "lrn-add"); f.setAttribute("autocomplete", "off");
    var l = el("label", "", label); l.setAttribute("for", "lrn-name");
    var row = el("div", "row"), i = el("input"); i.id = "lrn-name"; i.maxLength = 30; i.required = true; i.autocomplete = "off"; i.placeholder = "First name";
    var b = el("button", "btn", "Add"); b.type = "submit";
    row.appendChild(i); row.appendChild(b);
    var msg = el("p", "fine"); msg.setAttribute("role", "status");
    f.appendChild(l); f.appendChild(row); if (note) f.appendChild(el("p", "fine", note)); f.appendChild(msg);
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var r;
      try { r = PR.add(S, i.value); } catch { r = { ok: false, why: "full-store" }; }
      if (r.ok) return go();
      msg.textContent = r.why === "taken" ? "There's already a learner with that name. Try adding an initial." : r.why === "full" ? "That's the most learners for one device (" + PR.MAX + ")." : r.why === "full-store" ? "This device's storage is full, so no learner was added." : "Please write a first name.";
      i.focus();
    });
    return f;
  }

  function renderGrid(items) {
    var sec = el("section", "fam-sec"); sec.setAttribute("aria-label", "Learners overview");
    var grid = el("div", "ov-grid lrn-list");
    items.forEach(function (summary) {
      if (OV && OV.createClusterCard) {
        grid.appendChild(OV.createClusterCard(doc, summary, {
          Cloud: C,
          manage: true,
          total: items.length,
          onSelect: function (s) {
            if (!s.active) PR.switchTo(S, s.id);
            go();
          },
          onRename: function (id, nextName) {
            var r = PR.rename(S, id, nextName);
            if (r) draw();
            return r;
          },
          onRemove: function (id) {
            if (PR.remove(S, id)) draw();
          }
        }));
      }
    });
    sec.appendChild(grid);
    return sec;
  }

  function draw() {
    while (host.firstChild) host.removeChild(host.firstChild);
    var ix = PR.current(S);
    var head = el("header", "fam-head");
    head.appendChild(el("p", "fam-kicker", "Learners overview"));
    host.appendChild(head);
    if (!ix) {
      head.appendChild(el("h1", "", "Nobody here yet"));
      head.appendChild(el("p", "fam-lede", "Open IkoLearn to begin your learning cloud."));
      var a = el("a", "", "Open IkoLearn"); a.href = APP; host.appendChild(a);
      return;
    }
    var items = PR.summaries(S, C), now = items.filter(function (p) { return p.active; })[0];
    if (ix.mode === "guide" || items.length > 1) {
      head.appendChild(el("h1", "", "All clouds"));
      head.appendChild(el("p", "fam-lede", "Each learner has their own cloud, Deck and progress on this device. Select any cloud to open it."));
      host.appendChild(renderGrid(items));
      var add = el("section", "fam-sec"); add.appendChild(addForm("Add a learner", "First name only. Each learner starts with their own isolated cloud.")); host.appendChild(add);
      var more = el("section", "fam-sec");
      var p2 = el("p", "fine");
      if (ix.mode === "guide") {
        var solo = el("button", "link", "Switch to learning for yourself" + (now ? " (as " + now.name + ")" : "")); solo.type = "button"; solo.id = "lrn-self";
        solo.addEventListener("click", function () { PR.setMode(S, "self"); go(); });
        p2.appendChild(solo); p2.appendChild(doc.createTextNode(". Other learners stay saved on this device and remain isolated."));
      } else {
        var g = el("button", "link", "Switch to guiding other learners"); g.type = "button"; g.id = "lrn-guide";
        g.addEventListener("click", function () { PR.setMode(S, "guide"); draw(); });
        p2.appendChild(g); p2.appendChild(doc.createTextNode(" (" + (items.length - 1) + " more saved on this device)"));
      }
      more.appendChild(p2);
      host.appendChild(more);
    } else {
      head.appendChild(el("h1", "", "Learning for yourself"));
      head.appendChild(el("p", "fam-lede", "IkoLearn is set up for one learner" + (now ? ", " + now.name : "") + ". Add another learner here anytime: each gets their own cloud, Deck and progress."));
      host.appendChild(renderGrid(items));
      var add2 = el("section", "fam-sec"); add2.appendChild(addForm("Add a learner", "First name only. " + (now ? now.name + "'s learning stays completely untouched." : ""))); host.appendChild(add2);
    }
  }
  draw();
})();
