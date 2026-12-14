// Daminou Keys — popup logic

const api = globalThis.browser ?? globalThis.chrome;

const siteInput = document.getElementById("siteInput");
const fromCapture = document.getElementById("fromCapture");
const toCapture = document.getElementById("toCapture");
const addBtn = document.getElementById("addBtn");
const msgEl = document.getElementById("msg");
const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const rulesHeader = document.getElementById("rulesHeader");
const settingsBtn = document.getElementById("settingsBtn");

const FROM_PLACEHOLDER = "Click, press keys…";
const TO_PLACEHOLDER = "None (click to set a target)";

let fromCombo = null;
let toCombo = null;

function showMsg(text) {
  msgEl.textContent = text;
  msgEl.hidden = !text;
}

// In-popup confirmation overlay. Resolves true (confirm) / false (cancel).
function askConfirm(message, confirmLabel = "Replace") {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "confirm-overlay";

    const box = document.createElement("div");
    box.className = "confirm-box";

    const msg = document.createElement("div");
    msg.className = "confirm-msg";
    msg.textContent = message;

    const actions = document.createElement("div");
    actions.className = "confirm-actions";

    const cancel = document.createElement("button");
    cancel.className = "btn";
    cancel.textContent = "Cancel";

    const ok = document.createElement("button");
    ok.className = "btn btn-primary confirm-ok";
    ok.textContent = confirmLabel;

    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(msg);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    function done(v) {
      overlay.remove();
      resolve(v);
    }
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
    });
    document.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", esc);
        done(false);
      }
    });
    ok.focus();
  });
}

// ---- settings panel -------------------------------------------------------

// Shared Daminou settings shell (matches Daminou Block). Empty for now.
function openSettings() {
  const overlay = document.createElement("div");
  overlay.className = "confirm-overlay";

  const box = document.createElement("div");
  box.className = "confirm-box settings-box";

  const head = document.createElement("div");
  head.className = "settings-head";
  const title = document.createElement("h2");
  title.className = "settings-title";
  title.textContent = "Settings";
  const close = document.createElement("button");
  close.className = "icon-btn";
  close.type = "button";
  close.title = "Close";
  close.setAttribute("aria-label", "Close");
  close.textContent = "✕"; // ✕
  head.appendChild(title);
  head.appendChild(close);
  box.appendChild(head);

  const desc = document.createElement("p");
  desc.className = "settings-desc";
  desc.textContent = "No settings yet.";
  box.appendChild(desc);

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  function closeOverlay() {
    document.removeEventListener("keydown", esc);
    overlay.remove();
  }
  function esc(e) {
    if (e.key === "Escape") closeOverlay();
  }
  close.addEventListener("click", closeOverlay);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeOverlay();
  });
  document.addEventListener("keydown", esc);
}

if (settingsBtn) settingsBtn.addEventListener("click", openSettings);

// ---- storage --------------------------------------------------------------

async function getRules() {
  const { rules = [] } = await api.storage.sync.get("rules");
  return rules;
}

async function setRules(list) {
  await api.storage.sync.set({ rules: list });
}

// ---- site parsing ---------------------------------------------------------

