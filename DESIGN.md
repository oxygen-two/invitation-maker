# Design

## Source of truth
- Status: Active. Last refreshed: 2026-09-23.
- Surfaces: maker, preview, library, standalone invitation.
- Evidence: index.html, assets/studio/app.js, assets/studio/style.css, assets/invitation/template-renderers.js; approved UI/UX audit on 2026-09-07.

## Brand
- Calm, useful editor; expressive invitation designs. Keep the six birthday compositions distinct.
- Trust: visible applied state, reversible template changes, user-owned HTML.
- Avoid decorative editor chrome competing with the invitation, age-gated styles, and placeholder contact promises.

## Product goals
- Help a first-time user choose, personalize, and finish quickly; three minutes is a target, not a measured claim.
- No new server, account, RSVP collection, dependencies, or deployment in this iteration.
- Success: visible apply action, essential fields before effects, readable invitation information.

## Personas and jobs
- Personal event hosts, including women in their20s–40s, selecting by taste rather than age.
- Choose a style, enter name/date/place, optionally add photos and contact, download or save.

## Information architecture
- Invitation Studio: Design / Edit / Finish / Library navigation.
- Gallery: two columns on phones, four on desktop; selecting a card opens a full sample without changing the draft.
- Edit: essential fields first, optional effects and photos collapsed; mobile editor/preview toggle.
- Finish: invitation preview and HTML download / local library save. No simulated cloud publishing.
- Template selection → basic information → place → optional photo/style/content.
- Selecting a card does not overwrite the current draft. A visible primary action applies it.

## Design principles
- Preserve personal text, images and ordered content on design changes; use the new design's font defaults. First selection uses sample content.
- Drafts live in a separate IndexedDB store and restore on startup. Show write failures; local storage is not cloud backup. Wait for saved status before closing.
- Expose essential actions and progressively disclose decoration.
- Reuse the existing form and renderer across stages; no framework or dependency additions.

