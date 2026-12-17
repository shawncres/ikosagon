/*
 * IkoLearn "AI Provider / Bring your own key" (IkoByok): optionally use your own provider instead of the free tier.
 * Loaded lazily by theme.js (when Settings is first opened, when BYOK is saved on, or on an OpenRouter ?code= return).
 *   - OpenRouter one-click Connect (OAuth PKCE, S256): the browser gets a scoped OpenRouter key, no copy-paste.
 *   - Manual key: OpenRouter, OpenAI, xAI, Groq, Gemini or Anthropic, plus an optional model id.
 *   - When on, every POST to /api/ikolearn/* carries x-ikolearn-provider, x-ikolearn-key and x-ikolearn-model. Our server
 *     passes them to that provider only (fixed allowlist of endpoints) and never stores or logs the key. Off = free tier.
 * Storage: one NEW key, ikolearn.byok.v1 = { v:1, enabled, provider, model, key, sessionOnly }. With "session only" the
 * key lives in sessionStorage (same key name) and localStorage keeps only the non-secret prefs.
 * PKCE verifier: sessionStorage ikolearn.or.pkce.v1.
 */
(function (root) {
  "use strict";
  if (root.IkoByok) return;
  var KEY = "ikolearn.byok.v1", PKCE = "ikolearn.or.pkce.v1", doc = root.document;
  var PROVIDERS = [["openrouter", "OpenRouter"], ["openai", "OpenAI"], ["xai", "xAI"], ["groq", "Groq"], ["gemini", "Gemini"], ["anthropic", "Anthropic"]];
  var DEFAULTS = { openrouter: "openai/gpt-4o-mini", openai: "gpt-4o-mini", xai: "grok-3-mini", groq: "llama-3.3-70b-versatile", gemini: "gemini-3.5-flash-lite", anthropic: "claude-3-5-haiku-latest" };
  var MSG = {
    invalid_key: "That key was not accepted. Check it and try again.",
    insufficient_credits: "That account has no credit left for this model.",
    provider_rate_limit: "That provider is busy or rate limited right now. Try again in a minute.",
    model_not_found: "That model was not found. Check the model name.",
    missing_key: "Add a key first.",
    bad_key: "That key does not look right.",
    unknown_provider: "Pick a provider from the list."
  };
  function mk(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ls(store) { try { return root[store]; } catch (e) { return null; } }
  function get(store) { var s = ls(store); try { var o = s && JSON.parse(s.getItem(KEY)); return o && typeof o === "object" ? o : null; } catch (e) { return null; } }
  function put(store, o) { var s = ls(store); try { if (o) s.setItem(KEY, JSON.stringify(o)); else s.removeItem(KEY); } catch (e) { /* this visit only */ } }
  var known = function (p) { for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i][0] === p) return true; return false; };

  /* ---------- state ---------- */
  function load() {
    var l = get("localStorage"), ss = get("sessionStorage"), d = { v: 1, enabled: false, provider: "openrouter", model: "", key: "", sessionOnly: false };
    var src = l || ss;
    if (src) {
      d.enabled = src.enabled === true;
      d.provider = known(src.provider) ? src.provider : "openrouter";
      d.model = typeof src.model === "string" ? src.model.slice(0, 120) : "";
      d.sessionOnly = src.sessionOnly === true || (!l && Boolean(ss));
    }
    if (d.sessionOnly) d.key = ss && typeof ss.key === "string" ? ss.key : "";
    else d.key = l && typeof l.key === "string" ? l.key : "";
    if (d.enabled && !d.key) d.enabled = false; /* a session-only key is gone after the tab closed: back to the free tier */
    return d;
  }
  var S = load(), status = "", statusKind = "";
  function save() {
    var prefs = { v: 1, enabled: S.enabled, provider: S.provider, model: S.model, sessionOnly: S.sessionOnly };
    if (S.sessionOnly) {
      put("localStorage", prefs);
      if (S.key) put("sessionStorage", { v: 1, key: S.key }); else put("sessionStorage", null);
    } else {
      put("sessionStorage", null);
      if (S.enabled || S.key || S.model || S.provider !== "openrouter") { prefs.key = S.key; put("localStorage", prefs); } else put("localStorage", null);
    }
  }
  function active() { return Boolean(S.enabled && S.key && known(S.provider)); }
  function headers() {
    if (!active()) return null;
    return { "x-ikolearn-provider": S.provider, "x-ikolearn-key": S.key, "x-ikolearn-model": S.model || DEFAULTS[S.provider] };
  }

  /* ---------- fetch hook: add BYOK headers to our own POSTs; notice a free-tier 429 ---------- */
  var origFetch = root.fetch, nudge = false;
  function urlOf(input) { try { return typeof input === "string" ? input : input && input.url ? input.url : String(input || ""); } catch (e) { return ""; } }
  if (typeof origFetch === "function") {
    root.fetch = function (input, init) {
      var ours = false;
      try {
        var u = new URL(urlOf(input), root.location.href);
        var method = String((init && init.method) || (input && input.method) || "GET").toUpperCase();
        ours = u.origin === root.location.origin && u.pathname.indexOf("/api/ikolearn/") === 0 && method === "POST" && u.pathname.indexOf("/api/ikolearn/usage") !== 0;
        var h = ours ? headers() : null;
        if (h) {
          init = Object.assign({}, init || {});
          var hd = new root.Headers((init.headers) || (input && input.headers) || {});
          Object.keys(h).forEach(function (k) { hd.set(k, h[k]); });
          init.headers = hd;
        }
      } catch (e) { /* never break a call */ }
      var p = origFetch.call(this, input, init);
      if (!ours) return p;
      return p.then(function (res) {
        try {
          if (res.status === 429) {
            res.clone().json().then(function (j) {
              var e = j && (j.error || j.reason);
              if (!active() && (e === "ip_rate" || e === "budget" || e === "busy")) { nudge = true; showNudge(); }
            }).catch(function () {});
          }
        } catch (e) { /* ignore */ }
        return res;
      });
    };
  }

  /* ---------- OpenRouter OAuth PKCE ---------- */
  function b64url(buf) {
    var b = new Uint8Array(buf), s = "";
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return root.btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function connect() {
    var a = new Uint8Array(48); root.crypto.getRandomValues(a);
    var verifier = b64url(a);
    return root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)).then(function (hash) {
      try { root.sessionStorage.setItem(PKCE, verifier); } catch (e) { /* no session storage: cannot connect */ }
      var cb = root.location.origin + root.location.pathname;
      root.location.assign("https://openrouter.ai/auth?callback_url=" + encodeURIComponent(cb) + "&code_challenge=" + b64url(hash) + "&code_challenge_method=S256");
    });
  }
  function stripCode() {
    try {
      var u = new URL(root.location.href);
      u.searchParams.delete("code");
      root.history.replaceState(root.history.state, "", u.pathname + (u.search || "") + u.hash);
    } catch (e) { /* ignore */ }
  }
  var justConnected = false;
  function callback() {
    var code = "";
    try { code = new URL(root.location.href).searchParams.get("code") || ""; } catch (e) { code = ""; }
    if (!code) return Promise.resolve(false);
    stripCode();
    var verifier = "";
    try { verifier = root.sessionStorage.getItem(PKCE) || ""; root.sessionStorage.removeItem(PKCE); } catch (e) { verifier = ""; }
    if (!verifier) { setStatus("The OpenRouter connection could not be finished. Please try Connect again.", "bad"); return Promise.resolve(false); }
    return origFetch.call(root, "https://openrouter.ai/api/v1/auth/keys", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, code_verifier: verifier, code_challenge_method: "S256" })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || typeof j.key !== "string" || !j.key) { setStatus("OpenRouter did not return a key. Please try Connect again.", "bad"); return false; }
      S.key = j.key; S.provider = "openrouter"; S.enabled = true; save();
      justConnected = true;
      setStatus("Connected to OpenRouter. Your own provider is on.", "ok");
      syncUi();
      return true;
    }).catch(function () { setStatus("Could not reach OpenRouter. Please try again.", "bad"); return false; });
  }

  /* ---------- Settings UI ---------- */
  function style() {
    if (doc.getElementById("byok-style")) return;
    var s = mk("style"); s.id = "byok-style";
    s.textContent = ".byok-panel{margin-top:4px}.byok-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}" +
      ".byok-panel select,.byok-panel input[type=password],.byok-panel input[type=text]{max-width:100%;min-height:32px;padding:4px 6px;border:1px solid var(--line,currentColor);border-radius:6px;background:var(--paper);color:var(--ink);font:inherit}" +
      ".byok-key{flex:1;min-width:140px}.byok-status{margin-top:6px}.byok-status[data-k=bad]{color:var(--accent)}.byok-manual{margin-top:8px}" +
      ".byok-nudge{margin-top:6px}.byok-nudge button{background:none;border:0;padding:0;color:var(--accent);text-decoration:underline;cursor:pointer;font:inherit}";
    doc.head.appendChild(s);
  }
  function setStatus(t, k) { status = t || ""; statusKind = k || ""; syncUi(); }
  function btn(text, fn, cls) { var b = mk("button", "btn sm" + (cls ? " " + cls : ""), text); b.type = "button"; b.addEventListener("click", function (e) { e.stopPropagation(); fn(b); }); return b; }
  var DOTS = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
  /* the typed key, or the saved one when the field still shows the masked saved key */
  function typedKey(inp) { var v = inp ? inp.value.trim() : ""; return !v || v === DOTS ? "" : v; }
  function labelOf(p) { for (var i = 0; i < PROVIDERS.length; i++) if (PROVIDERS[i][0] === p) return PROVIDERS[i][1]; return p; }

  function build(s) {
    style();
    var panel = mk("div", "byok-panel");
    panel.appendChild(mk("p", "hc-ph", "AI Provider / Bring your own key"));
    panel.appendChild(mk("p", "hc-hint fine", "Your key stays in your browser and is sent only to make your request\u2014never stored or logged on our server."));
    var g = mk("div", "place-opts"); g.setAttribute("role", "group"); g.setAttribute("aria-label", "Use your own provider");
    [["on", "On"], ["off", "Off"]].forEach(function (x) {
      var b = mk("button", "btn sm age-opt", x[1]); b.type = "button"; b.setAttribute("data-v", x[0]);
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        if (x[0] === "on" && !S.key) { setStatus("Connect OpenRouter or add a key below first.", "bad"); return; }
        S.enabled = x[0] === "on"; save(); setStatus(S.enabled ? "Using your own provider." : "Using the free tier.", "");
      });
      g.appendChild(b);
    });
    panel.appendChild(g);
    var orow = mk("div", "byok-row byok-or");
    orow.appendChild(btn("Connect with OpenRouter", function () { connect(); }, "byok-connect"));
    orow.appendChild(btn("Disconnect", function () { S.key = ""; S.enabled = false; save(); setStatus("Disconnected. Using the free tier.", ""); }, "byok-disconnect"));
    panel.appendChild(orow);

    var m = mk("div", "byok-manual");
    var sel = mk("select", "byok-provider"); sel.setAttribute("aria-label", "Provider");
    PROVIDERS.forEach(function (x) { var o = mk("option", null, x[1]); o.value = x[0]; sel.appendChild(o); });
    sel.addEventListener("change", function () { S.provider = known(sel.value) ? sel.value : "openrouter"; S.model = ""; save(); syncUi(); });
    var r1 = mk("div", "byok-row"); r1.appendChild(mk("span", "fine", "Provider")); r1.appendChild(sel); m.appendChild(r1);
    var key = mk("input", "byok-key"); key.type = "password"; key.autocomplete = "off"; key.spellcheck = false; key.setAttribute("aria-label", "API key");
    key.addEventListener("change", function () { var v = typedKey(key); if (v && v !== S.key) { S.key = v; save(); setStatus("Key saved on this device.", ""); } });
    var show = btn("Show", function (b) { var on = key.type === "password"; key.type = on ? "text" : "password"; b.textContent = on ? "Hide" : "Show"; }, "byok-show");
    var r2 = mk("div", "byok-row"); r2.appendChild(key); r2.appendChild(show); m.appendChild(r2);
    var model = mk("input", "byok-model"); model.type = "text"; model.spellcheck = false; model.setAttribute("aria-label", "Model (optional)");
    model.addEventListener("change", function () { S.model = model.value.trim().slice(0, 120); save(); syncUi(); });
    var r3 = mk("div", "byok-row"); r3.appendChild(mk("span", "fine", "Model")); r3.appendChild(model); m.appendChild(r3);
    var lab = mk("label", "byok-row byok-session"), cb = mk("input"); cb.type = "checkbox";
    cb.addEventListener("change", function () { S.sessionOnly = cb.checked; save(); syncUi(); });
    lab.appendChild(cb); lab.appendChild(mk("span", "fine", "Session only (clear when tab closes)")); m.appendChild(lab);
    var r4 = mk("div", "byok-row");
    r4.appendChild(btn("Save key", function () { var v = typedKey(key); if (!v) { setStatus("Add a key first.", "bad"); return; } S.key = v; save(); setStatus("Key saved on this device.", "ok"); }, "byok-save"));
    r4.appendChild(btn("Test connection", function (b) { test(b); }, "byok-test"));
    r4.appendChild(btn("Clear key", function () { S.key = ""; S.enabled = false; key.value = ""; put("sessionStorage", null); var l = get("localStorage"); if (l) { l.key = ""; l.enabled = false; put("localStorage", l); } save(); setStatus("Key cleared. Using the free tier.", ""); }, "byok-clear"));
    m.appendChild(r4);
    panel.appendChild(m);
    var st = mk("p", "hc-hint fine byok-status"); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite");
    panel.appendChild(st);
    var about = Array.prototype.filter.call(s.querySelectorAll("p.hc-ph"), function (h) { return h.textContent === "About"; })[0];
    if (about) about.parentNode.insertBefore(panel, about); else s.appendChild(panel);
  }

  function test(b) {
    var panel = b.closest(".byok-panel"), inp = panel && panel.querySelector(".byok-key"), typed = inp ? inp.value.trim() : "";
    var key = typedKey(inp) || S.key;
    if (!key) { setStatus("Add a key first.", "bad"); return; }
    if (key !== S.key) { S.key = typed; save(); }
    setStatus("Testing\u2026", "");
    origFetch.call(root, "/api/ikolearn/byok/test", { method: "POST", headers: { "Content-Type": "application/json", "x-ikolearn-provider": S.provider, "x-ikolearn-key": key, "x-ikolearn-model": S.model || DEFAULTS[S.provider] }, body: "{}" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (x.ok && x.j && x.j.ok) setStatus("Connected to " + labelOf(x.j.provider || S.provider) + " (" + (x.j.model || "") + ").", "ok");
        else setStatus(MSG[(x.j && x.j.error) || ""] || "Could not connect to that provider just now.", "bad");
      }).catch(function () { setStatus("I can't reach the internet right now.", "bad"); });
  }

  function syncUi() {
    doc.querySelectorAll(".byok-panel").forEach(function (pn) {
      pn.querySelectorAll(".place-opts button[data-v]").forEach(function (b) { var on = (b.getAttribute("data-v") === "on") === S.enabled; if (b.getAttribute("aria-pressed") !== String(on)) b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); });
      var orKey = S.provider === "openrouter" && Boolean(S.key);
      var c = pn.querySelector(".byok-connect"), d = pn.querySelector(".byok-disconnect");
      if (c && c.hidden !== orKey) c.hidden = orKey;
      if (d && d.hidden !== !orKey) d.hidden = !orKey;
      var sel = pn.querySelector(".byok-provider"); if (sel && doc.activeElement !== sel && sel.value !== S.provider) sel.value = S.provider;
      var key = pn.querySelector(".byok-key"); if (key && doc.activeElement !== key) { var shown = S.key ? DOTS : ""; if (key.value !== S.key && key.value !== shown) key.value = shown; if (!key.placeholder) key.placeholder = "API key"; }
      var model = pn.querySelector(".byok-model"); if (model && doc.activeElement !== model && model.value !== S.model) model.value = S.model; if (model && model.placeholder !== DEFAULTS[S.provider]) model.placeholder = DEFAULTS[S.provider];
      var cb = pn.querySelector(".byok-session input"); if (cb && cb.checked !== S.sessionOnly) cb.checked = S.sessionOnly;
      var st = pn.querySelector(".byok-status");
      if (st) { if (st.textContent !== status) st.textContent = status; if (st.getAttribute("data-k") !== statusKind) st.setAttribute("data-k", statusKind); }
    });
  }

  function settings() {
    var s = doc.getElementById("settings-menu");
    if (!s || s.hidden || s.querySelector(".byok-panel")) return;
    build(s);
    syncUi();
  }

  /* gentle nudge after a free-tier rate limit */
  function showNudge() {
    if (!nudge || active()) return;
    var hosts = doc.querySelectorAll(".fallback, .l-intro, .chat-msg, .msg");
    var h = hosts.length ? hosts[hosts.length - 1] : null;
    if (!h || !h.parentNode || h.parentNode.querySelector(".byok-nudge")) return;
    style();
    var p = mk("p", "fine byok-nudge");
    p.appendChild(doc.createTextNode("If you like, you can keep going with your own provider: "));
    p.appendChild(btn("Settings \u2192 AI Provider", function () { var sb = doc.getElementById("settings-btn"); if (sb) sb.click(); setTimeout(function () { var pn = doc.querySelector(".byok-panel"); if (pn && pn.scrollIntoView) pn.scrollIntoView({ block: "nearest" }); }, 300); }));
    p.appendChild(doc.createTextNode("."));
    h.parentNode.insertBefore(p, h.nextSibling);
  }

  var tickT = 0;
  function tick() { clearTimeout(tickT); tickT = setTimeout(function () { try { settings(); syncUi(); showNudge(); } catch (e) { /* never break the page */ } }, 50); }
  function start() {
    if (root.MutationObserver && doc.body) new MutationObserver(tick).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    tick();
    callback();
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start); else start();
  root.addEventListener("storage", function (e) { if (e.key === KEY) { S = load(); syncUi(); } });

  root.IkoByok = { KEY: KEY, state: function () { return { enabled: S.enabled, provider: S.provider, model: S.model, sessionOnly: S.sessionOnly, hasKey: Boolean(S.key), active: active() }; }, headers: headers, connect: connect, connected: function () { return justConnected; } };
})(typeof window !== "undefined" ? window : globalThis);
