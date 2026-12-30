(function (root) {
  const InvitationCore = (() => {
    if (typeof module !== "undefined" && module.exports) {
      try { return require("../invitation/core.js"); } catch { return null; }
    }
    return root.InvitationCore || null;
  })();
  const I18n = (() => {
    if (typeof module !== "undefined" && module.exports) {
      try {
        const engine = require("../i18n/i18n.js");
        try {
          engine.register("ko", require("../i18n/dictionary-ko.js"));
          engine.register("en", require("../i18n/dictionary-en.js"));
        } catch {
          // Resolution still works without dictionaries.
        }
        return engine;
      } catch {
        return null;
      }
    }
    return root.InvitationI18n || null;
  })();

  /* Two languages live on this page, and conflating them is the bug this file
     exists to avoid.

     THE PAGE CHROME — the loading line, the not-found / expired / failed
     panels, the header and footer revealed alongside them — is the product
     speaking to a GUEST. That guest arrived from a link, has never opened the
     studio, and made no choice in it. So the chrome follows their own browser
     language (shared.html runs InvitationI18n.init() before this file loads).
     On the not-found path there is not even an author to defer to: nothing was
     found, so the only person in the room is the reader.

     THE INVITATION INSIDE THE FRAME is somebody else's finished document. Its
     baked chrome (the notice eyebrow, the map button, the skip button) belongs
     to the AUTHOR, exactly as it does in a downloaded file, so it is rendered
     in the language the record was published in — never the reader's, which
     would mean translating a stranger's document to suit whoever opened the
     link. A record published before publications carried a language falls back
     to Korean, which is what all of them were in fact authored in. */
  const pageLanguage = (override) =>
    (I18n?.normalizeLanguage?.(override) ?? null)
    || I18n?.getLanguage?.()
    || I18n?.DEFAULT_LANGUAGE
    || "ko";
  // Only for a record with no language of its own.
  const FRAME_LANGUAGE = I18n?.DEFAULT_LANGUAGE || "ko";
  const t = (key, values, language) => I18n?.t(key, values, language) ?? String(key);

  /* Which panel answers which failure:
       notFound — wrong or typo'd link, or one that never existed. A manual
         revoke deletes the record outright and an expired publication on the
         MongoDB-backed API is hidden by the read, so both land here too.
       gone — HTTP 410, for any deployment that answers with a closed viewing
         window rather than hiding the record.
       failed — network hiccup or server error. Worth a retry, not a dead link.

     Anything else falls back to `failed`, which is the only one of the three
     that invites the guest to try again. */
  const ERROR_KINDS = Object.freeze(["notFound", "gone", "failed"]);

  // A 404 or 410 is an expected outcome; only service failures are reported.
  // The best-effort part — a diagnostic never interrupting the page it watches —
  // is the reporter's own, so this is the binding and not a second copy of it.
  const reportFault = (context, error, options) =>
    root.InvitationErrorReporting?.reportFault?.(context, error, options);
  const resolveId = (location = root.location) => {
    const match = String(location?.pathname || "").match(/\/i\/([A-Za-z0-9]{1,64})\/?$/);
    return match?.[1] || "";
  };
  /* Android map buttons. An intent opened from inside the sandboxed frame
     leaves a blank tab when the map app is missing, because Chrome ignores
     its web fallback there. The frame asks this page instead, and
     InvitationCore decides which address that request may open.

     A maps.app.goo.gl link goes through Google Play services, which without
     the Maps app reopens the web map as another app's tab: Back then leaves
     the browser instead of returning to the invitation. So the full address
     behind such a link is looked up as soon as the invitation is shown, and
     opened like any other Google map. Until it is known, or if the lookup
     fails, the short link itself is opened. */
  const MAX_SHORT_LINKS = 5;
  const hostMapApps = (frame, view = root, fetch = root.fetch?.bind(root)) => {
    const launchUrls = new Map();
    const expand = async (link) => {
      launchUrls.set(link, "");
      try {
        const response = await fetch(`/api/map-link?url=${encodeURIComponent(link)}`, {
          headers: { Accept: "application/json" },
          referrerPolicy: "no-referrer"
        });
        if (!response.ok) return;
        const { url } = await response.json();
        const launch = InvitationCore.buildMapAppLaunchUrl({ service: "google", app: url, web: url });
        if (launch.startsWith("intent:")) launchUrls.set(link, launch);
      } catch {
        // The short link still opens the map.
      }
    };
    view.addEventListener?.("message", (event) => {
      if (!frame.contentWindow || event.source !== frame.contentWindow) return;
      if (event.data?.type === "invitation:map-app-ready") {
        frame.contentWindow.postMessage({ type: "invitation:map-app-host" }, "*");
        const links = Array.isArray(event.data.links) ? event.data.links : [];
        [...new Set(links)]
          .filter((link) => InvitationCore?.isGoogleShortLink?.(link) && !launchUrls.has(link))
          .slice(0, Math.max(0, MAX_SHORT_LINKS - launchUrls.size))
          .forEach(expand);
      } else if (event.data?.type === "invitation:map-app-open") {
        const url = launchUrls.get(event.data.web) || InvitationCore?.buildMapAppLaunchUrl?.(event.data);
        if (url) view.open(url, "_blank", "noopener");
      }
    });
  };
  const renderFrame = (frame, invitation, { language = FRAME_LANGUAGE } = {}) => {
    if (!InvitationCore?.buildStandaloneHtml) throw new Error("InvitationCore is unavailable");
    /* allow-downloads is what lets the invitation's "Add to calendar" link
       work: a sandboxed frame without it has every download silently
       dropped, so the guest taps the button and nothing happens. It grants
       downloads only, not same-origin access. */
    frame.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.srcdoc = InvitationCore.buildStandaloneHtml(invitation, { language });
    frame.hidden = false;
  };
  /* KakaoTalk opens shared links in its own in-app browser, which drops file
     downloads — the .ics behind "Add to calendar" included. Its documented
     scheme hands the page to the phone's default browser instead. */
  const isKakaoTalk = (userAgent) => /KAKAOTALK/i.test(String(userAgent || ""));
  const kakaoExternalUrl = (href) => `kakaotalk://web/openExternal?url=${encodeURIComponent(href)}`;
  const showInAppNotice = (document, { invitation, userAgent, href, say }) => {
    const notice = document?.querySelector?.("#shared-invitation-inapp");
    if (!notice || !isKakaoTalk(userAgent) || !invitation?.dateTime || !href) return false;
    const text = notice.querySelector?.("[data-inapp-text]");
    const link = notice.querySelector?.("a");
    if (text) text.textContent = say("inAppCalendar");
    if (link) {
      link.textContent = say("openInBrowser");
      link.setAttribute("href", kakaoExternalUrl(href));
    }
    notice.hidden = false;
    return true;
  };
  const mount = async ({
    document = root.document,
    fetch = root.fetch?.bind(root),
    language,
    location = root.location,
    userAgent = root.navigator?.userAgent
  } = {}) => {
    const reader = pageLanguage(language);
    const say = (key, values) => t(`shared.${key}`, values, reader);
    const rootNode = document?.querySelector?.("#shared-invitation-root");
    const frame = document?.querySelector?.("#shared-invitation-frame");
    const status = document?.querySelector?.("#shared-invitation-status");
    if (!rootNode || !frame || typeof fetch !== "function") return null;
    const header = document?.querySelector?.("#shared-invitation-header");
    const footer = document?.querySelector?.("#shared-invitation-footer");
    const errorPanel = document?.querySelector?.("#shared-invitation-error");
    const errorEyebrow = document?.querySelector?.("#shared-invitation-error-eyebrow");
    const errorTitle = document?.querySelector?.("#shared-invitation-error-title");
    const errorDescription = document?.querySelector?.("#shared-invitation-error-description");
    const errorHint = document?.querySelector?.("#shared-invitation-error-hint");
    const setStatus = (message) => { if (status) status.textContent = message; };
    // Reveal the full header/footer/error-page chrome. Kept off the success
    // and loading states so a working invitation's iframe still fills the
    // viewport with no chrome around it.
    const showError = (key) => {
      const kind = ERROR_KINDS.includes(key) ? key : "failed";
      setStatus("");
      if (errorEyebrow) errorEyebrow.textContent = say(`${kind}Eyebrow`);
      if (errorTitle) errorTitle.textContent = say(`${kind}Title`);
      if (errorDescription) errorDescription.textContent = say(`${kind}Description`);
      if (errorHint) errorHint.textContent = say(`${kind}Hint`);
      if (errorPanel) errorPanel.hidden = false;
      if (header) header.hidden = false;
      if (footer) footer.hidden = false;
    };
    const id = resolveId(location);
    setStatus(say("loading"));
    if (!id) {
      showError("notFound");
      return null;
    }
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
        referrerPolicy: "no-referrer"
      });
      if (!response.ok) {
        if (response.status !== 410 && response.status !== 404) {
          reportFault("shared_fetch", { message: `HTTP ${response.status}` }, {
            kind: "network",
            status: response.status
          });
        }
        showError(response.status === 410 ? "gone" : response.status === 404 ? "notFound" : "failed");
        return null;
      }
      const data = await response.json();
      hostMapApps(frame, root, fetch);
      renderFrame(frame, data.invitation, { language: data.language || FRAME_LANGUAGE });
      showInAppNotice(document, { invitation: data.invitation, userAgent, href: location?.href, say });
      setStatus("");
      // Formatted for the reader — an expiry date is the product telling the
      // guest something, not part of the author's document.
      const expiry = document.querySelector("#shared-invitation-expiry");
      if (expiry && data.expiresAt) {
        expiry.textContent = say("expires", {
          date: I18n?.formatTimestamp(data.expiresAt, reader)
            || data.expiresAt
        });
        expiry.hidden = false;
      }
      return data;
    } catch (error) {
      reportFault("shared_fetch", error, { kind: "network" });
      showError("failed");
      return null;
    }
  };
  const api = { mount, renderFrame, hostMapApps, resolveId, isKakaoTalk, kakaoExternalUrl };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SharedInvitation = api;
  /* shared.html resolves and applies the language in <head> so <html lang> and
     the tab title are right for the first paint; the body had not been parsed
     at that point, so its bound nodes get this second pass. */
  const boot = () => {
    I18n?.applyDom?.(root.document);
    mount();
  };
  if (root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
