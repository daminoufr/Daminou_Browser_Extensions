// Daminou Block — block page
const api = globalThis.browser ?? globalThis.chrome;
const params = new URLSearchParams(location.search);
const host = params.get("host");
const origUrl = params.get("url");

const hostEl = document.getElementById("host");
const hintEl = document.getElementById("hint");
const origEl = document.getElementById("orig");
const origLinkEl = document.getElementById("origLink");

hostEl.textContent = host || "This site";

// Show the exact address that was blocked as a clickable link, so once the
// site is unblocked the user can jump straight back to where they were going.
if (origUrl && /^https?:\/\//i.test(origUrl) && origLinkEl && origEl) {
  origLinkEl.textContent = origUrl;
  origLinkEl.href = origUrl;
  origEl.hidden = false;
}

// Clicking the site name opens the extension popup so the user can manage /
// unblock it. action.openPopup() requires a user gesture and a recent
// Chrome; fall back to opening the manager in a small window if unavailable.
async function openManager() {
  try {
    if (api.action && typeof api.action.openPopup === "function") {
      await api.action.openPopup();
      return;
    }
  } catch (e) {
    // openPopup can reject (unsupported context / version) — fall through.
  }
  try {
    await api.windows.create({
      url: api.runtime.getURL("src/popup.html"),
      type: "popup",
      width: 360,
      height: 520,
    });
  } catch (e) {
    // Last resort: open the manager in a normal tab.
    api.tabs.create({ url: api.runtime.getURL("src/popup.html") });
  }
}

hostEl.addEventListener("click", openManager);

// Show the hint once we know the page is interactive.
if (hintEl) hintEl.hidden = false;
