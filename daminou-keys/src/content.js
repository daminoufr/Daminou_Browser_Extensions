// Daminou Keys — content script
// Per-site key remapping. On a matching site, when the "from" combo is pressed,
// cancel it and dispatch the "to" combo as a synthetic keyboard event.
//
// Note: synthetic events are untrusted (isTrusted === false). Most sites that
// listen via addEventListener still react to them, but a few that check
// event.isTrusted will not. This is best-effort by design.

(function () {
  const api = globalThis.browser ?? globalThis.chrome;
  const LOG = "[Daminou Keys]";
  const DEBUG = false; // set true to log remaps to the page console
  let rules = [];

  function normHost(h) {
    return String(h).toLowerCase().replace(/^www\./, "");
  }

  function hostMatches(host, site) {
    const h = normHost(host);
    const p = normHost(site);
    if (!p) return false;
    return h === p || h.endsWith("." + p);
  }

  function load() {
    // Promise form (not the callback form): Firefox's `browser.*` is
    // promise-based and ignores a callback argument.
    Promise.resolve(api.storage.sync.get("rules"))
      .then((d) => {
        const all = d && Array.isArray(d.rules) ? d.rules : [];
        // "to" is optional: a rule with no (or none) target just cancels "from".
        rules = all.filter((r) => r && r.enabled && r.from);
      })
      .catch(() => {
        /* extension context may be gone; ignore */
      });
  }

  load();

  try {
    api.storage.onChanged.addListener((changes, area) => {
      if (area === "sync" && changes.rules) load();
    });
  } catch (e) {
    /* ignore */
  }

  function comboMatches(e, from) {
    if (!!e.ctrlKey !== !!from.ctrl) return false;
    if (!!e.altKey !== !!from.alt) return false;
    if (!!e.shiftKey !== !!from.shift) return false;
    if (!!e.metaKey !== !!from.meta) return false;
    if (from.code) return e.code === from.code;
    return e.key === from.key;
  }

  function label(c) {
    const p = [];
    if (c.ctrl) p.push("Ctrl");
    if (c.alt) p.push("Alt");
    if (c.shift) p.push("Shift");
    if (c.meta) p.push("Meta");
    p.push(c.key || c.code || "?");
    return p.join("+");
  }

  function makeEvent(type, to) {
    const ev = new KeyboardEvent(type, {
      key: to.key || "",
      code: to.code || "",
      ctrlKey: !!to.ctrl,
      altKey: !!to.alt,
      shiftKey: !!to.shift,
      metaKey: !!to.meta,
      bubbles: true,
      cancelable: true,
      composed: true,
    });
    // keyCode / which aren't settable via the constructor; some apps read them.
    const kc = to.keyCode || 0;
    try {
      Object.defineProperty(ev, "keyCode", { get: () => kc });
      Object.defineProperty(ev, "which", { get: () => kc });
    } catch (e) {
      /* ignore */
    }
    ev.__daminouKeys = true;
    return ev;
  }

  function dispatchCombo(target, to) {
    const t = target || document.activeElement || document.body;
    if (!t) return;
    // keydown -> keypress (for Enter and printable keys) -> keyup
    t.dispatchEvent(makeEvent("keydown", to));
    const isCharish = to.key === "Enter" || (to.key && to.key.length === 1);
    if (isCharish) t.dispatchEvent(makeEvent("keypress", to));
    t.dispatchEvent(makeEvent("keyup", to));
  }

  function onKeydown(e) {
    if (e.__daminouKeys) return; // never re-process our own synthetic events
    if (!rules.length) return;
    const host = location.hostname;
    for (const r of rules) {
      if (!hostMatches(host, r.site)) continue;
      if (comboMatches(e, r.from)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const target = e.target || document.activeElement;
        const cancelOnly = !r.to || r.to.none;
        if (DEBUG) {
          console.log(
            `${LOG} ${label(r.from)} -> ${cancelOnly ? "None" : label(r.to)} on ${host}`,
            target
          );
        }
        if (!cancelOnly) dispatchCombo(target, r.to);
        return;
      }
    }
  }

  document.addEventListener("keydown", onKeydown, true);
  if (DEBUG) console.log(`${LOG} active on ${location.hostname}`);
})();
