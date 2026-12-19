/*
 * IkoLearn orchestrator: decides, on the device and with no model calls, what to offer next.
 *   suggest()      a short set of cards to pick up (a ready test, the next step in an active chain, a deck card, something new)
 *   draw()         one card for the holder: a weighted deck draw with light subject balancing, else the best suggestion
 *   wantChildren() whether a lesson call should also bring this topic's child topics (piggybacked on the same call)
 *   childrenReady() whether child topics that arrived with a lesson may now grow onto the cloud (the topic was engaged)
 *   testState()    whether a parent is ready for a test, built only from what has been completed under it
 *   lessonContext() / testRequest() / createRequest()  the prompt context for the one call that follows
 *   onboarding()   the soft opening (one open question, on the device), needsOnboarding() / reask() when to ask
 *   needsNext()    whether a parent is ready for "what comes next" (one creation call, cached, only when needed)
 * It reads the cloud, the deck, completion, the profile and the ranking (rank.js). It never calls the model itself:
 * it decides when a call is worth making and what context goes with it.
 */
(function (root) {
  "use strict";
  /* eslint-disable @typescript-eslint/no-require-imports -- UMD: Node tests load the modules, the browser has globals */
  var node_ = typeof module !== "undefined" && module.exports;
  var C = node_ ? require("./cloud-model.js") : root.IkoCloud;
  var D = node_ ? require("./deck.js") : root.IkoDeck;
  var RK = node_ ? require("./rank.js") : root.IkoRank;
  /* eslint-enable @typescript-eslint/no-require-imports */

  var PLAN = {
    suggest: 3,
    /* Where Next in a lesson: the next step plus up to this many other topics in progress */
    whereNext: 3,
    nearDist: 2, /* Where Next: within 2 steps in the tree (a child, a sibling) is a related branch; anything further is for Also in progress */
    related: 2, /* Where Next: up to 2 related or deeper steps after "continue this path" (3 boxes at most) */
    /* a topic counts as engaged (its waiting child topics grow) after a right answer, "I've got it", a second visit or 2 minutes reading */
    engaged: { correct: 1, visits: 2, seconds: 120 },
    /* a test node appears for a parent once its core children are sufficiently complete: at least half of them and
       at least 2 (so 2 of 2, 2 of 4, 3 of 5); after an attempt it is offered again once 2 more children are completed */
    test: { share: 0.5, min: 2, again: 2, questions: 5 },
    /* a node still waiting on a prerequisite ("after X") ranks this much lower, so unlocked topics come first */
    locked: 2,
    /* chains touched within this many days count as active (their next step is suggested) */
    recentDays: 10,
    depth: 7,
    /* onboarding while the learner has fewer than this many topics; a light re-ask at most every few days when the
       cloud is thin (fewer open topics than this) or they seem stuck (this many visits without opening a lesson) */
    thinTopics: 3,
    reask: { days: 3, open: 3, stuckVisits: 3 },
    /* a child's place in the parent's logical order (foundational first) is worth this much against its rank score */
    orderWeight: 0.6,
    /*
     * Directions (0 calls): the cloud as a map, not one course.
     *   invite: "Want to add another direction?" while the cloud has fewer subjects than this, until it is dismissed
     *     or used `invites` times (a second and a third direction), then quiet.
     *   revisit: on a return visit, up to `max` subjects untouched for `days` days, beside "something new"; a
     *     dismissal rests it for `quietDays`.
     *   insight: one soft note, only after real saved progress: `lessons` finished lessons and `right` right answers,
     *     across at least `subjects` subjects. Then a strength (steadyRight right answers and steadyDone finished in
     *     one subject), a connection (a topic building on one from another subject, or two subjects finished side by
     *     side within togetherDays) or growth (growMin finished in one subject within growDays).
     */
    directions: {
      invite: 3, invites: 2,
      revisit: { days: 5, max: 2, quietDays: 7 },
      insight: { lessons: 4, right: 10, subjects: 2, steadyRight: 8, steadyDone: 3, togetherDays: 7, growDays: 14, growMin: 3 }
    }
  };
  var DAY = 86400000;

  function nodeOf(cloud, id) { return id && cloud.nodes[id] ? cloud.nodes[id] : null; }
  /* rank scores, with topics still waiting on a prerequisite moved behind unlocked ones (they stay visible and learnable) */
  function scores(cloud, now) {
    var sc = RK ? RK.scores(cloud, now) : {};
    cloud.order.forEach(function (id) { if (cloud.nodes[id] && C.lockedBy(cloud, id).length) sc[id] = (sc[id] || 0) - PLAN.locked; });
    return sc;
  }
  function topRank(cloud, now) { var out = {}; (RK ? RK.top(cloud, { now: now }) : []).forEach(function (r) { out[r.id] = r.rank; }); return out; }

  function engaged(cloud, id) {
    var n = nodeOf(cloud, id), E = PLAN.engaged;
    if (!n || n.ghost) return false;
    return (n.correct || 0) >= E.correct || n.mastery >= C.MASTERED || (n.engaged || 0) >= E.visits || (n.spent || 0) >= E.seconds;
  }
  /* Ask the lesson call for child topics when the topic has none yet, isn't an end, and nothing is already waiting. */
  /* Levels below a subject (the subject itself is 0). There is no depth cap. From the third level down, offer a sibling or Continue deeper; generation is not stopped. */
  var DEPTH_CAP = { soft: 0, hard: 0 };
  function levelsBelow(cloud, id) { var d = C.depthOf(cloud, id); return d ? d - 1 : 0; }
  function capped() { return ""; }
  function depthChoices(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n || levelsBelow(cloud, id) < 3) return null;
    var subj = C.subjectOf(cloud, id), sib = null;
    if (n.parent) {
      C.childrenOf(cloud, n.parent).some(function (c) {
        if (c.id !== id && !C.isDone(cloud, c.id)) { sib = c.id; return true; }
        return false;
      });
    }
    return { capped: false, hard: false, test: subj ? subj.id : id, sibling: sib, deeper: true };
  }
  function goDeeper(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n) return false;
    n.deeper = true;
    cloud.rev = (cloud.rev || 0) + 1;
    return true;
  }
  function wantChildren(cloud, id) {
    var n = nodeOf(cloud, id);
    return Boolean(n && !n.path && !n.end && !n.pending);
  }
  function childrenReady(cloud, id) { var n = nodeOf(cloud, id); return Boolean(n && n.pending && engaged(cloud, id)); }

  /*
   * A parent's children in the order to offer them: the logical order (its path, foundational first, as the model
   * ordered them) mixed with the ranking (the learner's use, chain heat and the model's importance score from the
   * creation call): key = rank score + PLAN.orderWeight x (1 - place / (steps + 1)), explored ones a little ahead of dotted ones.
   * So the first logical step usually leads, but a much more important or much-used child moves up. Nothing is hidden.
   */
  function orderedChildren(cloud, pid, sc) {
    var n = nodeOf(cloud, pid);
    if (!n) return [];
    sc = sc || scores(cloud);
    var path = n.path ? n.path.ids.filter(function (x) { return nodeOf(cloud, x) && cloud.nodes[x].parent === pid; }) : [];
    var L = path.length;
    /* the core sequence (and children from before roles existed); side paths are listed separately (sidePaths) */
    return C.coreChildren(cloud, pid).map(function (c, i) {
      var pos = path.indexOf(c.id);
      return { id: c.id, i: i, s: (sc[c.id] || 0) + PLAN.orderWeight * (1 - (pos < 0 ? L : pos) / (L + 1)) + (c.ghost ? 0 : 0.2) };
    }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return x.id; });
  }
  /* Side paths of a parent, by rank: [{ id, off }] (off: the core step it branches from). Never block the branch. */
  function sidePaths(cloud, pid, sc) {
    sc = sc || scores(cloud);
    return C.sidePaths(cloud, pid).map(function (x, i) { return { id: x.id, off: x.off, i: i, s: (sc[x.id] || 0) + (cloud.nodes[x.id].ghost ? 0 : 0.2) }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (x) { return { id: x.id, off: x.off }; });
  }
  /* The next unfinished child of a parent in that order (null when all are done). */
  /*
   * The recommended next step from a topic, the same everywhere it is shown (the lesson's Where Next, Your Path, the
   * parents & teachers view): the learner's own fork pick first, then the best-ranked unfinished child (logical order +
   * use + the model's importance), else the usual walk up the tree. Pure, 0 calls.
   */
  function nextStep(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n) return null;
    var pick = n.fork && n.fork.picked;
    if (!(pick && nodeOf(cloud, pick) && !C.isDone(cloud, pick))) { var k = nextChild(cloud, id); if (k) return k; }
    return C.nextFor(cloud, id);
  }
  function nextChild(cloud, pid, sc) {
    var ids = orderedChildren(cloud, pid, sc);
    for (var i = 0; i < ids.length; i++) if (!finished(cloud, ids[i])) return ids[i];
    return null;
  }
  /* Fork choices in display order: by rank, keeping each choice's reason with it. */
  function orderChoices(cloud, fork, sc) {
    if (!fork || !fork.ids) return [];
    sc = sc || scores(cloud);
    return fork.ids.map(function (id, i) { return { id: id, why: fork.why[i] || "", i: i, s: sc[id] || 0 }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; });
  }

  /* ---------- tests ---------- */
  function testState(cloud, pid) {
    var p = nodeOf(cloud, pid), T = PLAN.test;
    if (!p || p.ghost) return null;
    var done = C.doneChildren(cloud, pid), cp = C.coreProgress(cloud, pid);
    var want = C.needOf(cp.total, T.share, T.min);
    var enough = cp.total >= T.min && cp.done >= want;
    var t = C.testOf(cloud, pid), tried = Boolean(t && t.attempts);
    var fresh = !tried || done.length >= (t.n || 0) + T.again;
    return {
      id: pid, ready: enough && fresh, done: done, taken: tried, best: t ? t.best || 0 : 0, attempts: t ? t.attempts || 0 : 0,
      need: enough ? 0 : Math.max(0, (cp.total >= T.min ? want : T.min) - cp.done)
    };
  }
  /* Every parent with a test ready, highest ranked first. */
  function readyTests(cloud, now) {
    var sc = scores(cloud, now), out = [];
    cloud.order.forEach(function (id) { var s = testState(cloud, id); if (s && s.ready) out.push(s); });
    return out.sort(function (a, b) { return (sc[b.id] || 0) - (sc[a.id] || 0) || b.done.length - a.done.length; });
  }
  /* What a test may be built from: the parent (if its lesson was opened) and its completed children, with their card lines. */
  function testRequest(cloud, pid) {
    var p = nodeOf(cloud, pid), st = testState(cloud, pid);
    if (!p || !st) return null;
    var items = [];
    if (p.opened || C.isDone(cloud, pid)) items.push({ label: p.label, line: p.blurb || "" });
    st.done.forEach(function (x) { var c = cloud.nodes[x]; items.push({ label: c.label, line: c.blurb || "" }); });
    return { focus: p.label, trail: C.trail(cloud, pid), material: items.slice(0, 8), ids: [pid].concat(st.done) };
  }

  /* ---------- onboarding, the light re-ask, and "what comes next" ---------- */
  /* The soft opening: said once, before the first open question. Joint and unhurried; nothing is asked about age or place. */
  var OPENING = "Let's begin making a learning path together. We can add more as we go along.";
  /*
   * The first-run questions, in order, each skippable: the name (only when missing), then one open question answered
   * in the learner's own words, opened by OPENING. There is no topic list and no age or region anywhere: the answer
   * goes to one creation call ("start"), and the model proposes the first parents from it. Skip makes no call: the
   * question stays open (the chat box), and the path starts from the first thing the learner offers.
   */
  function onboarding(cloud, hasName) {
    var name = cloud && cloud.name ? cloud.name : "";
    var qs = [];
    if (!hasName) qs.push({ id: "name", q: "First, what's your first name?", input: true });
    var first = openQuestion(cloud, "curious");
    first.q = (name && hasName ? "Hi " + name + ". " : "") + OPENING + "\n\n" + first.q;
    qs.push(first);
    return qs;
  }
  /*
   * An open question in the learner's own words (a free-text field). "curious": the first one, with easy-click examples
   * (ex: they come only from the API, see examples() below; there is no topic list on the device); "grow": the optional,
   * soft personal-development question, offered once by Iko after the first path has begun (one "more" call, only if answered);
   * "reask": later, when the cloud is thin or they seem stuck. One wording for everyone (no age-based variants).
   */
  function openQuestion(cloud, kind) {
    var Q = {
      curious: ["What are you curious about, or what do you enjoy?", "Anything goes: a hobby, something you've wondered about, a thing you'd like to be better at."],
      grow: ["When you like: is there something you'd like to grow in yourself?", "Optional. A habit, a strength, a way of being."],
      reask: ["What's caught your interest lately?", ""]
    }[kind];
    /* ex: the API's easy-click answers under it ("growth": the second set from the same cached call) */
    return { id: kind, q: Q[0], hint: Q[1], open: true, input: true, ex: kind === "grow" ? "growth" : true, go: kind === "curious" ? "Begin" : kind === "grow" ? "Add it" : "Build my path", ph: "In your own words" };
  }
  /*
   * A learner who has already started is not new: a card in the deck, a lesson in progress, or a topic they opened,
   * spent time on or answered on. They are never sent back through the first questions (their cloud and deck stay as
   * they are); the light re-ask can fill in their interests later.
   */
  function hasStarted(cloud) {
    if ((cloud.deck || []).length || (cloud.active && cloud.nodes[cloud.active])) return true;
    return cloud.order.some(function (id) { var n = cloud.nodes[id]; return n && n.parent && !n.ghost && (n.opened || n.engaged > 0 || n.correct > 0 || n.spent > 0); });
  }
  function needsOnboarding(cloud) { var p = C.profileOf(cloud); return !p.onboarded && C.topicCount(cloud) < PLAN.thinTopics && !hasStarted(cloud); }
  /* Topics still open to learn (not done, not an end), dotted ones included. */
  function openTopics(cloud) { return cloud.order.filter(function (id) { var n = cloud.nodes[id]; return n.parent && !n.end && !C.isDone(cloud, id); }).length; }
  /*
   * One light question when the cloud is thin or the learner seems stuck (and not asked in the last few days).
   * -> { q, chips, why } or null. Answering it is one creation call ("more").
   */
  function reask(cloud, now) {
    now = now || Date.now();
    var p = C.profileOf(cloud), R = PLAN.reask;
    if (!(p.onboarded || hasStarted(cloud)) || (p.askedAt && now - p.askedAt < R.days * DAY)) return null;
    var thin = openTopics(cloud) < R.open, stuck = (p.visits || 0) - (p.lessonVisit || 0) >= R.stuckVisits;
    if (!thin && !stuck) return null;
    var o = openQuestion(cloud, "reask");
    return { q: thin ? o.q : "Want to try something different? What do you enjoy these days?", open: true, ex: true, ph: o.ph, why: thin ? "thin" : "stuck" };
  }
  /*
   * "What comes next" for a parent: when it has no unfinished children left (all done, or none yet after it was
   * engaged), it isn't an end, and we haven't already asked at this point (node.asked = finished children + 1 when
   * asked). Cached that way, so it costs one call per step forward, only when needed.
   */
  function needsNext(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n || (!n.parent && !n.path) || n.ghost || n.end || n.pending || capped(cloud, id)) return false; /* a subject qualifies once it has its own path (made by a creation call) */
    var kids = C.coreChildren(cloud, id), done = C.doneCore(cloud, id).length; /* only the core sequence counts: side paths never block */
    if (kids.some(function (c) { return !C.isDone(cloud, c.id) && !c.end; })) return false;
    if (!kids.length && !engaged(cloud, id)) return false;
    var par = nodeOf(cloud, n.parent);
    if (!kids.length && par && par.path && par.path.ids.indexOf(id) >= 0) return false; /* a finished step hands "what next" to its parent (it still grows through its lessons) */
    if (kids.length && !done) return false;
    return n.asked !== done + 1;
  }
  /*
   * A bridge is needed when a topic the learner just talked about landed right under its subject although the model's
   * chain was shallow (Sets straight under Computer Science). Not for parents made by a creation call (a one-link chain
   * is right for them), not twice for the same topic (node.bridged).
   */
  function needsBridge(cloud, id, chainLen) {
    var n = nodeOf(cloud, id);
    if (!n || !n.parent || n.ghost || n.made || n.bridged) return false;
    var par = nodeOf(cloud, n.parent);
    return Boolean(par && !par.parent) && (chainLen == null || chainLen < 2);
  }
  /* a bounded, relevant set of the learner's subjects for a prompt (C.promptSubjects): flat however big the cloud grows */
  function promptParents(cloud, id, text) { return C.promptSubjects(cloud, id, text).map(function (s) { return s.label; }); }
  function bridgeRequest(cloud, id) {
    var n = nodeOf(cloud, id), subj = n ? C.ancestry(cloud, id).map(function (x) { return cloud.nodes[x]; })[0] : null;
    return n ? { kind: "bridge", focus: n.label, focusParent: subj ? subj.label : "", trail: C.trail(cloud, id), parents: promptParents(cloud, id) } : null;
  }
  /*
   * The one-time repair after a bridge: when the bridged chain is still shallow (fewer than 2 links between the subject
   * and the topic: Computer Science > Python > Sets), ask once more whether a level was skipped. At most once per
   * topic, ever (node.repaired is set before the call and stored).
   */
  function needsRepair(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n || !n.parent || n.ghost || !n.bridged || n.repaired) return false;
    return C.checkChain(cloud, id, C.chainOf(cloud, id).slice(0, -1)).shallow;
  }
  function repairRequest(cloud, id) {
    var b = bridgeRequest(cloud, id);
    return b ? Object.assign(b, { repair: true }) : null;
  }

  /*
   * Merging: when a parent is ready to form (or upgrade) a higher-valued card. No calls, deterministic, quiet.
   *   form     the parent is Achieved itself AND its core is sufficiently complete: at least MERGE.share of its core
   *            children done and at least MERGE.min (so 2 of 2, 3 of 4, 4 of 5); every completed child not yet absorbed joins
   *   upgrade  a merged parent takes the next batch: >= MERGE.batch newly completed children, or the last ones that
   *            complete its whole core sequence
   *   a passed test never merges on its own any more; when it coincides with a merge, the merge is marked "test"
   * Merges are never undone: absorbed links and merge levels only grow. Plans run deepest first, so a child can merge
   * its own subtopics and then count for its parent.
   */
  var MERGE = { share: 0.75, min: 2, batch: 2 };
  function mergePlan(cloud, pid) {
    var p = nodeOf(cloud, pid);
    if (!p || !p.parent || p.ghost) return null;
    var fresh = C.childrenOf(cloud, pid).filter(function (c) { return c && c.id !== pid && c.parent === pid && !c.ghost && !c.absorbedInto && C.isDone(cloud, c.id); });
    if (!fresh.length) return null;
    var ids = fresh.map(function (c) { return c.id; });
    var t = C.testOf(cloud, pid), tested = Boolean(t && t.passAt && t.passAt > (p.mergedAt || 0));
    if (!p.ml) {
      var cp = C.coreProgress(cloud, pid);
      if (!cp.total || cp.done < C.needOf(cp.total, MERGE.share, MERGE.min) || !C.isAchieved(cloud, pid)) return null;
      return { id: pid, ids: ids, why: tested ? "test" : "core" };
    }
    var coreLeft = C.gateCore(cloud, pid).filter(function (c) { return !c.absorbedInto && ids.indexOf(c.id) < 0; }).length;
    var coreNow = fresh.some(function (c) { return c.role !== "optional"; });
    return fresh.length >= MERGE.batch || (coreNow && !coreLeft) ? { id: pid, ids: ids, why: tested ? "test" : "batch" } : null;
  }
  function mergePlans(cloud) {
    return cloud.order.filter(function (id) { var n = cloud.nodes[id]; return n && n.parent; })
      .sort(function (a, b) { return C.depthOf(cloud, b) - C.depthOf(cloud, a); })
      .map(function (id) { return mergePlan(cloud, id); }).filter(Boolean);
  }
  /* Applies every ready merge (deepest first, re-planning after each, so recursion settles in one pass). -> [{ id, level, ids, why }] */
  function settleMerges(cloud, t) {
    var out = [], guard = 0, plan;
    while (guard++ < 50 && (plan = mergePlans(cloud)[0])) {
      var r = C.mergeInto(cloud, plan.id, plan.ids, t, plan.why);
      if (!r) break;
      r.why = plan.why;
      out.push(r);
    }
    return out;
  }

  /* Parents ready for "what comes next", highest ranked first. */
  function readyNext(cloud, now) {
    var sc = scores(cloud, now);
    return cloud.order.filter(function (id) { return needsNext(cloud, id); }).sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0); });
  }
  /*
   * The context for a creation call. kind: "start" (first parents), "more" (a new interest), "next" (for parent id).
   * The ranking steers what is asked for: the learner's top topics go along as favorites.
   */
  function createRequest(cloud, kind, id, extra) {
    var p = C.profileOf(cloud), n = nodeOf(cloud, id);
    var req = { kind: kind, interests: (extra && extra.interests) || (p.interests || []).slice(-5), favorites: (RK ? RK.top(cloud, { n: 5 }) : []).map(function (r) { return r.label; }) };
    /* a new direction: it fans out from the learner's own words, so it doesn't lean on their most-used topics */
    if (extra && extra.direction) req.favorites = [];
    /* the learner's own words (start / more): sent once, never stored; the model reads it, nothing on the device matches it */
    if (extra && extra.about) req.about = String(extra.about).slice(0, 300);
    /* start only: the optional personal-development answer, in the same call */
    if (kind === "start" && extra && extra.grow) req.grow = String(extra.grow).slice(0, 200);
    /* subjects to file new parents under: only the learner's own (no subject names are built in) */
    req.parents = promptParents(cloud, n ? id : null, req.about || "");
    if (kind === "next" && n) {
      var subj = C.subjectOf(cloud, id);
      req.focus = n.label; req.trail = C.trail(cloud, id); req.known = C.knownUnder(cloud, id);
      req.subject = subj ? subj.label : n.label;
      req.interest = interestFor(cloud, subj || n);
    }
    return req;
  }
  /* The learner's own words for this subject, else the subject name, so every next-topic prompt has both. */
  function interestFor(cloud, subjectNode) {
    var label = subjectNode ? subjectNode.label : "";
    var best = "", score = 0;
    ((C.profileOf(cloud).interests) || []).forEach(function (x) {
      var s = C.nameScore ? C.nameScore(x, label) : 0;
      if (s > score) { score = s; best = x; }
    });
    return best || label;
  }

  /*
   * The easy-click examples, a few at a time (More steps through them on the device, no call). `generic` is the set the
   * API made (one cached call a day, the same for everyone); this file holds no examples of its own. Once a cloud exists
   * they are personalised from the ranking: the learner's next steps and something new in each subject (labels the
   * creation calls made, best ranked first, minus the cards already suggested) come before the generic ones, and
   * generic ones already on the cloud drop out.
   * -> [string]. With no API set and no cloud there is nothing to show (the app offers Try again instead).
   */
  function examples(cloud, generic, now) {
    var out = [], seen = {}, onCloud = {};
    var add = function (t) { t = String(t || "").trim(); var k = t.toLowerCase(); if (t && !seen[k]) { seen[k] = 1; out.push(t); } };
    if (cloud && C.subjects(cloud).length) {
      now = now || Date.now();
      var sc = scores(cloud, now);
      cloud.order.forEach(function (id) { var n = cloud.nodes[id]; if (n && n.parent) onCloud[n.label.toLowerCase()] = 1; });
      var mine = nextSteps(cloud, now, sc).map(function (x) { return x.id; })
        .concat(exploreAll(cloud, now, sc, function (id) { return C.isDone(cloud, id); }, 6).map(function (x) { return x.id; }));
      /* not the cards already offered above (the suggestions): the row adds to them, never repeats them */
      var shown = {}; ((cloud.suggest && cloud.suggest.items) || []).forEach(function (x) { shown[x.id] = 1; });
      mine.forEach(function (id) { var n = nodeOf(cloud, id); if (n && !shown[id]) add(n.label); });
    }
    (Array.isArray(generic) ? generic : []).forEach(function (t) { if (!onCloud[String(t || "").trim().toLowerCase()]) add(t); });
    return out;
  }

  /*
   * Starter ideas (PR 107), made on the device with no call: a few chips biased by a coarse area and the learner's age
   * band while the cloud is still small. The area comes only from the browser's own time zone and language setting
   * (no location permission, no lookup); it is worked out when needed and never stored, sent or shown. The learner's
   * own words stay the source of real nodes: a chip only adds its words to the field.
   */
  var NA_TZ = /^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Boise|Detroit|Indiana|Kentucky|North_Dakota|Menominee|Toronto|Vancouver|Edmonton|Winnipeg|Regina|Halifax|St_Johns|Moncton|Whitehorse|Yellowknife|Iqaluit|Glace_Bay|Goose_Bay|Swift_Current|Dawson|Sitka|Nome|Yakutat|Metlakatla|Adak)|^(US|Canada)\//;
  function areaOf(tz, lang) {
    tz = String(tz || ""); lang = String(lang || "").toLowerCase();
    if (NA_TZ.test(tz) || (/^America\//.test(tz) && /-(us|ca)$/.test(lang))) return "na";
    if (/^America\//.test(tz)) return "latam";
    if (/^(Australia|Pacific)\//.test(tz) || /-(au|nz)$/.test(lang)) return "oceania";
    if (/^Asia\/(Dubai|Riyadh|Qatar|Bahrain|Kuwait|Muscat|Baghdad|Tehran|Jerusalem|Tel_Aviv|Amman|Beirut|Damascus|Aden)$/.test(tz) || tz === "Europe/Istanbul") return "mideast";
    if (/^Asia\/(Kolkata|Calcutta|Karachi|Dhaka|Colombo|Kathmandu|Thimphu)$/.test(tz)) return "southasia";
    if (/^Asia\//.test(tz)) return "eastasia";
    if (/^Africa\//.test(tz)) return "africa";
    if (/^(Europe|Atlantic)\//.test(tz)) return "europe";
    return "";
  }
  var AREA_IDEAS = {
    na: ["Northern lights", "Great Lakes", "Bison and prairies", "Maple trees"],
    latam: ["Rainforests", "Ancient Maya", "Andes mountains", "Volcanoes"],
    europe: ["Castles", "Ancient Rome", "Rivers and canals", "Famous painters"],
    africa: ["Savanna animals", "Ancient Egypt", "Deserts", "Drums and rhythm"],
    mideast: ["Early writing", "Desert life", "Geometric patterns", "Stars and navigation"],
    southasia: ["Monsoons", "The Himalayas", "Spices", "Cricket science"],
    eastasia: ["Origami", "Earthquakes", "Rice farming", "Paper and printing"],
    oceania: ["Coral reefs", "Marsupials", "Ocean navigation", "Southern stars"]
  };
  var BAND_IDEAS = {
    u10: ["Bugs and beetles", "How plants grow", "Shapes and patterns"],
    "10-13": ["Coding a game", "Space travel", "Inventions"],
    "14-17": ["Photography", "Psychology", "Music production"],
    "18+": ["Personal finance", "Cooking basics", "Philosophy"]
  };
  var STARTER = { maxSubjects: 3, lead: 3 };
  function starterIdeas(area, band) {
    var a = (AREA_IDEAS[area] || []).slice(), b = (BAND_IDEAS[band] || []).slice(), out = [];
    while (a.length || b.length) { if (a.length) out.push(a.shift()); if (b.length) out.push(b.shift()); }
    return out;
  }
  /* the cloud is still small: a few starter ideas mixed into the API's list (after its first few, every other chip), else the list as it is */
  function mixStarters(cloud, list, area) {
    if (cloud && C.subjects(cloud).length >= STARTER.maxSubjects) return list;
    var mine = starterIdeas(area, cloud ? C.bandOf(cloud) : ""), out = [], seen = {}, i = 0, j = 0;
    var onCloud = {}; if (cloud) cloud.order.forEach(function (id) { var n = cloud.nodes[id]; if (n) onCloud[n.label.toLowerCase()] = 1; });
    var add = function (t) { var k = String(t).toLowerCase(); if (!seen[k] && !onCloud[k]) { seen[k] = 1; out.push(t); } };
    list = list || [];
    /* the API's first few lead (the opening row keeps its length on the smallest phones); then every other one is local */
    while (i < list.length && i < STARTER.lead) add(list[i++]);
    while (i < list.length || j < mine.length) { if (j < mine.length) add(mine[j++]); if (i < list.length) add(list[i++]); }
    return out;
  }

  /* ---------- suggestions and Draw ---------- */
  /* Next steps in chains the learner is working in (touched lately), the busiest chain first. */
  function nextSteps(cloud, now, sc) {
    var out = [], since = now - PLAN.recentDays * DAY;
    cloud.order.forEach(function (pid) {
      var p = cloud.nodes[pid];
      if (!p || p.ghost || !p.touched || p.touched < since || C.isTerminal(cloud, pid)) return;
      var x = nextChild(cloud, pid, sc);
      if (!x || x === pid) return;
      out.push({ id: x, pid: pid, s: (sc[pid] || 0) + (sc[x] || 0) * 0.5 + p.touched / 1e14 });
    });
    return out.sort(function (a, b) { return b.s - a.s; });
  }
  /* Something new, lightly balanced: the next topic in the subject with the least going on (yearly draws, then weight). */
  function explore(cloud, now, sc, skip) { return exploreAll(cloud, now, sc, skip, 1)[0] || null; }
  /* One pick per subject, quietest subject first (up to max). */
  function exploreAll(cloud, now, sc, skip, max) {
    var day = D.dayOf(now), drawn = {}, out = [];
    D.balance(cloud, day).forEach(function (r) { drawn[r.subject] = r.draws; });
    var subs = C.subjects(cloud).slice().sort(function (a, b) { return (drawn[a.label] || 0) - (drawn[b.label] || 0) || a.weight - b.weight || cloud.order.indexOf(a.id) - cloud.order.indexOf(b.id); });
    for (var i = 0; i < subs.length && out.length < max; i++) {
      var x = C.nextFor(cloud, subs[i].id);
      if (!x || finished(cloud, x) || skip(x)) x = nextChild(cloud, subs[i].id, sc);
      if (x && !skip(x)) out.push({ id: x, subject: subs[i].label });
    }
    return out;
  }

  /*
   * A short set of cards to pick up: a ready test first, then the next step in the busiest chain, a deck card (the
   * weighted, balanced draw), and something new; the rest ordered by rank so the top 10 visibly comes first.
   * -> [{ id, kind: "test"|"next"|"deck"|"new", why, top }] and kept on the cloud (cloud.suggest). No calls.
   */
  function suggest(cloud, opts) {
    opts = opts || {};
    var now = opts.now || Date.now(), n = opts.n || PLAN.suggest, sc = scores(cloud, now), tops = topRank(cloud, now);
    var out = [], seen = {}, exclude = opts.exclude || {};
    /* a card offered as work is never finished (unfinished(), the same rule as Draw); a test and "what comes next" are
       about finished work by design (an optional check; new topics), so they keep their own rules */
    var taken = function (id) { return !nodeOf(cloud, id) || seen[id] || exclude[id]; };
    /* PR 103: an active next step is a new or Sketch card only; an Inked (or further) card is already under way, never offered as one */
    var skip = function (id) { return taken(id) || !fresh(cloud, id); };
    var add = function (id, kind, why) { if (kind === "grow" ? taken(id) : kind !== "test" && skip(id)) return false; if (kind === "test" && seen["t:" + id]) return false; seen[kind === "test" ? "t:" + id : id] = 1; out.push({ id: id, kind: kind, why: why, top: tops[id] || 0 }); return true; };
    var tests = readyTests(cloud, now);
    if (tests[0]) { add(tests[0].id, "test", "Ready for a test"); C.markOffered(cloud, tests[0].id, now); }
    /* a parent whose children are all done: "what comes next" (one creation call when picked) */
    var grow = readyNext(cloud, now);
    if (grow[0]) add(grow[0], "grow", "What comes next in " + cloud.nodes[grow[0]].label + "?");
    var steps = nextSteps(cloud, now, sc);
    if (steps[0]) add(steps[0].id, "next", "Next in " + cloud.nodes[steps[0].pid].label);
    var deck = (cloud.deck || []).length ? D.drawSession(cloud, { day: D.dayOf(now), size: 4, seed: opts.seed }) : [];
    deck.some(function (id) { return add(id, "deck", "From your deck"); });
    var ex = exploreAll(cloud, now, sc, skip, n + 1);
    if (ex[0]) add(ex[0].id, "new", "Something new in " + ex[0].subject);
    steps.slice(1).forEach(function (s) { if (out.length < n + 1) add(s.id, "next", "Next in " + cloud.nodes[s.pid].label); });
    deck.forEach(function (id) { if (out.length < n + 1) add(id, "deck", "From your deck"); });
    /* a new learner: more first steps, each from a different subject */
    ex.slice(1).forEach(function (e) { if (out.length < n) add(e.id, "new", "A first step in " + e.subject); });
    var head = out.filter(function (x) { return x.kind === "test" || x.kind === "grow"; }).slice(0, 2);
    var rest = out.filter(function (x) { return x.kind !== "test" && x.kind !== "grow"; }).slice(0, n + 1 - head.length);
    /* ranking orders the offer: top-10 topics first (by their place), then by score; the kind order breaks ties */
    rest = rest.map(function (x, i) { return { x: x, i: i, s: (x.top ? 10 - x.top + 2 : 0) + (sc[x.id] || 0) }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (r) { return r.x; });
    var items = head.concat(rest).slice(0, n);
    /* free exploration stays on the table: something new always keeps the last place */
    var newOne = out.filter(function (x) { return x.kind === "new"; })[0];
    if (newOne && n >= 3 && items.indexOf(newOne) < 0) items[items.length - 1] = newOne;
    items.forEach(function (x) { if (x.top && x.kind !== "test" && x.kind !== "grow") x.why = "In your top 10 · " + x.why; });
    cloud.suggest = { at: now, items: items.map(function (x) { return { id: x.id, kind: x.kind, why: x.why }; }) };
    /* a light question to propose new branches: when the cloud is thin or the learner seems stuck (no call until answered) */
    var ask = opts.noAsk ? null : reask(cloud, now);
    if (ask) { ask.kind = "ask"; ask.id = null; if (items.length >= n) items[items.length - 1] = ask; else items.push(ask); }
    return items;
  }

  /*
   * Draw: one card for the holder, always active work: nothing finished (finished(): completed, achieved, merged,
   * covered) is ever drawn; finished cards stay in the deck. In order:
   *   1. the current path: the next unfinished step after the card in hand (opts.from, else the active card, else the
   *      topic touched last), else that card itself when it is unfinished and not the one already open;
   *   2. the deck (the weighted shuffle: subject balance over the year, review timing, struggles, the top 10), unfinished;
   *   3. the best suggestion (the next step in a chain, something new), unfinished;
   *   4. any unstarted or unfinished topic on the cloud, best score first.
   * The card already open (opts.skip) is never drawn again. The draw is logged for the yearly balance.
   * -> node id, or null when everything is finished (the caller offers a new topic or direction instead).
   */
  function draw(cloud, opts) {
    opts = opts || {};
    var now = opts.now || Date.now(), day = D.dayOf(now), skipId = opts.skip || null;
    var open = function (x) { return Boolean(x) && x !== skipId && unfinished(cloud, x) && !cloud.nodes[x].end; };
    var id = null, from = [opts.from, cloud.active, lastTouched(cloud)].filter(function (x) { return x && nodeOf(cloud, x); })[0] || null;
    if (from) { var nx = pathNext(cloud, from); id = open(nx) ? nx : open(from) ? from : null; }
    if (!id && (cloud.deck || []).length) id = D.drawSession(cloud, { day: day, size: cloud.deck.length, seed: opts.seed }).filter(open)[0] || null;
    if (!id) {
      var ex = {}; if (skipId) ex[skipId] = 1;
      id = (suggest(cloud, { now: now, exclude: ex, n: 3, noAsk: true }).filter(function (x) { return x.kind !== "test" && x.kind !== "grow" && open(x.id); })[0] || {}).id || null;
    }
    if (!id) {
      var sc = scores(cloud, now);
      id = cloud.order.filter(open).sort(function (a, b) { return (sc[b] || 0) - (sc[a] || 0) || cloud.order.indexOf(a) - cloud.order.indexOf(b); })[0] || null;
    }
    if (id) C.logDraw(cloud, day, [id]);
    return id;
  }
  /* Active work, for every place that offers it (Draw, Pick up, Continue, Next up, Waiting for you): a topic (not a
     subject) that isn't finished(). */
  function unfinished(cloud, x) { var n = nodeOf(cloud, x); return Boolean(n && n.parent && !finished(cloud, x)); }
  /* A next-card suggestion (PR 103): unfinished and still new or a Sketch (tier 0), never Inked or further along. */
  function fresh(cloud, x) { if (!unfinished(cloud, x)) return false; var t = C.tierOf(cloud, x); return !t || t.rank === 0; }
  /* The topic the learner touched last (the current path when no card is in hand). */
  function lastTouched(cloud) {
    var best = null, t = 0;
    cloud.order.forEach(function (x) { var n = cloud.nodes[x]; if (n && n.parent && (n.touched || 0) > t) { t = n.touched; best = x; } });
    return best;
  }

  /*
   * PR 114/118: the weekly recap, to the learner, exactly four sentences: what was explored, one check passed (its key
   * idea), a question to think about, and a next step. items: [{ label, passed, key }] newest first. "" when nothing yet.
   */
  function weekRecap(items, next) {
    items = (items || []).filter(function (x) { return x && x.label; });
    if (!items.length) return "";
    var clean = function (t) { return String(t || "").replace(/[.!?]+$/, "").replace(/[.!?]\s+/g, ", ").replace(/\s+/g, " ").trim(); };
    var names = items.slice(0, 3).map(function (x) { return x.label; });
    var list = names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
    var ok = items.filter(function (x) { return x.passed; })[0];
    var s2 = ok ? "You passed the check on " + ok.label + (ok.key ? ", about this idea: " + clean(ok.key).replace(/^./, function (c) { return c.toLowerCase(); }) : "") + "."
      : "You read about " + names[0] + " and can take its check whenever you're ready.";
    return ["This week you explored " + list + ".", s2,
      "A question to think about: how would you explain " + (ok || items[0]).label + " to a friend in one or two sentences?",
      next ? "A good next step is " + next + "." : "A good next step is to open one more card on your cloud."].join(" ");
  }

  /* PR 107: the learner's age band (if they chose one) goes with the calls that write teaching (lesson, clarify, test) and
     nowhere else; it shapes how things are explained, never which topics */
  function withBand(cloud, ctx) { var b = C.bandOf(cloud); if (b) ctx.level = b; return ctx; } /* PR 114: the lesson level (simple / deeper; standard sends nothing) */
  /* The prompt context for a lesson call: ask for child topics only when wanted; the planned next step, for the fork. */
  function lessonContext(cloud, id) {
    var ctx = { wantPath: wantChildren(cloud, id), ahead: aheadOf(cloud, id) }, pace = paceOf(cloud, id);
    if (pace) ctx.pace = pace;
    /* PR 114: earned cards (labels only), for an optional link in the lesson; never this topic itself */
    var earned = (cloud.deck || []).filter(function (c) { return c && c.id !== id && c.label; }).slice(-8).map(function (c) { return c.label; });
    if (earned.length) ctx.earned = earned;
    return withBand(cloud, ctx);
  }
  /*
   * The branch's pace (PR 103), from how easily the learner has been answering its checks (C.easeOf, a running average per
   * subject): "gentle" when the checks have been hard, "stretch" when they have been easy, "steady" between; "" before
   * any check round in this subject. Sent with the lesson call, which adjusts its explanation a little (no extra call).
   */
  var PACE = { gentle: -0.3, stretch: 0.55 };
  function paceOf(cloud, id) {
    var s = C.subjectOf(cloud, id);
    if (!s || !Number.isFinite(s.ez)) return "";
    var e = s.ez;
    return e <= PACE.gentle ? "gentle" : e >= PACE.stretch ? "stretch" : "steady";
  }
  /* The planned next step after this topic: the following unfinished step on a path above it. */
  function aheadOf(cloud, id) {
    var cur = nodeOf(cloud, id), guard = 0;
    while (cur && cur.parent && guard++ < 50) {
      var p = nodeOf(cloud, cur.parent);
      if (p && p.path) {
        var i = p.path.ids.indexOf(cur.id);
        var rest = p.path.ids.slice(i + 1).filter(function (x) { var m = nodeOf(cloud, x); return m && x !== id && !C.isDone(cloud, x); });
        if (rest.length) return cloud.nodes[rest[0]].label;
      }
      cur = p;
    }
    return "";
  }

  /*
   * Where Next, shown in every lesson (0 calls). When the lesson offered a fork, its choices come first (ranked like
   * before: what this learner uses most, then the model's order), with the learner's own pick or else the top one as
   * the pre-selected next step; otherwise the logical next step (the caller's nextStep: fork pick, best child, else the
   * walk up the tree). Then up to `max` other topics in progress (started, not finished), most recent first, never
   * repeating one above. -> { next: id | null, fork: [{ id, why }], others: [id] }. Nothing opens by itself.
   */
  /*
   * Where Next: up to three clear choices after a lesson, then what's in progress elsewhere. 0 model calls.
   *   path:   continue this path. The lesson's own next step (the same "next" Your Path marks), never outranked by a
   *           global score: a top-10 topic elsewhere is not a continuation.
   *   branch: a related branch or deeper option (near: a child, a sibling, a step on the path). A fork choice first,
   *           else another child or a sibling, nearest in the tree first (the model's order breaks ties).
   *   other:  a different topic path (far: 3+ steps away in the tree, or another subject). Something unfinished in
   *           progress there, else an unstarted topic in another branch (a far fork choice first, then by rank).
   * Nothing finished is ever offered (finished(): completed, achieved, merged, covered; fork choices also by title).
   * A slot with nothing unfinished to offer is left out, never padded.
   * The learner's own earlier fork pick stays pre-selected (it takes the slot it fits). others: in progress, deduped.
   */
  /*
   * Finished, for Where Next and Your Path: never suggested again. Everything v9 counts as done: a completed lesson
   * (C.isDone, doneAt), an achieved card (achievedAt, Achieved tier), a merged card (absorbed into its parent, or a
   * parent at Merged I+), or a card the deck already shows as covered (Tinted or better, also from its deck entry).
   */
  function finished(cloud, x) {
    var n = nodeOf(cloud, x);
    if (!n) return true;
    if (n.doneAt || n.achievedAt || C.isDone(cloud, x) || C.absorbedInto(cloud, x)) return true;
    var cv = D && D.coverage ? D.coverage(cloud, x) : null;
    return Boolean(cv && cv.state === "covered");
  }
  /* Normalised titles of everything finished (nodes and deck cards whose node is gone): a fork choice that only
     matches by name (a new ghost for a topic already learned) is finished too. */
  function finishedNames(cloud) {
    var out = {};
    cloud.order.forEach(function (x) { if (finished(cloud, x)) out[C.norm(cloud.nodes[x].label)] = 1; });
    (cloud.deck || []).forEach(function (e) {
      if (cloud.nodes[e.id]) return;
      var cv = D && D.coverage ? D.coverage(cloud, e.id) : null;
      if (e.label && (e.ach || (e.tb || 0) >= 2 || e.inn || (cv && cv.state === "covered"))) out[C.norm(e.label)] = 1;
    });
    return out;
  }
  function anc(cloud, id) { var out = [], seen = {}, n = nodeOf(cloud, id); while (n && !seen[n.id]) { seen[n.id] = 1; out.unshift(n.id); n = nodeOf(cloud, n.parent); } return out; }
  function treeDist(cloud, a, b) {
    var x = anc(cloud, a), y = anc(cloud, b), k = 0;
    if (!x.length || !y.length || x[0] !== y[0]) return Infinity;
    while (k < x.length && k < y.length && x[k] === y[k]) k++;
    return x.length + y.length - 2 * k;
  }
  /* The lesson's own next step: the learner's pick when it is on this path, else its next child, else the next step
     on the paths above it (the same as Your Path's "next"). */
  function pathNext(cloud, id) {
    var n = nodeOf(cloud, id);
    if (!n) return null;
    var open = function (x) { return x && x !== id && nodeOf(cloud, x) && !finished(cloud, x); };
    var pick = n.fork && n.fork.picked;
    if (open(pick) && ((n.path && n.path.ids.indexOf(pick) >= 0) || nodeOf(cloud, pick).parent === id)) return pick;
    var k = orderedChildren(cloud, id).filter(open)[0];
    if (k) return k;
    var cur = n, guard = 0;
    while (cur && cur.parent && guard++ < 200) {
      var p = nodeOf(cloud, cur.parent);
      if (p && p.path) {
        var i = p.path.ids.indexOf(cur.id);
        var rest = p.path.ids.slice(i + 1).concat(p.path.ids.slice(0, Math.max(0, i))).filter(open);
        if (rest.length) return rest[0];
      }
      cur = p;
    }
    return null;
  }
  /*
   * Where Next (0 calls): only steps that belong to this lesson's own parent. (a) continue this path, then (b) up to two
   * related or deeper steps in the same subject (the fork's choices here first, then children, then siblings, nearest
   * first). Nothing from another branch: other topics in progress go to `others` ("Also in progress"), the place for
   * switching context, with the learner's own pick first when it lies on another path. Finished topics never appear.
   */
  function whereNext(cloud, id, nextId, max) {
    max = max == null ? PLAN.whereNext : max;
    var n = nodeOf(cloud, id), empty = { next: null, path: null, choices: [], others: [] };
    if (!n) return empty;
    var done = finishedNames(cloud);
    var open = function (x) { var m = nodeOf(cloud, x); return Boolean(x && x !== id && m && !finished(cloud, x) && !done[C.norm(m.label)]); };
    var inSubj = function (x) { return treeDist(cloud, id, x) <= PLAN.nearDist; }; /* near enough to be a branch of this lesson */
    var sameParent = function (x) { return treeDist(cloud, id, x) < Infinity; }; /* same subject (the same top parent) */
    var fork = n.fork && n.fork.ids ? n.fork : { ids: [], why: [] };
    var whyOf = function (x) { var i = fork.ids.indexOf(x); return i >= 0 ? fork.why[i] || "" : ""; };
    var picked = open(fork.picked) ? fork.picked : null;
    var near = function (ids) {
      return ids.map(function (x, i) { return { id: x, i: i, d: treeDist(cloud, id, x) }; })
        .sort(function (a, b) { return a.d - b.d || a.i - b.i; }).map(function (o) { return o.id; });
    };
    var used = {}; used[id] = 1;
    var take = function (x) { if (x) used[x] = 1; return x || null; };
    var free = function (x) { return open(x) && !used[x]; };
    /* (a) continue this path */
    var cont = pathNext(cloud, id);
    if (!open(cont) || !sameParent(cont)) cont = null;
    if (!cont && open(nextId) && nextId !== picked && inSubj(nextId)) cont = nextId;
    if (!cont) cont = near(fork.ids.filter(function (x) { return open(x) && inSubj(x); }))[0] || null;
    take(cont);
    /* (b) related or deeper steps in this subject: the learner's pick here, the fork's choices, then children and siblings */
    var kids = C.childrenOf(cloud, id).map(function (c) { return c.id; });
    var sibs = n.parent ? C.childrenOf(cloud, n.parent).map(function (c) { return c.id; }) : [];
    var rel = (picked && inSubj(picked) ? [picked] : []).concat(near(fork.ids.filter(inSubj)), kids, sibs).filter(function (x, i, a) { return a.indexOf(x) === i && free(x) && inSubj(x); });
    var branches = rel.slice(0, PLAN.related);
    branches.forEach(take);
    var choices = [];
    if (cont) choices.push({ id: cont, kind: "path", why: whyOf(cont) });
    branches.forEach(function (x) { choices.push({ id: x, kind: "branch", why: whyOf(x) }); });
    /* Also in progress: other topics started and unfinished, most recent activity first, never on this lesson's own line
       (its ancestors, what lies under it, or the steps of its parent's path: that is Where Next's job); the learner's own
       pick on another path leads. `others` is the short default list (max, 3), `allOthers` the whole list ("more"). */
    var lineIds = {}, par = n.parent ? nodeOf(cloud, n.parent) : null;
    C.ancestry(cloud, id).forEach(function (x) { lineIds[x] = 1; });
    if (par && par.path) par.path.ids.forEach(function (x) { lineIds[x] = 1; });
    var onLine = function (x) { return lineIds[x] || C.ancestry(cloud, x).indexOf(id) >= 0; };
    var touched = function (a, b) { return (nodeOf(cloud, b).touched || 0) - (nodeOf(cloud, a).touched || 0); };
    var others = cloud.order.filter(function (x) {
      var m = nodeOf(cloud, x);
      return m && !used[x] && m.parent && open(x) && !onLine(x) && (m.opened || m.engaged > 0 || m.correct > 0);
    }).sort(touched);
    if (picked && !used[picked] && !onLine(picked)) others = [picked].concat(others.filter(function (x) { return x !== picked; }));
    return { next: picked || cont || (choices[0] && choices[0].id) || null, path: cont, choices: choices, others: others.slice(0, max), allOthers: others };
  }

  /*
   * Chat placement (0 calls): where a topic the learner asked for goes. The chat block's placement and target are the
   * model's advice; this checks them against the cloud and falls back procedurally:
   *   reuse:     the title is already a parent, or the same topic (normalised) exists anywhere: that node, no duplicate.
   *   parent:    a new branch right under the learner's name, beside the other parents.
   *   child:     right under target (an id, or an existing topic's name). Only when it clearly belongs there: a broad
   *              request aimed at the focus is not forced under it.
   *   ambiguous: the learner chooses (Start X as a new branch / Add it under Focus); the plan is kept with the message.
   *   legacy:    no placement given (a topic only talked about): the usual chain placement (applyTopics).
   * Fallback for an invalid target: a new parent when the request is broad, otherwise ambiguous (with a focus).
   */
  function placeTarget(cloud, target) {
    if (!target) return null;
    if (/^n\d+$/.test(target)) return nodeOf(cloud, target);
    return C.findAny(cloud, target) || null;
  }
  /* broad: a subject of its own. Procedural: the model's chain names nothing above it (or only itself, or a subject
     that isn't on the cloud), and it shares no word with the focus's trail. */
  var GENERIC = ["science", "sciences", "studies", "study", "history", "basics", "basic", "skills", "skill", "art", "arts", "and", "the", "for", "intro", "introduction", "advanced", "beginner", "beginners", "learning", "life"];
  function isBroad(cloud, tp, focusId) {
    var label = C.cleanLabel(tp && tp.name), k = C.norm(label);
    var chain = (tp && Array.isArray(tp.chain) ? tp.chain : []).map(C.norm).filter(function (x) { return x && x !== k; });
    var parentK = C.norm(tp && tp.parent);
    var above = chain.length ? chain : parentK && parentK !== k ? [parentK] : [];
    var rootKnown = above.length && C.subjects(cloud).some(function (s) { return s.key === above[0]; });
    /* generic words ("science", "history", "basics") say nothing about belonging: Computer Science is not part of Earth Science */
    var words = function (v) { return C.norm(v).split(" ").filter(function (w) { return w.length > 2 && GENERIC.indexOf(w) < 0; }); };
    var trailWords = focusId && nodeOf(cloud, focusId) ? C.ancestry(cloud, focusId).reduce(function (a, x) { return a.concat(words(cloud.nodes[x].label)); }, []) : [];
    var overlap = words(label).some(function (w) { return trailWords.indexOf(w) >= 0; }) || above.some(function (a) { return trailWords.indexOf(a) >= 0 || words(a).some(function (w) { return trailWords.indexOf(w) >= 0; }); });
    return (!above.length || !rootKnown) && !overlap;
  }
  /* the focused line: the focus, its ancestors and everything under it */
  function onLine(cloud, focusId, id) { return C.ancestry(cloud, focusId).indexOf(id) >= 0 || C.ancestry(cloud, id).indexOf(focusId) >= 0; }
  /* cheap local evidence that a topic belongs under a node (0 calls): its chain or parent names a node on that node's
     trail, or the topic shares a meaningful word with it */
  function related(cloud, tp, label, id) {
    var words = function (v) { return C.norm(v).split(" ").filter(function (w) { return w.length > 2 && GENERIC.indexOf(w) < 0; }); };
    var trail = C.ancestry(cloud, id).map(function (x) { return cloud.nodes[x].label; }), keys = trail.map(C.norm);
    var named = (Array.isArray(tp && tp.chain) ? tp.chain : []).concat(tp && tp.parent ? [tp.parent] : []).map(C.norm);
    if (named.some(function (k) { return k && keys.indexOf(k) >= 0; })) return true;
    var tw = trail.reduce(function (a, l) { return a.concat(words(l)); }, []);
    return words(label).some(function (w) { return tw.indexOf(w) >= 0; });
  }
  function domainOf(label) {
    var s = String(label || "");
    if (/\b(vaccine|vaccination|fever|health|medicine|medical|disease|immune|virus|doctor|symptom)\b/i.test(s)) return "health";
    if (/\b(cook|cooking|recipe|kitchen|baking|cuisine|food)\b/i.test(s)) return "food";
    if (/\b(website|coding|programming|html|software)\b/i.test(s)) return "tech";
    if (/\b(rome|roman|empire|ancient|dynasty|medieval)\b/i.test(s)) return "history";
    return "";
  }
  function domainClash(a, b) { var x = domainOf(a), y = domainOf(b); return Boolean(x && y && x !== y) || (C.familyClash && C.familyClash(a, b)); }
  function placeTopic(cloud, tp, focusId) {
    var label = C.cleanLabel(tp && tp.name), k = C.norm(label);
    if (!label || k === C.norm(cloud.name)) return null;
    var subj = C.subjects(cloud).filter(function (s) { return s.key === k; })[0];
    if (subj) return { how: "reuse", id: subj.id, label: label };
    var hit = C.findTopic(cloud, label, focusId && nodeOf(cloud, focusId) ? focusId : null);
    if (hit) return { how: "reuse", id: hit.id, label: label };
    var focus = focusId && nodeOf(cloud, focusId) ? nodeOf(cloud, focusId) : null;
    var broad = isBroad(cloud, tp, focusId);
    var pl = tp && tp.placement;
    /* there is no cap on subjects: a new subject is always a new parent (never squeezed under the focus) */
    var asParent = function () { return { how: "parent", label: label }; };
    var ask = function () { return focus ? { how: "ambiguous", target: focus.id, label: label } : broad ? asParent() : { how: "legacy", label: label }; };
    if (pl === "parent") return asParent();
    if ((tp && tp.parent && domainClash(label, tp.parent)) || (focus && domainClash(label, focus.label) && pl !== "child")) return asParent();
    if (pl === "child") {
      var t = placeTarget(cloud, tp.target);
      if (t && domainClash(label, t.label)) return asParent();
      if (!t) return broad ? asParent() : ask();
      /* a broad subject aimed at the focus (or the focus's own subject) is not clearly a subtopic: ask */
      if (broad && focus && C.ancestry(cloud, focus.id).indexOf(t.id) >= 0) return ask();
      /* a target off the focused line (another branch, maybe the one open last) needs its own evidence: a shared word or
         a link of the topic's chain on its trail. Without it, the learner is asked: a new branch, or under the focus. */
      if (focus && !onLine(cloud, focus.id, t.id) && !related(cloud, tp, label, t.id)) return ask();
      return { how: "child", target: t.id, label: label };
    }
    if (pl === "ambiguous") return ask();
    return { how: "legacy", label: label };
  }
  /*
   * The description backfill batch for a node whose card opens: that node first, then its siblings and its children
   * that have no description yet, skipping any already asked (in flight) or failed this session; at most 8 (one call).
   * Empty = nothing to ask (every one is described already: 0 calls).
   */
  var DESCRIBE = { batch: 8 };
  function describeBatch(cloud, id, skip) {
    var out = [], n = cloud && cloud.nodes[id];
    if (!n) return out;
    var ix = C.index(cloud);
    [id].concat(n.parent ? ix[n.parent] || [] : [], ix[id] || []).forEach(function (x) {
      var m = cloud.nodes[x];
      if (m && !m.blurb && !(skip && skip(x)) && out.indexOf(x) < 0 && out.length < DESCRIBE.batch) out.push(x);
    });
    return out;
  }

  /*
   * What to tell the learner, from the add that actually ran. "new" was created this turn. "existing" was already
   * there (or only strengthened). "failed" did not land. The model's sentence is not a source for this.
   */
  function addLine(label, status, parent) {
    label = C.cleanLabel(label) || String(label || "That").trim();
    if (status === "failed") return "I couldn't add " + label + ".";
    if (status === "existing") return label + " is already on your cloud.";
    if (parent) return label + " is now under " + parent + ".";
    return label + " is a new branch on your cloud.";
  }
  function addFact(label, res, cloud) {
    var clean = C.cleanLabel(label) || String(label || "").trim();
    var n = cloud ? C.findAny(cloud, clean) : null;
    if (!n) return { label: clean, status: "failed", parent: "" };
    var created = ((res && res.created) || []).concat((res && res.parentsCreated) || []);
    if (created.indexOf(n.id) >= 0) {
      var p = n.parent && cloud.nodes[n.parent];
      return { label: n.label, status: "new", parent: p ? p.label : "" };
    }
    return { label: n.label, status: "existing", parent: "" };
  }
  function sentenceSplit(text) { return String(text || "").split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function contradicts(sentence, fact) {
    var s = sentence.toLowerCase(), name = String(fact.label || "").toLowerCase();
    var mentions = name && s.indexOf(name) >= 0;
    var saysAlready = /already on your cloud/.test(s);
    var saysNew = /new branch|is now under|i(?:'ve| have) added|added it|on your cloud now/.test(s);
    var saysFail = /couldn'?t add|could not add|wasn'?t added/.test(s);
    if (fact.status === "new" && saysAlready) return true;
    if (fact.status === "existing" && saysNew && (mentions || saysAlready)) return true;
    if (fact.status === "failed" && (saysNew || saysAlready)) return true;
    if (fact.status === "new" && saysFail && mentions) return true;
    if (fact.status === "existing" && saysFail && mentions) return true;
    return false;
  }
  /* Drop internal restructuring talk. The learner hears what landed, not how the tree was rearranged. */
  function hideInternal(text) {
    return sentenceSplit(text).filter(function (s) {
      return !/\b(re-?parent\w*|restructur\w*|filled in the steps|added a missing step)\b/i.test(s);
    }).join(" ");
  }
  /* A sentence that says where a new topic went: "now under X", "under X", "in the X branch", "its own subject". */
  function placementClaim(sentence, fact) {
    var s = String(sentence || ""), low = s.toLowerCase(), name = String(fact.label || "").toLowerCase();
    if (name && low.indexOf(name) < 0 && !/\b(it|that|this)\b/.test(low)) return null;
    if (/\b(its own (?:new )?(?:subject|branch)|new (?:subject|branch)|top[- ]level)\b/i.test(s)) return { own: true };
    var m = /\b(?:under|inside|within|in(?:to)? the)\s+(?:the\s+)?([^.,!?;:]+?)(?:\s+(?:subject|branch|part|section))?(?=[.,!?;:]|$|\s+(?:on|in) your cloud)/i.exec(s);
    if (!m) return null;
    return { parent: m[1].trim().replace(/^(?:your|the)\s+/i, "") };
  }
  function wrongPlace(sentence, fact) {
    if (fact.status !== "new") return false;
    var c = placementClaim(sentence, fact);
    if (!c) return false;
    var parent = String(fact.parent || "").trim().toLowerCase();
    if (c.own) return Boolean(parent);
    var said = c.parent.toLowerCase();
    if (!parent) return true;
    return said !== parent && said.indexOf(parent) < 0 && parent.indexOf(said) < 0;
  }
  function honestReply(text, facts) {
    facts = (facts || []).filter(function (f) { return f && f.label; });
    var parts = sentenceSplit(hideInternal(text)).filter(function (s) { return !facts.some(function (f) { return contradicts(s, f) || wrongPlace(s, f); }); });
    facts.forEach(function (f) {
      var line = addLine(f.label, f.status, f.parent);
      var key = line.replace(/\.$/, "").toLowerCase(), name = f.label.toLowerCase();
      /* the line is already said, in these words or as "... a new branch on your cloud" about the same new subject */
      var said = parts.some(function (s) {
        var low = s.toLowerCase();
        if (low.indexOf(key) >= 0) return true;
        return f.status === "new" && !f.parent && /new branch on your cloud/.test(low) && (low.indexOf(name) >= 0 || !facts.some(function (g) { return g !== f && low.indexOf(String(g.label).toLowerCase()) >= 0; }));
      });
      if (!said) parts.push(line);
    });
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  /* The topic for C.applyTopics once placed: a new parent, right under its target, or as it came (reuse, legacy). */
  function placedTopic(tp, plan) {
    var o = {};
    Object.keys(tp || {}).forEach(function (key) { if (key !== "placement" && key !== "target") o[key] = tp[key]; });
    if (!plan) return o;
    if (plan.how === "parent") { o.asSubject = true; o.parent = ""; o.chain = []; }
    if (plan.how === "child") { o.under = plan.target; delete o.chain; }
    return o;
  }

  /*
   * Directions (0 calls, all from the saved cloud): see PLAN.directions.
   * -> { invite: bool, revisit: [subject ids], insight: { key, kind, text } | null, stats }
   */
  function subjectStats(cloud) {
    var root = {}, by = {};
    var rootOf = function (id) {
      if (root[id]) return root[id];
      var n = cloud.nodes[id], seen = 0, x = n;
      while (x && x.parent && cloud.nodes[x.parent] && seen++ < 64) x = cloud.nodes[x.parent];
      return (root[id] = x ? x.id : id);
    };
    C.subjects(cloud).forEach(function (sj) { by[sj.id] = { id: sj.id, label: sj.label, born: sj.born || 0, last: sj.touched || sj.born || 0, started: false, done: 0, right: 0, doneAts: [], open: 0 }; });
    cloud.order.forEach(function (id) {
      var n = cloud.nodes[id];
      if (!n || !n.parent) return;
      var st = by[rootOf(id)];
      if (!st) return;
      st.last = Math.max(st.last, n.touched || 0);
      if (n.opened || (n.engaged || 0) > 0 || (n.correct || 0) > 0 || n.doneAt) st.started = true;
      if (!finished(cloud, id)) st.open += 1;
      st.right += n.correct || 0;
      if (n.doneAt && !n.ghost) { st.done += 1; st.doneAts.push(n.doneAt); }
    });
    return { by: by, rootOf: rootOf };
  }
  function directions(cloud, now) {
    now = now || Date.now();
    var D = PLAN.directions, d = C.dirOf(cloud), p = C.profileOf(cloud);
    var subs = C.subjects(cloud), S = subjectStats(cloud), list = subs.map(function (x) { return S.by[x.id]; });
    var out = { invite: false, revisit: [], insight: null };
    if (!subs.length) return out;
    /* 1. the invite: early only, a second and a third direction, then quiet; a dismissal is for good */
    out.invite = subs.length < D.invite && !d.off && (d.n || 0) < D.invites;
    /* 2. a return visit: branches left alone for a while (the oldest-left started ones first, then ones never opened) */
    if ((p.visits || 0) >= 2 && subs.length >= 2 && !(d.quiet && now - d.quiet < D.revisit.quietDays * DAY)) {
      var stale = list.filter(function (x) { return now - x.last >= D.revisit.days * DAY && x.open > 0; }); /* nothing left to do there: not "waiting" */
      out.revisit = stale.filter(function (x) { return x.started; }).sort(function (a, b) { return a.last - b.last; })
        .concat(stale.filter(function (x) { return !x.started; }).sort(function (a, b) { return a.born - b.born; }))
        .slice(0, D.revisit.max).map(function (x) { return x.id; });
    }
    /* 3. one soft insight, only after real activity across branches */
    var I = D.insight, active = list.filter(function (x) { return x.done > 0 || x.right > 0; });
    var lessons = list.reduce(function (a, x) { return a + x.done; }, 0), right = list.reduce(function (a, x) { return a + x.right; }, 0);
    out.stats = { lessons: lessons, right: right, subjects: active.length };
    if (lessons < I.lessons || right < I.right || active.length < I.subjects) return out;
    var hide = {}, c = [];
    (d.hide || []).forEach(function (k) { hide[k] = 1; });
    /* a connection: a topic that builds on one from another subject, which the learner has done */
    cloud.order.some(function (id) {
      var n = cloud.nodes[id];
      return n && n.doneAt && (n.pre || []).some(function (q) {
        var m = cloud.nodes[q];
        if (!m || !m.doneAt || S.rootOf(q) === S.rootOf(id)) return false;
        c.push({ key: "link:" + id + ":" + q, kind: "connection", text: n.label + " in " + S.by[S.rootOf(id)].label + " builds on " + m.label + " from " + S.by[S.rootOf(q)].label + "." });
        return true;
      });
    });
    /* two subjects learned side by side lately */
    var lately = list.filter(function (x) { return x.doneAts.some(function (t) { return now - t <= I.togetherDays * DAY; }); })
      .sort(function (a, b) { return Math.max.apply(null, b.doneAts) - Math.max.apply(null, a.doneAts); });
    if (lately.length >= 2) c.push({ key: "pair:" + [lately[0].id, lately[1].id].sort().join(":"), kind: "connection", text: "You've been exploring " + lately[0].label + " and " + lately[1].label + " side by side this week." });
    /* growth and a strength, the subject with the most first */
    list.map(function (x) { return { x: x, recent: x.doneAts.filter(function (t) { return now - t <= I.growDays * DAY; }).length }; })
      .filter(function (o) { return o.recent >= I.growMin; }).sort(function (a, b) { return b.recent - a.recent; }).slice(0, 1)
      .forEach(function (o) { c.push({ key: "grow:" + o.x.id, kind: "growing", text: o.x.label + " has been growing: " + o.recent + " topics finished in the last two weeks." }); });
    list.filter(function (x) { return x.right >= I.steadyRight && x.done >= I.steadyDone; }).sort(function (a, b) { return b.right - a.right; }).slice(0, 1)
      .forEach(function (x) { c.push({ key: "steady:" + x.id, kind: "strength", text: "You've built a steady base in " + x.label + ": " + x.right + " right answers so far." }); });
    c = c.filter(function (x) { return !hide[x.key]; });
    /* the same note all day, a different one another day */
    if (c.length) out.insight = c[Math.floor(now / DAY) % c.length];
    return out;
  }

  /*
   * The name's card on the cloud (0 calls): achievements (cards in the Deck, by tier), progress (subjects, topics
   * finished, right answers), recent activity (days with learning in the last 7 and the current run of days, from when
   * topics were last touched or finished: a lower bound, never made up), and #98's one soft insight once its threshold
   * is met (the same note, the same dismissals).
   */
  function homeStats(cloud, now) {
    now = now || Date.now();
    var day = function (t) { var d = new Date(t); return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
    var out = { subjects: C.subjects(cloud).length, topics: 0, done: 0, right: 0, cards: (cloud.deck || []).length, tiers: {}, week: 0, streak: 0, last: 0, insight: null };
    var days = {};
    cloud.order.forEach(function (id) {
      var n = cloud.nodes[id];
      if (!n || !n.parent || n.ghost) return;
      out.topics += 1;
      if (C.isDone(cloud, id)) out.done += 1;
      out.right += n.correct || 0;
      if (!(n.opened || (n.engaged || 0) > 0 || (n.correct || 0) > 0 || n.doneAt)) return;
      [n.touched, n.doneAt, n.achievedAt].forEach(function (t) { if (t && t <= now) { days[day(t)] = 1; out.last = Math.max(out.last, t); } });
    });
    (cloud.deck || []).forEach(function (e) { var t = C.tierOf(cloud, e.id); var k = t ? t.key : "sketch"; out.tiers[k] = (out.tiers[k] || 0) + 1; });
    for (var i = 0; i < 7; i++) if (days[day(now - i * DAY)]) out.week += 1;
    out.active = Object.keys(days).length; /* PR 111: days with any learning on them */
    /* a run of days ending today (or yesterday, so it isn't lost before today's first lesson) */
    var k0 = days[day(now)] ? 0 : 1;
    while (days[day(now - (k0 + out.streak) * DAY)] && out.streak < 366) out.streak += 1;
    out.insight = directions(cloud, now).insight;
    return out;
  }

  /*
   * PR 111 / PR 112: the name's card tells the learner's story, spoken to them ("You've grown an IkoCloud of..."), made
   * here from what is on the device (0 calls): the cloud's subjects and topics, the Deck, lessons finished, the branch
   * with the most going on, a realistic next step beside it and, when the subject is a familiar one, the kind of useful
   * skill it grows (plain and grounded, no promises). Phrasing varies by day; simpler sentences for under-10s. Every
   * name and label comes from the learner's own cloud. o: { name, now, band, lessons (finished lessons), seed }
   * -> { lines: [string], empty: bool, strongest, next }
   */
  var SKILLS = [
    [/math|number|algebra|geometr|fraction|statist/i, "step-by-step problem solving", "solving problems one step at a time"],
    [/cod(e|ing)|program|computer|python|robot|software/i, "breaking a big task into small, testable parts", "breaking big tasks into small steps"],
    [/scien|physic|chemi|biolog|space|planet|volcan|weather|earth|ocean|animal|nature|plant|insect|ecolog/i, "careful observation and asking testable questions", "noticing things and asking good questions"],
    [/draw|paint|\bart\b|sketch|design|photograph/i, "patient practice and looking closely", "looking closely and practising"],
    [/music|song|piano|guitar|\bsing|drum/i, "steady practice and careful listening", "practising and listening carefully"],
    [/histor|ancient|empire|civili/i, "reading sources carefully and comparing points of view", "telling what happened and why"],
    [/languag|spanish|french|writ|poet|stor(y|ies)|\bread/i, "clear communication", "sharing ideas clearly"],
    [/craft|wood|sew|knit|build|cook|bak|recipe/i, "planning, measuring and working carefully", "planning and measuring carefully"],
    [/sport|soccer|football|basketball|chess|game/i, "practice, strategy and learning from mistakes", "practising and learning from mistakes"]
  ];
  /*
   * PR 119 NEO-IKIGAI, "what the world needs": light, interest-gated adjacency. Nothing for a new learner; after 5+ earned
   * cards or 3+ days visited, at most one optional themed branch at a time, next to a topic the learner already has, and
   * more rarely the more are left alone. State on this device only (ikolearn.v1.neo): { s: [{ label, parent, theme, at,
   * cards, taken, ign }], w: { theme: weight } }.
   */
  var NEO_THEMES = ["ai-tools", "judgment", "systems", "recombination", "communication"];
  var NEO_LINE = { "ai-tools": "using AI and digital tools well", judgment: "judging what to trust", systems: "seeing how systems fit together", recombination: "joining ideas from different fields", communication: "explaining ideas to other people" };
  function neoState(raw) {
    var st = raw && typeof raw === "object" ? raw : {};
    return { s: Array.isArray(st.s) ? st.s.filter(function (x) { return x && typeof x.label === "string"; }).slice(-30) : [], w: st.w && typeof st.w === "object" ? st.w : {} };
  }
  function neoGated(cloud) { var d = (cloud.deck || []).length, days = (C.profileOf(cloud) || {}).days || 0; return d >= 5 || days >= 3; }
  /* the open suggestion: still on the cloud as a ghost, neither taken nor set aside */
  function neoOpen(cloud, st) {
    return st.s.filter(function (x) { if (x.taken || x.ign) return false; var id = cloud.order.find(function (k) { var n = cloud.nodes[k]; return n && n.label === x.label; }); return id && cloud.nodes[id].ghost; })[0] || null;
  }
  /* due: gated, none open, and enough new cards since the last one (the gap grows with each suggestion and each one left alone) */
  function neoDue(cloud, st) {
    if (!neoGated(cloud) || neoOpen(cloud, st)) return false;
    var last = st.s[st.s.length - 1], cards = (cloud.deck || []).length;
    if (!last) return true;
    var ign = st.s.filter(function (x) { return x.ign; }).length;
    return cards - (last.cards || 0) >= 2 + st.s.length + 2 * ign;
  }
  /* themes by weight (taken +1, left alone -0.5, never below 0.2), ties in the base order */
  function neoThemes(st) {
    var w = function (t) { var v = Number(st.w[t]); return isFinite(v) ? v : 1; };
    return NEO_THEMES.slice().sort(function (a, b) { return w(b) - w(a) || NEO_THEMES.indexOf(a) - NEO_THEMES.indexOf(b); });
  }
  function neoBump(st, theme, d) { if (NEO_THEMES.indexOf(theme) < 0) return; var v = Number(st.w[theme]); st.w[theme] = Math.max(0.2, Math.min(4, (isFinite(v) ? v : 1) + d)); }
  /* before a new one: any older open suggestion the learner never opened counts as set aside */
  function neoAdd(cloud, st, g, t) {
    st.s.forEach(function (x) { if (!x.taken && !x.ign) { x.ign = 1; neoBump(st, x.theme, -0.5); } });
    st.s.push({ label: g.name, parent: g.parent || "", theme: g.theme, at: t || Date.now(), cards: (cloud.deck || []).length, taken: 0, ign: 0 });
    return st;
  }
  /* the learner opened a lesson on it: taken (its theme comes up a little more) */
  function neoTaken(st, label) {
    var x = st.s.filter(function (y) { return y.label === label && !y.taken; })[0];
    if (!x) return false;
    x.taken = 1; x.ign = 0; neoBump(st, x.theme, 1); return true;
  }
  /* the recap's optional line, only when gated in */
  function neoLine(cloud, st) {
    if (!neoGated(cloud)) return "";
    var x = neoOpen(cloud, st) || st.s.filter(function (y) { return y.taken; }).slice(-1)[0];
    return x ? "Where this could lead: " + x.label + (x.parent ? ", next to " + x.parent : "") + (NEO_LINE[x.theme] ? ", which ties in " + NEO_LINE[x.theme] : "") + "." : "";
  }

  function homeStory(cloud, o) {
    o = o || {};
    var name = String(o.name || cloud.name || "This learner"), now = o.now || Date.now(), kid = o.band === "u10", lessons = Math.max(0, o.lessons || 0);
    var seed = (o.seed != null ? o.seed : Math.floor(now / DAY)) + name.length;
    var pick = function (arr, k) { return arr[Math.abs(seed + (k || 0)) % arr.length]; };
    var subs = C.subjects(cloud).map(function (n) { return n.id; }), cards = (cloud.deck || []).length;
    var per = {}, topics = 0, done = 0, subOf = function (id) { var n = cloud.nodes[id]; while (n && n.parent) n = cloud.nodes[n.parent]; return n ? n.id : null; };
    subs.forEach(function (id) { per[id] = { id: id, label: cloud.nodes[id].label, score: 0, done: 0, topics: 0, cards: 0 }; });
    cloud.order.forEach(function (id) {
      var n = cloud.nodes[id]; if (!n || !n.parent || n.ghost) return;
      var s = per[subOf(id)]; if (!s) return;
      topics += 1; s.topics += 1;
      var d = C.isDone(cloud, id); if (d) { done += 1; s.done += 1; }
      s.score += (n.engaged || 0) + 2 * (n.correct || 0) + (d ? 3 : 0) + (n.opened ? 1 : 0);
    });
    (cloud.deck || []).forEach(function (e) { var s = per[subOf(e.id)]; if (s) { s.cards += 1; s.score += 1; } });
    var ranked = subs.map(function (id) { return per[id]; }).sort(function (a, b) { return b.score - a.score || b.done - a.done; });
    var lines = [];
    if (!subs.length) {
      lines.push(pick(["You're just getting started. ", "Here's where it begins. "]) + (kid ? "Your IkoCloud is ready to grow from the first thing you want to know about." : "Your IkoCloud is ready to grow from the first thing you're curious about."));
      lines.push("Each lesson you finish adds a card to your Deck, and your cloud grows new branches along the way.");
      return { lines: lines, empty: true, strongest: null, next: null };
    }
    /* PR 119 NEO-IKIGAI, second person, 3-5 short sentences from what is on this device */
    var top = ranked[0], second = ranked[1];
    /* what you love: the thread you keep coming back to */
    if (top && top.score > 0) lines.push("You keep coming back to " + top.label + (second && second.score > 0 && second.score >= top.score / 2 ? ", with " + second.label + " pulling you back too." : "."));
    else lines.push("You've started " + (subs.length === 1 ? "a thread in " + per[subs[0]].label : subs.length + " threads") + ", and every one stays on your cloud to come back to.");
    /* what you are good at: where checks show strength */
    var strong = null, best = 0;
    cloud.order.forEach(function (id) { var n = cloud.nodes[id]; if (n && n.parent && !n.ghost && (n.correct || 0) > best) { best = n.correct; strong = n; } });
    if (strong && best >= 2) lines.push("Your checks show solid footing in " + strong.label + ".");
    else if (cards) lines.push("You have " + (cards === 1 ? "1 card" : cards + " cards") + " in your Deck, each one a check you passed.");
    /* what sustains you: a path with staying power */
    var lasting = ranked.filter(function (x) { return x.done >= 3 || x.cards >= 3; })[0];
    if (lasting) lines.push(lasting.label + " is showing staying power. Keep this thread alive, even with one short lesson now and then.");
    /* what the world needs: one adjacent direction, only when gated in */
    var nw = o.neo && neoGated(cloud) ? neoOpen(cloud, neoState(o.neo)) : null;
    if (nw) lines.push("This could connect to " + nw.label + (nw.parent ? ", right next to " + nw.parent : "") + ", if you're curious.");
    /* Iko's suggestion: the next step, read without drawing */
    var open = function (x) { return Boolean(x) && unfinished(cloud, x) && !cloud.nodes[x].end; };
    var nx = [cloud.active, lastTouched(cloud), cloud.next].filter(function (x) { return x && nodeOf(cloud, x); }).map(function (x) { var k = pathNext(cloud, x); return open(k) ? k : open(x) ? x : null; }).filter(Boolean)[0] || null;
    var nn = nx && cloud.nodes[nx], nsub = nn && per[subOf(nx)];
    if (nn) lines.push("Iko suggests " + nn.label + (nsub && nsub.id !== nx ? " in " + nsub.label : "") + " next. It builds on what you already know.");
    var basis = top && top.score > 0 ? top : null;
    if (lines.length < 3 && basis) {
      var words = basis.label + " " + cloud.order.filter(function (id) { return subOf(id) === basis.id; }).slice(0, 10).map(function (id) { return cloud.nodes[id].label; }).join(" ");
      var sk = SKILLS.filter(function (x) { return x[0].test(words); })[0];
      if (sk) lines.push("Over time, " + basis.label + " helps you build " + sk[1] + ", which carries into other subjects too.");
    }
    if (lines.length < 3) lines.push("Your cloud grows new branches as you go.");
    return { lines: lines.slice(0, 5), empty: false, strongest: basis ? basis.id : null, next: nn ? nx : null };
  }

  /*
   * The topics list (the focused view's children, or every topic when all is set). Search, sort and the completed
   * filter happen here so the cloud data is never reordered. page/size paginate a large set. -> { total, page, pages, items }
   */
  function listTopics(cloud, parentId, opts) {
    opts = opts || {};
    var list = [];
    if (!cloud || !cloud.nodes) return { total: 0, page: 0, pages: 1, items: [] };
    if (opts.all) cloud.order.forEach(function (id) { var n = cloud.nodes[id]; if (n && n.parent) list.push(n); });
    else if (!parentId || parentId === "root") list = C.subjects(cloud).slice();
    else list = C.childrenOf(cloud, parentId).slice();
    var q = String(opts.q || "").trim().toLowerCase();
    if (q) list = list.filter(function (n) { return String(n.label || "").toLowerCase().indexOf(q) >= 0; });
    if (opts.done === "open") list = list.filter(function (n) { return !C.isDone(cloud, n.id); });
    else if (opts.done === "done") list = list.filter(function (n) { return C.isDone(cloud, n.id); });
    var sort = opts.sort || "recent";
    list.sort(function (a, b) {
      if (sort === "alpha") return String(a.label).localeCompare(String(b.label)) || String(a.id).localeCompare(String(b.id));
      if (sort === "progress") return (b.mastery || 0) - (a.mastery || 0) || String(a.label).localeCompare(String(b.label));
      return (b.touched || b.born || 0) - (a.touched || a.born || 0) || String(a.label).localeCompare(String(b.label));
    });
    var size = Math.max(1, Number(opts.size) || 20);
    var pages = Math.max(1, Math.ceil(list.length / size) || 1);
    var page = Math.min(Math.max(0, Number(opts.page) || 0), pages - 1);
    return { total: list.length, page: page, pages: pages, items: list.slice(page * size, page * size + size) };
  }

  /*
   * Intake topics. Commas, "and" and "or" split a list. A run of words with no commas still splits:
   * a known phrase ("first aid", "jazz piano") stays whole, and a how/why/what clause is its own topic
   * ("jazz piano how bridges stay up first aid" -> three subjects). A short single interest stays one.
   */
  var TOPIC_PHRASES = ["first aid", "jazz piano", "artificial intelligence", "machine learning", "black holes", "solar system", "plate tectonics", "climate change", "ancient rome", "ancient egypt", "human body", "northern lights", "space travel"];
  function phraseLen(words, i) {
    var best = 0;
    TOPIC_PHRASES.forEach(function (ph) {
      var ws = ph.split(" ");
      if (ws.length <= best || i + ws.length > words.length) return;
      for (var k = 0; k < ws.length; k++) if (words[i + k] !== ws[k]) return;
      best = ws.length;
    });
    return best;
  }
  function pushTopic(out, p) {
    p = String(p || "").replace(/^(?:a|an|the)\s+/i, "").replace(/[.!?]+$/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (p.length < 2 || p.split(" ").length > 7) return;
    if (/^(something|anything|everything|this|that|it|please|yes|both)$/i.test(p)) return;
    if (!out.some(function (y) { return y.toLowerCase() === p.toLowerCase(); })) out.push(p);
  }
  function looseChunk(chunk) {
    var words = String(chunk || "").split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    if (words.length <= 3 && !/^(how|why|what|when|where)$/i.test(words[0])) return [chunk];
    var lower = words.map(function (w) { return w.toLowerCase(); }), i = 0, parts = [];
    while (i < words.length) {
      var n = phraseLen(lower, i);
      if (n) { parts.push(words.slice(i, i + n).join(" ")); i += n; continue; }
      if (/^(how|why|what|when|where)$/i.test(words[i]) && i + 1 < words.length) {
        var j = i + 1, end = Math.min(words.length, i + 6);
        while (j < end && !phraseLen(lower, j)) j++;
        if (j === i + 1) j = Math.min(words.length, i + 2);
        parts.push(words.slice(i, j).join(" "));
        i = j;
        continue;
      }
      var j2 = i + 1;
      while (j2 < words.length && j2 - i < 3 && !/^(how|why|what|when|where)$/i.test(words[j2]) && !phraseLen(lower, j2)) j2++;
      parts.push(words.slice(i, j2).join(" "));
      i = j2;
    }
    return parts.length ? parts : [chunk];
  }
  function parseTopics(text) {
    var raw = String(text || "").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
    raw = raw.replace(/^(?:i like|i love|i enjoy|i'm into|im into|about|also)\s+/i, "");
    if (!raw) return [];
    var out = [];
    raw.split(/\s*(?:,|;|\/|&|\+|\band\b|\bor\b)\s*/i).forEach(function (chunk) {
      chunk = chunk.replace(/[.!?]+$/g, "").trim();
      if (!chunk) return;
      looseChunk(chunk).forEach(function (p) { pushTopic(out, p); });
    });
    return out.slice(0, 6);
  }
  /* The focused Topics list: the selected node's parent, plus that parent's immediate children. Null on the whole cloud. */
  function topicScope(cloud, selectedId) {
    if (!cloud || !cloud.nodes || !selectedId || selectedId === "root") return null;
    var n = cloud.nodes[selectedId];
    if (!n) return null;
    var pid = n.parent || selectedId, parent = cloud.nodes[pid];
    if (!parent) return null;
    return { parentId: pid, label: parent.label, ids: [pid].concat(C.childrenOf(cloud, pid).map(function (c) { return c.id; })) };
  }
  /* An outside tap closes Topics, Settings or Iko. Not while a field in that panel is being typed in, and not for a tap inside it. */
  function panelDismiss(s) { return !(s && (s.typing || s.inside)); }

  var api = {
    PLAN: PLAN, DEPTH_CAP: DEPTH_CAP, levelsBelow: levelsBelow, capped: capped, depthChoices: depthChoices, goDeeper: goDeeper, engaged: engaged, wantChildren: wantChildren, childrenReady: childrenReady, orderedChildren: orderedChildren, sidePaths: sidePaths, needsBridge: needsBridge, bridgeRequest: bridgeRequest, needsRepair: needsRepair, repairRequest: repairRequest, listTopics: listTopics,
    MERGE: MERGE, mergePlan: mergePlan, mergePlans: mergePlans, settleMerges: settleMerges, nextChild: nextChild, nextStep: nextStep,
    orderChoices: orderChoices, testState: testState, readyTests: readyTests, testRequest: testRequest, nextSteps: nextSteps, explore: explore, exploreAll: exploreAll,
    weekRecap: weekRecap, neoState: neoState, neoGated: neoGated, neoOpen: neoOpen, neoDue: neoDue, neoThemes: neoThemes, neoAdd: neoAdd, neoTaken: neoTaken, neoLine: neoLine, NEO_THEMES: NEO_THEMES, suggest: suggest, draw: draw, lessonContext: lessonContext, withBand: withBand, areaOf: areaOf, starterIdeas: starterIdeas, mixStarters: mixStarters, STARTER: STARTER, aheadOf: aheadOf, whereNext: whereNext, pathNext: pathNext, treeDist: treeDist, finished: finished, unfinished: unfinished, fresh: fresh, PACE: PACE, paceOf: paceOf, placeTopic: placeTopic, placedTopic: placedTopic, related: related, DESCRIBE: DESCRIBE, describeBatch: describeBatch, isBroad: isBroad,
    onboarding: onboarding, openQuestion: openQuestion, examples: examples, hasStarted: hasStarted, needsOnboarding: needsOnboarding, reask: reask, openTopics: openTopics, directions: directions, homeStats: homeStats, homeStory: homeStory, SKILLS: SKILLS, parseTopics: parseTopics, topicScope: topicScope, panelDismiss: panelDismiss,
    needsNext: needsNext, readyNext: readyNext, createRequest: createRequest, interestFor: interestFor, addLine: addLine, addFact: addFact, honestReply: honestReply, hideInternal: hideInternal, OPENING: OPENING
  };
  if (node_) module.exports = api;
  else root.IkoPlan = api;
})(typeof window !== "undefined" ? window : this);
