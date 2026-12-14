// Daminou Block — popup logic

const api = globalThis.browser ?? globalThis.chrome;

const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const formEl = document.getElementById("addForm");
const inputEl = document.getElementById("domainInput");
const msgEl = document.getElementById("msg");
const settingsBtn = document.getElementById("settingsBtn");

const BLOCKED_PAGE = api.runtime.getURL("src/blocked.html");

function showMsg(text) {
  msgEl.textContent = text;
  msgEl.hidden = !text;
}

// In-popup confirmation overlay. Resolves true (confirm) / false (cancel).
function askConfirm(message, confirmLabel = "Remove") {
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
    cancel.type = "button";
    cancel.textContent = "Cancel";

    const ok = document.createElement("button");
    ok.className = "btn confirm-ok";
    ok.type = "button";
    ok.textContent = confirmLabel;

    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(msg);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    function done(v) {
      document.removeEventListener("keydown", esc);
      overlay.remove();
      resolve(v);
    }
    function esc(e) {
      if (e.key === "Escape") done(false);
    }
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", () => done(true));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
    });
    document.addEventListener("keydown", esc);
    ok.focus();
  });
}

// GitHub-style confirmation: the user must type a specific word (e.g. "confirm")
// before the action button enables. Resolves true if confirmed, false if
// cancelled. Used to gate unlocking a blocked site.
function askTypeConfirm(message, word = "confirm", confirmLabel = "Unlock") {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "confirm-overlay";

    const box = document.createElement("div");
    box.className = "confirm-box";

    const msg = document.createElement("div");
    msg.className = "confirm-msg";
    msg.textContent = message;

    const input = document.createElement("input");
    input.type = "text";
    input.className = "pw-input";
    input.setAttribute("autocomplete", "off");
    input.spellcheck = false;
    input.placeholder = word;

    const err = document.createElement("div");
    err.className = "confirm-err";
    err.textContent = "Please confirm";
    err.hidden = true;

    const actions = document.createElement("div");
    actions.className = "confirm-actions";

    const cancel = document.createElement("button");
    cancel.className = "btn";
    cancel.type = "button";
    cancel.textContent = "Cancel";

    const ok = document.createElement("button");
    ok.className = "btn btn-accent";
    ok.type = "button";
    ok.textContent = confirmLabel;

    actions.appendChild(cancel);
    actions.appendChild(ok);
    box.appendChild(msg);
    box.appendChild(input);
    box.appendChild(err);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const matches = () =>
      input.value.trim().toLowerCase() === word.toLowerCase();

    function clearError() {
      err.hidden = true;
      input.classList.remove("invalid");
    }
    function showError() {
      err.hidden = false;
      input.classList.add("invalid");
      input.focus();
    }
    function attempt() {
      if (matches()) done(true);
      else showError();
    }

    function done(v) {
      document.removeEventListener("keydown", esc);
      overlay.remove();
      resolve(v);
    }
    function esc(e) {
      if (e.key === "Escape") done(false);
    }
    input.addEventListener("input", clearError);
    cancel.addEventListener("click", () => done(false));
    ok.addEventListener("click", attempt);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        attempt();
      }
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) done(false);
    });
    document.addEventListener("keydown", esc);
    input.focus();
  });
}

// ---- settings & unlock confirmation --------------------------------------

async function getSettings() {
  const { settings = {} } = await api.storage.sync.get("settings");
  return settings && typeof settings === "object" ? settings : {};
}

async function setSettings(settings) {
  await api.storage.sync.set({ settings });
}

// Gate a "weakening" action (untick / edit / remove a block). Returns true when
// allowed: confirmation is off, or the user typed "confirm". Returns false if
// the user cancels.
async function requireUnlock(actionLabel) {
  const { confirmUnlock = true } = await getSettings();
  if (!confirmUnlock) return true;
  const ok = await askTypeConfirm(
    `Type "confirm" to ${actionLabel}.\nYou can turn this off in the settings (⋮).`,
    "confirm",
    "Unlock"
  );
  if (ok) showMsg("");
  return ok;
}

// ---- storage model: array of { domain, enabled } -------------------------

function normalizeEntry(e) {
  if (typeof e === "string") return { domain: e, enabled: true };
  if (e && typeof e === "object" && typeof e.domain === "string") {
    return { domain: e.domain, enabled: e.enabled !== false };
  }
  return null;
}

function sortEntries(list) {
  return list.slice().sort((a, b) => a.domain.localeCompare(b.domain));
}

