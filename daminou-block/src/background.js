// Daminou Block — background service worker (MV3)
// Watches top-frame navigations and redirects blocked domains to the block page.

// Cross-browser WebExtension namespace: Firefox exposes promise-based `browser`,
// Chromium exposes `chrome` (and `browser` from Chrome 148+). Either way `api.*`
// returns promises here.
const api = globalThis.browser ?? globalThis.chrome;

const BLOCKED_PAGE = api.runtime.getURL("src/blocked.html");

// Each entry is { domain, enabled }. Older versions stored bare strings;
// normalize those (treated as enabled) so old lists keep working.
function normalizeEntry(e) {
  if (typeof e === "string") return { domain: e, enabled: true };
  if (e && typeof e === "object" && typeof e.domain === "string") {
    return { domain: e.domain, enabled: e.enabled !== false };
  }
  return null;
}

async function getBlocklist() {
  const { blocklist = [] } = await api.storage.sync.get("blocklist");
  return blocklist.map(normalizeEntry).filter(Boolean);
}

// Normalize a hostname/pattern: lowercase, strip a leading "www."
function normalizeHost(h) {
  return String(h).trim().toLowerCase().replace(/^www\./, "");
}

// A stored pattern is "host" or "host/path/prefix". Split it into the two.
// An empty path means the whole host is blocked.
function splitPattern(pattern) {
  const s = String(pattern);
  const i = s.indexOf("/");
  return i === -1
    ? { host: s, path: "" }
    : { host: s.slice(0, i), path: s.slice(i) };
}

// A pattern blocks a URL when its host matches (same host or a parent domain,
// e.g. "example.com" blocks "news.example.com") and, if the pattern carries a
// path, the URL's path starts with it. So "example.com/game/" blocks only
// paths under /game/, leaving the rest of the site reachable.
function patternMatches(hostname, pathname, pattern) {
  const { host, path } = splitPattern(pattern);
  const h = normalizeHost(hostname);
  const p = normalizeHost(host);
  if (!p || !(h === p || h.endsWith("." + p))) return false;
  return path ? String(pathname).startsWith(path) : true;
}

async function isBlocked(hostname, pathname) {
  const list = await getBlocklist();
  return list.some((e) => e.enabled && patternMatches(hostname, pathname, e.domain));
}

api.webNavigation.onBeforeNavigate.addListener(async (details) => {
  if (details.frameId !== 0) return; // only top-level frame

  let url;
  try {
    url = new URL(details.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never block our own block page.
  if (details.url.startsWith(BLOCKED_PAGE)) return;

  if (await isBlocked(url.hostname, url.pathname)) {
    const target =
      BLOCKED_PAGE +
      "?host=" +
      encodeURIComponent(url.hostname) +
      "&url=" +
      encodeURIComponent(details.url);
    api.tabs.update(details.tabId, { url: target });
  }
});