function parseSite(raw) {
  let value = String(raw).trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = "http://" + value;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

// ---- combo formatting -----------------------------------------------------

function keyLabel(c) {
  const code = c.code || "";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "Num" + code.slice(6);
  const map = {
    Enter: "Enter",
    NumpadEnter: "Enter",
    Escape: "Esc",
    Space: "Space",
    " ": "Space",
    Tab: "Tab",
    Backspace: "Backspace",
    Delete: "Del",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
  };
  if (code && map[code]) return map[code];
  if (c.key && map[c.key]) return map[c.key];
  return c.key || code || "?";
}

function formatCombo(c) {
  if (!c) return "";
  if (c.none) return "None";
  const p = [];
  if (c.ctrl) p.push("Ctrl");
  if (c.alt) p.push("Alt");
  if (c.shift) p.push("Shift");
  if (c.meta) p.push("Meta");
  p.push(keyLabel(c));
  return p.join(" + ");
}

function pendingLabel(e) {
  const p = [];
  if (e.ctrlKey) p.push("Ctrl");
  if (e.altKey) p.push("Alt");
  if (e.shiftKey) p.push("Shift");
  if (e.metaKey) p.push("Meta");
  return p.length ? p.join(" + ") + " + …" : "Press a key…";
}

// ---- combo capture --------------------------------------------------------

function isModifierKey(k) {
  return k === "Control" || k === "Shift" || k === "Alt" || k === "Meta";
}

function clearCapture(el, set, placeholder) {
  set(null);
  el.textContent = placeholder;
  el.setAttribute("data-empty", "");
}

function attachCapture(el, get, set, placeholder, onCommit) {
  el.addEventListener("keydown", (e) => {
    if (e.key === "Tab") return; // let Tab / Shift+Tab move focus naturally
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Backspace" || e.key === "Delete") {
      clearCapture(el, set, placeholder); // conventional: clear the shortcut
      return;
    }
    if (isModifierKey(e.key)) {
      el.textContent = pendingLabel(e);
      el.removeAttribute("data-empty");
      return;
    }
    const combo = {
      ctrl: e.ctrlKey,
      alt: e.altKey,
      shift: e.shiftKey,
      meta: e.metaKey,
      key: e.key,
      code: e.code,
      keyCode: e.keyCode,
    };
    set(combo);
    el.textContent = formatCombo(combo);
    el.removeAttribute("data-empty");
    if (onCommit) onCommit(); // auto-advance to the next field
  });

  el.addEventListener("blur", () => {
    const c = get();
    if (c) {
      el.textContent = formatCombo(c);
      el.removeAttribute("data-empty");
    } else {
      el.textContent = placeholder;
      el.setAttribute("data-empty", "");
    }
  });
}

attachCapture(
  fromCapture,
  () => fromCombo,
  (c) => (fromCombo = c),
  FROM_PLACEHOLDER,
  () => toCapture.focus()
);
attachCapture(
  toCapture,
  () => toCombo,
  (c) => (toCombo = c),
  TO_PLACEHOLDER,
  () => addBtn.focus()
);

// Propose the current tab's site as a starting point.
async function prefillCurrentSite() {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const host = tab && tab.url ? parseSite(tab.url) : null;
    if (host && !siteInput.value) siteInput.value = host;
  } catch (e) {
    /* no active-tab access (e.g. internal page) — leave it empty */
  }
}

function resetForm() {
  // Keep the site name so several rules can be added for the same site.
  clearCapture(fromCapture, (c) => (fromCombo = c), FROM_PLACEHOLDER);
  clearCapture(toCapture, (c) => (toCombo = c), TO_PLACEHOLDER);
}

// ---- rules list -----------------------------------------------------------

function makeRow(rule) {
  const li = document.createElement("li");
  if (!rule.enabled) li.classList.add("disabled");

  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.className = "toggle";
  toggle.checked = rule.enabled;
  toggle.title = rule.enabled ? "Enabled" : "Ignored";
  toggle.addEventListener("change", () => setEnabled(rule.id, toggle.checked));
  li.appendChild(toggle);

  const main = document.createElement("div");
  main.className = "rule-main";

  const site = document.createElement("input");
  site.type = "text";
  site.className = "rule-site";
  site.value = rule.site;
  site.spellcheck = false;
  site.setAttribute("autocomplete", "off");
  site.title = "Click to edit the site";
  site.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      site.blur();
    } else if (e.key === "Escape") {
      site.value = rule.site;
      site.blur();
    }
  });
  site.addEventListener("blur", async () => {
    if (site.value.trim() === rule.site) return;
    const ok = await renameSite(rule.id, site.value);
    if (!ok) site.value = rule.site;
  });
  main.appendChild(site);

  const map = document.createElement("div");
  map.className = "rule-map";
  map.textContent = `${formatCombo(rule.from)}  →  ${formatCombo(rule.to)}`;
  main.appendChild(map);

  li.appendChild(main);

  const remove = document.createElement("button");
  remove.className = "remove";
  remove.type = "button";
  remove.title = "Remove";
  remove.textContent = "✕";
  remove.addEventListener("click", async () => {
    const ok = await askConfirm(
      `Remove this rule on ${rule.site}?\n\n` +
        `    ${formatCombo(rule.from)} → ${formatCombo(rule.to)}`,
      "Remove"
    );
    if (ok) removeRule(rule.id);
  });
  li.appendChild(remove);

  return li;
}

