/* Cookie and analytics consent.

   One job: hold a single durable answer to "may we load analytics?" and show
   a banner until the visitor has given one. Dependency-free on purpose — it
   is loaded by the landing, the guide, the two legal pages, the studio, the
   guest page and the local viewer, and only the first four of those share a
   stylesheet, so this file brings its own markup and its own CSS.

   The answer lives in localStorage["invitation-maker.consent"] as exactly
   "granted" or "denied"; anything else (including a value another script
   wrote) reads as "no answer yet" and the banner comes back. Nothing is
   queued before an answer: an event that happened while analytics were off
   stays un-sent rather than being replayed after a later "accept".

   Error diagnostics are deliberately NOT gated on this. They carry a closed
   set of error categories, a shipped script path and a line number, and no
   authored content (see the header of assets/analytics/error-reporting.js),
   so they are treated as necessary to keep the service working. The privacy
   page says so in its own words.

   Colours come from whichever token layer the host page defines. The studio's
   --studio-* come first: on /studio the site names --card/--ink/--line/--green
   are *also* defined, but there they carry the selected invitation's palette,
   so a loud template would otherwise repaint this banner. Everywhere else the
   --studio-* are absent and the site chrome's own tokens (which flip for dark
   mode) win. The literal at the end of each var() chain is the last resort for
   a page with neither. The tail of studio.css pins the same three roles again
   by selector, so the rule survives an edit to this chain. */