async function getBlocklist() {
  const { blocklist = [] } = await api.storage.sync.get("blocklist");
  return blocklist.map(normalizeEntry).filter(Boolean);
}

async function setBlocklist(list) {
  await api.storage.sync.set({ blocklist: sortEntries(list) });
}

// ---- helpers --------------------------------------------------------------

// A pattern is "host" or "host/path/prefix". Accept a raw URL or a bare
// domain (optionally with a path) and return the normalized pattern, or null.
// The host is lowercased and www-stripped; the path is kept as-is and a bare
// "/" is dropped (no path constraint => whole host).
function parsePattern(raw) {
  let value = String(raw).trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = "http://" + value;
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return null;
  let path = u.pathname || "/";
  if (path === "/") path = "";
  return host + path;
}

// Build the default pattern for a URL: its host plus the path with the last
// segment dropped, so "https://lichess.org/game/mVD2RX8p" -> "lichess.org/game/"
// and "https://lichess.org/foo" -> "lichess.org". Returns null for non-sites.
function defaultPatternFromUrl(raw) {
  if (!/^https?:\/\//i.test(String(raw))) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".")) return null;
  let path = u.pathname || "/";
  path = path.slice(0, path.lastIndexOf("/") + 1); // keep up to last slash
  return path && path !== "/" ? host + path : host;
}

// Split a stored pattern into { host, path } (path "" means whole host).
function splitPattern(pattern) {
  const s = String(pattern);
  const i = s.indexOf("/");
  return i === -1
    ? { host: s, path: "" }
    : { host: s.slice(0, i), path: s.slice(i) };
}

// Does a URL's host+path match a stored pattern? Host is matched on the domain
// (same host or a subdomain); when the pattern has a path, the URL's path must
// start with it.
function patternMatches(hostname, pathname, pattern) {
  const { host: pHost, path: pPath } = splitPattern(pattern);
  const h = String(hostname).toLowerCase().replace(/^www\./, "");
  const p = String(pHost).toLowerCase().replace(/^www\./, "");
  if (!p || !(h === p || h.endsWith("." + p))) return false;
  return pPath ? String(pathname).startsWith(pPath) : true;
}

// Redirect any currently-open tabs matching this pattern to the block page.
async function enforceOnOpenTabs(pattern) {
  const tabs = await api.tabs.query({});
  for (const tab of tabs) {
    if (!tab.url || !/^https?:\/\//i.test(tab.url)) continue;
    let u;
    try {
      u = new URL(tab.url);
    } catch {
      continue;
    }
    if (patternMatches(u.hostname, u.pathname, pattern)) {
      const target =
        BLOCKED_PAGE +
        "?host=" +
        encodeURIComponent(u.hostname) +
        "&url=" +
        encodeURIComponent(tab.url);
      api.tabs.update(tab.id, { url: target });
    }
  }
}

// ---- mutations ------------------------------------------------------------

async function addDomain(domain) {
  const list = await getBlocklist();
  const existing = list.find((e) => e.domain === domain);
  if (existing) {
    if (existing.enabled) {
      showMsg(`${domain} is already in the list.`);
    } else {
      existing.enabled = true;
      await setBlocklist(list);
      showMsg("");
      render(await getBlocklist());
      enforceOnOpenTabs(domain);
    }
    return;
  }
  list.push({ domain, enabled: true });
  await setBlocklist(list);
  showMsg("");
  render(await getBlocklist());
  enforceOnOpenTabs(domain);
}

async function removeDomain(domain) {
  const list = (await getBlocklist()).filter((e) => e.domain !== domain);
  await setBlocklist(list);
  render(await getBlocklist());
}

async function setEnabled(domain, enabled) {
  const list = await getBlocklist();
  const entry = list.find((e) => e.domain === domain);
  if (!entry) return;
  entry.enabled = enabled;
  await setBlocklist(list);
  render(await getBlocklist());
  if (enabled) enforceOnOpenTabs(domain);
}

// Returns true on success, false if the rename was rejected (caller reverts).
async function renameDomain(oldDomain, rawValue) {
  const newDomain = parsePattern(rawValue);
  if (!newDomain) {
    showMsg("Enter a valid domain, e.g. example.com or example.com/path/");
    return false;
  }
  if (newDomain === oldDomain) return true; // no change

  const list = await getBlocklist();
  if (list.some((e) => e.domain === newDomain)) {
    showMsg(`${newDomain} is already in the list.`);
    return false;
  }
  const entry = list.find((e) => e.domain === oldDomain);
  if (!entry) return false;
  entry.domain = newDomain;
  await setBlocklist(list);
  showMsg("");
  render(await getBlocklist());
  if (entry.enabled) enforceOnOpenTabs(newDomain);
  return true;
}

// ---- rendering ------------------------------------------------------------

function makeRow(entry) {
  const li = document.createElement("li");
  if (!entry.enabled) li.classList.add("disabled");

  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.className = "toggle";
  toggle.checked = entry.enabled;
  toggle.title = entry.enabled ? "Blocking enabled" : "Ignored";
  toggle.addEventListener("change", async () => {
    // Unticking loosens the block, so it needs the unlock password.
    if (!toggle.checked && !(await requireUnlock("unlock this site"))) {
      toggle.checked = true;
      return;
    }
    setEnabled(entry.domain, toggle.checked);
  });
  li.appendChild(toggle);

  const input = document.createElement("input");
  input.type = "text";
  input.className = "host-input";
  input.value = entry.domain;
  input.spellcheck = false;
  input.setAttribute("autocomplete", "off");
  input.title = "Click to edit";

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      input.blur();
    } else if (e.key === "Escape") {
      input.value = entry.domain; // revert
      input.blur();
    }
  });
  input.addEventListener("blur", async () => {
    if (input.value.trim() === entry.domain) return; // unchanged
    // Editing a block is an unlock path, so gate it behind the password.
    if (!(await requireUnlock("edit this site"))) {
      input.value = entry.domain; // revert
      return;
    }
    const ok = await renameDomain(entry.domain, input.value);
    if (!ok) input.value = entry.domain; // revert on rejection
  });
  li.appendChild(input);

  const remove = document.createElement("button");
  remove.className = "remove";
  remove.type = "button";
  remove.title = "Remove";
  remove.textContent = "✕"; // ✕
  remove.addEventListener("click", async () => {
    if (!(await requireUnlock("remove this site"))) return;
    const ok = await askConfirm(
      `Remove ${entry.domain} from the blocklist?`,
      "Remove"
    );
    if (ok) removeDomain(entry.domain);
  });
  li.appendChild(remove);

  return li;
}

