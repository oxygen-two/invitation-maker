const STORAGE_KEY = "invitation-maker.saved";
const MAX_SAVED = 20;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAP_LOAD_TIMEOUT_MS = 10000;
const PREVIEW_FRAME_TIMEOUT_MS = 5000;
// Decorative typography, not copy: these are the course labels printed on the
// invitation itself, in the same letterspaced English the templates use for
// INVITATION / DATE / PLACE. Translating them would break the layouts they
// were set for, and they read as convention on a Korean invitation already.
const COURSE_LABEL_PRESETS = ["MEET", "CAFE", "WALK", "DINNER", "DRINK", "ACTIVITY"];

/* Every user-facing string in this file goes through t(). The engine is read
   off the global rather than imported because app.js is also executed inside
   a bare vm context by the contract tests; the key-returning fallback keeps a
   missing engine from turning into a page full of "undefined". */
const I18n = globalThis.InvitationI18n;
const t = (key, values) => I18n?.t(key, values) ?? String(key);
const percent = (value) => I18n?.formatPercent(value) ?? `${value}%`;

/* assets/media/image-tools.js throws a code and no words, because it cannot
   know the reader's language. The wording is chosen here, at the moment the
   failure is printed, so a language switch between picking a file and seeing
   it fail still reads correctly. An unrecognised code — or any other thrown
   error — falls back to the generic line rather than leaking a raw message. */
const IMAGE_ERROR_KEYS = Object.freeze({
  type: "errors.image.type",
  "source-size": "errors.image.sourceSize",
  decode: "errors.image.decode",
  "encoded-size": "errors.image.encodedSize"
});
const describeImageError = (error) =>
  t(IMAGE_ERROR_KEYS[error?.code] || "errors.image.generic");

/* The language an invitation rendered HERE is built in.

   Everything the studio renders — the live preview, the gallery thumbnails,
   the file the author downloads — is the author's work in progress, so its
   baked chrome follows the studio. Read at call time rather than captured,
   because the switcher can move between one render and the next.

   Re-rendering somebody's ALREADY FINISHED file is the opposite case and does
   not use this: see standaloneOptionsFor(). */
const studioChrome = () => ({ language: I18n?.getLanguage?.() });

/* A file that already exists — a legacy library record being migrated, or an
   HTML the author is re-importing — is rebuilt in the language it was built
   in, read back out of its own <html lang>. Rebuilding it in today's studio
   language would silently re-word a document the author considered done, and
   would make their downloaded copy and their library copy disagree. */
const standaloneOptionsFor = (html) => ({
  language: InvitationCore.readStandaloneLanguage?.(html) ?? I18n?.DEFAULT_LANGUAGE
});

const ITEM_LABEL_KEYS = Object.freeze({
  course: "content.typeCourse",
  photo: "content.typePhoto",
  notice: "content.typeNotice",
  profile: "content.typeProfile",
  link: "content.typeLink",
  family: "content.typeFamily",
  account: "content.typeAccount"
});
const itemTypeLabel = (type) => t(ITEM_LABEL_KEYS[type] || ITEM_LABEL_KEYS.course);
const ITEM_FOCUS_SELECTORS = Object.freeze({
  course: '[data-course-field="time"]',
  notice: '[data-notice-field="heading"]',
  profile: '[data-profile-field="name"]',
  link: '[data-link-field="label"]',
  family: '[data-family-field="parents"]',
  account: '[data-account-field="label"]'
});

const state = {
  catalog: { occasions: [], templates: [] },
  // The catalog as fetched, before any language overlay. Kept so switching
  // language re-localizes the gallery without another network round trip.
  rawData: null,
  localizedDefault: null,
  templates: [],
  activeOccasion: "date",
  pendingTemplateId: "royal",
  activeTemplate: "royal",
  appliedBaseline: {},
  // Whether that baseline is a sample of ours. A restored draft is a baseline
  // too, and nothing in the form says which of the two it is.
  baselineIsSample: false,
  undoBaselineIsSample: false,
  undoSnapshot: null,
  /* What Undo has to know about the content it would bring back, beyond the
     content itself: the language it was written in, and — by being set at all
     — that it was an untouched sample of ours rather than the author's own
     draft. Null whenever there is nothing to undo, or when the snapshot is
     the author's writing and must come back exactly as they left it. */
  undoSampleLanguage: null,
  // What Undo would be putting the content language back to, for the same
  // reason it has to remember the rest of the pre-apply draft.
  undoContentLanguage: null,
  /* The language the words ON THE PAGE are written in — which is not the
     language of the chrome around them, and stops being it the moment the
     author writes something the studio will not retranslate.

     It moves only when words move: when the studio writes a sample (boot,
     a design applied over an untouched one, a relocalization), and when the
     author types, which they are doing in whatever language the studio is in
     at the time. It never moves because the switcher moved. This is what the
     draft records, because a record stamped with the switcher would relabel
     an untranslated draft as translated and send the next boot to compare it
     against a sample it was never written from. */
  contentLanguage: null,
  naverMapClientId: "",
  googleMapsApiKey: "",
  heroImage: null,
  invitation: {},
  saved: []
};

let naverMapsPromise;
let previewRenderId = 0;
let previewMapTimer;
let pendingPreviewMapKey = null;
let photoSelectionPending = false;
let heroImageSelectionPending = false;
let heroImageDragState = null;
let saveWritePending = false;
const mobileViewScrollPositions = { editor: 0, preview: 0, library: 0 };
let mobileViewScrollCaptured = false;
const mapLookupVersions = new Map();
let templateThumbnailObserver;
let draftReady = false;
let draftWrite = Promise.resolve();
let draftRevision = 0;
let personalDraft = false;
let analyticsEditRevision = 0;
const analyticsPageRevision = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

// Never pass form values or invitation objects to an analytics transport.
const trackAnalytics = (event, properties = {}, dedupKey = event) => {
  try {
    window.InvitationAnalytics?.track(event, {
      template_id: state.activeTemplate,
      occasion: state.activeOccasion,
      ...properties
    }, { dedupKey });
  } catch { /* Analytics must not interrupt authoring. */ }
};

// Diagnostics are best-effort and carry only the reporter's closed fields.
// The swallowing is the reporter's own contract (assets/analytics/error-reporting.js),
// so this is the binding to it rather than a third copy of the same try/catch.
const reportFault = (context, error, options) =>
  window.InvitationErrorReporting?.reportFault?.(context, error, options);
// The words on the page have just been written in the language the studio is
// speaking — either by us, or by the author typing into it.
const markContentLanguage = () => {
  state.contentLanguage = I18n?.getLanguage?.() ?? state.contentLanguage;
};
const markAnalyticsEdit = () => {
  analyticsEditRevision += 1;
  trackAnalytics("editing_started", { field_group: "editor" }, "editing");
};
const trackAnalyticsCompletion = (invitation) => {
  const items = invitation.items || [];
  trackAnalytics("invitation_completed", {
    item_count: items.length,
    photo_count: items.filter(item => item.type === "photo").length,
    has_map: Boolean(invitation.mapEnabled || items.some(item => item.mapEnabled)),
    has_hero_image: Boolean(invitation.heroImage),
    has_intro_effect: Boolean(invitation.introEffect && invitation.introEffect !== "none")
  }, "completed");
};

