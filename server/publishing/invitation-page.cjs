/* The page a guest opens at /i/<id>, with link-preview metadata filled in.

   shared.html is a static shell that fetches the invitation after it loads,
   so a link pasted into KakaoTalk (or any messenger) used to unfurl as a bare
   "초대장" card: the messenger's crawler runs no JavaScript. This writes the
   invitation's own title and date into the shell's <head> before it is sent.

   What goes into the tags is no more than GET /api/invitations/<id> already
   answers to anyone holding the link, and the page keeps its noindex. The
   lookup here deliberately does not refresh the sliding expiry: a crawler
   unfurling a link is not a guest reading it. */
const { escapeHtml } = require("../../assets/shared/text.js");

const PREVIEW_IMAGE_PATH = "/assets/media/social-preview-v3.png";
const DEFAULT_LOOKUP_TIMEOUT_MS = 1500;

const FALLBACK_TITLE = Object.freeze({ ko: "초대장", en: "Invitation" });
const FALLBACK_DESCRIPTION = Object.freeze({
  ko: "초대장을 열어 자세한 내용을 확인해 주세요.",
  en: "Open the invitation for the details."
});

const languageOf = (record) => (String(record?.language || "ko").toLowerCase().startsWith("en") ? "en" : "ko");

const clip = (value, max) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/* dateTime is the author's wall clock ("2026-12-19T17:00"), not an instant.
   Formatting it as UTC numbers prints exactly the hour they typed. */
const formatDateTime = (dateTime, language) => {
  const match = String(dateTime || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return "";
  const [, year, month, day, hour, minute] = match.map(Number);
  try {
    return new Intl.DateTimeFormat(language === "en" ? "en-US" : "ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC"
    }).format(new Date(Date.UTC(year, month - 1, day, hour, minute)));
  } catch {
    return "";
  }
};

const previewFor = (record) => {
  const language = languageOf(record);
  const invitation = record?.invitation || {};
  const title = clip(invitation.title, 80) || FALLBACK_TITLE[language];
  const when = clip(invitation.dateLabel, 60) || formatDateTime(invitation.dateTime, language);
  const parts = [when, clip(invitation.location, 60)].filter(Boolean);
  const description = parts.join(" · ") || clip(invitation.subtitle, 120) || FALLBACK_DESCRIPTION[language];
  return { title, description, language };
};

const renderMetaTags = ({ title, description, language }, { baseUrl, id } = {}) => {
  const tags = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "Invitation Studio"],
    ["property", "og:locale", language === "en" ? "en_US" : "ko_KR"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["name", "description", description],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description]
  ];
  // Crawlers want absolute URLs, and the Host header is not trusted to build
  // them, so the URL tags are written only when the deployment names itself.
  if (baseUrl) {
    tags.push(
      ["property", "og:url", `${baseUrl}/i/${id}`],
      ["property", "og:image", `${baseUrl}${PREVIEW_IMAGE_PATH}`],
      ["property", "og:image:type", "image/png"],
      ["property", "og:image:width", "1200"],
      ["property", "og:image:height", "630"],
      ["name", "twitter:image", `${baseUrl}${PREVIEW_IMAGE_PATH}`]
    );
  }
  return tags
    .map(([attribute, key, value]) => `  <meta ${attribute}="${key}" content="${escapeHtml(value)}">`)
    .join("\n");
};

/* The shell's own <title> stays put: shared.html's i18n swaps it for the
   reader's language, and the invitation's title belongs to og:title. */
const injectMetaTags = (shellHtml, tags) => {
  const marker = "</head>";
  const index = shellHtml.indexOf(marker);
  if (index === -1) return shellHtml;
  return `${shellHtml.slice(0, index)}${tags}\n${shellHtml.slice(index)}`;
};

const withTimeout = (promise, ms) => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), ms);
  Promise.resolve(promise).then(
    (value) => { clearTimeout(timer); resolve(value); },
    () => { clearTimeout(timer); resolve(null); }
  );
});

/* Never fails: a missing, expired or unreachable invitation gets the plain
   shell, which then shows the guest the right error itself. */
const renderInvitationPage = async ({ shellHtml, repository, id, baseUrl = "", now = new Date(), timeoutMs = DEFAULT_LOOKUP_TIMEOUT_MS }) => {
  if (!repository || !id) return shellHtml;
  const record = await withTimeout(repository.get(id, { now }), timeoutMs);
  if (!record?.invitation) return shellHtml;
  if (record.expiresAt && new Date(record.expiresAt).getTime() <= now.getTime()) return shellHtml;
  return injectMetaTags(shellHtml, renderMetaTags(previewFor(record), { baseUrl, id }));
};

module.exports = {
  PREVIEW_IMAGE_PATH,
  formatDateTime,
  previewFor,
  renderInvitationPage,
  renderMetaTags
};