(function exposeConsent(root) {
  const STORAGE_KEY = "invitation-maker.consent";
  const GRANTED = "granted";
  const DENIED = "denied";
  const CHOICES = [GRANTED, DENIED];
  const STYLE_ID = "invitation-consent-style";
  const BANNER_ID = "invitation-consent";
  const SETTINGS_SELECTOR = "[data-consent-settings]";

  const listeners = new Set();
  let banner = null;
  let shortcut = null;

  const documentRef = () => root.document || null;

  const storage = () => {
    try {
      return root.localStorage || null;
    } catch {
      // Private-mode Safari throws on any localStorage access.
      return null;
    }
  };

  const get = () => {
    try {
      const value = storage()?.getItem(STORAGE_KEY);
      return CHOICES.includes(value) ? value : "";
    } catch {
      return "";
    }
  };

  const notify = (choice) => {
    for (const listener of listeners) {
      try {
        listener(choice);
      } catch {
        // One bad subscriber must not strand the rest on the old choice.
      }
    }
  };

  /* Analytics modules read the stored value themselves, so they do not depend
     on this file being loaded. What they cannot do is notice a choice made
     after they booted — hence this nudge, and only in the granting direction:
     a provider that was never initialised has nothing to tear down. */
  const startAnalytics = () => {
    try {
      root.InvitationAnalytics?.init?.();
    } catch {
      // Analytics must never interrupt the page.
    }
    try {
      root.InvitationAnalyticsGA4?.init?.();
    } catch {
      // Same.
    }
  };

  const set = (value) => {
    if (!CHOICES.includes(value)) return false;
    try {
      storage()?.setItem(STORAGE_KEY, value);
    } catch {
      // A visitor with storage denied gets asked again next page. That is
      // better than silently behaving as if they had accepted.
    }
    hide();
    if (value === GRANTED) startAnalytics();
    notify(value);
    return true;
  };

  const onChange = (listener) => {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const translate = (key, fallback) => {
    try {
      const value = root.InvitationI18n?.t?.(key);
      return typeof value === "string" && value && value !== key ? value : fallback;
    } catch {
      return fallback;
    }
  };

  const CSS = `
#${BANNER_ID} {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2147483000;
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px 20px;
  margin: 0;
  padding: 12px 20px;
  padding-bottom: max(12px, env(safe-area-inset-bottom));
  background: var(--studio-surface, var(--card, #ffffff));
  color: var(--studio-ink, var(--ink, #282b29));
  border-top: 1px solid var(--studio-line, var(--line, #dce1d8));
  box-shadow: 0 -10px 30px rgba(0, 0, 0, .14);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  line-height: 1.6;
  word-break: keep-all;
}
#${BANNER_ID}[hidden] { display: none; }
#${BANNER_ID} .invitation-consent-text { margin: 0; flex: 1 1 320px; }
#${BANNER_ID} a {
  color: var(--studio-accent, var(--green, #314e41));
  font-weight: 600;
  white-space: nowrap;
}
#${BANNER_ID} .invitation-consent-actions { display: flex; flex-wrap: wrap; gap: 10px; }
#${BANNER_ID} button {
  min-height: 44px;
  min-width: 44px;
  padding: 10px 18px;
  border-radius: 9px;
  border: 1px solid transparent;
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}
#${BANNER_ID} .invitation-consent-accept {
  background: var(--studio-accent, var(--green, #314e41));
  color: var(--studio-accent-ink, var(--accent-ink, #ffffff));
}
#${BANNER_ID} .invitation-consent-deny {
  background: transparent;
  color: inherit;
  border-color: var(--studio-control-line, var(--ring, #b7c3b5));
}
#${BANNER_ID} a:focus-visible,
#${BANNER_ID} button:focus-visible {
  outline: 3px solid var(--studio-accent, var(--green, #314e41));
  outline-offset: 3px;
}
@media (max-width: 600px) {
  #${BANNER_ID} { justify-content: stretch; padding-top: 10px; gap: 8px; font-size: 13px; line-height: 1.5; }
  #${BANNER_ID} .invitation-consent-text { flex-basis: 100%; }
  #${BANNER_ID} .invitation-consent-actions { width: 100%; }
  #${BANNER_ID} .invitation-consent-actions button { flex: 1 1 auto; }
}
`;

  const injectStyle = (doc) => {
    if (doc.getElementById?.(STYLE_ID)) return true;
    const head = doc.head || doc.documentElement;
    if (!head?.append) return false;
    const style = doc.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    head.append(style);
    return true;
  };

  /* The banner stays in visual order, and a second .skip link is what gets a
     keyboard to it: the site's own control, in the site's own class, added
     beside the page's existing skip link for exactly as long as the banner is
     up. Conditional on that link because it is the only honest place to put
     one — a page with no skip-link pattern (the guest invitation, the local
     viewer) has nowhere to hang a second one, and a static link in the markup
     would dangle on every visit after the first, when the banner is answered
     and never built. Two Tabs to the choice; the first Tab is still the
     content, which is what a visitor who has already decided wants. */
  const addShortcut = (doc) => {
    if (shortcut?.isConnected) return;
    const skipLink = doc.body?.querySelector?.(".skip");
    if (!skipLink?.after) return;
    shortcut = doc.createElement("a");
    shortcut.className = "skip";
    shortcut.href = `#${BANNER_ID}`;
    bind(shortcut, "consent.skipLink", "Skip to the cookie choice");
    skipLink.after(shortcut);
  };

  const bind = (node, key, fallback) => {
    node.setAttribute("data-i18n", key);
    node.textContent = translate(key, fallback);
    return node;
  };

  const build = (doc) => {
    const region = doc.createElement("aside");
    region.id = BANNER_ID;
    region.setAttribute("role", "region");
    region.setAttribute("tabindex", "-1");
    region.setAttribute("data-i18n-attr", "aria-label:consent.regionLabel");
    // The banner arrives after the page has been read, so it has to say so.
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-label", translate("consent.regionLabel", "Cookie and analytics choice"));

    const text = doc.createElement("p");
    text.className = "invitation-consent-text";
    text.append(
      bind(doc.createElement("span"), "consent.message", "May we turn on visit analytics? What you write in an invitation is never sent to them."),
      doc.createTextNode(" ")
    );
    const link = doc.createElement("a");
    /* viewer.html is opened from the filesystem at least as often as over
       HTTP, and there a root-absolute href points at the disk root rather
       than at the folder the downloaded page sits in. */
    link.href = root.location?.protocol === "file:" ? "privacy.html" : "/privacy";
    text.append(bind(link, "consent.privacyLink", "Read the privacy policy"));

    const actions = doc.createElement("div");
    actions.className = "invitation-consent-actions";
    const accept = doc.createElement("button");
    accept.type = "button";
    accept.className = "invitation-consent-accept";
    accept.addEventListener("click", () => set(GRANTED));
    const deny = doc.createElement("button");
    deny.type = "button";
    deny.className = "invitation-consent-deny";
    deny.addEventListener("click", () => set(DENIED));
    actions.append(
      bind(accept, "consent.accept", "Accept analytics"),
      bind(deny, "consent.deny", "Essential only")
    );

    region.append(text, actions);
    return region;
  };

  /* The banner is fixed to the bottom of the viewport, which on a short page
     sits on top of the footer — including the privacy link it points at — and
     on /studio on top of the two bars the editor fixes there (the gallery dock
     and the phone action row), which no z-index of theirs can outrank.

     So while the banner is open its measured height is published on <html> as
     --consent-height, and the property is removed again when it closes. A
     custom property rather than a body padding of our own: the six pages that
     load this file lay their bodies out three different ways, and a page with
     its own fixed furniture has to be able to read the same number to sit
     above the banner instead of under it (see the tail of studio.css).
     Absent the property `var(--consent-height, 0px)` is exactly 0, so a
     visitor who has already answered pays nothing for it. */
  const HEIGHT_PROPERTY = "--consent-height";

  const reserveSpace = (open) => {
    const element = documentRef()?.documentElement;
    if (!element?.style?.setProperty) return;
    if (!open) {
      element.style.removeProperty(HEIGHT_PROPERTY);
      return;
    }
    const height = Number(banner?.offsetHeight) || 0;
    if (height > 0) element.style.setProperty(HEIGHT_PROPERTY, `${height}px`);
  };

  const hide = () => {
    if (!banner) return;
    banner.hidden = true;
    // A skip link to a banner that is no longer there is a stop that goes
    // nowhere, so the shortcut lives exactly as long as the thing it points at.
    shortcut?.remove?.();
    shortcut = null;
    reserveSpace(false);
  };

  /* `focus` is true only when a person asked for the banner back from the
     privacy page. On a first visit the banner must not steal focus from the
     page the visitor came to read. */
  const open = ({ focus = false } = {}) => {
    const doc = documentRef();
    if (!doc?.createElement || !doc.body?.append) return false;
    if (!banner || !banner.isConnected) {
      if (!injectStyle(doc)) return false;
      banner = build(doc);
      /* The banner is painted fixed to the foot of the viewport, so this is
         where it belongs in the document too: moving the element itself to
         the top would only invert the mismatch — read first, drawn last —
         and put a decision the visitor did not ask for in front of the page
         they came to read. What was actually wrong is that reaching it meant
         walking the whole document, and the site already has the control for
         that. See addShortcut. */
      doc.body.append(banner);
    }
    addShortcut(doc);
    banner.hidden = false;
    reserveSpace(true);
    if (focus) {
      try {
        banner.querySelector("button")?.focus();
      } catch {
        // Focus is a nicety, not a requirement.
      }
    }
    return true;
  };

  const bindSettingsControls = (doc) => {
    if (typeof doc.querySelectorAll !== "function") return;
    for (const control of doc.querySelectorAll(SETTINGS_SELECTOR)) {
      control.addEventListener("click", () => open({ focus: true }));
    }
  };

  const init = () => {
    const doc = documentRef();
    if (!doc) return "";
    const choice = get();
    bindSettingsControls(doc);
    if (choice === GRANTED) startAnalytics();
    if (!choice) open();
    return choice;
  };

  const api = {
    DENIED,
    GRANTED,
    STORAGE_KEY,
    get,
    init,
    onChange,
    open,
    set
  };

  root.InvitationConsent = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  const doc = documentRef();
  if (doc) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", init);
    else init();
  }
})(typeof window !== "undefined" ? window : globalThis);