## Visual language
- Retain invitation palettes and editorial imagery. Site and studio chrome: white ground (#ffffff), near-black ink (#1f1a1c), one deep wine accent (#5a0a2b), blush tints (#faf3f5) and no illustration. The owner tried a pink peony version in 2026-12 and found it too ornate, so keep chrome restrained. Tokens live in assets/site/site.css, assets/studio/studio.css, scripts/build-error-pages.cjs, shared.html and viewer.html. Chrome CSS is not embedded in exports, and published invitations keep their own template design.
- Korean titles must not inherit English decorative italics in the new birthday designs.
- Important date/place/host text at least14px; normal information text contrast at least4.5:1.
- Keep existing radii and spacing vocabulary; compact maker header, bounded template gallery.
- No additional animation; retain reduced-motion behavior.

## Components
- Reuse template picker, existing apply/undo handlers, details groups, fixed action row, contact/link editor.
- Pending selection gets a named start button and clear explanation of the current preview.
- Template gallery can expand to show all designs; original thumbnail rendering stays canonical.

## Accessibility
- Improve verified contrast failures; this iteration does not certify full WCAG compliance.
- Preserve semantic buttons, keyboard focus, field labels, polite status messages, reduced motion.
- Editor controls should be at least44px tall where practical.

## Responsive behavior
- Verify390/768/1440px; small-screen spot check at320px.
- Mobile has compact horizontal template browsing plus all-design view, stable fixed actions and safe-area padding.
- Avoid page-level horizontal overflow and fixed controls hiding focused fields.

## Interaction states
- Loading: preserve pending image/save disabling.
- Empty: library still shows no saved invitations, no automatic writes.
- Error: invalid fields are opened and focused; preserve draft.
- Success: applied design named, undo available, save/export feedback retained.
- Pending selection: no silent download of a different highlighted design; user can explicitly keep current draft.
- Offline: standalone content remains local; external fonts/maps may need network.

## Content voice
- Korean, brief, action-oriented. Describe use cases instead of design jargon.
- Warn before export when a reply-request contact item has no contact route; allow explicit export without contact.

## Implementation constraints
- Static HTML/CSS/JS, shared canonical invitation renderer, no new dependencies.
- Preserve prior uncommitted template work and existing storage/import/export compatibility.
- Tests first for behavior; actual browser geometry, contrast and screenshot review before completion.

## Open questions
- Real novice completion time and real iOS/Android keyboard testing remain future validation work.
# Mobile polish — 2026-09-10

- Mobile gallery has a persistent selected-design label and create action, plus an explicit sample-to-gallery return action. Actions share the existing busy-state guard and template application path.
- Mobile editing uses a compact heading and hides redundant introductory copy. Maker controls use neutral/green styling independently from invitation palettes.
- Bloom body: spacious ruled sections. Cherry body: bold numbered rows. Peach body: inset stationery with centered schedule entries. Shared renderer styles also ship in standalone exports.
- Verification: 242 Node tests; browser flows at 320/390/768/1440px; 320px standalone stress cases for the three designs with long Korean titles and ten course items. Native iOS/Android keyboard, safe-area and sharing behavior still require physical-device testing.

## Error pages — 2026-09-10

- Scope: standalone 400/401/403/404/408/410/429/500/502/503/504 pages; no new server, authentication or paid platform configuration.
- Extend the studio palette (#f7f7f4 paper, #282b29 ink, #314e41 green), not invitation-specific themes. Use a static envelope illustration, large serif status number, concise Korean heading and explicit recovery actions.
- No motion, external fonts, image requests, analytics or storage reads. Inline SVG/CSS make the page independent of failing asset requests; primary navigation works without JavaScript.
- Do not imply a missing invitation is deleted, a save succeeded, support has been notified, or an authentication service exists. No automatic retries, query-string rendering or arbitrary return URLs.
- Mobile: stacked illustration/content at 700px, 48px minimum action targets, safe-area footer, test at 320/390/768/1440px.
- Root 404.html is the static missing-route fallback. Other HTTP statuses need a server/platform error integration; on the current Hobby plan, Vercel platform errors cannot be replaced by these files. Direct HTML visits are previews, not HTTP error responses.

## Social preview — 2026-09-10

- Main-site link preview uses the user-approved error-page envelope mark and Invitation Studio wordmark, warm paper and green palette, and “작은 초대, 소중한 순간.” copy.
- Static 1200×630 PNG with a centered safe composition; no private draft content or external fonts. Source: scripts/build-social-preview.cjs. Main HTML exposes Open Graph and large-image Twitter card tags before JavaScript runs.
- This is the public service card, not per-invitation publishing. Local viewer IDs and standalone exports are unchanged; per-invitation metadata needs publicly accessible published HTML and images.

## Finish-stage choices — 2026-09-11

- Finishing an invitation offers three ways to keep it. 링크로 공유 (public link) is the one filled button, because sending the invitation is what the author came to do; 파일로 저장 (HTML download) and 보관함에 저장 (local library) are quieter cards under it. (They were three equal cards until 2026-12-30, which left people unsure what to pick.)
- The download and share choices open a native `<dialog>` (`#download-dialog`, `#share-dialog`) before doing anything, because both have a consequence that is not obvious from the button label alone: the downloaded file is the copy that survives losing this browser, while a published link's *revocation* right does not — it stays tied to this browser even though the link itself outlives it. The library choice needs no such dialog because it has no such asymmetry to explain.
- Dialogs are plain `<dialog>` with `showModal()`/`close()`, closed by an explicit close button, a backdrop click, or the native Escape handling; focus returns to the triggering button on close (`bindDialog` in `assets/studio/app.js`).

## Studio preview isolation and unified stages — 2026-09-12

- The preview panel is an `<iframe>` whose `srcdoc` is generated by the same `InvitationCore.buildStandaloneHtml` call used for an actual download or publish, not markup injected into the studio page. Two reasons: the invitation's own `<h1>`/`<header>` no longer appear in the studio document's own heading outline (they used to, which broke the page's accessibility structure), and the preview can no longer visually drift from what a guest actually receives, because it now literally is that document.
- The preview column is sticky (`position: sticky`, full viewport height minus the top bar) during the edit and finish stages, so it stays visible while a long form scrolls.
- The gallery/edit/finish stages share one alignment and grid structure (`body[data-studio-stage="..."]` selectors in `assets/studio/studio.css`) instead of each stage having its own bespoke layout, so switching stages no longer reflows unrelated panels.
- The language switcher (`#language-select`) lives in the top bar, clear of the three-stage nav, sized for touch.

## Landing and guide — 2026-09-18

- Entry policy: `/` is state-aware — a browser that has never opened the studio sees the landing, one that has is sent straight to `/studio` (query string preserved) via an inline pre-stylesheet script guarded by `try/catch`. `/welcome` is the same document without that branch, so the studio footer's "소개" link and any shared "revisit the landing" copy stay true even for returning users.
- Palette reuse: the landing/guide chrome (`assets/site/site.css`) reuses the error-page and social-card palette — paper `#f7f7f4`, ink `#282b29`, green `#314e41`, muted `#59645e`, line `#dce1d8` — deliberately kept independent of `assets/studio/studio.css` so no invitation palette leaks into site chrome.
- No external fonts: system font stack only, matching the studio and error pages; only the invitation designs themselves carry custom typography, and that lives inside the screenshots.
- Static screenshots come from the studio itself: `scripts/build-site-media.cjs` drives the real `/studio` with Playwright and captures the gallery/edit/finish stages and the six design cards, so the guide and landing can never show chrome the studio doesn't actually have. Re-run this script (and `--check`) whenever studio chrome changes.
- The guide's "내 데이터는 어디에" (`#data`) section is the honest answer to the audit's A-8 finding (no data-handling explanation existed): what stays local, what reaches the server, and the same 7/30-day expiry and 2MB limits already enforced in `server/config/publishing.cjs`, stated as fact rather than as a policy document.

## Site polish — 2026-09-18

- Every `<section>` h2 on both pages now carries an `.eyebrow` label above it, the same 11px/2.2px-tracked green style the error pages already use — the two chrome surfaces now share one section grammar instead of the guide/landing headings standing alone.
- The landing hero backdrop, phone tilt, and green "seal" glyph directly echo the error pages' `.halo`/envelope/seal composition, so the landing's first screen reads as the same illustrated language a visitor already saw if they ever hit a 404.
- The design gallery becomes a six-up "shelf" with alternating card heights at desktop, three-per-row at tablet, and a horizontal snap strip with a right-edge fade hint on phones. The landing page's design shelf sat outside the studio UI/UX audit's scope (that audit covered the studio, the shared viewer, and the error pages, not `index.html`), so this has no B-item of its own; the closest precedent is B-10's fade-masked occasion-chip row, whose "there's more, keep scrolling" pattern this reuses for the design shelf.
- The guide's finish-method table collapses into one stacked card per row below 600px, each cell labelled via a `data-label` attribute instead of forcing a cramped four-column table into a phone's width.
- No motion, no external fonts: every addition above (icons, seal, envelope mark, snap strip) is static SVG/CSS within the existing paper/ink/green palette, with `overflow-x: auto` doing all the work the strip needs.

## Global readiness — 2026-09-18

- Studio chrome token layer: `assets/studio/studio.css` declares 21 `--studio-*` custom properties on `:root` — surfaces (`--studio-paper`, `--studio-surface`, `--studio-surface-alt`, `--studio-surface-sunken`), ink (`--studio-ink`, `--studio-ink-muted`, `--studio-ink-soft`), the one accent (`--studio-accent`, `--studio-accent-deep`, `--studio-accent-ink`), lines (`--studio-line`, `--studio-line-strong`, `--studio-control-line`), focus (`--studio-focus`, `--studio-focus-ring`), the "this only lives in this browser" warning (`--studio-warn-bg`, `--studio-warn-line`, `--studio-warn-ink`), `--studio-danger` for destructive actions and nothing else, and two composited values built from the ink channel triple — `--studio-scrim` and `--studio-shadow` — for dialog backdrops and elevation. Every editor chrome component — item card meta, add-item buttons, panel eyebrows, upload labels, the hero image picker — is pinned to these tokens, never to the applied invitation's own palette variables, which now exist only inside the preview iframe's document. `html { background: var(--studio-paper) }` closes the bug where an invitation's palette painted the page background and overscroll bands.
- Mobile sample sheet: tapping a gallery card below 900px opens `#sample-sheet` (`.studio-sheet`, a `<dialog>`), a bottom sheet rendered through the same `InvitationCore.buildStandaloneHtml` path as the preview iframe, so a phone user sees the design at real size before applying it instead of a thumbnail alone. "Use this design" inside the sheet calls the existing apply handler and dismisses the sheet.
- Item cards: the header collapsed to a menu (`.content-item-menu`, ⋯ button) holding Move up / Move down / Delete, replacing a row of buttons that wrapped onto a second line on narrow cards. Delete no longer opens `window.confirm`; it swaps in an inline confirm row inside the same card.
- Single gallery CTA: the gallery's apply row is the one place that names the selected design and applies it. The former second "Apply this design" notice under the preview panel is gone; nothing else states the same fact twice.
- Library empty state: an inline SVG envelope, `library.emptyTitle` / `library.emptyBody` copy, and a `Start a new invitation` button that jumps to the gallery stage replace the bare "Nothing here yet." text.
- Phone header short status: `#draft-status` collapses to `status.draftSavedShort` ("Saved") below 900px instead of the full sentence wrapping to two lines; the full sentence stays for screen readers via `#draft-status-text`.
- Share dialog: one heading (`finish.shareTitle`) — the former nested "SHARE / Public link" heading is gone. Before publishing it shows two sentences (how long this invitation's link lasts, `finish.shareLastsDated`/`finish.shareLastsUndated`, and who can open it) and one button; the full retention rule and the revocation rule are in a disclosure below. Once published, sending the link comes first and making another link moves to the bottom. The panel offers the link, Copy, a dependency-free QR code (`assets/publishing/qr.js`, byte mode, EC level M), the system share sheet where `navigator.share` exists, and a "Copy invitation message" button.
- Date, time zone and calendar file: `studio.html` offers a real `datetime-local` input plus a time-zone select, with the old free-text `dateLabel` field collapsed behind a "Write it my own way" toggle for anyone who still wants full control of the wording. A generated date renders per the reader's own locale (`InvitationI18n.formatSampleDate`, `Intl`-backed, including `en-GB`/`en-AU` variants); a typed `dateLabel` still wins verbatim, unchanged. `InvitationCore.renderCalendarLink` adds an "Add to calendar" `.ics` download next to the date whenever `dateTime` is set.
- Dark mode: `shared.html`, `viewer.html`, `index.html`, `guide.html` and `assets/site/**` define light tokens on `:root` and override them under `prefers-color-scheme: dark` and `[data-theme="dark"]`, with a matching dark `theme-color` meta. The studio follows the same scheme since 2026-12-30: `assets/studio/studio.css` overrides its `--studio-*` tokens under `prefers-color-scheme: dark`, and anything set on the accent uses `--studio-accent-ink`. The invitation renderers and the error pages (which carry their own separate dark palette, see "Error pages" above) are deliberately untouched by this pass.
- Error pages speak the guest's language: both Korean and English copy travel inside every generated page as inline JSON (`errorPages.<status>.*` in the dictionaries), resolved client-side by the same rules as `assets/i18n/i18n.js` (`?lang`, stored choice, `navigator.languages`, default `ko`) with no network request. A visitor with JavaScript disabled still gets the Korean the markup was generated with.
- Occasion groups: every occasion carries a `group` (`celebrate` | `milestone` | `family` | `gather`); the gallery's chip rows print each group that actually has occasions, in that fixed order, with a group label above its chips. Three new occasions — baby shower (`family`), graduation (`milestone`), housewarming (`gather`) — each ship two template designs reusing existing visual families rather than inventing new ones.
- Consent banner: `assets/site/consent.js` shows an Accept / Essential-only banner (both controls 44px) until a choice is stored; product analytics (GA4, PostHog, Vercel Analytics) stay inert until the visitor accepts, while `client_error` diagnostics remain exempt as documented in `docs/analytics.md`.

## Studio accessibility conventions — 2026-09-23

- **One persistent heading.** `#studio-heading` is the studio's only `<h1>`, a sibling of `.app-shell` that no per-stage CSS rule can hide. It renders the active stage's own name from the same dictionary keys the stage nav uses and takes focus (`tabindex="-1"`, so only programmatically) on every stage change, so assistive tech always lands on a heading that matches what's now on screen. `#studio-stage-status` (`role="status"`) announces the same change politely, for a screen reader that reports a live region sooner than it reports a focus move.
- **A skip link on every page that ships one.** `.skip` is the first focusable element on the page, landing on `#main`. The consent banner deliberately inserts itself just after the skip link rather than at the top, so reaching the content is still one Tab and answering the banner is two.
- **Confirm in the page, never `window.confirm`.** Every destructive or hard-to-reverse action — deleting an item, deleting a library entry, revoking a publication, or publishing with an unreachable reply-contact — asks through a native `<dialog>` (`#confirm-dialog`, or an item card's own inline confirm row): a stated question, an accept button, and a cancel path (✕, Escape, or the backdrop) that all resolve to "no." A dialog that cannot be shown answers no by default — not being able to ask is not permission to go ahead. `window.confirm` cannot be translated or styled and, as of PR #56, is no longer used anywhere in the studio.
- **A disclosure menu, not a button row, for secondary per-item actions.** An item card's header collapses "move up / move down / delete" into one `⋯` menu (`.content-item-menu`) instead of a row of buttons that used to wrap onto a second line on narrow cards.

# Refinement pass — 2026-12-20

- Korean labels are never letter-spaced or uppercased; the tracked small-caps look stays for Latin eyebrows only.
- One filled button per screen: content adders ("+ 코스" …) are dashed outline chips, not primaries.
- Desktop preview frame is the invitation's own 430px width with a phone-like radius and shadow (no page-background bars beside the card).
- Finish choices use line SVG icons in the accent colour plus a chevron; no emoji.
- Phone editor/preview switch is a full-width segmented control; the fixed action bar uses the studio surface, not invitation cream.
- Invitations: `word-break: keep-all` across the whole card; wider than 480px the card gets 24px corners and more top/bottom room. Phones are unchanged.

# Creation flow — 2026-12-30

- An occasion page links to `/studio?occasion=<id>`; the gallery opens on that occasion. A draft for another occasion is kept until a design is applied. With no occasion and no draft, no chip is preselected and the gallery shows the first design of each occasion.
- Stages are browser history entries: Back goes finish → edit → gallery before it leaves the studio.
- Before a download or a public link, sample wording that was never changed is listed in the confirm dialog; picking an entry goes to its field. Continuing as is stays possible, because a sample sentence can be what the author means.
- A sample nobody edited is replaced when another design is applied. One edit makes the whole draft the author's, and it is carried over as before.
- Phones: the edit/preview switch is sticky on the edit stage, and the studio's bottom bar waits while the consent banner is open at 600px and below.

## Studio layout — 2026-12-30

- On a desktop the logo, the stage steps, and the draft status, guide link and language share one row (`.studio-top`). On a phone that wrapper is `display: contents`, so the steps stay a sticky row of their own.
- Each stage shows one heading. The page `h1` is visible only on 03, where nothing else names the stage.
- The desktop gallery pins the selected design at full size beside the cards, with the one apply button above it. Before a design is picked, the cards take the whole width.
- Studio text: 14px or more for anything that explains, 12px or more for labels and metadata.

## Guest invitation — 2026-12-30

- Nothing from the product sits above a guest's invitation. The expiry line is the last thing on the page, under the frame.
- A Korean title is always upright: Korean type has no italic, and a slanted one is the browser faking it. Latin titles keep the design's italic.
- 일시 / 장소 / 초대하는 사람 follow the language the invitation was built in, like the rest of its fixed wording.
- Two item types only some occasions offer (`data-occasions` in `studio.html`): `family` ("김영수 · 박미경의 아들 민준", weddings) and `account` (weddings, first birthdays, 60th and 70th birthdays). An account is folded until a guest opens it. No sample ships with an account number, because someone could send money to it.
- 하얀 편지, 은은한 가지 and 사진 한 장 are the restrained weddings: white paper, regular weight, no particles, no intro, one idea each (type, a drawn branch, a framed photograph).
- The preview frame loads every font the studio offers, so a font picked after the page opened is previewed in that font.