function render(list) {
  listEl.innerHTML = "";
  emptyEl.hidden = list.length > 0;
  for (const entry of list) listEl.appendChild(makeRow(entry));
}

async function refresh() {
  render(await getBlocklist());
}

// Prefill the input with the current tab's address minus its last path
// segment, so blocking just that part of the site is a click away (and you
// can trim it further to the bare domain to block everything). Only prefill
// when the box is empty, so we never clobber something the user is typing.
async function setCurrentSiteDefault() {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    let url = tab && tab.url ? tab.url : "";
    // On our own block page the real address is in the ?url= param.
    if (url.startsWith(BLOCKED_PAGE)) {
      try {
        url = new URL(url).searchParams.get("url") || "";
      } catch {
        url = "";
      }
    }
    const pattern = defaultPatternFromUrl(url);
    if (pattern && !inputEl.value) inputEl.value = pattern;
  } catch {
    // leave the box empty with its placeholder hint
  }
}

// ---- settings panel -------------------------------------------------------

async function openSettings() {
  const { confirmUnlock = true } = await getSettings();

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

  const row = document.createElement("label");
  row.className = "setting-row";

  const text = document.createElement("div");
  const st = document.createElement("div");
  st.className = "settings-section-title";
  st.textContent = "Confirm before unlocking";
  const desc = document.createElement("p");
  desc.className = "settings-desc";
  desc.textContent =
    'When on, unlocking a blocked site asks you to type "confirm" first.';
  text.appendChild(st);
  text.appendChild(desc);

  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.className = "switch";
  toggle.checked = !!confirmUnlock;
  toggle.addEventListener("change", async () => {
    const s = await getSettings();
    s.confirmUnlock = toggle.checked;
    await setSettings(s);
  });

  row.appendChild(text);
  row.appendChild(toggle);
  box.appendChild(row);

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

// ---- events ---------------------------------------------------------------

formEl.addEventListener("submit", async (e) => {
  e.preventDefault();
  const domain = parsePattern(inputEl.value);
  if (!domain) {
    showMsg("Enter a valid domain, e.g. example.com or example.com/path/");
    return;
  }
  await addDomain(domain);
  inputEl.value = "";
  inputEl.focus();
});

settingsBtn.addEventListener("click", openSettings);

refresh();
setCurrentSiteDefault();