// The header status line carries two readers at once: the full sentence for
// #draft-status-text (which a screen reader always hears, since the short
// label below is aria-hidden) and, below 900px, an icon + short label that
// replaces it visually (B-10). The short label used to be a fixed "Saved"
// regardless of the real state; this table keeps it — and the icon glyph —
// honest for whichever key setDraftStatus is called with, all from the one
// helper so the three call sites below can't drift apart again.
const DRAFT_STATUS_SHORT_META = {
  'status.draftKept': { shortKey: 'status.draftKeptShort', icon: 'neutral' },
  'status.draftSaving': { shortKey: 'status.draftSavingShort', icon: 'neutral' },
  'status.draftSaved': { shortKey: 'status.draftSavedShort', icon: 'check' },
  'status.draftFailed': { shortKey: 'status.draftFailedShort', icon: 'warning' },
  'status.draftRestored': { shortKey: 'status.draftRestoredShort', icon: 'check' },
  'status.draftUnavailable': { shortKey: 'status.draftUnavailableShort', icon: 'warning' }
};
const DRAFT_STATUS_ICON_PATHS = {
  neutral: 'M5 10h10',
  check: 'M4 10.5l3.5 3.5L16 5.5',
  warning: 'M10 4.5v6.5M10 14.5v.01'
};
const setDraftStatus = (key, values) => {
  document.querySelector('#draft-status-text').textContent = t(key, values);
  const meta = DRAFT_STATUS_SHORT_META[key] || DRAFT_STATUS_SHORT_META['status.draftKept'];
  document.querySelector('.draft-status-short').textContent = t(meta.shortKey);
  const icon = document.querySelector('.draft-status-icon');
  icon.classList?.toggle('is-warning', meta.icon === 'warning');
  icon.innerHTML = `<path d="${DRAFT_STATUS_ICON_PATHS[meta.icon]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
};

const saveDraft = () => {
  if (!draftReady) return;
  const invitation = PresetApplication.snapshot(state.invitation);
  /* Saved beside the invitation, not inside it: it is a fact about the words'
     authorship, not about the card. It is the only thing that lets the next
     boot ask whether a restored sample is still ours to rewrite, which is the
     same question a live language switch asks and could not otherwise be put
     to a draft that came back from storage.

     Deliberately state.contentLanguage and not the switcher: this runs from
     every preview render, and a language switch ends with one, so reading the
     switcher here would relabel a draft the switch had just decided NOT to
     retranslate. */
  const language = state.contentLanguage;
  const revision = ++draftRevision;
  const edited = analyticsEditRevision > 0;
  setDraftStatus('status.draftSaving');
  draftWrite = draftWrite.then(() => InvitationStorage.putDraft(invitation, language)).then(() => {
    if (edited) trackAnalytics("draft_saved", {}, "draft");
    if (revision === draftRevision) setDraftStatus('status.draftSaved');
  }).catch((error) => {
    reportFault("draft_save", error);
    if (revision === draftRevision) setDraftStatus('status.draftFailed');
  });
};

/* A stage change swaps the whole page. The heading that named it used to live
   inside .maker-header, which two of the four stages hide, so finish and
   library rendered headingless; and nothing moved focus, so a screen reader
   went on reading a page that was no longer there while focus sat on the nav
   button that had been pressed.

   #studio-heading is now the one h1, a sibling of .app-shell that no stage
   rule can hide. It names the stage from the same keys the stage nav uses,
   takes focus when a person asked for the stage (tabindex="-1", so only
   programmatically), and #studio-stage-status says the same thing politely
   for the readers that announce a live region sooner than they announce a
   focus move. The warm display line in .maker-header is still there as the
   section heading under it, and still follows gallery/edit as it always did.

   moveFocus is what separates "the author pressed 02" from "the studio
   changed stage on its own": restoring a draft at boot lands on the editor
   before anyone has touched anything, and the two export guards change stage
   only so they can put focus on the field that is wrong. Taking focus in
   either case is theft, so those three ask for the stage without the focus
   and the announcement still tells a reader where the page went. */
const STAGE_HEADING_KEYS = {
  gallery: 'nav.gallery',
  edit: 'nav.edit',
  finish: 'nav.finish',
  library: 'nav.library'
};

const stageHeadingText = (stage) => t(STAGE_HEADING_KEYS[stage] || STAGE_HEADING_KEYS.gallery);

const syncStudioHeading = (stage = document.body.dataset.studioStage) => {
  const heading = document.querySelector('#studio-heading');
  if (heading) heading.textContent = stageHeadingText(stage);
  const display = document.querySelector('#maker-display-heading');
  if (display) {
    display.textContent = t(stage === 'gallery' ? 'maker.headingGallery' : 'maker.headingEdit');
  }
};

const setStudioStage = (stage, { moveFocus = true, fromHistory = false } = {}) => {
  if (hasPendingEditorOperation()) return;
  // Stages are history entries so the phone's Back button steps through them
  // instead of leaving the studio.
  if (draftReady && !fromHistory && document.body.dataset.studioStage !== stage) {
    globalThis.history?.pushState?.({ studioStage: stage }, "");
  }
  document.body.dataset.studioStage = stage;
  closeStageOverlays(stage);
  document.querySelectorAll('.studio-steps button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.studioStage === stage)));
  syncStudioHeading(stage);
  if (stage !== 'gallery') {
    state.pendingTemplateId = state.activeTemplate;
    state.activeOccasion ||= TemplateCatalog.getOccasionForTemplate(state.catalog, state.activeTemplate);
    renderTemplates();
    renderPreview();
  }
  setMobileView(stage === 'finish' ? 'preview' : stage === 'library' ? 'library' : 'editor', { restoreScroll: false });
  window.scrollTo(0, 0);
  // preventScroll: the scroll above has just put the nav rows on screen, and
  // focusing the heading is not a reason to take them back off it.
  const heading = document.querySelector('#studio-heading');
  if (moveFocus) heading?.focus?.({ preventScroll: true });
  const stageStatus = document.querySelector('#studio-stage-status');
  if (stageStatus) stageStatus.textContent = t('status.stageChanged', { stage: stageHeadingText(stage) });
  if (stage === 'gallery') {
    renderGalleryPreview();
    requestAnimationFrame(syncTemplateThumbnailScales);
  }
  if (stage === 'library') {
    renderLibraryPublications();
    requestAnimationFrame(fillSavedThumbnails);
  }
};

const dom = {
  form: document.querySelector("#invitation-form"),
  occasions: document.querySelector("#occasion-list"),
  templates: document.querySelector("#template-list"),
  templateSummary: document.querySelector("#template-summary"),
  applyTemplate: document.querySelector("#apply-template-button"),
  undoTemplate: document.querySelector("#undo-template-button"),
  startTemplate: document.querySelector("#start-template-button"),
  keepDraft: document.querySelector("#keep-draft-button"),
  toggleTemplates: document.querySelector("#toggle-templates-button"),
  contentEditor: document.querySelector("#content-editor"),
  addCourse: document.querySelector("#add-course-button"),
  addPhoto: document.querySelector("#add-photo-button"),
  addItemButtons: [...document.querySelectorAll("[data-add-item]")],
  photoInput: document.querySelector("#photo-input"),
  heroImageEditor: document.querySelector("#hero-image-editor"),
  heroImageFrame: document.querySelector("#hero-image-frame"),
  heroImagePreview: document.querySelector("#hero-image-preview"),
  heroImageEmpty: document.querySelector("#hero-image-empty"),
  heroImageInput: document.querySelector("#hero-image-input"),
  heroImageSelect: document.querySelector("#hero-image-select-button"),
  heroImageAdjustments: document.querySelector("#hero-image-adjustments"),
  heroImageScale: document.querySelector("#hero-image-scale"),
  heroImageScaleOutput: document.querySelector("#hero-image-scale-output"),
  heroImageReset: document.querySelector("#hero-image-reset-button"),
  heroImageRemove: document.querySelector("#hero-image-remove-button"),
  heroImageStatus: document.querySelector("#hero-image-status"),
  preview: document.querySelector("#preview"),
  introEffect: document.querySelector('[name="introEffect"]'),
  replayIntro: document.querySelector("#replay-intro-button"),
  download: document.querySelector("#download-button"),
  save: document.querySelector("#save-button"),
  saveStatus: document.querySelector("#save-status"),
  openDownloadDialog: document.querySelector("#open-download-dialog-button"),
  openShareDialog: document.querySelector("#open-share-dialog-button"),
  downloadDialog: document.querySelector("#download-dialog"),
  shareDialog: document.querySelector("#share-dialog"),
  confirmDialog: document.querySelector("#confirm-dialog"),
  confirmChoices: document.querySelector("#confirm-dialog-choices"),
  confirmMessage: document.querySelector("#confirm-dialog-message"),
  confirmAccept: document.querySelector("#confirm-dialog-accept"),
  upload: document.querySelector("#html-upload"),
  uploadDropzone: document.querySelector(".upload-dropzone"),
  uploadStatus: document.querySelector("#upload-status"),
  savedList: document.querySelector("#saved-list"),
  libraryPublications: document.querySelector("#library-publications"),
  particleScaleOutput: document.querySelector("[data-particle-scale-output]"),
  particleAmountOutput: document.querySelector("[data-particle-amount-output]"),
  mobileTabs: [...document.querySelectorAll(".mobile-view-tabs button[data-mobile-view]")]
};

/* Preview isolation -------------------------------------------------------
   #preview is an <iframe>. Rendering the invitation into the studio document
   put four <h1>s and fourteen <header>s on one screen (the invitation brings
   its own) and let studio CSS leak into what the author believed was the
   finished card. The frame is seeded ONCE with the real standalone document —
   the same InvitationCore.buildStandaloneHtml a guest receives and the export
   writes — and every later render patches only the body inside it. Nothing
   reloads on a keystroke, so there is no flash and no scroll reset.

   `previewFrame` is null when #preview is not an iframe (the fake-DOM contract
   harness), and every reference below then falls back to the element itself,
   which is exactly the pre-iframe behaviour. */
const previewFrame = dom.preview?.tagName === "IFRAME" ? dom.preview : null;
let previewDoc = null;
let previewHost = previewFrame ? null : dom.preview;
let previewStyleTarget = previewFrame ? null : dom.preview;
let previewScroller = previewFrame ? null : dom.preview;

const handlePreviewClick = (event) => {
  InvitationCore.handleAccountCopy(event);
  const retryButton = event.target.closest?.("[data-retry-map]");
  if (!retryButton) return;
  const panel = retryButton.closest("[data-map-key]");
  const canvas = panel?.querySelector("[data-dynamic-map]");
  const status = panel?.querySelector("[data-map-status]");
  if (!canvas || !status) return;

  delete canvas.dataset.mapState;
  status.textContent = t("map.loading");
  naverMapsPromise = undefined;
  previewRenderId += 1;
  mountPreviewMaps(previewRenderId);
};

let previewFallbackBound = false;

/* Seeds — or re-seeds — the frame. A language change comes back through here
   because the language is baked into the seed and not into a render: it is in
   <html lang>, which is what a screen reader and the browser's own text
   handling go by, and in the chrome frozen into the head. Patching the body
   alone would leave the card describing itself in the language the studio
   opened in. */
const mountPreviewFrame = () => new Promise((resolve) => {
  if (!previewFrame) {
    // The fallback host is a live node that survives a re-seed, so it is
    // bound once rather than once per call.
    if (!previewFallbackBound) {
      dom.preview.addEventListener("click", handlePreviewClick);
      previewFallbackBound = true;
    }
    resolve(false);
    return;
  }
  // init() awaits this before its first render, so a frame that never loads
  // must not take the whole editor down with it — time out and carry on with a
  // blank preview rather than a blank studio.
  const settle = (value) => { clearTimeout(timeoutId); resolve(value); };
  const timeoutId = setTimeout(() => {
    reportFault("preview_render", { code: "PREVIEW_FRAME_TIMEOUT", message: "Preview frame did not load" });
    settle(false);
  }, PREVIEW_FRAME_TIMEOUT_MS);
  previewFrame.addEventListener("load", () => {
    const frameDocument = previewFrame.contentDocument;
    if (!frameDocument?.body) {
      settle(false);
      return;
    }
    // The seeded body only existed to make buildStandaloneHtml produce a
    // complete <head> (fonts, palette, template and particle CSS). Swap it for
    // an empty render root so patches never touch the head again.
    const root = frameDocument.createElement("div");
    root.id = "preview-root";
    frameDocument.body.replaceChildren(root);
    // Intro overlays are played on demand rather than baked into the seed, so
    // their stylesheet has to be added the same way the studio document gets it.
    InvitationIntro.ensureStyles(frameDocument);
    // The seed asks only for its own two fonts. The studio's link carries every
    // font an author can pick, so any later choice is drawn in that font.
    const studioFonts = document.querySelector('link[href^="https://fonts.googleapis.com/css2"]');
    if (studioFonts) frameDocument.head.append(frameDocument.importNode(studioFonts));
    frameDocument.addEventListener("click", handlePreviewClick);
    previewDoc = frameDocument;
    previewHost = root;
    previewStyleTarget = frameDocument.body;
    previewScroller = frameDocument.scrollingElement || frameDocument.documentElement;
    settle(true);
  }, { once: true });
  previewFrame.srcdoc = InvitationCore.buildStandaloneHtml({
    introEffect: "none",
    particleEffect: "none",
    mapEnabled: false,
    items: []
  }, studioChrome());
});

/* The Hangul syllables block, 가-힣, written as escapes. It is a set of legal
   filename characters and not copy, but spelling it literally would be the one
   Hangul string left in this file and would have to be exempted from every
   "no Korean outside the dictionaries" check. */
const HANGUL_RANGE = "\\uac00-\\ud7a3";
const FILENAME_SEPARATORS = new RegExp(`[^\\w${HANGUL_RANGE}-]+`, "g");

const sanitizeFilename = (value) =>
  String(value || "invitation")
    .trim()
    .replace(FILENAME_SEPARATORS, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "invitation";

const { escapeHtml } = globalThis.InvitationText;

// A record's createdAt is a machine timestamp, so it is formatted for the
// reader's language rather than printed as stored — in the one shape every
// timestamp in the product uses, including the published-link expiries the
// library lists right beside these cards.
const formatSavedDate = (value) => I18n?.formatTimestamp(value) ?? t("library.unknownDate");

const createItemId = (type) => {
  if (globalThis.crypto?.randomUUID) return `${type}-${globalThis.crypto.randomUUID()}`;
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

const createEmptyItem = (type) => {
  switch (type) {
    case "course":
      return {
        id: createItemId("course"),
        type: "course",
        time: "",
        label: "MEET",
        place: "",
        note: "",
        mapUrl: "",
        mapEnabled: false,
        mapLatitude: "",
        mapLongitude: "",
        mapZoom: 16
      };
    case "notice":
      return {
        id: createItemId("notice"),
        type: "notice",
        heading: "",
        body: ""
      };
    case "profile":
      return {
        id: createItemId("profile"),
        type: "profile",
        name: "",
        role: "",
        description: ""
      };
    case "link":
      return {
        id: createItemId("link"),
        type: "link",
        label: "",
        value: "",
        url: ""
      };
    case "family":
      return {
        id: createItemId("family"),
        type: "family",
        parents: "",
        relation: "",
        name: ""
      };
    case "account":
      return {
        id: createItemId("account"),
        type: "account",
        label: "",
        bank: "",
        number: "",
        holder: ""
      };
    default:
      return null;
  }
};

/* One card, read back off its own fields. The summaries in the card header
   are written from this too, so what the header says while you type and what
   the next render puts there are the same sentence by construction. */
const readItemFromCard = (card) => {
  const id = card.dataset.itemId;
  const type = card.dataset.itemType;

  switch (type) {
    case "photo":
      return {
        id,
        type,
        src: card.querySelector("[data-photo-thumbnail]").getAttribute("src") || "",
        alt: card.querySelector('[data-photo-field="alt"]').value,
        caption: card.querySelector('[data-photo-field="caption"]').value
      };
    case "notice": {
      const value = (field) => card.querySelector(`[data-notice-field="${field}"]`).value;
      return {
        id,
        type,
        heading: value("heading"),
        body: value("body")
      };
    }
    case "profile": {
      const value = (field) => card.querySelector(`[data-profile-field="${field}"]`).value;
      return {
        id,
        type,
        name: value("name"),
        role: value("role"),
        description: value("description")
      };
    }
    case "link": {
      const value = (field) => card.querySelector(`[data-link-field="${field}"]`).value;
      return {
        id,
        type,
        label: value("label"),
        value: value("value"),
        url: value("url")
      };
    }
    case "family": {
      const value = (field) => card.querySelector(`[data-family-field="${field}"]`).value;
      return { id, type, parents: value("parents"), relation: value("relation"), name: value("name") };
    }
    case "account": {
      const value = (field) => card.querySelector(`[data-account-field="${field}"]`).value;
      return {
        id,
        type,
        label: value("label"),
        bank: value("bank"),
        number: value("number"),
        holder: value("holder")
      };
    }
    case "course":
    default: {
      const value = (field) => card.querySelector(`[data-course-field="${field}"]`).value;
      return {
        id,
        type,
        time: value("time"),
        label: value("label"),
        place: value("place"),
        note: value("note"),
        mapUrl: value("mapUrl"),
        mapEnabled: card.querySelector('[data-course-field="mapEnabled"]').checked,
        mapLatitude: value("mapLatitude"),
        mapLongitude: value("mapLongitude"),
        mapZoom: value("mapZoom")
      };
    }
  }
};

const getItemsData = () => [...dom.contentEditor.querySelectorAll("[data-item-card]")].map(readItemFromCard);

/* B-6. Three always-visible icon buttons could not share a 390px header row
   with the item's type and summary, so they wrapped onto a second line and
   doubled the height of every card. They live behind one ⋯ button now: the
   header is a fixed three-column grid — grip, summary, menu — that cannot
   wrap at any width, and the panel is a plain hidden <div> the button shows,
   because a popover here needs no library and no dependency.
   The actions keep their data-item-action names, so the click handler, the
   focus restore after a move, and Alt+↑/↓ all address them unchanged.

   It carried the menu and menuitem roles and none of what those roles
   promise: arrow-key roving between items, Home/End, a single tab stop for
   the whole list. Rather than build that machinery for three buttons, the
   roles are gone. What is left is the disclosure this always was — a button
   with aria-expanded and aria-controls over a named group — and its keyboard
   contract is already complete and already implemented: Tab walks the three
   actions in order, Escape closes the panel and gives the ⋯ button its focus
   back, a click anywhere outside dismisses it, and a reorder made from inside
   restores focus to the action that made it. A menu role would have taken the
   three actions out of the Tab order to gain nothing a reader can use. */
const renderItemMenu = (item, index, itemCount, menuId) => {
  const type = itemTypeLabel(item.type);
  const menuLabel = escapeHtml(t("content.menuLabel", { type }));
  return `
    <div class="content-item-menu" data-item-menu>
      <button class="content-item-menu-button" type="button" data-item-menu-button aria-expanded="false" aria-controls="${menuId}" aria-label="${menuLabel}" title="${escapeHtml(t("content.menu"))}"><span aria-hidden="true">⋯</span></button>
      <div class="content-item-menu-list" id="${menuId}" role="group" aria-label="${menuLabel}" data-item-menu-list hidden>
        <button class="content-item-menu-item" type="button" data-item-action="up" aria-disabled="${index === 0}" aria-label="${escapeHtml(t("content.moveUp", { type }))}"><span class="content-item-menu-icon" aria-hidden="true">↑</span>${escapeHtml(t("content.moveUpTitle"))}</button>
        <button class="content-item-menu-item" type="button" data-item-action="down" aria-disabled="${index === itemCount - 1}" aria-label="${escapeHtml(t("content.moveDown", { type }))}"><span class="content-item-menu-icon" aria-hidden="true">↓</span>${escapeHtml(t("content.moveDownTitle"))}</button>
        <button class="content-item-menu-item remove-item-button" type="button" data-item-action="delete" aria-label="${escapeHtml(t("content.removeItem", { type }))}"><span class="content-item-menu-icon" aria-hidden="true">✕</span>${escapeHtml(t("content.removeItemTitle"))}</button>
      </div>
    </div>
  `;
};

/* The delete step used to be a browser confirm: the one dialog in the studio
   that cannot be translated, styled, or dismissed the way every other one
   is, and on a phone it covers the card you are deciding about. This row is
   rendered with every card and stays hidden until Delete is chosen, so the
   question and the answer sit inside the thing being deleted. The two
   questions with no card to sit in go through askInPage below; there is no
   browser confirm left anywhere in the studio. */
const renderItemConfirm = (item, index, confirmId) => `
  <div class="content-item-confirm" id="${confirmId}" data-item-confirm role="group" aria-label="${escapeHtml(t("content.removeItemTitle"))}" hidden>
    <p class="content-item-confirm-text" data-item-confirm-text>${escapeHtml(t("content.confirmDelete", { name: getDeleteItemName(item, index) }))}</p>
    <div class="content-item-confirm-actions">
      <button class="content-item-confirm-cancel" type="button" data-item-action="cancel-delete">${escapeHtml(t("content.cancel"))}</button>
      <button class="content-item-confirm-delete" type="button" data-item-action="confirm-delete">${escapeHtml(t("content.removeItemTitle"))}</button>
    </div>
  </div>
`;

const renderCourseFields = (item, bodyId, isOpen) => {
  const checked = item.mapEnabled ? " checked" : "";
  const hidden = item.mapEnabled ? "" : " hidden";
  const label = String(item.label || "").trim();
  const labelPreset = COURSE_LABEL_PRESETS.includes(label) ? label : label ? "custom" : "MEET";
  return `
    <div id="${bodyId}" class="course-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
      <label>
        <span>${escapeHtml(t("content.courseTime"))}</span>
        <input data-course-field="time" type="time" step="600" value="${escapeHtml(item.time)}">
      </label>
      <label>
        <span>${escapeHtml(t("content.courseLabel"))}</span>
        <select data-course-label-preset aria-label="${escapeHtml(t("content.courseLabelSelect"))}">
          ${COURSE_LABEL_PRESETS.map((preset) => `<option value="${preset}"${labelPreset === preset ? " selected" : ""}>${preset}</option>`).join("")}
          <option value="custom"${labelPreset === "custom" ? " selected" : ""}>${escapeHtml(t("content.courseLabelCustom"))}</option>
        </select>
      </label>
      <label class="full custom-label-field" data-custom-label-field${labelPreset === "custom" ? "" : " hidden"}>
        <span>${escapeHtml(t("content.courseLabelCustom"))}</span>
        <input data-course-field="label" type="text" value="${escapeHtml(labelPreset === "custom" ? label : labelPreset)}" placeholder="${escapeHtml(t("content.courseLabelPlaceholder"))}" autocomplete="off">
      </label>
      <label class="full">
        <span>${escapeHtml(t("content.coursePlace"))}</span>
        <input data-course-field="place" type="text" value="${escapeHtml(item.place)}" autocomplete="off">
      </label>
      <label class="full">
        <span>${escapeHtml(t("content.courseNote"))}</span>
        <textarea data-course-field="note" rows="2">${escapeHtml(item.note)}</textarea>
      </label>
      <label class="full">
        <span>${escapeHtml(t("content.courseMapUrl"))}</span>
        <input data-course-field="mapUrl" type="url" value="${escapeHtml(item.mapUrl)}" placeholder="${escapeHtml(t("content.courseMapUrlPlaceholder"))}" autocomplete="off">
      </label>
      <label class="full checkbox-field">
        <input data-course-field="mapEnabled" type="checkbox"${checked}>
        <span>${escapeHtml(t("content.courseMapEnabled"))}</span>
      </label>
      <div class="full map-settings stop-map-settings" data-course-map-settings${hidden}>
        <input data-course-field="mapLatitude" type="hidden" value="${escapeHtml(item.mapLatitude ?? "")}">
        <input data-course-field="mapLongitude" type="hidden" value="${escapeHtml(item.mapLongitude ?? "")}">
        <input data-course-field="mapZoom" type="hidden" value="${escapeHtml(item.mapZoom || 16)}">
        <small class="stop-map-message" data-course-map-message role="status" aria-live="polite"></small>
      </div>
    </div>
  `;
};

const syncCourseLabelPreset = (select) => {
  const card = select.closest("[data-item-card]");
  const labelInput = card?.querySelector('[data-course-field="label"]');
  const customField = card?.querySelector("[data-custom-label-field]");
  if (!card || !labelInput || !customField) return;

  const usesCustomLabel = select.value === "custom";
  customField.hidden = !usesCustomLabel;
  if (usesCustomLabel) {
    if (COURSE_LABEL_PRESETS.includes(labelInput.value)) labelInput.value = "";
    labelInput.focus();
  } else {
    labelInput.value = select.value;
  }

  syncItemSummaries(card);
};

const renderPhotoFields = (item, bodyId, isOpen) => `
  <div id="${bodyId}" class="photo-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
    <img class="photo-editor-thumbnail" data-photo-thumbnail src="${escapeHtml(item.src)}" alt="${escapeHtml(item.alt || t("content.photoThumbnailAlt"))}">
    <label class="full">
      <span>${escapeHtml(t("content.photoAlt"))}</span>
      <input data-photo-field="alt" type="text" value="${escapeHtml(item.alt)}" autocomplete="off">
    </label>
    <label class="full">
      <span>${escapeHtml(t("content.photoCaption"))}</span>
      <textarea data-photo-field="caption" rows="2">${escapeHtml(item.caption)}</textarea>
    </label>
  </div>
`;

const renderNoticeFields = (item, bodyId, isOpen) => `
  <div id="${bodyId}" class="notice-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
    <label class="full">
      <span>${escapeHtml(t("content.noticeHeading"))}</span>
      <input data-notice-field="heading" type="text" value="${escapeHtml(item.heading)}" autocomplete="off">
    </label>
    <label class="full">
      <span>${escapeHtml(t("content.noticeBody"))}</span>
      <textarea data-notice-field="body" rows="2">${escapeHtml(item.body)}</textarea>
    </label>
  </div>
`;

const renderProfileFields = (item, bodyId, isOpen) => `
  <div id="${bodyId}" class="profile-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
    <label>
      <span>${escapeHtml(t("content.profileName"))}</span>
      <input data-profile-field="name" type="text" value="${escapeHtml(item.name)}" autocomplete="off">
    </label>
    <label>
      <span>${escapeHtml(t("content.profileRole"))}</span>
      <input data-profile-field="role" type="text" value="${escapeHtml(item.role)}" autocomplete="off">
    </label>
    <label class="full">
      <span>${escapeHtml(t("content.profileDescription"))}</span>
      <textarea data-profile-field="description" rows="2">${escapeHtml(item.description)}</textarea>
    </label>
  </div>
`;

const renderLinkFields = (item, bodyId, isOpen) => `
  <div id="${bodyId}" class="link-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
    <label>
      <span>${escapeHtml(t("content.linkLabel"))}</span>
      <input data-link-field="label" type="text" value="${escapeHtml(item.label)}" autocomplete="off">
    </label>
    <label>
      <span>${escapeHtml(t("content.linkValue"))}</span>
      <input data-link-field="value" type="text" value="${escapeHtml(item.value)}" autocomplete="off">
    </label>
    <label class="full">
      <span>${escapeHtml(t("content.linkUrl"))}</span>
      <input data-link-field="url" type="url" value="${escapeHtml(item.url)}" autocomplete="off" placeholder="${escapeHtml(t("content.linkUrlPlaceholder"))}">
    </label>
    <small class="link-editor-hint full">${escapeHtml(t("content.linkHint"))}</small>
  </div>
`;

/* One line of text per field; the family and account cards have nothing else. */
const renderTextFields = (type, item, fields, hint, bodyId, isOpen) => `
  <div id="${bodyId}" class="link-editor-grid" data-item-body${isOpen ? "" : " hidden"}>
    ${fields.map(([field, wide]) => {
      const key = `content.${type}${field[0].toUpperCase()}${field.slice(1)}`;
      return `
    <label${wide ? ' class="full"' : ""}>
      <span>${escapeHtml(t(key))}</span>
      <input data-${type}-field="${field}" type="text" value="${escapeHtml(item[field])}" autocomplete="off" placeholder="${escapeHtml(t(`${key}Placeholder`))}">
    </label>`;
    }).join("")}
    <small class="link-editor-hint full">${escapeHtml(t(hint))}</small>
  </div>
`;

const renderFamilyFields = (item, bodyId, isOpen) => renderTextFields(
  "family", item, [["parents", true], ["relation"], ["name"]], "content.familyHint", bodyId, isOpen
);

const renderAccountFields = (item, bodyId, isOpen) => renderTextFields(
  "account", item, [["label", true], ["bank"], ["holder"], ["number", true]], "content.accountHint", bodyId, isOpen
);

const renderItemFields = (item, bodyId, isOpen) => {
  switch (item.type) {
    case "photo":
      return renderPhotoFields(item, bodyId, isOpen);
    case "notice":
      return renderNoticeFields(item, bodyId, isOpen);
    case "profile":
      return renderProfileFields(item, bodyId, isOpen);
    case "link":
      return renderLinkFields(item, bodyId, isOpen);
    case "family":
      return renderFamilyFields(item, bodyId, isOpen);
    case "account":
      return renderAccountFields(item, bodyId, isOpen);
    case "course":
    default:
      return renderCourseFields(item, bodyId, isOpen);
  }
};

const hasPendingEditorOperation = () =>
  photoSelectionPending || heroImageSelectionPending || saveWritePending;

const mountPublishing = () => {
  globalThis.InvitationPublishing?.mount?.({
    getValue: getFormData,
    // Both checks end in a question asked inside the page, so this answers
    // with a promise and the panel awaits it.
    validate: async () => validateForExport()
      && await confirmSampleContent()
      && await confirmReplyContact('finish.confirmReplyContactPublish'),
    isBusy: hasPendingEditorOperation
  });
};

/* The library lists the same publications the share dialog does, from the same
   browser store, so taking a link down does not mean remembering which dialog
   it was behind. */
let libraryPublicationList;
const renderLibraryPublications = () => {
  if (!dom.libraryPublications) return;
  if (!libraryPublicationList) {
    /* Mounted without a setStatus, copy and revoke reported into the default
       no-op: the author pressed Copy and nothing said anything, on screen or
       to a reader. The list writes into the polite line rendered beside it. */
    const status = document.querySelector('#library-publication-status');
    libraryPublicationList = globalThis.InvitationPublishing?.mountPublicationList?.({
      node: dom.libraryPublications,
      setStatus: (message) => { if (status) status.textContent = String(message ?? ''); }
    });
  }
  libraryPublicationList?.render?.();
};

const syncTemplateAvailability = () => {
  const busy = hasPendingEditorOperation();
  const pending = globalThis.TemplateCatalog?.getPreset?.(state.catalog, state.pendingTemplateId);
  // The sheet's apply button is the dock's apply button raised over a phone
  // sample, so it carries the same label and the same availability.
  const sheetApply = document.querySelector('#sample-sheet-apply');
  dom.occasions.querySelectorAll("[data-occasion-id]").forEach((button) => { button.disabled = busy; });
  dom.templates.querySelectorAll("[data-template-id]").forEach((button) => { button.disabled = busy; });
  dom.applyTemplate.disabled = busy || !pending;
  document.querySelector('#gallery-create').disabled = busy || !pending;
  if (sheetApply) sheetApply.disabled = busy || !pending;
  document.querySelector('#gallery-back').disabled = busy;
  document.querySelector('#gallery-selection').textContent = pending
    ? t('gallery.dockSelected', { name: pending.name })
    : t('gallery.dockEmpty');
  dom.undoTemplate.disabled = busy || !state.undoSnapshot;
  const needsApply = Boolean(pending && pending.id !== state.activeTemplate);
  dom.startTemplate.hidden = !needsApply;
  dom.keepDraft.hidden = !needsApply;
  /* The finish row is all three cards or none of them: a design waiting to be
     applied is not the design an export would carry. #download-button is not
     in this row — it lives inside the download dialog — so hiding it here only
     looked like a guard. */
  dom.save.hidden = needsApply;
  dom.openDownloadDialog.hidden = needsApply;
  dom.openShareDialog.hidden = needsApply;
  dom.startTemplate.disabled = busy;
  dom.keepDraft.disabled = busy;
  dom.startTemplate.textContent = pending ? t("gallery.startNamed", { name: pending.name }) : t("gallery.start");
  // A card already badged as in-use sitting next to a button offering to apply
  // it reads as a contradiction. When the selection IS the applied design the
  // same button becomes the next step instead — go write the invitation.
  const applyLabel = needsApply || !pending ? t("gallery.apply") : t("gallery.continueToEditor");
  dom.applyTemplate.textContent = applyLabel;
  document.querySelector('#gallery-create').textContent = applyLabel;
  if (sheetApply) sheetApply.textContent = applyLabel;
};

const syncAddItemAvailability = (items) => {
  const photoCount = items.filter((item) => item.type === "photo").length;
  const itemsFull = items.length >= InvitationCore.MAX_ITEMS;
  dom.addCourse.disabled = itemsFull;
  const occasionId = TemplateCatalog.getOccasionForTemplate(state.catalog, state.activeTemplate);
  dom.addItemButtons.forEach((button) => {
    button.disabled = itemsFull;
    const occasions = button.dataset.occasions;
    if (occasions) button.hidden = !occasions.split(" ").includes(occasionId);
  });
  const busy = hasPendingEditorOperation();
  dom.addPhoto.disabled = busy || itemsFull || photoCount >= InvitationCore.MAX_PHOTOS;
  dom.download.disabled = busy;
  dom.save.disabled = busy;
  dom.openDownloadDialog.disabled = busy;
  syncHeroImageAvailability();
  syncTemplateAvailability();
};

/* A field holding only spaces is an empty field: the author sees nothing in
   it, so the header must not show it either. The live handler trimmed and the
   renderer did not, which is how a card could sit there with a header full of
   whitespace until the next render replaced it. */
const firstFilled = (...values) => values.map((value) => String(value ?? "").trim()).find(Boolean) || "";

const getItemPrimarySummary = (item) => {
  switch (item.type) {
    case "photo":
      return firstFilled(item.caption, item.alt) || t("content.summaryPhoto");
    case "notice":
      return firstFilled(item.heading, item.body) || t("content.summaryNotice");
    case "profile":
      return firstFilled(item.name, item.role) || t("content.summaryProfile");
    case "link":
      return firstFilled(item.label, item.value, item.url) || t("content.summaryLink");
    case "family":
      return firstFilled(item.name, item.parents) || t("content.summaryFamily");
    case "account":
      return firstFilled(item.label, item.holder, item.number) || t("content.summaryAccount");
    case "course":
    default:
      return firstFilled(item.place) || t("content.summaryCourse");
  }
};

const getItemSecondarySummary = (item) => {
  switch (item.type) {
    case "photo":
      return "PHOTO";
    case "notice":
      return "NOTICE";
    case "profile":
      return firstFilled(item.role) || "PROFILE";
    case "link":
      return firstFilled(item.value, item.url) || "LINK";
    case "family":
      return firstFilled(item.parents) || "FAMILY";
    case "account":
      return firstFilled(item.bank) || "ACCOUNT";
    case "course":
    default:
      return `${firstFilled(item.time) || t("content.timeUnset")} · ${firstFilled(item.label) || "PLACE"}`;
  }
};

/* The card header, rewritten from the card's own fields. Called from every
   keystroke that can change what it says, so the header the author is reading
   is always the one the next render would produce. */
const syncItemSummaries = (card) => {
  const item = readItemFromCard(card);
  card.querySelector("[data-item-summary]").textContent = getItemPrimarySummary(item);
  card.querySelector("[data-item-secondary-summary]").textContent = getItemSecondarySummary(item);
};

const getDeleteItemName = (item, index) => {
  const position = index + 1;
  switch (item.type) {
    case "photo":
      return item.caption.trim() || item.alt.trim() || t("content.fallbackPhoto", { index: position });
    case "notice":
      return item.heading.trim() || item.body.trim() || t("content.fallbackNotice", { index: position });
    case "profile":
      return item.name.trim() || item.role.trim() || t("content.fallbackProfile", { index: position });
    case "link":
      return item.label.trim() || item.value.trim() || item.url.trim() || t("content.fallbackLink", { index: position });
    case "family":
      return item.name.trim() || item.parents.trim() || t("content.fallbackFamily", { index: position });
    case "account":
      return item.label.trim() || item.holder.trim() || t("content.fallbackAccount", { index: position });
    case "course":
    default:
      return item.place.trim() || t("content.fallbackCourse", { index: position });
  }
};

const captureItemPositions = () => new Map(
  [...dom.contentEditor.querySelectorAll("[data-item-card]")]
    .map((card) => [card.dataset.itemId, card.getBoundingClientRect().top])
);

const animateItemReorder = (previousPositions) => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  dom.contentEditor.querySelectorAll("[data-item-card]").forEach((card) => {
    if (typeof card.animate !== "function") return;
    const previousTop = previousPositions.get(card.dataset.itemId);
    if (!Number.isFinite(previousTop)) return;

    const offset = previousTop - card.getBoundingClientRect().top;
    if (!offset) return;

    card.animate(
      [
        { transform: `translateY(${offset}px)` },
        { transform: "translateY(0)" }
      ],
      {
        duration: 400,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)"
      }
    );
  });
};

const renderContentEditor = (items = [], openId = items[0]?.id) => {
  syncAddItemAvailability(items);

  if (!items.length) {
    dom.contentEditor.innerHTML = `<p class="content-empty">${escapeHtml(t("content.empty"))}</p>`;
    return;
  }

  dom.contentEditor.innerHTML = items.map((item, index) => {
    const isOpen = item.id === openId;
    const bodyId = `content-editor-body-${index}`;
    const menuId = `content-editor-menu-${index}`;
    const confirmId = `content-editor-confirm-${index}`;
    const typeLabel = itemTypeLabel(item.type);
    const primarySummary = getItemPrimarySummary(item);
    const secondarySummary = getItemSecondarySummary(item);
    return `
      <article class="content-item-card ${escapeHtml(item.type)}-editor-card${isOpen ? " is-open" : ""}" data-item-card data-item-id="${escapeHtml(item.id)}" data-item-type="${item.type}">
        <div class="content-item-header">
          <span class="content-item-handle" aria-hidden="true">
            <span class="content-item-grip"></span>
            <span class="content-item-position" aria-hidden="true">${index + 1}</span>
          </span>
          <button class="content-item-toggle" type="button" data-toggle-item aria-expanded="${isOpen}" aria-controls="${bodyId}">
            <span class="content-item-heading">
              <strong>${escapeHtml(typeLabel)} · <span data-item-secondary-summary>${escapeHtml(secondarySummary)}</span></strong>
              <span data-item-summary>${escapeHtml(primarySummary)}</span>
            </span>
          </button>
          ${renderItemMenu(item, index, items.length, menuId)}
        </div>
        ${renderItemConfirm(item, index, confirmId)}
        ${renderItemFields(item, bodyId, isOpen)}
      </article>
    `;
  }).join("");
};

const setItemExpanded = (card, isOpen) => {
  const body = card.querySelector("[data-item-body]");
  const toggle = card.querySelector("[data-toggle-item]");
  body.hidden = !isOpen;
  card.classList.toggle("is-open", isOpen);
  toggle.setAttribute("aria-expanded", String(isOpen));
};

const findItemCard = (itemId) => [...dom.contentEditor.querySelectorAll("[data-item-card]")]
  .find((card) => card.dataset.itemId === itemId);

/* One menu open at a time, and never a menu open over a pending delete: both
   are card-local state that a re-render throws away, so nothing here has to
   be unwound when renderContentEditor replaces the markup. */
const closeItemMenu = (card) => {
  const button = card?.querySelector("[data-item-menu-button]");
  const list = card?.querySelector("[data-item-menu-list]");
  if (!button || !list) return;
  button.setAttribute("aria-expanded", "false");
  list.hidden = true;
};

const closeAllItemMenus = () => {
  [...dom.contentEditor.querySelectorAll("[data-item-card]")].forEach(closeItemMenu);
};

const setItemMenuOpen = (card, isOpen) => {
  closeAllItemMenus();
  if (!card || !isOpen) return;
  card.querySelector("[data-item-menu-button]")?.setAttribute("aria-expanded", "true");
  const list = card.querySelector("[data-item-menu-list]");
  if (list) list.hidden = false;
};

const isItemMenuOpen = (card) => card?.querySelector("[data-item-menu-list]")?.hidden === false;

const openItemMenuFor = (itemId, focusSelector) => {
  const card = findItemCard(itemId);
  if (!card) return;
  setItemMenuOpen(card, true);
  card.querySelector(focusSelector)?.focus();
};

const closeItemConfirm = (card, { focusMenu = false } = {}) => {
  const confirmRow = card?.querySelector("[data-item-confirm]");
  if (!confirmRow || confirmRow.hidden !== false) return false;
  confirmRow.hidden = true;
  card.classList.remove("is-confirming");
  if (focusMenu) card.querySelector("[data-item-menu-button]")?.focus();
  return true;
};

const openItemConfirm = (card, index) => {
  const confirmRow = card?.querySelector("[data-item-confirm]");
  if (!confirmRow) return;
  closeAllItemMenus();
  const item = getItemsData()[index];
  const text = card.querySelector("[data-item-confirm-text]");
  if (text && item) text.textContent = t("content.confirmDelete", { name: getDeleteItemName(item, index) });
  confirmRow.hidden = false;
  card.classList.add("is-confirming");
  card.querySelector('[data-item-action="cancel-delete"]')?.focus();
};

/* The same question an item card asks inside itself, for the two places with
   no card to put a row in: the reply-contact check (raised from inside the
   download and share dialogs) and a library card's delete. Both were
   window.confirm — the one dialog here that cannot be translated or styled
   like the others, and on a phone it covers the thing being decided about.

   Answering yes is the accept button. Every other way out — Cancel, ✕,
   Escape, the backdrop — arrives as the dialog's close event and is a no. The
   focus trap and the return of focus to whatever raised it are showModal's. */
let confirmSettle = null;
let confirmAnswer = false;
let confirmReturnFocus = null;
let confirmChoices = [];
const settleConfirm = () => {
  const settle = confirmSettle;
  const returnTo = confirmReturnFocus;
  confirmSettle = null;
  confirmReturnFocus = null;
  settle?.(confirmAnswer);
  /* Back to the control that raised the question — the library card's Delete,
     or the Download button — the way bindDialog returns focus to its trigger.
     Not left to the browser: the answer often moves focus itself (a declined
     reply-contact check sends it to the field to fix), and that has to be able
     to win, which it does by running after this. */
  returnTo?.focus?.();
};
// `choices` lists what the question is about; picking one closes the dialog and
// answers with that choice instead of true or false.
const askInPage = ({ question, acceptLabel, choices = [] }) => new Promise((resolve) => {
  // A page with no dialog to ask with is not permission to go ahead.
  if (!dom.confirmDialog?.showModal) {
    resolve(false);
    return;
  }
  confirmAnswer = false;
  settleConfirm();
  confirmReturnFocus = document.activeElement;
  confirmSettle = resolve;
  dom.confirmMessage.textContent = question;
  dom.confirmAccept.textContent = acceptLabel;
  if (dom.confirmChoices) {
    dom.confirmChoices.hidden = !choices.length;
    dom.confirmChoices.innerHTML = choices.map(({ label, text }, index) => `
      <li><button type="button" data-confirm-choice="${index}"><small>${escapeHtml(label)}</small><span>${escapeHtml(text)}</span></button></li>
    `).join("");
  }
  confirmChoices = choices;
  dom.confirmDialog.showModal();
});
dom.confirmAccept?.addEventListener("click", () => {
  confirmAnswer = true;
  dom.confirmDialog.close();
});
dom.confirmChoices?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-confirm-choice]");
  if (!button) return;
  confirmAnswer = confirmChoices[Number(button.dataset.confirmChoice)];
  dom.confirmDialog.close();
});
dom.confirmDialog?.querySelectorAll?.("[data-dialog-close]")?.forEach((button) => {
  button.addEventListener("click", () => dom.confirmDialog.close());
});
dom.confirmDialog?.addEventListener("click", (event) => {
  if (event.target === dom.confirmDialog) dom.confirmDialog.close();
});
dom.confirmDialog?.addEventListener("close", settleConfirm);

const restoreMobileScroll = (top) => {
  const target = Math.max(0, Number(top) || 0);
  window.scrollTo({ top: target, behavior: "auto" });
  globalThis.requestAnimationFrame?.(() => {
    window.scrollTo({ top: target, behavior: "auto" });
  });
};

const rememberMobileViewScroll = () => {
  const currentView = document.body.dataset.mobileView || "editor";
  if (!["editor", "preview", "library"].includes(currentView)) return;
  if (!window.matchMedia("(max-width: 900px)").matches) return;
  mobileViewScrollPositions[currentView] = window.scrollY || 0;
  mobileViewScrollCaptured = true;
};

const setMobileView = (view, { restoreScroll = true } = {}) => {
  if (!["editor", "preview", "library"].includes(view)) return;
  const isMobile = window.matchMedia("(max-width: 900px)").matches;
  const currentView = document.body.dataset.mobileView || "editor";
  if (isMobile && (!mobileViewScrollCaptured || currentView === view)) {
    mobileViewScrollPositions[currentView] = window.scrollY || 0;
  }
  mobileViewScrollCaptured = false;
  document.body.dataset.mobileView = view;
  dom.mobileTabs.forEach((button) => {
    const isActive = button.dataset.mobileView === view;
    button.setAttribute("aria-pressed", String(isActive));
  });
  if (!isMobile) return;
  if (restoreScroll) restoreMobileScroll(mobileViewScrollPositions[view]);
  else Object.keys(mobileViewScrollPositions).forEach((key) => { mobileViewScrollPositions[key] = 0; });
};

const parseInvitationHtml = (html) => {
  const documentNode = new DOMParser().parseFromString(html, "text/html");
  const payloads = documentNode.querySelectorAll('#invitation-data[type="application/json"]');
  if (payloads.length !== 1) throw new Error("unsupported invitation file");
  const [payload] = payloads;
  const data = JSON.parse(payload.textContent);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("invalid invitation payload");
  }
  if (Array.isArray(data.stops) && data.stops.length > InvitationCore.MAX_STOPS) {
    throw new Error("too many course cards");
  }
  return InvitationCore.normalizeInvitation({
    ...data,
    naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
  });
};

const getFormData = () => {
  const data = new FormData(dom.form);
  const activePreset = globalThis.TemplateCatalog?.getPreset?.(state.catalog, state.activeTemplate);
  return InvitationCore.normalizeInvitation({
    templateId: state.activeTemplate,
    heroImage: state.heroImage,
    layoutFamily: activePreset?.familyId,
    introEffect: data.get("introEffect"),
    particleEffect: data.get("particleEffect"),
    particleScale: data.get("particleScale"),
    particleAmount: data.get("particleAmount"),
    englishFont: data.get("englishFont"),
    koreanFont: data.get("koreanFont"),
    naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey,
    title: data.get("title"),
    subtitle: data.get("subtitle"),
    dateTime: data.get("dateTime"),
    timeZone: data.get("timeZone"),
    dateLabel: data.get("dateLabel"),
    host: data.get("host"),
    location: data.get("location"),
    mapProvider: data.get("mapProvider"),
    mapUrl: data.get("mapUrl"),
    mapEnabled: data.has("mapEnabled"),
    mapLatitude: data.get("mapLatitude"),
    mapLongitude: data.get("mapLongitude"),
    mapZoom: data.get("mapZoom"),
    message: data.get("message"),
    items: getItemsData()
  });
};

const syncParticleOutputs = () => {
  const scale = dom.form.elements.particleScale.value;
  const amount = dom.form.elements.particleAmount.value;
  dom.particleScaleOutput.textContent = percent(scale);
  dom.particleScaleOutput.setAttribute("aria-label", t("editor.particleScaleValue", { value: percent(scale) }));
  dom.particleAmountOutput.textContent = percent(amount);
  dom.particleAmountOutput.setAttribute("aria-label", t("editor.particleAmountValue", { value: percent(amount) }));
};

const syncIntroReplayAvailability = () => {
  dom.replayIntro.disabled = InvitationIntro.normalizeEffect(dom.introEffect.value) === "none";
};

const syncHeroImageAvailability = () => {
  const busy = hasPendingEditorOperation();
  dom.heroImageSelect.disabled = busy;
  dom.heroImageInput.disabled = busy;
  dom.heroImageScale.disabled = busy || !state.heroImage;
  dom.heroImageReset.disabled = busy || !state.heroImage;
  dom.heroImageRemove.disabled = busy || !state.heroImage;
};

const syncHeroImageEditor = () => {
  const heroImage = state.heroImage;
  const activePreset = globalThis.TemplateCatalog?.getPreset?.(state.catalog, state.activeTemplate);
  dom.heroImageEditor.dataset.layoutFamily = activePreset?.familyId || "romantic-story";
  dom.heroImagePreview.hidden = !heroImage;
  dom.heroImageEmpty.hidden = Boolean(heroImage);
  dom.heroImageAdjustments.hidden = !heroImage;
  dom.heroImageSelect.textContent = t(heroImage ? "hero.change" : "hero.add");

  if (heroImage) {
    const crop = HeroImage.normalizeCrop(heroImage);
    state.heroImage = { src: heroImage.src, ...crop };
    dom.heroImagePreview.setAttribute("src", heroImage.src);
    dom.heroImagePreview.setAttribute(
      "style",
      `--hero-image-scale:${crop.scale / 100};--hero-image-x:${crop.positionX}%;--hero-image-y:${crop.positionY}%`
    );
    dom.heroImageScale.value = String(crop.scale);
    dom.heroImageScaleOutput.textContent = percent(crop.scale);
    dom.heroImageScaleOutput.setAttribute("aria-label", t("hero.scaleValue", { value: percent(crop.scale) }));
  } else {
    dom.heroImagePreview.removeAttribute?.("src");
    dom.heroImagePreview.removeAttribute?.("style");
    dom.heroImageScale.value = String(HeroImage.MIN_SCALE);
    dom.heroImageScaleOutput.textContent = percent(HeroImage.MIN_SCALE);
  }

  syncHeroImageAvailability();
};

/* Enough of the world to be useful on a browser too old to enumerate zones
   itself, chosen for spread rather than population: one per broad offset band,
   so whoever is left can still find a zone that keeps their party at the right
   hour. The author's own zone is prepended, so the list is never wrong for the
   person actually using it — only short. */
const FALLBACK_TIME_ZONES = [
  "Pacific/Auckland", "Australia/Sydney", "Asia/Tokyo", "Asia/Seoul", "Asia/Shanghai",
  "Asia/Singapore", "Asia/Bangkok", "Asia/Kolkata", "Asia/Dubai", "Europe/Moscow",
  "Africa/Nairobi", "Europe/Istanbul", "Africa/Johannesburg", "Europe/Paris", "Europe/Berlin",
  "Europe/Madrid", "Africa/Lagos", "Europe/London", "Atlantic/Reykjavik", "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires", "America/Halifax", "America/New_York", "America/Chicago",
  "America/Mexico_City", "America/Denver", "America/Los_Angeles", "America/Anchorage",
  "Pacific/Honolulu", "UTC"
];

/* Where the author is, which is the only defensible guess about where their
   party is. A browser that cannot say leaves the select on its first entry. */
const deviceTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
};

const timeZoneOptions = () => {
  let zones = [];
  try {
    zones = Intl.supportedValuesOf?.("timeZone") || [];
  } catch {
    // Some browsers throw rather than return nothing. Same answer either way.
  }
  if (!zones.length) zones = FALLBACK_TIME_ZONES;
  const here = deviceTimeZone();
  return here && !zones.includes(here) ? [here, ...zones] : zones;
};

const populateTimeZoneSelect = () => {
  const select = dom.form.elements.timeZone;
  if (!select) return;
  select.innerHTML = timeZoneOptions()
    .map((zone) => `<option value="${escapeHtml(zone)}">${escapeHtml(zone)}</option>`)
    .join("");
  select.value = deviceTimeZone() || select.value;
};

/* A select silently refuses a value it has no option for, which would drop a
   zone an author chose on another machine — or on a browser that knows more
   zones than this one lists. So give it the option first. */
const selectTimeZone = (select, zone) => {
  select.value = zone;
  if (select.value === zone || !zone) return;
  const option = document.createElement?.("option");
  if (!option) return;
  option.value = zone;
  option.textContent = zone;
  select.prepend?.(option);
  select.value = zone;
};

/* The picker owns the date; the sentence owns itself.

   A sample arrives carrying both an instant and the label we formatted from
   it, and that label is ours, not the author's — prefilling the free-text
   field with it would quietly turn our formatting into their words and freeze
   it against every later language change. So the sentence field is filled
   only with text that is demonstrably not our own rendering of the instant,
   which is exactly what a draft saved before the picker existed contains. */
const fillDateFields = (invitation) => {
  const dateTime = invitation.dateTime || "";
  const derived = dateTime ? (I18n?.formatSampleDate(dateTime) || "") : "";
  const custom = invitation.dateLabel && invitation.dateLabel !== derived ? invitation.dateLabel : "";

  if (dom.form.elements.dateTime) dom.form.elements.dateTime.value = dateTime;
  if (dom.form.elements.timeZone) {
    selectTimeZone(dom.form.elements.timeZone, invitation.timeZone || deviceTimeZone() || "");
  }
  dom.form.elements.dateLabel.value = custom;
  // An author who wrote their own sentence should see it, not a closed drawer.
  const drawer = dom.form.querySelector?.("[data-date-custom]");
  if (drawer) drawer.open = Boolean(custom);
};

const fillForm = (invitation) => {
  state.heroImage = invitation.heroImage ? { ...invitation.heroImage } : null;
  dom.form.elements.introEffect.value = invitation.introEffect || "none";
  dom.form.elements.particleEffect.value = invitation.particleEffect || "none";
  dom.form.elements.particleScale.value = invitation.particleScale || 100;
  dom.form.elements.particleAmount.value = invitation.particleAmount || 100;
  dom.form.elements.englishFont.value = invitation.englishFont || "cormorant-garamond";
  dom.form.elements.koreanFont.value = invitation.koreanFont || "gowun-batang";
  dom.form.elements.title.value = invitation.title || "";
  dom.form.elements.subtitle.value = invitation.subtitle || "";
  fillDateFields(invitation);
  dom.form.elements.host.value = invitation.host || "";
  dom.form.elements.location.value = invitation.location || "";
  if (dom.form.elements.mapProvider) dom.form.elements.mapProvider.value = invitation.mapProvider || "naver";
  dom.form.elements.mapUrl.value = invitation.mapUrl || "";
  dom.form.elements.mapEnabled.checked = Boolean(invitation.mapEnabled);
  dom.form.elements.mapLatitude.value = invitation.mapLatitude ?? "";
  dom.form.elements.mapLongitude.value = invitation.mapLongitude ?? "";
  dom.form.elements.mapZoom.value = invitation.mapZoom || 16;
  dom.form.elements.message.value = invitation.message || "";
  syncParticleOutputs();
  syncIntroReplayAvailability();
  syncHeroImageEditor();
  renderContentEditor(invitation.items);
};

const syncMapSettingsVisibility = () => {
  const representativeEnabled = dom.form.elements.mapEnabled.checked;
  dom.form.querySelector("[data-map-settings]").hidden = !representativeEnabled;
  const representativeMessage = dom.form.querySelector("[data-map-message]");
  const representativeCoordinatesValid = dom.form.elements.mapLatitude.value !== ""
    && dom.form.elements.mapLongitude.value !== "";
  if (!representativeEnabled) {
    representativeMessage.textContent = "";
    delete representativeMessage.dataset.mapLookupState;
  } else if (representativeCoordinatesValid && representativeMessage.dataset.mapLookupState !== "loading") {
    representativeMessage.textContent = t("map.ready");
    representativeMessage.dataset.mapLookupState = "ready";
  } else if (!dom.form.elements.location.value.trim()) {
    representativeMessage.textContent = t("map.empty");
    representativeMessage.dataset.mapLookupState = "empty";
  } else if (!representativeMessage.dataset.mapLookupState || representativeMessage.dataset.mapLookupState === "ready") {
    representativeMessage.textContent = t("map.pending");
    representativeMessage.dataset.mapLookupState = "pending";
  }
  dom.contentEditor.querySelectorAll('[data-item-type="course"]').forEach((card) => {
    const checkbox = card.querySelector('[data-course-field="mapEnabled"]');
    card.querySelector("[data-course-map-settings]").hidden = !checkbox.checked;
    const latitude = card.querySelector('[data-course-field="mapLatitude"]');
    const longitude = card.querySelector('[data-course-field="mapLongitude"]');
    const time = card.querySelector('[data-course-field="time"]');
    const place = card.querySelector('[data-course-field="place"]');
    const hasCourseContent = ["time", "place", "note", "mapUrl"]
      .some((field) => card.querySelector(`[data-course-field="${field}"]`).value.trim())
      || checkbox.checked;
    time.required = hasCourseContent;
    place.required = hasCourseContent;
    const message = card.querySelector("[data-course-map-message]");
    const hasValidCoordinates = latitude.value !== "" && longitude.value !== "";
    if (!checkbox.checked) {
      message.textContent = "";
      delete message.dataset.mapLookupState;
    } else if (hasValidCoordinates && message.dataset.mapLookupState !== "loading") {
      message.textContent = t("map.ready");
      message.dataset.mapLookupState = "ready";
    } else if (!place.value.trim()) {
      message.textContent = t("map.empty");
      message.dataset.mapLookupState = "empty";
    } else if (!message.dataset.mapLookupState || message.dataset.mapLookupState === "ready") {
      message.textContent = t("map.pending");
      message.dataset.mapLookupState = "pending";
    }
  });
};

const revealPendingPreviewMap = () => {
  if (!pendingPreviewMapKey || !previewHost) return;
  const panel = previewHost.querySelector(`[data-map-key="${pendingPreviewMapKey}"]`);
  if (!panel) return;

  // offsetTop is relative to the nearest positioned ancestor (the invitation
  // card), so measure against the scroll port itself — the frame's scrolling
  // element once the preview lives in its own document. A document scroller's
  // own rect is already offset by the scroll, so only an element port needs its
  // top subtracted; doing it for both would count the scroll twice.
  const port = previewScroller || previewHost;
  const isDocumentPort = Boolean(previewDoc)
    && (port === previewDoc.scrollingElement || port === previewDoc.documentElement);
  const portTop = isDocumentPort || typeof port.getBoundingClientRect !== "function"
    ? 0
    : port.getBoundingClientRect().top;
  const panelRect = panel.getBoundingClientRect();
  const offsetWithinPort = panelRect.top - portTop + (port.scrollTop || 0);
  const centeredTop = offsetWithinPort - Math.max(20, (port.clientHeight - panelRect.height) / 2);
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  port.scrollTo({ top: Math.max(0, centeredTop), behavior });
  pendingPreviewMapKey = null;
};

const setMapFallback = (canvas, status, canRetry = false) => {
  if (canvas) canvas.dataset.mapState = "fallback";
  const statusElement = status || canvas?.nextElementSibling;
  if (!statusElement) return;

  statusElement.textContent = t("map.unavailable");
  if (canRetry) {
    const retryButton = document.createElement("button");
    retryButton.type = "button";
    retryButton.className = "map-retry-button";
    retryButton.dataset.retryMap = "";
    retryButton.textContent = t("map.retry");
    statusElement.append(retryButton);
  }
};


/* A fresh invitation starts on the map service its author most likely needs:
   the English studio is the one people abroad use. It is only a starting
   point — the author's explicit choice is saved with the invitation and is
   never changed by switching the studio language afterwards. */
const defaultMapProvider = () => (I18n?.getLanguage?.() === "en" ? "google" : "naver");

const currentMapProvider = () => MapLocation.normalizeProvider(
  dom.form.elements.mapProvider?.value || state.invitation?.mapProvider
);

/* Address lookup for Google runs in assets/integrations/google-geocoder.html,
   a sandboxed frame without allow-same-origin. The reasons are recorded in
   that page: a Google copy with a real URL that shares this origin's
   localStorage breaks the preview frame's map, and the geocoder in the
   srcdoc preview itself never answers. The returned object mimics the part
   of google.maps.Geocoder that MapLocation uses. */
let googleGeocoderFrame;
let googleGeocoderReady;
let googleGeocoderRequest = 0;
const googleGeocoderCallbacks = new Map();

window.addEventListener("message", (event) => {
  if (!googleGeocoderFrame || event.source !== googleGeocoderFrame.contentWindow) return;
  const data = event.data || {};
  if (data.type !== "geocode-result" || !googleGeocoderCallbacks.has(data.id)) return;
  const callback = googleGeocoderCallbacks.get(data.id);
  googleGeocoderCallbacks.delete(data.id);
  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);
  const results = data.status === "OK" && Number.isFinite(latitude) && Number.isFinite(longitude)
    ? [{ geometry: { location: { lat: latitude, lng: longitude } } }]
    : [];
  callback(results, String(data.status || "UNKNOWN_ERROR"));
});

const loadGoogleGeocoder = () => {
  if (!state.googleMapsApiKey) return Promise.reject(new Error("Google Maps API key is missing"));
  if (!googleGeocoderFrame?.isConnected) {
    googleGeocoderFrame = document.createElement("iframe");
    googleGeocoderFrame.setAttribute("sandbox", "allow-scripts");
    googleGeocoderFrame.setAttribute("aria-hidden", "true");
    googleGeocoderFrame.tabIndex = -1;
    googleGeocoderFrame.title = "";
    googleGeocoderFrame.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden";
    googleGeocoderReady = new Promise((resolve) => googleGeocoderFrame.addEventListener("load", resolve, { once: true }));
    googleGeocoderFrame.src = "assets/integrations/google-geocoder.html";
    document.body.append(googleGeocoderFrame);
  }
  return googleGeocoderReady.then(() => ({
    Geocoder: class {
      geocode({ address }, callback) {
        googleGeocoderRequest += 1;
        const id = `geocode-${googleGeocoderRequest}`;
        googleGeocoderCallbacks.set(id, callback);
        googleGeocoderFrame.contentWindow.postMessage({
          type: "geocode",
          id,
          address: String(address || ""),
          key: state.googleMapsApiKey,
          language: I18n?.getLanguage?.() || "ko"
        }, "*");
      }
    }
  }));
};

const loadNaverMaps = () => {
  if (window.naver?.maps) return Promise.resolve(window.naver.maps);
  if (!state.naverMapClientId) return Promise.reject(new Error("NAVER Maps Client ID is missing"));
  if (naverMapsPromise) return naverMapsPromise;

  naverMapsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    let timeoutId;
    let geocoderPollId;
    const finish = (callback, value) => {
      clearTimeout(timeoutId);
      clearTimeout(geocoderPollId);
      script.onload = null;
      script.onerror = null;
      script.remove();
      callback(value);
    };
    script.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(state.naverMapClientId)}&submodules=geocoder`;
    script.async = true;
    /* maps.js fires onload before its geocoder submodule has arrived:
       naver.maps.Service does not exist yet. Resolving then made the first
       address lookup after opening the studio report "geocoding unavailable"
       every time, while the same lookup a moment later succeeded. Wait for
       the Service itself; the overall timeout still bounds the wait. */
    script.onload = () => {
      if (!window.naver?.maps) {
        finish(reject, new Error("NAVER Maps failed to initialize"));
        return;
      }
      const waitForGeocoder = () => {
        if (typeof window.naver.maps.Service?.geocode === "function") finish(resolve, window.naver.maps);
        else geocoderPollId = setTimeout(waitForGeocoder, 50);
      };
      waitForGeocoder();
    };
    script.onerror = () => finish(reject, new Error("NAVER Maps failed to load"));
    timeoutId = setTimeout(
      () => finish(reject, new Error("NAVER Maps timed out")),
      MAP_LOAD_TIMEOUT_MS
    );
    document.head.append(script);
  });

  naverMapsPromise.catch(() => {
    naverMapsPromise = undefined;
  });

  return naverMapsPromise;
};