function render(rules) {
  listEl.innerHTML = "";
  emptyEl.hidden = rules.length > 0;
  for (const rule of rules) listEl.appendChild(makeRow(rule));
}

async function setEnabled(id, enabled) {
  const rules = await getRules();
  const rule = rules.find((r) => r.id === id);
  if (!rule) return;
  rule.enabled = enabled;
  await setRules(rules);
  render(rules);
}

async function removeRule(id) {
  const rules = (await getRules()).filter((r) => r.id !== id);
  await setRules(rules);
  render(rules);
}

// Returns true on success, false if rejected (caller reverts the field).
async function renameSite(id, rawValue) {
  const site = parseSite(rawValue);
  if (!site) {
    showMsg("Enter a valid site, e.g. claude.ai");
    return false;
  }
  const rules = await getRules();
  const rule = rules.find((r) => r.id === id);
  if (!rule) return false;
  if (site === rule.site) return true;
  if (findConflict(rules, site, rule.from, id)) {
    showMsg(
      `A rule for ${formatCombo(rule.from)} on ${site} already exists.`
    );
    return false;
  }
  rule.site = site;
  await setRules(rules);
  showMsg("");
  render(rules);
  return true;
}

// ---- conflicts ------------------------------------------------------------

function normSite(s) {
  return String(s).toLowerCase().replace(/^www\./, "");
}

function sameCombo(a, b) {
  if (!a || !b) return false;
  if (!!a.ctrl !== !!b.ctrl) return false;
  if (!!a.alt !== !!b.alt) return false;
  if (!!a.shift !== !!b.shift) return false;
  if (!!a.meta !== !!b.meta) return false;
  if (a.code && b.code) return a.code === b.code;
  return a.key === b.key;
}

// A rule conflicts with another if they target the same site + same "from".
function findConflict(rules, site, from, exceptId) {
  return rules.find(
    (r) =>
      r.id !== exceptId &&
      normSite(r.site) === normSite(site) &&
      sameCombo(r.from, from)
  );
}

// ---- add ------------------------------------------------------------------

addBtn.addEventListener("click", async () => {
  const site = parseSite(siteInput.value);
  if (!site) {
    showMsg("Enter a valid site, e.g. claude.ai");
    return;
  }
  if (!fromCombo) {
    showMsg("Set the shortcut to replace (left box).");
    return;
  }

  // No target set -> cancel the shortcut (output nothing).
  const to = toCombo || { none: true };

  const rules = await getRules();
  const conflict = findConflict(rules, site, fromCombo);

  if (conflict) {
    const ok = await askConfirm(
      `A rule for ${formatCombo(fromCombo)} on ${normSite(site)} already exists:\n\n` +
        `    ${formatCombo(conflict.from)} → ${formatCombo(conflict.to)}\n\n` +
        `Replace it with:\n\n` +
        `    ${formatCombo(fromCombo)} → ${formatCombo(to)}`
    );
    if (!ok) return;
    conflict.from = fromCombo; // same combo, but normalize stored fields
    conflict.to = to;
    await setRules(rules);
    showMsg("");
    resetForm();
    render(rules);
    fromCapture.focus();
    return;
  }

  const id =
    crypto && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  // Newest rule goes to the top until the next sort / reopen.
  rules.unshift({ id, site, enabled: true, from: fromCombo, to });
  await setRules(rules);
  showMsg("");
  resetForm();
  render(rules);
  fromCapture.focus();
});

// Sort by site name (then by "from" label) — used on open and on header click.
function sortRulesByName(list) {
  return list.slice().sort(
    (a, b) =>
      normSite(a.site).localeCompare(normSite(b.site)) ||
      formatCombo(a.from).localeCompare(formatCombo(b.from))
  );
}

async function sortAndRender() {
  const rules = sortRulesByName(await getRules());
  await setRules(rules);
  render(rules);
}

if (rulesHeader) {
  rulesHeader.addEventListener("click", sortAndRender);
}

// On open (incl. extension/Chrome restart): show rules sorted by name.
sortAndRender();
prefillCurrentSite();