/* Where a pasted share link really points, asked of the studio's own
   server (GET /api/map-link). A studio opened from plain static files has no
   such endpoint; the lookup then fails and the link stays a button. */
const expandMapLink = async (url) => {
  const response = await fetch(`/api/map-link?url=${encodeURIComponent(url)}`, {
    headers: { Accept: "application/json" },
    cache: "no-store"
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const resolveMapFields = async ({ key, query, mapUrl, latitude, longitude, message, mapKey }) => {
  const normalizedQuery = String(query || "").trim();
  const version = (mapLookupVersions.get(key) || 0) + 1;
  mapLookupVersions.set(key, version);
  latitude.value = "";
  longitude.value = "";
  message.dataset.mapLookupState = "loading";
  message.textContent = t("map.searching");

  const provider = currentMapProvider();
  try {
    const hasUrl = String(mapUrl || "").trim() || /^https?:\/\//i.test(normalizedQuery);
    const maps = hasUrl || !normalizedQuery
      ? null
      : provider === "google" ? await loadGoogleGeocoder() : await loadNaverMaps();
    const coordinates = await MapLocation.resolve(maps, normalizedQuery, mapUrl, { provider, expandLink: expandMapLink });
    if (mapLookupVersions.get(key) !== version) return;
    latitude.value = String(coordinates.latitude);
    longitude.value = String(coordinates.longitude);
    message.dataset.mapLookupState = "ready";
    message.textContent = t("map.ready");
    pendingPreviewMapKey = typeof mapKey === "function" ? mapKey() : mapKey;
  } catch (error) {
    if (mapLookupVersions.get(key) !== version) return;
    message.dataset.mapLookupState = "error";
    if (error.code === "URL_LOCATION_UNAVAILABLE") {
      message.textContent = t("map.urlUnavailable");
    } else if (error.code === "INVALID_MAP_URL") {
      message.textContent = t("map.invalidUrl");
    } else if (error.code === "SERVICE_UNAVAILABLE") {
      // Invalid addresses are expected; service outages are not.
      reportFault("map_lookup", error);
      message.textContent = provider === "google" ? t("map.serviceUnavailableGoogle") : t("map.serviceUnavailable");
    } else if (!normalizedQuery) {
      message.textContent = t("map.empty");
    } else {
      message.textContent = provider === "google" ? t("map.notFoundGoogle") : t("map.notFound");
    }
  }
  renderPreview();
};

const resolveRepresentativeMapLocation = () => resolveMapFields({
  key: "representative",
  query: dom.form.elements.location.value,
  mapUrl: dom.form.elements.mapUrl.value,
  latitude: dom.form.elements.mapLatitude,
  longitude: dom.form.elements.mapLongitude,
  message: dom.form.querySelector("[data-map-message]"),
  mapKey: "representative"
});

const resolveCourseMapLocation = (card) => resolveMapFields({
  key: card.dataset.itemId,
  query: card.querySelector('[data-course-field="place"]').value,
  mapUrl: card.querySelector('[data-course-field="mapUrl"]').value,
  latitude: card.querySelector('[data-course-field="mapLatitude"]'),
  longitude: card.querySelector('[data-course-field="mapLongitude"]'),
  message: card.querySelector("[data-course-map-message]"),
  mapKey: () => {
    const courses = getFormData().items.filter((item) => item.type === "course");
    const index = courses.findIndex((item) => item.id === card.dataset.itemId);
    return index >= 0 ? `stop-${index}` : null;
  }
});

const mountPreviewMaps = async (renderId) => {
  if (!previewHost) return;
  const canvases = [...previewHost.querySelectorAll("[data-dynamic-map]:not([data-map-state])")];
  if (!canvases.length) {
    revealPendingPreviewMap();
    return;
  }

  /* Same nested real-URL map pages the exported invitation uses; see
     renderStandaloneMapScript in core.js for why neither NAVER nor Google can
     be drawn directly in this srcdoc frame. */
  const google = currentMapProvider() === "google";
  const key = google ? state.googleMapsApiKey : state.naverMapClientId;
  if (!key) {
    canvases.forEach((canvas) => setMapFallback(canvas, null, false));
  } else {
    const frameWindow = previewDoc?.defaultView || window;
    if (!frameWindow.__invitationMapListener) {
      frameWindow.__invitationMapListener = true;
      frameWindow.addEventListener("message", (event) => {
        if (event.data?.type !== "invitation-map") return;
        const canvas = [...(previewHost?.querySelectorAll("[data-dynamic-map]") || [])]
          .find((candidate) => candidate.querySelector("iframe")?.contentWindow === event.source);
        if (!canvas) return;
        if (event.data.state === "ready" && canvas.dataset.mapState === "loading") canvas.dataset.mapState = "ready";
        else if (event.data.state === "failed" && canvas.dataset.mapState !== "fallback") setMapFallback(canvas, null, true);
      });
    }
    const page = google ? "google-map.html" : "naver-map.html";
    canvases.forEach((canvas) => {
      if (!canvas.isConnected) return;
      canvas.querySelector("iframe")?.remove();
      const frame = (previewDoc || document).createElement("iframe");
      const hash = new URLSearchParams({
        lat: canvas.dataset.latitude,
        lng: canvas.dataset.longitude,
        zoom: canvas.dataset.zoom,
        lang: I18n?.getLanguage?.() || "ko",
        key
      });
      frame.src = `${new URL(`assets/integrations/${page}`, window.location.href).href}#${hash}`;
      frame.title = t("invitation.mapRegionLabel");
      frame.style.cssText = "display:block;width:100%;height:100%;border:0";
      canvas.append(frame);
      canvas.dataset.mapState = "loading";
      setTimeout(() => {
        if (canvas.isConnected && canvas.dataset.mapState === "loading") setMapFallback(canvas, null, true);
      }, 15000);
    });
  }
  if (renderId === previewRenderId) revealPendingPreviewMap();
};

const mapSignature = (panel) => {
  const canvas = panel.querySelector("[data-dynamic-map]");
  return [panel.dataset.mapKey, panel.dataset.mapProvider, canvas?.dataset.latitude, canvas?.dataset.longitude, canvas?.dataset.zoom].join(":");
};

/* Preview maps live in their own frames, so discarding a panel discards its
   map. There is no SDK object in this document to tear down — which is also
   why a map service switch can no longer throw from inside NAVER's
   Marker.setMap(null) and freeze the preview. */
const cleanupPreviewMap = (canvas) => {
  canvas.querySelector("iframe")?.remove();
};

const updatePreviewMarkup = (html) => {
  if (!previewHost) return;
  // Build in the target document so adopted nodes (and any live map panel
  // handed back to it) never cross a document boundary mid-render.
  const next = (previewDoc || document).createElement("div");
  next.innerHTML = html;
  const activeIntroOverlay = previewHost.querySelector("[data-intro-overlay]");
  const currentPanels = new Map(
    [...previewHost.querySelectorAll("[data-map-key]")].map((panel) => [mapSignature(panel), panel])
  );
  const preservedCanvases = new Set();

  next.querySelectorAll("[data-map-key]").forEach((panel) => {
    const current = currentPanels.get(mapSignature(panel));
    if (!current) return;
    preservedCanvases.add(current.querySelector("[data-dynamic-map]"));
    panel.replaceWith(current);
  });

  previewHost.querySelectorAll("[data-dynamic-map]").forEach((canvas) => {
    if (!preservedCanvases.has(canvas)) cleanupPreviewMap(canvas);
  });
  activeIntroOverlay?.remove();
  previewHost.replaceChildren(...next.childNodes);
  if (activeIntroOverlay) previewHost.append(activeIntroOverlay);
};

/* Template cards inject real invitation markup, and there are up to a dozen of
   them on the gallery at once — far too many to give each its own document the
   way #preview gets one. Their hero is decorative (aria-hidden + inert), so the
   cheap fix is to stop it contributing headings and landmarks to the studio
   outline: <header> becomes a plain <div> (.invite-hero does the styling) and
   every heading drops to h3 or below. */
const demoteThumbnailOutline = (markup) => markup
  .replace(/<(\/?)header\b/gi, "<$1div")
  .replace(/<(\/?)h([12])\b/gi, (_match, slash, level) => `<${slash}h${Number(level) + 2}`);

/* Every hero type rule — in style.css and in the renderer stylesheet the export
   also ships — is written `.invite-hero h1`, so demoting the tag would strip the
   thumbnails bare. Mirror those rules onto h3 in the studio document instead of
   forking a stylesheet the guest's invitation depends on. */
const HERO_HEADING_SELECTOR = /\.invite-hero(\s+)h1\b/g;

const mirrorThumbnailHeadingRules = (documentRef) => {
  const mirrorGroup = (group) => {
    const additions = [];
    for (const rule of [...group.cssRules]) {
      if (rule.selectorText === undefined) {
        if (rule.cssRules) mirrorGroup(rule);
        continue;
      }
      if (!HERO_HEADING_SELECTOR.test(rule.selectorText)) continue;
      HERO_HEADING_SELECTOR.lastIndex = 0;
      additions.push(`${rule.selectorText.replace(HERO_HEADING_SELECTOR, ".invite-hero$1h3")}{${rule.style.cssText}}`);
    }
    for (const text of additions) {
      try {
        group.insertRule(text, group.cssRules.length);
      } catch {
        // A rule the engine will not re-parse is not worth failing the gallery for.
      }
    }
  };

  for (const sheet of [...(documentRef.styleSheets || [])]) {
    try {
      if (sheet.cssRules) mirrorGroup(sheet);
    } catch {
      // Cross-origin sheets (the web font CSS) carry no hero rules to mirror.
    }
  }
};

/* One invitation's hero, scaled into a card-sized box: what a gallery card
   shows for a design, and what a library card shows for a saved invitation. */
const heroThumbnailMarkup = (invitation) => {
  const rendered = InvitationCore.renderInvitationBody(invitation, studioChrome());
  const article = rendered.match(/<article\b[^>]*>/i)?.[0];
  const hero = rendered.match(/<(header|section)\b[^>]*class=["'][^"']*\binvite-hero\b[^"']*["'][^>]*>[\s\S]*?<\/\1>/i)?.[0];
  if (!article || !hero) return "";
  return `${article.replace(/>$/, ' data-template-thumbnail aria-hidden="true" inert>')}${demoteThumbnailOutline(hero)}</article>`;
};

const scaleThumbnail = (viewport) => {
  const thumbnail = viewport?.querySelector("[data-template-thumbnail]");
  const hero = thumbnail?.querySelector(".invite-hero");
  const width = viewport?.getBoundingClientRect().width || 0;
  if (!thumbnail || !hero || width <= 0) return;
  const heroHeight = Math.max(hero.scrollHeight || 0, hero.offsetHeight || 0);
  const scale = Math.min(width / 430, viewport.clientHeight / (heroHeight || 1));
  thumbnail.style.setProperty("--template-thumbnail-scale", String(scale));
  thumbnail.style.setProperty("--template-thumbnail-left", `${(width - 430 * scale) / 2}px`);
};

const renderTemplateThumbnail = (template) => heroThumbnailMarkup({
  ...template.defaults,
  templateId: template.id,
  layoutFamily: template.familyId,
  particleEffect: "none",
  introEffect: "none",
  mapEnabled: false
});

const syncTemplateThumbnailScales = () => {
  templateThumbnailObserver?.disconnect();
  const viewports = [...dom.templates.querySelectorAll("[data-template-thumbnail-viewport]")];
  const resize = scaleThumbnail;
  viewports.forEach(resize);
  if (typeof ResizeObserver !== "function") return;
  templateThumbnailObserver = new ResizeObserver((entries) => entries.forEach(({ target }) => resize(target.closest('[data-template-thumbnail-viewport]'))));
  viewports.forEach((viewport) => {
    templateThumbnailObserver.observe(viewport);
    const hero = viewport.querySelector('.invite-hero');
    if (hero) templateThumbnailObserver.observe(hero);
  });
};

/* One dictionary key per occasion group. The groups themselves live in the
   catalog (TemplateCatalog.GROUP_IDS); this is only how the studio names
   them, so a group can never be printed from raw data. */
const OCCASION_GROUP_LABEL_KEYS = Object.freeze({
  celebrate: "gallery.groupCelebrate",
  milestone: "gallery.groupMilestone",
  family: "gallery.groupFamily",
  gather: "gallery.groupGather"
});

const renderOccasionChip = (occasion) => {
  const isActive = occasion.id === state.activeOccasion;
  return `
      <button class="occasion-chip${isActive ? " is-active" : ""}" type="button" data-occasion-id="${escapeHtml(occasion.id)}" aria-pressed="${isActive}">
        ${escapeHtml(occasion.name)}
      </button>
    `;
};

const renderTemplates = () => {
  /* Twelve occasions read as four short lists rather than one long row, so
     the chips are grouped by what the day is with a small label above each
     cluster. The row is still a single horizontal scroller: the phone fade
     lives on .occasion-list-row and the focusin scrollIntoView below still
     keeps a keyboard-focused chip clear of it. */
  dom.occasions.innerHTML = TemplateCatalog.getOccasionsByGroup(state.catalog).map(({ group, occasions }) => {
    const label = t(OCCASION_GROUP_LABEL_KEYS[group] || "gallery.occasionListLabel");
    return `
      <div class="occasion-group" role="group" aria-label="${escapeHtml(label)}">
        <span class="occasion-group-label" aria-hidden="true">${escapeHtml(label)}</span>
        <div class="occasion-group-chips">${occasions.map(renderOccasionChip).join("")}</div>
      </div>
    `;
  }).join("");
  dom.occasions.querySelector(".occasion-chip.is-active")?.scrollIntoView({ inline: "nearest", block: "nearest" });

  // Before an occasion is chosen the gallery shows the first design of each.
  const presets = state.activeOccasion
    ? TemplateCatalog.getPresetsForOccasion(state.catalog, state.activeOccasion)
    : state.catalog.occasions.flatMap(({ id }) => TemplateCatalog.getPresetsForOccasion(state.catalog, id).slice(0, 1));
  const occasionLabels = new Map(state.catalog.occasions.map(({ id, name }) => [id, name]));
  dom.templates.innerHTML = presets.map((template) => {
    const isPending = template.id === state.pendingTemplateId;
    const isApplied = Boolean(state.activeOccasion) && template.id === state.activeTemplate;
    return `
      <article class="template-card${isPending ? " is-active" : ""}${isApplied ? " is-applied" : ""}">
        <div class="template-thumbnail-viewport" data-template-thumbnail-viewport aria-hidden="true">
          ${renderTemplateThumbnail(template)}
        </div>
        <div class="template-card-copy">
          <div class="template-card-heading">
            <strong>${escapeHtml(template.name)}</strong>
            ${state.activeOccasion ? "" : `<small class="template-chip-status">${escapeHtml(occasionLabels.get(template.occasionId) || "")}</small>`}
            ${isApplied ? `<small class="template-chip-status">${escapeHtml(t("gallery.applied"))}</small>` : ""}
          </div>
          <p>${escapeHtml(template.note)}</p>
        </div>
        <button class="template-chip" type="button" data-template-id="${escapeHtml(template.id)}" aria-label="${escapeHtml(t("gallery.selectTemplate", { name: template.name }) + (isApplied ? t("gallery.selectTemplateApplied") : ""))}" aria-pressed="${isPending}"></button>
      </article>
    `;
  }).join("");
  syncTemplateThumbnailScales();

  const pending = TemplateCatalog.getPreset(state.catalog, state.pendingTemplateId)
    || (state.activeOccasion ? presets[0] : null) || null;
  dom.templateSummary.textContent = pending
    ? t(pending.id === state.activeTemplate ? "gallery.summaryApplied" : "gallery.summaryPending", { name: pending.name })
    : t("gallery.summaryEmpty");
  dom.toggleTemplates.textContent = dom.toggleTemplates.getAttribute('aria-expanded') === 'true'
    ? t('gallery.collapse') : t('gallery.showAllCount', { count: presets.length });
  dom.undoTemplate.hidden = !state.undoSnapshot;
  syncTemplateAvailability();
};

const setPendingTemplate = (templateId) => {
  const preset = TemplateCatalog.getPreset(state.catalog, templateId);
  if (!preset) return false;
  state.activeOccasion = preset.occasionId;
  state.pendingTemplateId = preset.id;
  return true;
};

/* The standalone stylesheet keys its palette off body[data-template] and its
   font variables off inline custom properties, so both land on the frame's
   <body>. Without a frame they land on #preview, exactly as before. */
const applyPreviewPalette = (invitation) => {
  const target = previewStyleTarget;
  if (!target) return;
  target.dataset.template = invitation.templateId;
  target.dataset.particle = invitation.particleEffect;
  target.setAttribute("style", InvitationCore.getInvitationStyle(invitation));
};

/* `reveal` swaps to the preview tab and puts the cursor on the apply button. It
   is only for a phone that cannot open #sample-sheet (B-3): with the sheet, or
   on a desktop where the preview sits beside the cards, moving the page would
   leave the author somewhere they never asked to be. */
const renderSamplePreview = ({ reveal = true } = {}) => {
  const preset = TemplateCatalog.getPreset(state.catalog, state.pendingTemplateId);
  const sample = PresetApplication.prepare({ current: getFormData(), preset }).next;
  applyPreviewPalette(sample);
  updatePreviewMarkup(InvitationCore.renderInvitationBody(sample, studioChrome()));
  if (!reveal) return;
  setMobileView('preview');
  document.querySelector('.preview-panel').scrollIntoView({ block: 'start' });
  // The apply row is the one CTA now (B-5): what used to be a second
  // "Apply this design" button in a preview notice is gone, so a card tap
  // moves focus to the apply row's button instead.
  dom.applyTemplate.focus({ preventScroll: true });
};

/* Gallery sample sheet (B-3) ---------------------------------------------
   A phone gallery card is a 160px thumbnail, and the author is asked to pick a
   design from it. Tapping one now raises the design as the real standalone
   document — the same InvitationCore.buildStandaloneHtml a guest receives and
   the export writes — at the width the phone actually has.

   Two deliberate edits to that document: the intro effect is dropped, because
   an envelope animation covering the card is the opposite of "show me the
   design", and the map keys are blanked, because a sample must not call a maps
   provider once per card tap. A keyless map still renders its panel at full
   height carrying its "use the button below instead" status — the state a guest
   sees when a map cannot load — so the sheet stays honest about how tall the
   design is. No preset ships a map today, so nothing looks different yet; what
   changed is that the sheet no longer drops a section the design asked for.
   Everything else is the sample the preview panel shows.

   Nothing opens above 900px: the desktop gallery shows the selected design at
   full size beside the cards, so there is nothing a sheet would add. */
const sampleSheet = document.querySelector('#sample-sheet');
const sampleSheetFrame = document.querySelector('#sample-sheet-frame');
const sampleSheetTitle = document.querySelector('#sample-sheet-title');
const sampleSheetApply = document.querySelector('#sample-sheet-apply');
const phoneViewport = window.matchMedia?.("(max-width: 900px)");
// Set while the sheet is open, to the card that opened it: closing returns
// focus there, which is where the author's attention was.
let sampleSheetCardId = "";

const openSampleSheet = (templateId) => {
  if (!sampleSheet?.showModal || !phoneViewport?.matches) return false;
  const preset = TemplateCatalog.getPreset(state.catalog, templateId);
  if (!preset) return false;
  const sample = PresetApplication.prepare({ current: getFormData(), preset }).next;
  if (sampleSheetTitle) sampleSheetTitle.textContent = preset.name;
  if (sampleSheetFrame) {
    sampleSheetFrame.srcdoc = InvitationCore.buildStandaloneHtml(
      { ...sample, introEffect: "none", naverMapClientId: "", googleMapsApiKey: "" },
      studioChrome()
    );
  }
  sampleSheetCardId = templateId;
  sampleSheet.showModal();
  return true;
};

const closeSampleSheet = ({ returnFocus = true } = {}) => {
  if (!returnFocus) sampleSheetCardId = "";
  sampleSheet?.close?.();
};

/* Every modal that floats over a stage is dismissed in one place, because the
   stage swap is the only event that can strand one. The two dialogs belong to
   the finish stage and survive only there. #sample-sheet belongs to the
   gallery: it is raised by a design card and it is about that card, so no
   later stage has anything behind it for the sheet to be about — left open it
   would cover the editor, the finish screen or the library as a top-layer
   modal, with its "use this design" button re-applying a design the author
   has already moved past. Applying a design from anywhere — the apply row,
   the phone dock, the sheet's own button, "start writing" — ends in
   setStudioStage('edit'), so this is also what guarantees the sheet cannot
   outlive an apply, wherever the apply came from. Focus is not returned to
   the card here: it belongs to whatever the new stage puts it on. */
const closeStageOverlays = (stage) => {
  if (stage !== 'finish') {
    dom.downloadDialog?.close?.();
    dom.shareDialog?.close?.();
  }
  closeSampleSheet({ returnFocus: false });
};

const focusPresetCard = (templateId) => {
  [...dom.templates.querySelectorAll("[data-template-id]")]
    .find((button) => button.dataset.templateId === templateId)
    ?.focus();
};

// B-8: a blank library was a dead end — no illustration, no next step, just
// "Nothing here yet." The envelope here is the same artwork shared.html shows
// a guest before their invitation loads, recoloured through the studio's own
// tokens instead of the site's, so the empty library reads as this app's
// chrome and not a leftover invitation palette.
// fill/stroke as presentation attributes ("fill=\"var(...)\"") do not reliably
// resolve custom properties once this markup is injected via innerHTML, so
// the tokens are set through style="" instead, which always does.
const LIBRARY_EMPTY_ENVELOPE_SVG = `<svg class="library-empty-icon" viewBox="0 0 360 330" aria-hidden="true"><path d="M24 144 180 32l156 112v153H24Z" style="fill:var(--studio-line-strong)"/><rect x="61" y="62" width="238" height="222" rx="5" style="fill:var(--studio-surface);stroke:var(--studio-line)"/><rect x="75" y="76" width="210" height="194" rx="2" style="fill:none;stroke:var(--studio-line)"/><path d="M180 153c-42-24-26-51-10-35l10 10 10-10c16-16 32 11-10 35Z" style="fill:var(--studio-accent)"/><path d="M133 180h94M152 195h56" style="fill:none;stroke:var(--studio-ink-soft)" stroke-width="2" stroke-linecap="round"/><path d="m24 144 156 96 156-96v153H24Z" style="fill:var(--studio-surface-alt);stroke:var(--studio-line-strong)"/><path d="m24 297 134-97c13-10 31-10 44 0l134 97" style="fill:var(--studio-surface-sunken);stroke:var(--studio-line-strong)"/></svg>`;

/* The baseline every later "has the author touched this?" question is asked
   against. It is read back off the FORM rather than snapshotted from the
   invitation we just wrote into it, because the form is deliberately not a
   lossless mirror of a sample: a dateLabel that is only our own rendering of
   the instant is kept out of the sentence field, and the time zone select
   always answers with a zone. Snapshotting the sample instead would make an
   untouched draft read as edited the instant it was applied, which is the
   difference between "the author wrote this" and "we did". */
const captureAppliedBaseline = ({ isSample = false } = {}) => {
  state.appliedBaseline = getFormData();
  state.baselineIsSample = isSample;
  return state.appliedBaseline;
};

/* Is the page showing our sample, or the author's writing? Rewriting content
   on their behalf — following a language switch, undoing back to a sample —
   turns on this one question, and the form answers it: read back and compared
   with the baseline captured when the sample was put there. personalDraft is
   the second, coarser signal, true from the first keystroke and from a
   restored draft, and it carries the moment before there is a baseline worth
   comparing against. Every editable control in the studio is inside
   #invitation-form, so a false personalDraft really does mean nobody has
   typed anything. */
const showsUntouchedSample = () =>
  !personalDraft || !PresetApplication.isDirty(getFormData(), state.appliedBaseline);

/* Rewrites the sample on the page in the studio's current language, from the
   active design's own localized preset — and from the starting sample for a
   design the catalog no longer carries, which is all a draft on a retired
   design has left to fall back to. preserveContent: false is the whole point:
   the words are ours to replace. prepare still carries the author's map
   service across, because that was their choice and not a template's look.

   Whether the words ARE ours is the caller's question, and there are two
   callers asking it of the same content for the same reason: a language
   switch while the studio is open, and a draft restored into a studio
   speaking a different language than the one it was written in. Returns false
   when there is nothing to rebuild from, which is the caller's cue to leave
   the content where it is. */
const relocalizeSample = () => {
  const activePreset = TemplateCatalog.getPreset(state.catalog, state.activeTemplate);
  if (activePreset) {
    const { next } = PresetApplication.prepare({
      current: getFormData(),
      preset: activePreset,
      preserveContent: false,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    });
    state.invitation = next;
  } else if (state.localizedDefault) {
    state.invitation = InvitationCore.normalizeInvitation({
      ...state.localizedDefault,
      mapProvider: defaultMapProvider(),
      templateId: state.activeTemplate,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    });
  } else {
    return false;
  }
  fillForm(state.invitation);
  captureAppliedBaseline({ isSample: true });
  markContentLanguage();
  return true;
};

const applyPendingTemplate = () => {
  if (hasPendingEditorOperation()) return;
  const preset = TemplateCatalog.getPreset(state.catalog, state.pendingTemplateId);
  if (!preset) return;

  const current = getFormData();
  const untouchedSample = showsUntouchedSample();
  /* Deliberately more cautious than showsUntouchedSample(): losing what the
     author wrote is the one unrecoverable outcome here, so content is carried
     into the new design unless the page still reads exactly as a sample put
     there in this session. A sample carried along would dress a wedding design
     in anniversary words. */
  const preserveContent = !state.baselineIsSample || PresetApplication.isDirty(current, state.appliedBaseline);

  try {
    const { previous, next } = PresetApplication.prepare({
      current,
      preset,
      preserveContent,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    });
    state.undoSnapshot = previous;
    // Undo has to know what it would be putting back, and it cannot ask
    // later: by then the baseline belongs to the design just applied.
    state.undoSampleLanguage = untouchedSample ? I18n?.getLanguage?.() ?? null : null;
    state.undoContentLanguage = state.contentLanguage;
    state.undoBaselineIsSample = !preserveContent;
    state.invitation = next;
    state.activeTemplate = next.templateId;
    state.activeOccasion = TemplateCatalog.getOccasionForTemplate(state.catalog, next.templateId);
    state.pendingTemplateId = next.templateId;
    fillForm(next);
    captureAppliedBaseline({ isSample: !preserveContent });
    /* Only when the words changed. A preserved content apply carries the
       author's document into a new design untouched, and a design is not a
       language. */
    if (!preserveContent) markContentLanguage();
    renderTemplates();
    renderPreview();
    personalDraft = true;
    trackAnalytics("template_selected", {}, `template:${state.activeTemplate}`);
    setStudioStage('edit');
    return true;
  } catch (error) {
    // A preset the catalog accepted but prepare could not apply is a bug in
    // the catalog, and the author is the last person able to diagnose it.
    reportFault("template_apply", error);
    dom.saveStatus.textContent = t("gallery.applyFailed");
  }
};

/* Undo puts the draft back as it stood before the apply — with the one
   exception a language switch has, and for the same reason. A pre-apply
   sample was our writing, and the studio may have changed language since;
   handing that snapshot back verbatim is how Korean sample text returns under
   English chrome. So an untouched sample is rebuilt from the active catalog's
   preset for the design it belonged to, while anything the author wrote comes
   back exactly as they left it, because that is their document. */
const undoTemplateApplication = () => {
  if (hasPendingEditorOperation() || !state.undoSnapshot) return;
  const previous = PresetApplication.snapshot(state.undoSnapshot);
  const staleSample = Boolean(state.undoSampleLanguage)
    && state.undoSampleLanguage !== (I18n?.getLanguage?.() ?? null);
  const preset = staleSample ? TemplateCatalog.getPreset(state.catalog, previous.templateId) : null;
  const restored = preset
    ? PresetApplication.prepare({
      current: previous,
      preset,
      preserveContent: false,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    }).next
    : previous;
  state.undoSnapshot = null;
  state.undoSampleLanguage = null;
  // Whatever undo put back, it is those words the content language describes:
  // a rebuilt sample speaks the studio's language, the author's document the
  // language it was theirs in before the apply.
  state.contentLanguage = preset ? I18n?.getLanguage?.() ?? state.contentLanguage : state.undoContentLanguage;
  state.undoContentLanguage = null;
  state.invitation = restored;
  state.activeTemplate = restored.templateId;
  state.activeOccasion = TemplateCatalog.getOccasionForTemplate(state.catalog, restored.templateId);
  state.pendingTemplateId = restored.templateId;
  fillForm(restored);
  captureAppliedBaseline({ isSample: state.undoBaselineIsSample });
  renderTemplates();
  renderPreview();
  focusPresetCard(restored.templateId);
};

/* Beside the desktop gallery's cards sits the selected design at full size: the
   sample while it is only being considered, the author's own draft once the
   design is theirs. */
const showsPendingSample = () => document.body.dataset.studioStage === "gallery"
  && Boolean(state.pendingTemplateId)
  && (!personalDraft || state.pendingTemplateId !== state.activeTemplate);

const renderGalleryPreview = () => {
  if (showsPendingSample()) renderSamplePreview({ reveal: false });
  else if (state.pendingTemplateId) renderPreview();
};

const renderPreview = () => {
  syncMapSettingsVisibility();
  state.invitation = getFormData();
  saveDraft();
  document.body.dataset.template = state.activeTemplate;
  document.body.dataset.particle = state.invitation.particleEffect;
  applyPreviewPalette(state.invitation);
  updatePreviewMarkup(InvitationCore.renderInvitationBody(state.invitation, studioChrome()));
  previewRenderId += 1;
  clearTimeout(previewMapTimer);
  previewMapTimer = setTimeout(() => mountPreviewMaps(previewRenderId), 180);
};

const playPreviewIntro = () => {
  if (!previewHost) return;
  const invitation = getFormData();
  InvitationIntro.play(previewHost, invitation, { preview: true });
};

const renderSaved = () => {
  if (!state.saved.length) {
    dom.savedList.innerHTML = `
      <div class="library-empty">
        ${LIBRARY_EMPTY_ENVELOPE_SVG}
        <p class="library-empty-title">${escapeHtml(t("library.emptyTitle"))}</p>
        <p class="library-empty-body">${escapeHtml(t("library.emptyBody"))}</p>
        <button type="button" class="library-empty-start" data-action="start-new">${escapeHtml(t("library.startNew"))}</button>
      </div>
    `;
    return;
  }

  dom.savedList.innerHTML = state.saved.map((item) => `
    <article class="saved-item">
      <div class="saved-thumbnail" data-saved-thumbnail data-id="${escapeHtml(item.id)}" role="img" aria-label="${escapeHtml(t("library.thumbnailAlt", { title: item.title }))}"></div>
      <div class="saved-item-copy">
        <strong>${escapeHtml(item.title)}</strong>
        <div class="saved-item-meta">
          <span class="saved-source">${escapeHtml(t(item.source === "upload" ? "library.sourceUpload" : "library.sourceGenerated"))}</span>
          <time datetime="${escapeHtml(item.createdAt)}">${escapeHtml(formatSavedDate(item.createdAt))}</time>
        </div>
      </div>
      <div class="saved-actions">
        <button type="button" data-action="open" data-id="${escapeHtml(item.id)}">${escapeHtml(t("library.open"))}</button>
        <button type="button" data-action="download" data-id="${escapeHtml(item.id)}">${escapeHtml(t("library.download"))}</button>
        <button type="button" data-action="delete" data-id="${escapeHtml(item.id)}">${escapeHtml(t("library.remove"))}</button>
      </div>
    </article>
  `).join("");
  fillSavedThumbnails();
};

/* A library card used to be a title and a date, so two invitations with the
   same title were indistinguishable. Each card now shows the invitation it
   holds, rendered the way a gallery card is: the hero only, scaled down,
   inert. Parsing a stored file is not free — it may carry photos — so it
   happens when the card comes into view, and the markup is kept per id. */
const savedThumbnailMarkup = new Map();

const savedThumbnailFor = (item) => {
  if (savedThumbnailMarkup.has(item.id)) return savedThumbnailMarkup.get(item.id);
  let markup = "";
  try {
    const invitation = parseInvitationHtml(item.html);
    markup = heroThumbnailMarkup({ ...invitation, particleEffect: "none", introEffect: "none", mapEnabled: false });
  } catch (error) {
    // The card survives without its picture, but a stored file this studio
    // wrote and can no longer parse is worth knowing about.
    reportFault("library_thumbnail", error);
    markup = "";
  }
  savedThumbnailMarkup.set(item.id, markup);
  return markup;
};

const fillSavedThumbnail = (viewport) => {
  if (!viewport || viewport.dataset?.filled === "true") return;
  const item = state.saved.find((saved) => saved.id === viewport.dataset?.id);
  if (!item) return;
  const markup = savedThumbnailFor(item);
  viewport.dataset.filled = "true";
  if (!markup) return;
  viewport.innerHTML = markup;
  // Once now, and once after layout has measured the hero it just received.
  scaleThumbnail(viewport);
  setTimeout(() => scaleThumbnail(viewport), 0);
};

/* Filled a few at a time rather than all at once: a stored invitation may
   carry photos, and parsing twenty of them in one go would stall the frame the
   library just painted. The library holds at most MAX_SAVED cards, so there is
   no need for viewport tracking — and IntersectionObserver never fires in a
   backgrounded tab, which would leave the cards blank exactly where this was
   hardest to notice. */
const fillSavedThumbnails = () => {
  const found = dom.savedList?.querySelectorAll?.("[data-saved-thumbnail]");
  const viewports = found ? [...found] : [];
  if (!viewports.length) return;
  let index = 0;
  const step = () => {
    const slice = viewports.slice(index, index + 3);
    if (!slice.length) return;
    slice.forEach(fillSavedThumbnail);
    index += slice.length;
    setTimeout(step, 0);
  };
  step();
};

const refreshSaved = async () => {
  const records = await InvitationStorage.list();
  state.saved = records.slice(0, MAX_SAVED);
  renderSaved();
  return state.saved;
};

const compareSavedRecords = (left, right) => {
  const leftTime = Date.parse(String(left?.createdAt || ""));
  const rightTime = Date.parse(String(right?.createdAt || ""));
  const safeLeftTime = Number.isFinite(leftTime) ? leftTime : Number.NEGATIVE_INFINITY;
  const safeRightTime = Number.isFinite(rightTime) ? rightTime : Number.NEGATIVE_INFINITY;
  return safeRightTime - safeLeftTime || String(left?.id || "").localeCompare(String(right?.id || ""));
};

const upsertSavedState = (record) => {
  const records = [record, ...state.saved.filter((saved) => saved.id !== record.id)].sort(compareSavedRecords);
  state.saved = records.slice(0, MAX_SAVED);
  if (!state.saved.some((saved) => saved.id === record.id)) {
    state.saved[state.saved.length - 1] = record;
  }
  renderSaved();
};

const removeSavedState = (id) => {
  state.saved = state.saved.filter((saved) => saved.id !== id);
  renderSaved();
};

const enforceSavedLimit = async (protectedId = null) => {
  const records = await InvitationStorage.list();
  if (records.length <= MAX_SAVED) return records;

  const retained = records.slice(0, MAX_SAVED);
  const protectedRecord = protectedId
    ? records.find((record) => record.id === protectedId)
    : null;
  if (protectedRecord && !retained.some((record) => record.id === protectedId)) {
    retained[retained.length - 1] = protectedRecord;
  }

  const retainedIds = new Set(retained.map((record) => record.id));
  for (const record of records) {
    if (!retainedIds.has(record.id)) await InvitationStorage.remove(record.id);
  }
  return retained;
};

const synchronizeSaved = async (protectedId = null) => {
  try {
    await enforceSavedLimit(protectedId);
    await refreshSaved();
    return true;
  } catch (error) {
    // The caller turns this into "saved, but the library could not tidy up",
    // which tells the author what to expect but nothing about why.
    reportFault("library_sync", error);
    return false;
  }
};

const saveRecord = async (record) => {
  await InvitationStorage.put(record);
  upsertSavedState(record);
  return {
    record,
    synchronized: await synchronizeSaved(record.id)
  };
};

const validateForExport = () => {
  syncMapSettingsVisibility();
  const invalidField = dom.form.querySelector(":invalid");
  if (!invalidField) return true;
  setStudioStage('edit', { moveFocus: false });

  const card = invalidField.closest("[data-item-card]");
  if (card) setItemExpanded(card, true);
  const group = invalidField.closest("details");
  if (group) group.open = true;
  invalidField.reportValidity();
  invalidField.focus();
  return false;
};

const ITEM_TYPE_LABELS = {
  course: 'content.typeCourse',
  notice: 'content.typeNotice',
  profile: 'content.typeProfile',
  link: 'content.typeLink',
  family: 'content.typeFamily'
};
const SAMPLE_FIELD_LABELS = {
  title: 'editor.title',
  subtitle: 'editor.subtitle',
  dateTime: 'editor.dateTime',
  location: 'editor.location',
  host: 'editor.host',
  message: 'editor.message'
};

const loadSampleTexts = async () => {
  const language = I18n?.getLanguage?.() ?? null;
  const written = state.contentLanguage;
  if (!written || written === language || !state.rawData) {
    return PresetApplication.collectSampleTexts([...state.templates, { defaults: state.localizedDefault }]);
  }
  const data = localizeCatalogData(state.rawData, await loadContentOverlay(written));
  return PresetApplication.collectSampleTexts([
    ...TemplateCatalog.normalizeCatalog(data).templates,
    { defaults: data.defaultInvitation }
  ]);
};

/* Text we wrote as a sample goes out to guests as the author's own words, so
   whatever still reads exactly like a sample is listed before it leaves. */
const confirmSampleContent = async () => {
  const invitation = getFormData();
  // confirmReplyContact asks about this one itself.
  const unreachable = findUnreachableReplyItem(invitation);
  const choices = PresetApplication.findSampleContent(invitation, await loadSampleTexts())
    .filter(({ itemId }) => !itemId || itemId !== unreachable?.id)
    .map(({ field, itemId, itemType, text }) => ({
      field,
      itemId,
      value: text,
      label: t(field ? SAMPLE_FIELD_LABELS[field] : ITEM_TYPE_LABELS[itemType]),
      text: field === 'dateTime' ? I18n?.formatSampleDate?.(text) || text : text
    }));
  if (!choices.length) return true;
  const answer = await askInPage({
    question: t('finish.confirmSample'),
    acceptLabel: t('finish.confirmReplyContinue'),
    choices
  });
  if (typeof answer === 'boolean') return answer;

  setStudioStage('edit', { moveFocus: false });
  const card = answer.itemId ? findItemCard(answer.itemId) : null;
  if (card) setItemExpanded(card, true);
  const control = card
    ? [...card.querySelectorAll('input, textarea')].find((input) => input.value.trim() === answer.value)
    : dom.form.elements[answer.field];
  const group = (control || card)?.closest('details');
  if (group) group.open = true;
  control?.focus();
  control?.scrollIntoView?.({ block: 'center' });
  return false;
};

const findUnreachableReplyItem = (invitation) => {
  // The vocabulary that marks an item as asking for a reply is language-
  // specific — an English author writes "RSVP" or "Reply", never "회신" — so
  // the pattern comes from the dictionary rather than being hard-coded here.
  const replyWords = new RegExp(t('finish.replyContactPattern'), 'i');
  return invitation.items.find((entry) => entry.type === 'link'
    && replyWords.test(`${entry.label} ${entry.value}`)
    && !entry.url && !/(?:\b0[1-9]\d?[ -]?\d{3,4}[ -]?\d{4}\b|\+[1-9][\d ()-]{7,}\d\b|[^\s@]+@[^\s@]+\.[^\s@]+)/.test(entry.value));
};

const confirmReplyContact = async (questionKey = 'finish.confirmReplyContact') => {
  const item = findUnreachableReplyItem(getFormData());
  if (!item) return true;
  const proceed = await askInPage({
    question: t(questionKey),
    acceptLabel: t('finish.confirmReplyContinue')
  });
  if (proceed) return true;
  // moveFocus:false — the field the author has to fix is about to take focus
  // below, and the stage heading must not take it first.
  setStudioStage('edit', { moveFocus: false });
  const card = findItemCard(item.id);
  if (card) {
    const group = card.closest('details');
    if (group) group.open = true;
    setItemExpanded(card, true);
    card.querySelector('[data-link-field="url"]').focus();
  }
  return false;
};

/* A file the author keeps has to open with no network, so its picture must be
   inside it. The studio itself only carries the art index (file names), so the
   one image this invitation uses is fetched and inlined here, the moment
   before a portable file is written. That is about 75KB for the one design
   rather than the ~900KB every design used to cost on the way in.

   A failure is not fatal: the document still names the picture by URL, so it
   renders anywhere with a network, which is where it was about to be read
   anyway. */
const portableArtFor = async (invitation) => {
  const url = window.TemplateArtIndex?.getUrl?.(invitation?.templateId);
  if (!url || invitation?.heroImage?.src || typeof fetch !== "function") return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const portableOptions = async (invitation, options) => {
  const artSrc = await portableArtFor(invitation);
  return artSrc ? { ...options, artSrc } : options;
};

const downloadHtml = (html, title) => {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${sanitizeFilename(title)}.html`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const normalizeCreatedAt = (value) => {
  const timestamp = Date.parse(String(value || ""));
  return new Date(Number.isFinite(timestamp) ? timestamp : Date.now()).toISOString();
};

const makeSavedItem = (html, title, source = "generated", legacy = {}) => ({
  id: typeof legacy.id === "string" && legacy.id.trim()
    ? legacy.id
    : createItemId("invitation"),
  title: title || t("library.untitled"),
  createdAt: normalizeCreatedAt(legacy.createdAt),
  source: source === "upload" ? "upload" : "generated",
  html
});

/* Whether the library already holds this record. Asked of the store rather
   than of state.saved: this runs on boot, before the library has been read. */
const findMigratedRecord = async (id) => {
  const key = typeof id === "string" ? id.trim() : "";
  if (!key) return null;
  try {
    return await InvitationStorage.get?.(key) || null;
  } catch (error) {
    reportFault("library_migration", error);
    return null;
  }
};

const migrateLegacySaved = async () => {
  let remaining;
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return { migrated: 0, retained: 0 };
    const reservedIds = new Set(parsed.flatMap((legacyItem) => {
      const id = legacyItem && typeof legacyItem === "object" && !Array.isArray(legacyItem)
        ? String(legacyItem.id || "").trim()
        : "";
      return id ? [id] : [];
    }));
    const usedIds = new Set();
    remaining = parsed.map((legacyItem) => {
      if (!legacyItem || typeof legacyItem !== "object" || Array.isArray(legacyItem)) return legacyItem;

      const requestedId = typeof legacyItem.id === "string" ? legacyItem.id.trim() : "";
      const usesRequestedId = requestedId && !usedIds.has(requestedId);
      let id = usesRequestedId ? requestedId : createItemId("invitation");
      while (usedIds.has(id) || (!usesRequestedId && reservedIds.has(id))) id = createItemId("invitation");
      usedIds.add(id);
      return legacyItem.id === id ? legacyItem : { ...legacyItem, id };
    });

    if (remaining.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
  } catch {
    return { checkpointed: false, migrated: 0, retained: remaining?.length || 0, synchronized: true };
  }

  let migrated = 0;
  let failed = 0;
  let synchronized = true;
  for (const legacyItem of [...remaining]) {
    const occurrenceIndex = remaining.indexOf(legacyItem);
    if (occurrenceIndex < 0 || !legacyItem || typeof legacyItem.html !== "string") continue;

    /* A record already in the library is done, however this list still reads:
       a previous run wrote it and then failed to prune the list. Rebuilding it
       from the legacy HTML would undo everything the author has changed since,
       every boot, silently — so it is pruned here rather than re-migrated. */
    let record = await findMigratedRecord(legacyItem.id);
    if (!record) {
      try {
        const invitation = parseInvitationHtml(legacyItem.html);
        const rebuiltHtml = InvitationCore.buildStandaloneHtml(
          invitation,
          await portableOptions(invitation, standaloneOptionsFor(legacyItem.html))
        );
        const source = legacyItem.source === "upload" ? "upload" : "generated";
        record = makeSavedItem(rebuiltHtml, invitation.title, source, legacyItem);
        await InvitationStorage.put(record);
        upsertSavedState(record);
      } catch (error) {
        // The record stays on the legacy list, untouched and re-tryable. What
        // it must not be is invisible: boot says how many were left behind.
        reportFault("library_migration", error);
        failed += 1;
        continue;
      }
    }

    remaining.splice(occurrenceIndex, 1);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
      migrated += 1;
    } catch (error) {
      reportFault("library_migration", error);
      remaining.splice(occurrenceIndex, 0, legacyItem);
      failed += 1;
      continue;
    }

    if (!await synchronizeSaved(record.id)) synchronized = false;
  }

  return { checkpointed: true, failed, migrated, retained: remaining.length, synchronized };
};

const saveCurrent = async () => {
  if (hasPendingEditorOperation()) return;
  if (!validateForExport()) return;
  saveWritePending = true;
  syncAddItemAvailability(getItemsData());
  try {
    const invitation = getFormData();
    const html = InvitationCore.buildStandaloneHtml(invitation, await portableOptions(invitation, studioChrome()));
    trackAnalyticsCompletion(invitation);
    const result = await saveRecord(makeSavedItem(html, invitation.title, "generated"));
    dom.saveStatus.textContent = t(result.synchronized ? "status.saved" : "status.savedUnsynchronized");
  } catch (error) {
    reportFault("draft_save", error);
    dom.saveStatus.textContent = t("status.saveFailed");
  } finally {
    saveWritePending = false;
    syncAddItemAvailability(getItemsData());
  }
};

const openSaved = (item) => {
  const url = `viewer.html?id=${encodeURIComponent(item.id)}`;
  window.open(url, "_blank", "noopener,noreferrer");
};

const handleSavedAction = async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  // The empty-state button has no saved item behind it — it is the way back
  // to the gallery (B-8), so it is handled before the item lookup below,
  // which every other action here needs.
  if (button.dataset.action === "start-new") {
    setStudioStage("gallery");
    return;
  }

  const item = state.saved.find((saved) => saved.id === button.dataset.id);
  if (!item) return;

  if (button.dataset.action === "open") openSaved(item);
  if (button.dataset.action === "download") {
    downloadHtml(item.html, item.title);
    // Record identity is only a local dedup key, never a transmitted property.
    trackAnalytics("html_downloaded", { template_id: undefined, occasion: undefined }, `download:library:${item.id}`);
  }
  if (button.dataset.action === "delete") {
    const confirmed = await askInPage({
      question: t("library.confirmRemove", { title: item.title }),
      acceptLabel: t("library.remove")
    });
    if (!confirmed) return;
    button.disabled = true;
    try {
      await InvitationStorage.remove(item.id);
      removeSavedState(item.id);
      let synchronized = true;
      try {
        await refreshSaved();
      } catch (error) {
        reportFault("library_refresh", error);
        synchronized = false;
      }
      dom.uploadStatus.textContent = t(synchronized ? "status.removed" : "status.removedUnsynchronized");
    } catch (error) {
      reportFault("library_remove", error);
      dom.uploadStatus.textContent = t("status.removeFailed");
    } finally {
      button.disabled = false;
    }
  }
};

const registerUploadedHtml = async (file) => {
  if (!file) return;
  dom.uploadStatus.textContent = "";

  if (file.size > MAX_UPLOAD_BYTES) {
    dom.uploadStatus.textContent = t("status.uploadTooLarge");
    dom.upload.value = "";
    return;
  }

  dom.upload.disabled = true;
  let parsedSuccessfully = false;
  try {
    const html = await file.text();
    const invitation = parseInvitationHtml(html);
    const rebuiltHtml = InvitationCore.buildStandaloneHtml(
      invitation,
      await portableOptions(invitation, standaloneOptionsFor(html))
    );
    parsedSuccessfully = true;
    const result = await saveRecord(makeSavedItem(rebuiltHtml, invitation.title, "upload"));
    dom.uploadStatus.textContent = t(result.synchronized ? "status.uploaded" : "status.uploadedUnsynchronized");
  } catch (error) {
    // Two different failures reach here — a file this studio cannot read, and
    // a store that would not take one it could — and the author is told which.
    reportFault("library_upload", error);
    dom.uploadStatus.textContent = t(parsedSuccessfully ? "status.saveFailed" : "status.uploadUnsupported");
  } finally {
    dom.upload.value = "";
    dom.upload.disabled = false;
  }
};

const getOpenItemId = () => dom.contentEditor.querySelector(".content-item-card.is-open")?.dataset.itemId || null;

const getFocusedItemContext = () => {
  const activeElement = document.activeElement;
  const card = activeElement?.closest?.("[data-item-card]");
  if (!card || !dom.contentEditor.contains(card)) return null;

  let selector = null;
  if (activeElement.matches("[data-toggle-item]")) selector = "[data-toggle-item]";
  if (activeElement.matches("[data-item-menu-button]")) selector = "[data-item-menu-button]";
  if (activeElement.dataset.itemAction) selector = `[data-item-action="${activeElement.dataset.itemAction}"]`;
  if (activeElement.dataset.courseField) selector = `[data-course-field="${activeElement.dataset.courseField}"]`;
  if (activeElement.dataset.photoField) selector = `[data-photo-field="${activeElement.dataset.photoField}"]`;
  if (activeElement.dataset.noticeField) selector = `[data-notice-field="${activeElement.dataset.noticeField}"]`;
  if (activeElement.dataset.profileField) selector = `[data-profile-field="${activeElement.dataset.profileField}"]`;
  if (activeElement.dataset.linkField) selector = `[data-link-field="${activeElement.dataset.linkField}"]`;
  if (activeElement.dataset.familyField) selector = `[data-family-field="${activeElement.dataset.familyField}"]`;
  if (activeElement.dataset.accountField) selector = `[data-account-field="${activeElement.dataset.accountField}"]`;
  return selector ? { itemId: card.dataset.itemId, selector } : null;
};

const focusItemControl = (itemId, selector = "[data-toggle-item]") => {
  const control = findItemCard(itemId)?.querySelector(selector);
  if (!control) return false;
  control.focus();
  return true;
};

const commitItemMove = (fromIndex, toIndex, focusSelector = "[data-toggle-item]") => {
  const items = getItemsData();
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length || fromIndex === toIndex) {
    return null;
  }

  const openId = getOpenItemId();
  const movedId = items[fromIndex].id;
  const movedItems = ContentOrder.move(items, fromIndex, toIndex);
  const previousPositions = captureItemPositions();
  renderContentEditor(movedItems, openId);
  animateItemReorder(previousPositions);
  markAnalyticsEdit();
  renderPreview();
  focusItemControl(movedId, focusSelector);
  return movedId;
};

const mergeCompressedPhotos = (currentItems, compressedPhotos) => {
  const items = currentItems.slice();
  const committed = [];
  const skipped = [];
  let photoCount = items.filter((item) => item.type === "photo").length;

  for (const result of compressedPhotos) {
    if (items.length >= InvitationCore.MAX_ITEMS) {
      skipped.push({ ...result, reason: "items" });
      continue;
    }
    if (photoCount >= InvitationCore.MAX_PHOTOS) {
      skipped.push({ ...result, reason: "photos" });
      continue;
    }
    items.push(result.item);
    photoCount += 1;
    committed.push(result);
  }

  return { committed, items, skipped };
};

const getAvailablePhotoCapacity = () => {
  const items = getItemsData();
  const photoCount = items.filter((item) => item.type === "photo").length;
  return Math.max(0, Math.min(
    InvitationCore.MAX_ITEMS - items.length,
    InvitationCore.MAX_PHOTOS - photoCount
  ));
};

const handlePhotoSelection = async () => {
  const files = [...dom.photoInput.files];
  if (hasPendingEditorOperation()) {
    dom.photoInput.value = "";
    return;
  }

  const availableCapacity = getAvailablePhotoCapacity();
  const compressedPhotos = [];
  const statuses = Array(files.length).fill("");

  photoSelectionPending = true;
  syncAddItemAvailability(getItemsData());
  try {
    for (const [index, file] of files.entries()) {
      if (compressedPhotos.length >= availableCapacity) {
        statuses[index] = t("content.photoOverCapacity", { file: file.name });
        continue;
      }
      dom.saveStatus.textContent = t("content.photoProcessing", { file: file.name });
      try {
        const image = await ImageTools.compress(file);
        const item = {
          id: createItemId("photo"),
          type: "photo",
          src: image.src,
          alt: "",
          caption: ""
        };
        compressedPhotos.push({ fileName: file.name, index, item });
      } catch (error) {
        statuses[index] = t("content.photoFailed", { file: file.name, reason: describeImageError(error) });
      }
    }

    const focusedItem = getFocusedItemContext();
    const openId = getOpenItemId();
    const currentItems = getItemsData();
    const result = mergeCompressedPhotos(currentItems, compressedPhotos);
    for (const committed of result.committed) {
      statuses[committed.index] = t("content.photoAdded", { file: committed.fileName });
    }
    for (const skipped of result.skipped) {
      const limit = t(skipped.reason === "items" ? "content.limitItems" : "content.limitPhotos");
      statuses[skipped.index] = t("content.photoSkipped", { file: skipped.fileName, limit });
    }

    if (result.committed.length) {
      markAnalyticsEdit();
      const firstNewId = result.committed[0].item.id;
      renderContentEditor(result.items, openId || firstNewId);
      renderPreview();
      if (!focusedItem || !focusItemControl(focusedItem.itemId, focusedItem.selector)) {
        focusItemControl(firstNewId, '[data-photo-field="caption"]');
      }
    } else {
      syncAddItemAvailability(currentItems);
    }
    dom.saveStatus.textContent = statuses.filter(Boolean).join(" ");
  } finally {
    dom.photoInput.value = "";
    photoSelectionPending = false;
    syncAddItemAvailability(getItemsData());
  }
};

const handleHeroImageSelection = async () => {
  const file = dom.heroImageInput.files?.[0];
  if (!file || hasPendingEditorOperation()) {
    dom.heroImageInput.value = "";
    return;
  }

  heroImageSelectionPending = true;
  dom.heroImageStatus.textContent = t("hero.processing", { file: file.name });
  syncAddItemAvailability(getItemsData());
  try {
    const image = await ImageTools.compress(file);
    state.heroImage = {
      src: image.src,
      ...HeroImage.normalizeCrop()
    };
    markAnalyticsEdit();
    syncHeroImageEditor();
    renderPreview();
    dom.heroImageStatus.textContent = t("hero.added", { file: file.name });
  } catch (error) {
    dom.heroImageStatus.textContent =
      t("content.photoFailed", { file: file.name, reason: describeImageError(error) });
  } finally {
    dom.heroImageInput.value = "";
    heroImageSelectionPending = false;
    syncAddItemAvailability(getItemsData());
  }
};

const updateHeroImageScale = (value) => {
  if (!state.heroImage) return;
  state.heroImage = {
    src: state.heroImage.src,
    ...HeroImage.normalizeCrop({ ...state.heroImage, scale: value })
  };
  syncHeroImageEditor();
  renderPreview();
};

const resetHeroImage = () => {
  if (!state.heroImage) return;
  markAnalyticsEdit();
  state.heroImage = { src: state.heroImage.src, ...HeroImage.normalizeCrop() };
  syncHeroImageEditor();
  renderPreview();
  dom.heroImageStatus.textContent = t("hero.wasReset");
};

const removeHeroImage = () => {
  if (!state.heroImage) return;
  markAnalyticsEdit();
  state.heroImage = null;
  syncHeroImageEditor();
  renderPreview();
  dom.heroImageStatus.textContent = t("hero.wasRemoved");
};

const beginHeroImageDrag = (event) => {
  if (!state.heroImage || event.button !== 0 || heroImageSelectionPending) return;
  event.preventDefault?.();
  try {
    dom.heroImageFrame.setPointerCapture(event.pointerId);
    heroImageDragState = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      crop: HeroImage.normalizeCrop(state.heroImage)
    };
    dom.heroImageFrame.classList.add("is-dragging");
  } catch (error) {
    reportFault("hero_image_drag", error);
    heroImageDragState = null;
  }
};

const moveHeroImageDrag = (event) => {
  if (!heroImageDragState || event.pointerId !== heroImageDragState.pointerId || !state.heroImage) return;
  event.preventDefault?.();
  const bounds = dom.heroImageFrame.getBoundingClientRect();
  const crop = HeroImage.moveByDrag(heroImageDragState.crop, {
    deltaX: event.clientX - heroImageDragState.startX,
    deltaY: event.clientY - heroImageDragState.startY,
    frameWidth: bounds.width,
    frameHeight: bounds.height
  });
  state.heroImage = { src: state.heroImage.src, ...crop };
  markAnalyticsEdit();
  syncHeroImageEditor();
  renderPreview();
};

/* #hero-image-frame is aria-describedby #hero-image-status, so that line has
   to still be true after the photo moves — by arrow key or by drag. A drag
   fires pointermove dozens of times a second and a live region read at that
   rate is unusable, so a drag says where it landed once, when it ends. */
const announceHeroImagePosition = () => {
  if (!state.heroImage) return;
  const crop = HeroImage.normalizeCrop(state.heroImage);
  dom.heroImageStatus.textContent = t("hero.movedTo", {
    x: Math.round(crop.positionX),
    y: Math.round(crop.positionY)
  });
};

const moveHeroImageByKeyboard = (event) => {
  if (!state.heroImage || heroImageSelectionPending) return;
  const directions = {
    ArrowLeft: { deltaX: -16, deltaY: 0 },
    ArrowRight: { deltaX: 16, deltaY: 0 },
    ArrowUp: { deltaX: 0, deltaY: -16 },
    ArrowDown: { deltaX: 0, deltaY: 16 }
  };
  const direction = directions[event.key];
  if (!direction) return;

  event.preventDefault?.();
  const bounds = dom.heroImageFrame.getBoundingClientRect();
  const crop = HeroImage.moveByDrag(state.heroImage, {
    ...direction,
    frameWidth: bounds.width,
    frameHeight: bounds.height
  });
  state.heroImage = { src: state.heroImage.src, ...crop };
  announceHeroImagePosition();
  markAnalyticsEdit();
  syncHeroImageEditor();
  renderPreview();
};

const finishHeroImageDrag = (event) => {
  if (!heroImageDragState || (event.pointerId !== undefined && event.pointerId !== heroImageDragState.pointerId)) return;
  const { pointerId } = heroImageDragState;
  heroImageDragState = null;
  dom.heroImageFrame.classList.remove("is-dragging");
  announceHeroImagePosition();
  try {
    if (dom.heroImageFrame.hasPointerCapture(pointerId)) dom.heroImageFrame.releasePointerCapture(pointerId);
  } catch {
    // Pointer capture can already be released when the control leaves the document.
  }
};

/* Sample content localization ----------------------------------------------
   invitation-data.json is the Korean original and the single source of
   structure. Other languages ship an overlay keyed by the same ids that
   carries only translatable leaves, so ids, course labels, effects, fonts,
   coordinates and zoom can never drift apart between languages. */
const contentOverlays = new Map();

const loadContentOverlay = async (language) => {
  if (contentOverlays.has(language)) return contentOverlays.get(language);
  // Korean is the base data and needs no overlay.
  if (language === (I18n?.DEFAULT_LANGUAGE ?? "ko")) {
    contentOverlays.set(language, null);
    return null;
  }

  let overlay = null;
  try {
    const response = await fetch(`assets/i18n/content-${language}.json`, { cache: "no-store" });
    if (response.ok) overlay = await response.json();
  } catch {
    // Samples falling back to the base language is a blemish, not a failure.
  }
  contentOverlays.set(language, overlay);
  return overlay;
};

const localizeSampleInvitation = (invitation = {}, overlay) => {
  const localized = { ...invitation };
  for (const field of ["title", "subtitle", "host", "location", "message"]) {
    if (overlay?.[field]) localized[field] = overlay[field];
  }
  /* dateTime is the language-neutral instant behind a sample. Only generated
     values are formatted: once an author types into the 일시 / Date and time
     field the invitation carries their dateLabel and no dateTime, so their
     free text survives every language switch untouched. */
  const rollForward = globalThis.PresetApplication?.upcomingSampleDateTime;
  if (invitation.dateTime && rollForward) {
    localized.dateTime = rollForward(invitation.dateTime);
  }
  const sampleDate = invitation.dateTime && I18n?.formatSampleDate(localized.dateTime);
  if (sampleDate) localized.dateLabel = sampleDate;
  localized.items = (invitation.items || []).map((item) => ({ ...item, ...(overlay?.items?.[item.id] || {}) }));
  return localized;
};

const localizeCatalogData = (data, overlay) => ({
  ...data,
  occasions: (data.occasions || []).map((occasion) => ({
    ...occasion,
    name: overlay?.occasions?.[occasion.id] || occasion.name
  })),
  templates: (data.templates || []).map((template) => {
    const localized = overlay?.templates?.[template.id];
    return {
      ...template,
      name: localized?.name || template.name,
      note: localized?.note || template.note,
      defaults: localizeSampleInvitation(template.defaults, localized?.defaults)
    };
  }),
  defaultInvitation: localizeSampleInvitation(data.defaultInvitation, overlay?.defaultInvitation)
});

// Rebuilds the gallery and the starting sample in the active language.
// Returns the localized defaultInvitation so callers can decide whether the
// author's current draft is theirs to keep or ours to replace.
const applyContentLanguage = async () => {
  const language = I18n?.getLanguage() ?? "ko";
  const data = localizeCatalogData(state.rawData || {}, await loadContentOverlay(language));
  state.catalog = TemplateCatalog.normalizeCatalog(data);
  state.templates = state.catalog.templates;
  state.localizedDefault = data.defaultInvitation;
  return data;
};

/* A design's sample as ANOTHER language's catalog would have built it. Only
   boot asks, and only about a draft that came back from a studio speaking
   that language: to know whether such a draft is still our sample, there has
   to be a sample to compare it with. The active catalog is left exactly where
   it is — the studio is not in that language now, and this is a question
   about the past. The overlay fetch is the same cached one a switch uses. */
const presetInLanguage = async (templateId, language) => {
  if (!state.rawData) return null;
  const data = localizeCatalogData(state.rawData, await loadContentOverlay(language));
  return TemplateCatalog.getPreset(TemplateCatalog.normalizeCatalog(data), templateId);
};

const loadInitialData = async () => {
  const response = await fetch("invitation-data.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  state.rawData = await response.json();
  const data = await applyContentLanguage();
  state.naverMapClientId = String(data.site?.naverMapClientId || "").trim();
  state.googleMapsApiKey = String(data.site?.googleMapsApiKey || "").trim();
  state.activeTemplate = data.site?.defaultTemplate || state.templates[0]?.id || "royal";
  state.invitation = InvitationCore.normalizeInvitation({
    ...data.defaultInvitation,
    mapProvider: defaultMapProvider(),
    naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
  });
  state.activeTemplate = state.invitation.templateId || state.activeTemplate;
  if (!TemplateCatalog.getPreset(state.catalog, state.activeTemplate)) {
    state.activeTemplate = state.templates[0]?.id || "royal";
    state.invitation = InvitationCore.normalizeInvitation({
      ...state.invitation,
      templateId: state.activeTemplate,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    });
  }
  state.activeOccasion = TemplateCatalog.getOccasionForTemplate(state.catalog, state.activeTemplate);
  state.pendingTemplateId = state.activeTemplate;
  state.undoSnapshot = null;
  state.undoSampleLanguage = null;
  state.undoContentLanguage = null;
  // The starting sample is our writing, in the language the studio opened in.
  // A restored draft overrides this with the language it was written in.
  markContentLanguage();
  // The baseline is not set here: it is read back off the form by
  // captureAppliedBaseline once init() has filled it, which is the only
  // reading an untouched sample compares equal to.
};

/* The autosaved draft, back on the page. Returns the studio language it was
   written in — the repository answers "ko" for a draft written before that
   was recorded, because there was only Korean then — or null when there is
   nothing to restore, which is also what a failed read reports: the studio
   opens on its own sample either way. */
const restoreDraft = async () => {
  try {
    const draft = await InvitationStorage.getDraft();
    if (!draft?.invitation || !TemplateCatalog.getPreset(state.catalog, draft.invitation.templateId)) return null;
    state.invitation = PresetApplication.snapshot(draft.invitation);
    state.activeTemplate = state.invitation.templateId;
    state.pendingTemplateId = state.activeTemplate;
    state.activeOccasion = TemplateCatalog.getOccasionForTemplate(state.catalog, state.activeTemplate);
    personalDraft = true;
    // The repository guarantees this is filled in, Korean for a draft written
    // before it was recorded. Nothing here re-reads the switcher: the whole
    // point is that these words predate this studio session.
    state.contentLanguage = draft.language;
    setDraftStatus('status.draftRestored');
    return draft.language || null;
  } catch (error) {
    reportFault("draft_load", error);
    setDraftStatus('status.draftUnavailable');
    return null;
  }
};

/* Boot's content step. Both paths — the starting sample and a restored draft
   — end by filling the form and taking the baseline off it, once, because
   that is the one reading an untouched sample compares equal to.

   A draft restored from a studio speaking another language gets one question
   first, and it is the same question a live language switch asks: is this
   still our sample, or has the author written in it? It cannot be put to the
   draft on its own — everything compares equal to itself — so the form is
   filled first with the sample that draft WOULD be, rebuilt from its own
   language's preset, and THAT reading becomes the baseline. An untouched
   sample then compares equal to it and is rewritten in the studio's language
   exactly as a switch would rewrite it. Anything the author wrote does not
   compare equal, and stays in the words and the language they chose. */
const restoreEditorContent = async () => {
  const draftLanguage = await restoreDraft();
  renderTemplates();

  const language = I18n?.getLanguage?.() ?? null;
  const asSavedPreset = draftLanguage && language && draftLanguage !== language
    ? await presetInLanguage(state.activeTemplate, draftLanguage)
    : null;
  if (asSavedPreset) {
    fillForm(PresetApplication.prepare({
      current: state.invitation,
      preset: asSavedPreset,
      preserveContent: false,
      naverMapClientId: state.naverMapClientId, googleMapsApiKey: state.googleMapsApiKey
    }).next);
    captureAppliedBaseline();
  }

  fillForm(state.invitation);
  if (asSavedPreset && showsUntouchedSample() && relocalizeSample()) return;
  captureAppliedBaseline({ isSample: !draftLanguage });
};

/* Where the gallery opens. An occasion page links here with ?occasion=, which
   wins over a draft for a different occasion: the draft is kept and the new
   design waits to be applied. With neither, no occasion is preselected.
   Returns whether the author should land in the gallery. */
const openRequestedGallery = () => {
  const url = globalThis.location?.href ? new URL(globalThis.location.href) : null;
  const requested = url?.searchParams.get("occasion");
  if (requested) {
    // Spent once: a later reload must not override what was chosen since.
    url.searchParams.delete("occasion");
    globalThis.history?.replaceState?.(null, "", url.pathname + url.search + url.hash);
  }
  const [preset] = TemplateCatalog.getPresetsForOccasion(state.catalog, requested);
  if (preset) {
    if (personalDraft && state.activeOccasion === requested) return false;
    state.activeOccasion = requested;
    state.pendingTemplateId = preset.id;
  } else if (personalDraft) {
    return false;
  } else {
    state.activeOccasion = "";
    state.pendingTemplateId = "";
  }
  renderTemplates();
  renderGalleryPreview();
  return true;
};

const init = async () => {
  // The landing page at "/" sends anyone who has opened the studio before
  // straight back here. This flag is the only thing it reads; it is not the
  // draft, and losing it (private mode, cleared storage) just shows the
  // landing again.
  try { localStorage.setItem("invitation-studio:visited", new Date().toISOString()); } catch { /* storage unavailable */ }
  try { window.InvitationAnalytics?.init(); } catch { /* Optional analytics. */ }
  try { window.InvitationErrorReporting?.init(); } catch { /* Optional diagnostics. */ }
  trackAnalytics("landing_viewed", {}, "landing");
  try {
    InvitationIntro.ensureStyles(document);
    TemplateRenderers.ensureStyles(document);
    populateTimeZoneSelect();
    mirrorThumbnailHeadingRules(document);
    await mountPreviewFrame();
    await loadInitialData();
    await restoreEditorContent();
    mountPublishing();
    renderPreview();
    const opensGallery = openRequestedGallery();
    if (!opensGallery) setStudioStage('edit', { moveFocus: false });
    draftReady = true;
    globalThis.history?.replaceState?.({ studioStage: document.body.dataset.studioStage }, "");
    renderSaved();

    let database;
    try {
      database = await InvitationStorage.open();
      database.close?.();
    } catch (error) {
      reportFault("storage", error);
      dom.uploadStatus.textContent = t("status.storageUnavailable");
      return;
    }

    try {
      const migration = await migrateLegacySaved();
      const synchronized = await synchronizeSaved();
      if (!migration.checkpointed) {
        dom.uploadStatus.textContent = t("status.migrationUnavailable");
      } else if (migration.failed) {
        dom.uploadStatus.textContent = t("status.migrationIncomplete");
      } else if (!synchronized) {
        dom.uploadStatus.textContent = t("status.syncIncomplete");
      }
    } catch (error) {
      reportFault("draft_save", error);
      dom.uploadStatus.textContent = t("status.syncFailed");
    }
  } catch (error) {
    reportFault("boot", error);
    /* previewHost is null until the frame has loaded, and stays null when it
       times out (see mountPreviewFrame) — which is exactly the shape of boot a
       failure is most likely to arrive in. Writing the panel only when it
       exists left a blank, inert studio saying nothing, so the message falls
       back to the section the frame sits in, and then to the page itself. */
    const host = previewHost || previewFrame?.parentElement || (previewFrame ? null : dom.preview);
    const panel = `
      <div class="error-panel">
        <strong>${escapeHtml(t("status.bootFailedTitle"))}</strong>
        <p>${escapeHtml(t("status.bootFailedBody"))}</p>
        <code>python3 -m http.server 4173</code>
      </div>
    `;
    if (host) host.innerHTML = panel;
    else document.body.insertAdjacentHTML?.("afterbegin", panel);
  }
};

dom.form.addEventListener("input", (event) => {
  personalDraft = true;
  /* An edit made while the studio is in X means the author is writing in X.
     It is the only reading available — nobody declares what language they are
     typing in — and it is the one that keeps the record honest: from here the
     draft is theirs, never retranslated, and it says so in their language. */
  markContentLanguage();
  if (event.target.type !== "file") markAnalyticsEdit();
  if (event.target === dom.heroImageScale) {
    updateHeroImageScale(event.target.value);
    return;
  }
  if (event.target.matches('[name="particleScale"], [name="particleAmount"]')) {
    syncParticleOutputs();
  }
  if (event.target.matches('[name="mapEnabled"]')) {
    pendingPreviewMapKey = event.target.checked ? "representative" : null;
  }
  if (event.target.matches('[data-course-field="mapEnabled"]')) {
    const clickedItemId = event.target.closest("[data-item-card]")?.dataset.itemId;
    const courses = getFormData().items.filter((item) => item.type === "course");
    const index = courses.findIndex((item) => item.id === clickedItemId);
    pendingPreviewMapKey = index >= 0 && courses[index].mapEnabled ? `stop-${index}` : null;
  }
  if ((event.target.matches('[name="mapUrl"]') || (event.target.matches('[name="location"]') && !dom.form.elements.mapUrl.value.trim())) && dom.form.elements.mapEnabled.checked) {
    mapLookupVersions.set("representative", (mapLookupVersions.get("representative") || 0) + 1);
    dom.form.elements.mapLatitude.value = "";
    dom.form.elements.mapLongitude.value = "";
    dom.form.querySelector("[data-map-message]").dataset.mapLookupState = "pending";
  }
  if (event.target.matches('[data-course-field="place"], [data-course-field="mapUrl"]')) {
    const card = event.target.closest("[data-item-card]");
    if (card?.querySelector('[data-course-field="mapEnabled"]').checked
      && (event.target.matches('[data-course-field="mapUrl"]') || !card.querySelector('[data-course-field="mapUrl"]').value.trim())) {
      mapLookupVersions.set(card.dataset.itemId, (mapLookupVersions.get(card.dataset.itemId) || 0) + 1);
      card.querySelector('[data-course-field="mapLatitude"]').value = "";
      card.querySelector('[data-course-field="mapLongitude"]').value = "";
      card.querySelector("[data-course-map-message]").dataset.mapLookupState = "pending";
    }
  }
  renderPreview();
  if (event.target.name === "introEffect") {
    syncIntroReplayAvailability();
    if (state.invitation.introEffect === "none") { if (previewHost) InvitationIntro.stop(previewHost); }
    else playPreviewIntro();
  }
});

dom.form.addEventListener("change", (event) => {
  /* Switching service keeps coordinates that were already found: both
     services use the same WGS84 positions, and re-geocoding a Korean venue
     name through Google could quietly move a correct pin. Only maps that are
     on but still have no position get a fresh lookup with the new service —
     the usual case is a foreign address NAVER could not find. */
  if (event.target.matches('[name="mapProvider"]')) {
    if (dom.form.elements.mapEnabled.checked && dom.form.elements.mapLatitude.value === "") {
      resolveRepresentativeMapLocation();
    }
    dom.contentEditor.querySelectorAll('[data-item-type="course"]').forEach((card) => {
      if (card.querySelector('[data-course-field="mapEnabled"]')?.checked
        && card.querySelector('[data-course-field="mapLatitude"]')?.value === "") {
        resolveCourseMapLocation(card);
      }
    });
    renderPreview();
    return;
  }
  if (event.target.matches("[data-course-label-preset]")) {
    syncCourseLabelPreset(event.target);
    renderPreview();
    return;
  }
  if (event.target.matches('[name="mapEnabled"]')) {
    if (event.target.checked) resolveRepresentativeMapLocation();
    else mapLookupVersions.set("representative", (mapLookupVersions.get("representative") || 0) + 1);
    return;
  }
  if ((event.target.matches('[name="mapUrl"]') || (event.target.matches('[name="location"]') && !dom.form.elements.mapUrl.value.trim())) && dom.form.elements.mapEnabled.checked) {
    resolveRepresentativeMapLocation();
    return;
  }

  const card = event.target.closest?.("[data-item-card]");
  if (!card) return;
  if (event.target.matches('[data-course-field="mapEnabled"]')) {
    if (event.target.checked) resolveCourseMapLocation(card);
    else mapLookupVersions.set(card.dataset.itemId, (mapLookupVersions.get(card.dataset.itemId) || 0) + 1);
  } else if (event.target.matches('[data-course-field="place"], [data-course-field="mapUrl"]')
    && card.querySelector('[data-course-field="mapEnabled"]').checked
    && (event.target.matches('[data-course-field="mapUrl"]') || !card.querySelector('[data-course-field="mapUrl"]').value.trim())) {
    resolveCourseMapLocation(card);
  }
});

const addEditableItem = (type) => {
  const items = getItemsData();
  if (items.length >= InvitationCore.MAX_ITEMS) {
    dom.saveStatus.textContent = t("content.limitReached", {
      max: InvitationCore.MAX_ITEMS,
      count: InvitationCore.MAX_ITEMS
    });
    return;
  }
  const item = createEmptyItem(type);
  if (!item) return;
  items.push(item);
  markAnalyticsEdit();
  renderContentEditor(items, item.id);
  renderPreview();
  focusItemControl(item.id, ITEM_FOCUS_SELECTORS[type]);
};

dom.addCourse.addEventListener("click", () => {
  addEditableItem("course");
});

dom.addItemButtons.forEach((button) => {
  button.addEventListener("click", () => addEditableItem(button.dataset.addItem));
});

dom.addPhoto.addEventListener("click", () => dom.photoInput.click());
dom.photoInput.addEventListener("change", handlePhotoSelection);
dom.heroImageSelect.addEventListener("click", () => dom.heroImageInput.click());
dom.heroImageInput.addEventListener("change", handleHeroImageSelection);
dom.heroImageReset.addEventListener("click", resetHeroImage);
dom.heroImageRemove.addEventListener("click", removeHeroImage);
dom.heroImageFrame.addEventListener("pointerdown", beginHeroImageDrag);
dom.heroImageFrame.addEventListener("pointermove", moveHeroImageDrag);
dom.heroImageFrame.addEventListener("pointerup", finishHeroImageDrag);
dom.heroImageFrame.addEventListener("pointercancel", finishHeroImageDrag);
dom.heroImageFrame.addEventListener("lostpointercapture", finishHeroImageDrag);
dom.heroImageFrame.addEventListener("keydown", moveHeroImageByKeyboard);

const removeItemAt = (index) => {
  const items = getItemsData();
  const item = items[index];
  if (!item) return;

  const openId = getOpenItemId();
  items.splice(index, 1);
  markAnalyticsEdit();
  const focusId = items[Math.min(index, items.length - 1)]?.id || null;
  const nextOpenId = openId === item.id
    ? focusId
    : openId;
  renderContentEditor(items, nextOpenId);
  renderPreview();
  if (!focusId || !focusItemControl(focusId)) dom.addCourse.focus();
};

dom.contentEditor.addEventListener("click", (event) => {
  const menuButton = event.target.closest("[data-item-menu-button]");
  if (menuButton) {
    const card = menuButton.closest("[data-item-card]");
    const wasOpen = isItemMenuOpen(card);
    closeItemConfirm(card);
    setItemMenuOpen(card, !wasOpen);
    return;
  }

  const toggle = event.target.closest("[data-toggle-item]");
  if (toggle) {
    const card = toggle.closest("[data-item-card]");
    closeAllItemMenus();
    setItemExpanded(card, card.querySelector("[data-item-body]").hidden);
    return;
  }

  const button = event.target.closest("[data-item-action]");
  if (!button) return;
  const card = button.closest("[data-item-card]");
  const cards = [...dom.contentEditor.querySelectorAll("[data-item-card]")];
  const index = cards.indexOf(card);
  const action = button.dataset.itemAction;

  if (action === "up" || action === "down") {
    if (button.getAttribute("aria-disabled") === "true") return;
    const toIndex = action === "up" ? index - 1 : index + 1;
    /* The menu the author reached for is gone with the old markup, so it is
       re-opened on the card in its new place: moving an item three rows up
       stays three presses rather than three round trips through the ⋯. */
    const movedId = commitItemMove(index, toIndex, `[data-item-action="${action}"]`);
    if (movedId) openItemMenuFor(movedId, `[data-item-action="${action}"]`);
    return;
  }

  if (action === "delete") {
    openItemConfirm(card, index);
    return;
  }

  if (action === "cancel-delete") {
    closeItemConfirm(card, { focusMenu: true });
    return;
  }

  if (action !== "confirm-delete") return;
  removeItemAt(index);
});

/* Escape is the studio's one dismissal gesture: it takes back the pending
   delete before it closes the menu, so the destructive state is always the
   first thing the key undoes. */
dom.contentEditor.addEventListener("keydown", (event) => {
  const card = event.target.closest?.("[data-item-card]");
  if (!card) return;

  if (event.key === "Escape") {
    if (closeItemConfirm(card, { focusMenu: true })) {
      event.preventDefault?.();
      return;
    }
    if (!isItemMenuOpen(card)) return;
    closeItemMenu(card);
    card.querySelector("[data-item-menu-button]")?.focus();
    event.preventDefault?.();
    return;
  }

  if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
  // macOS gives Option+↑/↓ to the caret inside a field, so the shortcut only
  // answers on the card's own chrome — which is where a reorder is decided.
  if (/^(?:INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName || "")) return;
  // A reorder moves the whole card, confirm row included, which would let a
  // pending delete confirmation silently vanish without the user answering
  // it. While one is open on this card, the reorder shortcut is a no-op.
  if (card.querySelector("[data-item-confirm]")?.hidden === false) return;

  const cards = [...dom.contentEditor.querySelectorAll("[data-item-card]")];
  const index = cards.indexOf(card);
  const toIndex = event.key === "ArrowUp" ? index - 1 : index + 1;
  if (index < 0 || toIndex < 0 || toIndex >= cards.length) return;
  event.preventDefault?.();
  commitItemMove(index, toIndex, getFocusedItemContext()?.selector || "[data-toggle-item]");
});

// A menu is a transient overlay: anything clicked outside it dismisses it.
document.addEventListener("click", (event) => {
  if (event.target.closest?.("[data-item-menu]")) return;
  closeAllItemMenus();
});

/* Every keystroke inside a card rewrites that card's header. This used to be
   one branch per field, each re-deriving the summary formula by hand — three
   copies of it in this file, which had to agree or the header changed as you
   typed. The header is written from the card itself now (B-8). */
dom.contentEditor.addEventListener("input", (event) => {
  const card = event.target.closest("[data-item-card]");
  if (!card) return;
  if (event.target.dataset.photoField === "alt") {
    card.querySelector("[data-photo-thumbnail]").alt = event.target.value.trim() || t("content.photoThumbnailAlt");
  }
  syncItemSummaries(card);
});


dom.occasions.addEventListener("click", (event) => {
  const button = event.target.closest("[data-occasion-id]");
  if (!button || hasPendingEditorOperation()) return;
  const presets = TemplateCatalog.getPresetsForOccasion(state.catalog, button.dataset.occasionId);
  if (!presets.length) return;
  state.activeOccasion = button.dataset.occasionId;
  state.pendingTemplateId = presets[0].id;
  renderTemplates();
  renderGalleryPreview();
});

// The phone-only fade at the row's trailing edge (studio.css) lives on a
// non-interactive overlay, not on .occasion-list itself, so it never dims a
// chip's own focus ring. This still keeps a keyboard-focused chip scrolled
// fully into view — clear of that edge — rather than relying on the browser
// to happen to land it there.
dom.occasions.addEventListener("focusin", (event) => {
  const button = event.target.closest("[data-occasion-id]");
  if (!button) return;
  button.scrollIntoView({ inline: "nearest", block: "nearest" });
});

dom.templates.addEventListener("click", (event) => {
  const button = event.target.closest("[data-template-id]");
  if (!button || hasPendingEditorOperation()) return;
  if (!setPendingTemplate(button.dataset.templateId)) return;
  renderTemplates();
  focusPresetCard(state.pendingTemplateId);
  if (!phoneViewport?.matches) {
    renderGalleryPreview();
    return;
  }
  const opened = openSampleSheet(state.pendingTemplateId);
  renderSamplePreview({ reveal: !opened });
});

// Matches the gallery.continueToEditor / gallery.apply label swap in
// syncTemplateAvailability: re-applying the design you are already on is a
// no-op the author never asked for, so it advances to the editor instead.
const applyOrContinue = () => {
  const pending = globalThis.TemplateCatalog?.getPreset?.(state.catalog, state.pendingTemplateId);
  if (pending && pending.id === state.activeTemplate) {
    if (hasPendingEditorOperation()) return undefined;
    setStudioStage('edit');
    return true;
  }
  return applyPendingTemplate();
};

dom.applyTemplate.addEventListener("click", applyOrContinue);
dom.undoTemplate.addEventListener("click", undoTemplateApplication);
dom.startTemplate.addEventListener('click', () => {
  if (!applyPendingTemplate()) return;
  const title = dom.form.querySelector('[name="title"]');
  const group = title.closest('details');
  if (group) group.open = true;
  title.focus();
  title.scrollIntoView({ block: 'center' });
});
dom.keepDraft.addEventListener('click', () => {
  if (hasPendingEditorOperation()) return;
  state.pendingTemplateId = state.activeTemplate;
  state.activeOccasion = TemplateCatalog.getOccasionForTemplate(state.catalog, state.activeTemplate);
  renderTemplates();
  dom.openDownloadDialog.focus();
});
document.querySelector('#gallery-create').addEventListener('click', () => {
  applyOrContinue();
});
document.querySelector('#gallery-back').addEventListener('click', () => {
  if (hasPendingEditorOperation()) return;
  setMobileView('editor');
});
dom.toggleTemplates.addEventListener('click', () => {
  const expanded = dom.toggleTemplates.getAttribute('aria-expanded') !== 'true';
  dom.toggleTemplates.setAttribute('aria-expanded', String(expanded));
  dom.templates.classList.toggle('is-expanded', expanded);
  dom.templates.scrollLeft = 0;
  dom.templates.scrollTop = 0;
  const count = TemplateCatalog.getPresetsForOccasion(state.catalog, state.activeOccasion).length;
  dom.toggleTemplates.textContent = expanded ? t('gallery.collapse') : t('gallery.showAllCount', { count });
});

dom.replayIntro.addEventListener("click", playPreviewIntro);

const bindDialog = (dialog, trigger) => {
  if (!dialog || !trigger) return;
  trigger.addEventListener("click", () => { dialog.showModal?.(); });
  dialog.querySelectorAll?.("[data-dialog-close]")?.forEach((button) => {
    button.addEventListener("click", () => dialog.close?.());
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close?.();
  });
  dialog.addEventListener("close", () => { trigger.focus?.(); });
};
bindDialog(dom.downloadDialog, dom.openDownloadDialog);
/* A date left in the past is the one mistake publishing cannot quietly
   absorb: expiry is extended to a week after the event date, so a past date
   gets no extension at all. Said, not enforced — the author may mean it. */
dom.openShareDialog?.addEventListener("click", () => {
  const dateTime = dom.form?.elements?.dateTime?.value || "";
  const isPast = Boolean(globalThis.PresetApplication?.isPastDateTime?.(dateTime));
  const warning = dom.shareDialog?.querySelector?.("#share-dialog-past-date");
  if (warning) warning.hidden = !isPast;
  const lasts = dom.shareDialog?.querySelector?.("#share-dialog-lasts");
  if (lasts) {
    const key = dateTime && !isPast ? "finish.shareLastsDated" : "finish.shareLastsUndated";
    lasts.dataset.i18n = key;
    lasts.textContent = t(key);
  }
});
bindDialog(dom.shareDialog, dom.openShareDialog);

/* The sheet is raised by a card tap rather than by one fixed trigger, so it
   wires its own close/apply/return-focus instead of going through bindDialog.
   Escape and the focus trap come from showModal for free. */
sampleSheet?.querySelectorAll?.('[data-sheet-close]')?.forEach((button) => {
  button.addEventListener('click', () => closeSampleSheet());
});
sampleSheet?.addEventListener('click', (event) => {
  if (event.target === sampleSheet) closeSampleSheet();
});
sampleSheet?.addEventListener("close", () => {
  const cardId = sampleSheetCardId;
  sampleSheetCardId = "";
  // A sample document left parsed in a hidden frame keeps its fonts, images
  // and palette alive for nothing; the next open rebuilds it in a tick.
  if (sampleSheetFrame) sampleSheetFrame.srcdoc = "";
  if (cardId) focusPresetCard(cardId);
});
sampleSheetApply?.addEventListener('click', () => {
  // Focus belongs in the editor the apply lands in, not back on the card.
  closeSampleSheet({ returnFocus: false });
  applyOrContinue();
});
// Rotating a tablet past 900px leaves a phone sheet on a desktop gallery that
// never needed one, and the design it was showing is already the pending one.
phoneViewport?.addEventListener?.('change', (event) => {
  if (!event.matches) closeSampleSheet({ returnFocus: false });
});

dom.download.addEventListener("click", async () => {
  if (hasPendingEditorOperation()) return;
  if (!validateForExport()) return;
  if (!await confirmSampleContent()) return;
  if (!await confirmReplyContact()) return;
  /* Inlining the art and building the document are both awaited, and an
     unhandled rejection inside a listener is invisible: the button would
     simply do nothing. Reported and said out loud, the way saveCurrent does. */
  try {
    const invitation = getFormData();
    const html = InvitationCore.buildStandaloneHtml(invitation, await portableOptions(invitation, studioChrome()));
    trackAnalyticsCompletion(invitation);
    downloadHtml(html, invitation.title);
    trackAnalytics("html_downloaded", {}, `download:editor:${analyticsPageRevision}:${state.activeTemplate}:${analyticsEditRevision}`);
  } catch (error) {
    reportFault("download", error);
    dom.saveStatus.textContent = t("status.downloadFailed");
  }
});

dom.save.addEventListener("click", saveCurrent);
dom.savedList.addEventListener("click", handleSavedAction);
dom.upload.addEventListener("change", () => registerUploadedHtml(dom.upload.files[0]));
// B-8: the bare file input is now a styled dropzone label; dragging an .html
// file onto it goes through the exact same upload path as picking one with
// the input, so there is only one place that has to parse and store it.
["dragenter", "dragover"].forEach((type) => dom.uploadDropzone.addEventListener(type, (event) => {
  event.preventDefault();
  dom.uploadDropzone.classList.add("is-dragover");
}));
["dragleave", "dragend"].forEach((type) => dom.uploadDropzone.addEventListener(type, () => {
  dom.uploadDropzone.classList.remove("is-dragover");
}));
dom.uploadDropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dom.uploadDropzone.classList.remove("is-dragover");
  const file = event.dataTransfer?.files?.[0];
  if (file) registerUploadedHtml(file);
});
dom.mobileTabs.forEach((button) => {
  button.addEventListener("pointerdown", rememberMobileViewScroll);
  button.addEventListener("click", () => setMobileView(button.dataset.mobileView));
});

document.querySelectorAll('.studio-steps button').forEach(button => button.addEventListener('click', () => setStudioStage(button.dataset.studioStage)));
document.querySelector('#review-button').addEventListener('click', () => setStudioStage('finish'));
globalThis.addEventListener?.('popstate', (event) => {
  const stage = event.state?.studioStage;
  if (!stage) return;
  // A stage cannot change under a write in progress; put the entry back.
  if (hasPendingEditorOperation()) {
    globalThis.history.pushState({ studioStage: document.body.dataset.studioStage }, "");
    return;
  }
  if (dom.confirmDialog?.open) dom.confirmDialog.close();
  setStudioStage(stage, { fromHistory: true });
});

/* Language switching ------------------------------------------------------
   Options are built from the engine's registry, so adding a language means
   adding a dictionary and a content overlay — never touching this file or
   index.html. Each language is named in its own words, because "영어" is no
   help to someone who cannot read Korean. */
const languageSelect = document.querySelector('#language-select');

const populateLanguageSwitcher = () => {
  if (!languageSelect || !I18n) return;
  languageSelect.innerHTML = I18n.getLanguages()
    .map(({ language, label }) =>
      `<option value="${escapeHtml(language)}">${escapeHtml(label)}</option>`)
    .join('');
  languageSelect.value = I18n.getLanguage();
};

/* Re-renders every surface that was built from the dictionary or the catalog.
   The rule is about authorship, not about how far the author has got:
   untouched sample content follows the language; anything the author changed
   does not. What they typed is their document, and swapping it out on a
   language change would be data loss — but a sample they have only looked at
   is still our writing, whether they are on the one the studio opened with or
   on a design they applied afterwards, and leaving that in the old language
   is how the gallery and the draft ended up disagreeing.
   "Untouched" is measured against the baseline captured when the sample was
   put on the page, so it stays true across an apply, and the sample is
   rebuilt from the ACTIVE design's own localized preset rather than the
   generic default invitation. */
const handleLanguageChange = async () => {
  if (languageSelect) languageSelect.value = I18n.getLanguage();
  syncStudioHeading();

  if (state.rawData) {
    await applyContentLanguage();
    if (!(showsUntouchedSample() && relocalizeSample())) {
      // Re-render the item cards so their field labels and placeholder
      // summaries follow the new language without touching the values.
      renderContentEditor(getItemsData(), getOpenItemId());
    }
    // The preview frame's document was seeded in the old language and only
    // ever has its body patched, so it is re-seeded here — otherwise the card
    // keeps declaring itself Korean, in <html lang> and in its baked chrome,
    // however English the words inside it now are.
    await mountPreviewFrame();
    renderTemplates();
    renderPreview();
    if (showsPendingSample()) renderGalleryPreview();
  }

  renderSaved();
  setDraftStatus(draftReady ? 'status.draftSaved' : 'status.draftKept');
};

if (I18n) {
  populateLanguageSwitcher();
  /* Nobody awaits a language change, so a rejection here used to be discarded
     by the runtime: half the studio in the new language, half in the old, and
     nothing said anywhere. */
  I18n.subscribe(() => {
    handleLanguageChange().catch((error) => {
      reportFault("language_change", error);
    });
  });
  languageSelect?.addEventListener('change', () => {
    // Persisted: this is the one signal that records a decision made here.
    I18n.setLanguage(languageSelect.value);
    trackAnalytics('language_changed', { language: I18n.getLanguage() }, `language:${I18n.getLanguage()}`);
  });
  // index.html resolves and applies the language in <head> so the document
  // never paints in the wrong one; this second pass covers the body, which
  // had not been parsed yet at that point.
  I18n.applyDom(document);
}

init();
