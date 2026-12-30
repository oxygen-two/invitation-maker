(function exposeTemplateRenderers(root, factory) {
  const templateRenderers = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = templateRenderers;
  }

  root.TemplateRenderers = templateRenderers;
})(typeof globalThis === "object" ? globalThis : this, function createTemplateRenderers() {
  const STYLE_ID = "invitation-template-family-styles";
  const fallbackFamily = "romantic-story";
  const presetDesigns = Object.freeze({
    botanical: { ornament: "❧" },
    "midnight-cinema": { ornament: "☾", extra: '<span class="invite-hero-stub" aria-hidden="true">ⅡⅡⅠⅡⅡⅠⅡⅠⅡⅡⅠⅠⅡ</span>' },
    modern: { ornament: "◌" },
    "color-pop": { ornament: "✳" },
    royal: { ornament: "✦" },
    "memory-film": { ornament: "" },
    "black-tie": { ornament: "◆" },
    "gallery-notice": { ornament: "▰" },
    "sunny-classroom": { ornament: "☀" },
    "little-forest": { ornament: "❧" },
    wedding: { ornament: "♡" },
    "modern-vow": { ornament: "" },
    "blue-porcelain": { ornament: "古稀" },
    "peony-tribute": { ornament: "❀" },
    "red-silk": { ornament: "還甲" },
    "golden-years": { ornament: "✦" },
    "first-chapter": { ornament: "1" },
    "little-star": { ornament: "✧" },
    "cherry-muse": {
      ornament: "",
      extra: '<span class="invite-cherry-motif" aria-hidden="true"><i></i><i></i></span>'
    },
    "silver-afterglow": { ornament: "", frameClass: "invite-hero-photo-strip" },
    "peach-table": { ornament: "", frameClass: "invite-hero-table-inset" },
    "midnight-toast": {
      ornament: "",
      extra: '<span class="invite-toast-lines" aria-hidden="true"></span>'
    },
    "bloom-portrait": { ornament: "", frameClass: "invite-hero-portrait-arch" },
    "signature-birthday": {
      ornament: "",
      extra: '<span class="invite-signature-line" aria-hidden="true"></span>'
    },
    "baby-cloud": { ornament: "☁" },
    "baby-garden": { ornament: "✿" },
    "grad-cap": { ornament: "❖" },
    "grad-bold": { ornament: "✶" },
    "home-key": { ornament: "⌂" },
    "home-warm": { ornament: "" },
    "white-letter": { ornament: "" },
    "quiet-branch": {
      ornament: '<svg viewBox="0 0 120 168" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"><path d="M58 164C62 128 52 104 60 74 65 54 63 32 72 6"/><path d="M59 132C46 128 36 118 32 104 46 106 56 116 59 132ZM58 112C72 108 83 99 88 84 73 86 62 96 58 112ZM57 92C45 88 36 79 33 66 46 69 54 78 57 92ZM62 70C75 67 85 59 90 46 76 47 66 56 62 70ZM64 50C54 46 47 37 46 25 57 29 63 38 64 50ZM68 28C78 25 85 18 88 8 77 9 70 17 68 28Z"/><path d="M59 132C52 120 43 111 32 104M58 112C66 101 76 92 88 84M57 92C51 81 43 73 33 66M62 70C70 60 79 53 90 46M64 50C59 40 53 32 46 25M68 28C74 20 81 13 88 8"/></svg>'
    },
    "single-photo": { ornament: "", frameClass: "invite-hero-single-photo" }
  });

  const slot = (slots, name) => String(slots?.[name] ?? "");
  const designIdFrom = (slots) => {
    const templateId = slot(slots, "templateId");
    return Object.hasOwn(presetDesigns, templateId) ? templateId : "";
  };
  const art = (slots) => {
    const src = slot(slots, "art");
    const attributes = slot(slots, "artAttributes");
    return src ? `<img class="invite-hero-art" src="${src}" alt="" aria-hidden="true"${attributes ? ` ${attributes}` : ""}>` : "";
  };

  const article = (familyId, slots, content, designId = "") => `
      <article class="invitation-card" ${slot(slots, "articleAttributes")} data-layout-family="${familyId}"${designId ? ` data-design="${designId}"` : ""}>
        ${slot(slots, "particles")}
        ${content}
      </article>
    `;

  /* Which script the title itself is written in — not the document's language.
     A Korean document routinely carries a Latin title ("CHERRY MUSE") and an
     English one can carry a Korean title, so the wrap fallback has to key off
     the words, not off <html lang>. Marking every title, rather than only the
     four designs that once needed it for a font-style tweak, is what lets the
     fallback be scoped to Korean and nothing else. */
  const titleScript = (title) => /[\u3131-\u318e\uac00-\ud7a3]/.test(title) ? "ko" : "en";

  const hero = (slots, designId = "") => {
    const design = presetDesigns[designId];
    const title = slot(slots, "title");
    const titleScriptAttribute = ` data-title-script="${titleScript(title)}"`;
    const ornament = design?.ornament
      ? `<span class="invite-hero-ornament" aria-hidden="true">${design.ornament}</span>`
      : "";
    const image = art(slots);
    const framedImage = image && ["memory-film", "golden-years"].includes(designId)
      ? `<div class="invite-hero-photo-frame">${image}</div>`
      : image && design?.frameClass
        ? `<div class="${design.frameClass}">${image}</div>`
        : image;
    const details = design ? `
            <div class="invite-hero-details">
              <span class="invite-hero-date">${slot(slots, "dateLabel")}</span>
              <span class="invite-hero-location">${slot(slots, "location")}</span>
              <span class="invite-hero-host">${slot(slots, "host")}</span>
            </div>` : "";

    return `
        <header class="invite-hero${design ? ` invite-hero--${designId}` : ""}">
          ${framedImage}
          <div class="invite-hero-copy">
            <p class="invite-kicker">${slot(slots, "kicker")}</p>
            ${ornament}
            <h1${titleScriptAttribute}>${title}</h1>
            <p class="invite-subtitle">${slot(slots, "subtitle")}</p>
            ${details}
          </div>
          ${design?.extra || ""}
        </header>
    `;
  };

  const message = (slots) => `
        <section class="invite-section invite-message">
          <p>${slot(slots, "message")}</p>
        </section>
    `;

  const meta = (slots) => `
        <section class="invite-section invite-meta">
          ${slot(slots, "meta")}
        </section>
    `;

  const items = (slots) => `
        <section class="invite-section invite-timeline">
          ${slot(slots, "items")}
        </section>
    `;

  const renderRomanticStory = (slots) => article("romantic-story", slots, `
        ${hero(slots, designIdFrom(slots))}
        ${message(slots)}
        ${meta(slots)}
        ${items(slots)}
        ${slot(slots, "map")}
        ${slot(slots, "mapLink")}
  `, designIdFrom(slots));

  const renderCelebrationPoster = (slots) => article("celebration-poster", slots, `
        ${hero(slots, designIdFrom(slots))}
        ${meta(slots)}
        ${message(slots)}
        ${items(slots)}
        ${slot(slots, "map")}
        ${slot(slots, "mapLink")}
  `, designIdFrom(slots));

  const renderKidsStorybook = (slots) => article("kids-storybook", slots, `
        ${hero(slots, designIdFrom(slots))}
        ${message(slots)}
        ${items(slots)}
        ${meta(slots)}
        ${slot(slots, "map")}
        ${slot(slots, "mapLink")}
  `, designIdFrom(slots));

  const renderWeddingEditorial = (slots) => article("wedding-editorial", slots, `
        ${hero(slots, designIdFrom(slots))}
        ${meta(slots)}
        ${message(slots)}
        ${items(slots)}
        ${slot(slots, "map")}
        ${slot(slots, "mapLink")}
  `, designIdFrom(slots));

  const renderKoreanHeritage = (slots) => article("korean-heritage", slots, `
        ${hero(slots, designIdFrom(slots))}
        ${message(slots)}
        ${meta(slots)}
        ${items(slots)}
        ${slot(slots, "map")}
        ${slot(slots, "mapLink")}
  `, designIdFrom(slots));

  const renderers = Object.freeze({
    "romantic-story": renderRomanticStory,
    "celebration-poster": renderCelebrationPoster,
    "kids-storybook": renderKidsStorybook,
    "wedding-editorial": renderWeddingEditorial,
    "korean-heritage": renderKoreanHeritage
  });

  /* Hero titles are sized from their own box, not from the viewport.

     The card stops growing at 430px (standaloneCss caps it), so a title sized
     in `vw` kept growing after its box had stopped: at 520px and wider a
     design asking for clamp(50px,14vw,72px) put 72px of heavy uppercase into a
     350px column, and the only way the engine could fit "BIRTHDAY!" there was
     to cut it in half. Narrow screens failed for the mirror-image reason — the
     clamp's floor held the type large while the box shrank.

     Sizing in `cqi` against the hero as a container makes the ratio of type
     size to box width constant from 320px to 1440px, which is the property
     that actually matters: a word that fits at one width fits at every width.
     Each `min()` ceiling below is the size measured — by
     scripts/verify-hero-wrap.cjs, not by eye — as the largest at which the
     widest word of any shipped sample still fits that design's own title box.
     Eight ceilings came down, and that measurement is why: a 9-character
     uppercase word cannot be 58px wide inside a 350px column. Six of them are
     poster-weight titles giving up real size — cherry-muse 72 -> 55,
     signature-birthday 64 -> 55, gallery-notice 58 -> 44, grad-bold 52 -> 42,
     color-pop 54 -> 42, midnight-toast 48 -> 42 — and two are barely touched:
     silver-afterglow 54 -> 53 and bloom-portrait 54 -> 51. The other twenty-two
     designs kept the size they had. The studio hands a design switch the
     author's existing words, so a design has to hold any of them, not only the
     sample it ships with.

     The `vw` declaration in front of each `cqi` one is the fallback for
     browsers without container queries; a finished invitation travels and gets
     reopened years later, so it keeps the old behaviour rather than collapsing
     to the unstyled 39px.

     Wrapping itself is settled once, on the base rule: `keep-all` so Korean
     never breaks between syllables, `overflow-wrap:normal` so no Latin word is
     ever cut. Korean alone keeps a last resort, because an unspaced Korean run
     has no break opportunity at all and would otherwise leave the box. */
  const getStyles = () => `
    .invitation-card[data-layout-family]{--paper:#fffaf2;--ink:#2a1720;--soft:#65535a;--deep:#42101f;--mid:#7a243b;--gold:#d9ac54;--line:rgba(101,58,65,.16);--white:var(--paper);--ink-soft:var(--soft);--wine-950:var(--deep);--wine-900:var(--deep);--wine-800:var(--mid);--wine-700:var(--mid);--wine-600:var(--gold);--cream-50:var(--paper);--cream-100:#fbf1df;--gold-500:var(--gold);--gold-300:#f6dda6;--rose-100:#f5d9d5;--hero-end:var(--mid);--particle-light:#fff0ba;--particle-accent:var(--mid);--particle-alt:#4f8778;--particle-edge:rgba(66,16,31,.5);--particle-glow:rgba(255,232,157,.72);--family-pad:24px;--family-radius:8px;--family-frame:1px solid var(--line);--family-soft:rgba(255,253,249,.82);color:var(--ink);background:var(--paper)}
    .invitation-card[data-layout-family] .invite-hero{position:relative;isolation:isolate;height:auto;overflow:hidden;overflow-wrap:anywhere;container-type:inline-size}
    .invitation-card[data-layout-family] .invite-hero-art{position:absolute;z-index:0;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--hero-image-x,50%) var(--hero-image-y,50%);transform:scale(var(--hero-image-scale,1));transform-origin:var(--hero-image-x,50%) var(--hero-image-y,50%);pointer-events:none}
    .invitation-card[data-layout-family] .invite-hero::after{position:absolute;z-index:0;inset:0;background:linear-gradient(180deg,rgba(45,11,22,.08),rgba(45,11,22,.42));content:""}
    .invitation-card[data-layout-family] .invite-hero-copy{position:relative;z-index:1;min-width:0}
    .invitation-card[data-layout-family] .invite-hero h1{font-size:clamp(28px,9vw,39px);font-size:min(39px,11.8cqi);word-break:keep-all;overflow-wrap:normal}
    .invitation-card[data-layout-family] .invite-hero h1[data-title-script="ko"]{overflow-wrap:anywhere;font-style:normal}
    .invitation-card[data-layout-family] .invite-hero-ornament{display:block;margin:20px auto;color:currentColor;font-family:var(--font-en,serif);font-size:54px;line-height:1}
    .invitation-card[data-layout-family] .invite-hero-details{display:grid;gap:4px;margin-top:28px;font-size:13px;line-height:1.6}
    .invitation-card[data-layout-family] .invite-hero-date{font-weight:700;letter-spacing:.08em}
    .invitation-card[data-layout-family] .invite-hero-location,.invitation-card[data-layout-family] .invite-hero-host{opacity:.84}
    .invitation-card[data-layout-family] .invite-hero-photo-frame{position:relative;z-index:1;overflow:hidden}
    .invitation-card[data-layout-family] .invite-hero-photo-frame .invite-hero-art{position:relative;inset:auto;height:100%}
    .invitation-card[data-layout-family] .invite-hero-photo-strip,.invitation-card[data-layout-family] .invite-hero-table-inset,.invitation-card[data-layout-family] .invite-hero-portrait-arch{position:relative;z-index:1;min-width:0;overflow:hidden}
    .invitation-card[data-layout-family] .invite-hero-photo-strip .invite-hero-art,.invitation-card[data-layout-family] .invite-hero-table-inset .invite-hero-art,.invitation-card[data-layout-family] .invite-hero-portrait-arch .invite-hero-art{position:relative;inset:auto;height:100%}
    .invitation-card[data-layout-family] .invite-meta div,.invitation-card[data-layout-family] .invite-notice,.invitation-card[data-layout-family] .invite-profile,.invitation-card[data-layout-family] .invite-link-info,.invitation-card[data-layout-family] .invite-link-action{border-radius:var(--family-radius)}
    .invitation-card[data-layout-family] .invite-notice,.invitation-card[data-layout-family] .invite-profile,.invitation-card[data-layout-family] .invite-link-info,.invitation-card[data-layout-family] .invite-link-action{display:block;min-width:0;padding:16px;border:var(--family-frame);background:var(--family-soft);text-decoration:none}
    .invitation-card[data-layout-family] .invite-notice h3,.invitation-card[data-layout-family] .invite-profile h3{margin:0;font-family:var(--font-ko,serif);font-size:18px}
    .invitation-card[data-layout-family] .invite-notice p,.invitation-card[data-layout-family] .invite-profile p,.invitation-card[data-layout-family] .invite-link-info p,.invitation-card[data-layout-family] .invite-link-action p{margin:4px 0 0;color:var(--ink-soft);font-size:14px}
    .invitation-card[data-layout-family] .invite-item-eyebrow,.invitation-card[data-layout-family] .invite-profile-role{margin:0;color:var(--wine-600);font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
    .invitation-card[data-layout-family] .invite-link-info strong,.invitation-card[data-layout-family] .invite-link-action strong{display:block;color:var(--ink);font-size:16px}
    .invitation-card[data-layout-family="romantic-story"] .invite-hero{min-height:470px;align-content:end;padding-bottom:58px;text-align:center;background:linear-gradient(180deg,var(--wine-950),var(--wine-700))}
    .invitation-card[data-layout-family="romantic-story"] .invite-hero::after{background:linear-gradient(180deg,rgba(45,11,22,.06) 18%,rgba(45,11,22,.78))}
    .invitation-card[data-layout-family="romantic-story"] .invite-message{padding:34px 30px;font-size:18px;line-height:1.85}
    .invitation-card[data-layout-family="romantic-story"] .invite-timeline{gap:18px}
    .invitation-card[data-layout-family="romantic-story"] .invite-stop{padding-block:4px}
    .invitation-card[data-layout-family="romantic-story"][data-template="memory-film"] .invite-hero::after{background:linear-gradient(180deg,rgba(20,18,22,.16),rgba(20,18,22,.82))}
    .invitation-card[data-layout-family="celebration-poster"] .invite-hero{min-height:310px;align-content:end;text-align:left;background:linear-gradient(145deg,var(--wine-950),var(--wine-700) 58%,var(--gold-500))}
    .invitation-card[data-layout-family="celebration-poster"] .invite-hero::after{background:linear-gradient(90deg,rgba(255,253,249,.9) 0 46%,rgba(255,253,249,.32) 72%,rgba(45,11,22,.16))}
    .invitation-card[data-layout-family="celebration-poster"] .invite-kicker,.invitation-card[data-layout-family="celebration-poster"] .invite-subtitle,.invitation-card[data-layout-family="celebration-poster"] .invite-hero h1{color:var(--wine-950)}
    .invitation-card[data-layout-family="celebration-poster"] .invite-hero h1{font-size:clamp(30px,9vw,44px);font-size:min(44px,12.5cqi);font-style:normal;text-transform:uppercase}
    .invitation-card[data-layout-family="celebration-poster"] .invite-meta{grid-template-columns:1fr;gap:0;padding:0;border-bottom:0;background:var(--wine-950)}
    .invitation-card[data-layout-family="celebration-poster"] .invite-meta div{border-width:0 0 1px;border-radius:0;background:var(--wine-950);color:var(--cream-50)}
    .invitation-card[data-layout-family="celebration-poster"] .invite-meta span,.invitation-card[data-layout-family="celebration-poster"] .invite-meta strong,.invitation-card[data-layout-family="celebration-poster"] .invite-timezone-note,.invitation-card[data-layout-family="celebration-poster"] .invite-calendar-link{color:var(--cream-50)}
    .invitation-card[data-layout-family="celebration-poster"] .invite-timeline{gap:10px}
    .invitation-card[data-layout-family="celebration-poster"] .invite-stop,.invitation-card[data-layout-family="celebration-poster"] .invite-notice,.invitation-card[data-layout-family="celebration-poster"] .invite-profile,.invitation-card[data-layout-family="celebration-poster"] .invite-link-info,.invitation-card[data-layout-family="celebration-poster"] .invite-link-action{border:2px solid var(--wine-900);background:var(--white)}
    .invitation-card[data-layout-family="celebration-poster"] .invite-stop{padding:12px}
    .invitation-card[data-layout-family="celebration-poster"][data-template="gallery-notice"] .invite-hero::after{background:linear-gradient(90deg,rgba(248,244,236,.9) 0 40%,rgba(248,244,236,.2) 74%)}
    .invitation-card[data-layout-family="kids-storybook"]{--family-radius:8px;--family-frame:2px dashed rgba(155,61,84,.38);--family-soft:rgba(251,241,223,.72)}
    .invitation-card[data-layout-family="kids-storybook"] .invite-hero{min-height:360px;align-content:center;text-align:left;background:radial-gradient(circle at 20% 22%,var(--gold-300),transparent 24%),linear-gradient(160deg,var(--wine-700),var(--hero-end))}
    .invitation-card[data-layout-family="kids-storybook"] .invite-hero::after{background:linear-gradient(90deg,rgba(255,250,242,.92),rgba(255,250,242,.58) 62%,rgba(255,250,242,.18))}
    .invitation-card[data-layout-family="kids-storybook"] .invite-kicker,.invitation-card[data-layout-family="kids-storybook"] .invite-subtitle,.invitation-card[data-layout-family="kids-storybook"] .invite-hero h1{color:var(--wine-900)}
    .invitation-card[data-layout-family="kids-storybook"] .invite-hero h1{font-style:normal}
    .invitation-card[data-layout-family="kids-storybook"] .invite-meta{grid-template-columns:1fr 1fr}
    .invitation-card[data-layout-family="kids-storybook"] .invite-meta div:first-child{grid-column:1 / -1}
    .invitation-card[data-layout-family="kids-storybook"] .invite-stop{padding:14px;border:var(--family-frame);border-radius:var(--family-radius);background:var(--family-soft)}
    .invitation-card[data-layout-family="kids-storybook"] .invite-notice{font-size:15px;line-height:1.65}
    .invitation-card[data-layout-family="kids-storybook"][data-template="little-forest"] .invite-hero::after{background:linear-gradient(90deg,rgba(255,250,242,.86),rgba(255,250,242,.48) 64%,rgba(255,250,242,.12))}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-hero{min-height:500px;align-content:center;text-align:center;background:linear-gradient(180deg,var(--cream-100),var(--rose-100));color:var(--ink)}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-hero::after{background:linear-gradient(180deg,rgba(255,250,242,.76),rgba(255,250,242,.92))}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-kicker,.invitation-card[data-layout-family="wedding-editorial"] .invite-subtitle,.invitation-card[data-layout-family="wedding-editorial"] .invite-hero h1{color:var(--ink)}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-meta{grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;padding:0;background:var(--line)}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-meta div{border:0;border-radius:0;background:var(--cream-50);text-align:center}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-message{text-align:left}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-profile{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:start}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-profile .invite-profile-role{grid-column:1 / -1}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-stop{grid-template-columns:1fr;padding:18px 0;border-bottom:1px solid var(--line)}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-stop-number{width:auto;height:auto;place-items:start;border:0;border-radius:0;background:transparent}
    .invitation-card[data-layout-family="wedding-editorial"][data-template="modern-vow"] .invite-hero::after{background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.95))}
    .invitation-card[data-layout-family="korean-heritage"]{--family-radius:0;--family-frame:1px solid rgba(66,16,31,.24);--family-soft:rgba(255,250,242,.9)}
    .invitation-card[data-layout-family="korean-heritage"] .invite-hero{min-height:400px;text-align:center;background:linear-gradient(180deg,var(--wine-900),var(--wine-950))}
    .invitation-card[data-layout-family="korean-heritage"] .invite-hero::after{background:linear-gradient(90deg,rgba(66,16,31,.78) 0 18px,rgba(255,250,242,.86) 18px,rgba(255,250,242,.62))}
    .invitation-card[data-layout-family="korean-heritage"][data-template="blue-porcelain"] .invite-hero::after{background:linear-gradient(90deg,rgba(11,45,92,.72) 0 18px,rgba(255,255,255,.9) 18px,rgba(255,255,255,.66))}
    .invitation-card[data-layout-family="korean-heritage"] .invite-kicker,.invitation-card[data-layout-family="korean-heritage"] .invite-subtitle,.invitation-card[data-layout-family="korean-heritage"] .invite-hero h1{color:var(--wine-950)}
    .invitation-card[data-layout-family="korean-heritage"] .invite-hero h1{font-family:var(--font-ko,serif);font-style:normal}
    .invitation-card[data-layout-family="korean-heritage"] .invite-meta{gap:8px;padding-inline:30px}
    .invitation-card[data-layout-family="korean-heritage"] .invite-meta div{border-width:1px 0;border-radius:0;background:transparent;text-align:center}
    .invitation-card[data-layout-family="korean-heritage"] .invite-timeline{padding-inline:30px}
    .invitation-card[data-layout-family="korean-heritage"] .invite-stop{padding:14px 0;border-bottom:var(--family-frame)}
    .invitation-card[data-layout-family="korean-heritage"] .invite-stop-number{border-radius:0}
    .invitation-card[data-template="botanical"]{--paper:#fbfbef;--ink:#102018;--soft:#52695b;--deep:#1f3a2c;--mid:#407055;--gold:#b89d50;--line:rgba(64,112,85,.2);--cream-100:#edf1d9;--gold-300:#ead99d;--rose-100:#eef5de;--particle-alt:#ba6674}
    .invitation-card[data-template="midnight-cinema"]{--paper:#fff8ef;--ink:#20161a;--soft:#6b5458;--deep:#171a31;--mid:#555c91;--gold:#d8bd72;--line:rgba(216,189,114,.26);--cream-100:#f6e5d6;--gold-300:#f1d59c;--rose-100:#f8ddd8;--particle-alt:#6b8b7f}
    .invitation-card[data-template="modern"]{--paper:#f2e7da;--ink:#27231f;--soft:#70675e;--deep:#34302d;--mid:#8b7767;--gold:#b17846;--line:rgba(52,48,45,.18);--cream-100:#eadbca;--gold-300:#e3bd8b;--rose-100:#f0e3da;--particle-alt:#4e7a73}
    .invitation-card[data-template="color-pop"]{--paper:#fffdf7;--ink:#161b2f;--soft:#536071;--deep:#123c8d;--mid:#d4312b;--gold:#e7b900;--line:rgba(15,24,52,.2);--cream-100:#e5ef77;--gold-300:#ffe36f;--rose-100:#fff1d2;--particle-alt:#1664d8}
    .invitation-card[data-template="royal"]{--paper:#fff8ef;--ink:#2d1727;--soft:#74596a;--deep:#462b42;--mid:#79566e;--gold:#d6bd7c;--line:rgba(70,43,66,.22);--cream-100:#f2e4dc;--gold-300:#efd9a1;--rose-100:#ead8e2;--particle-alt:#7b8f79}
    .invitation-card[data-template="memory-film"]{--paper:#eee8dc;--ink:#2c2822;--soft:#70685d;--deep:#39332d;--mid:#776c5d;--gold:#ad8950;--line:rgba(57,51,45,.18);--cream-100:#e2d9c8;--gold-300:#dbc798;--rose-100:#efe0d7;--particle-alt:#758b7e}
    .invitation-card[data-template="black-tie"]{--paper:#f8f4ec;--ink:#17191f;--soft:#5f6876;--deep:#08090b;--mid:#353b48;--gold:#c9a45e;--line:rgba(201,164,94,.25);--cream-100:#e7ded0;--gold-300:#f3dda1;--rose-100:#f4ead8;--particle-alt:#70a99a}
    .invitation-card[data-template="gallery-notice"]{--paper:#fbf7ef;--ink:#202020;--soft:#65605a;--deep:#111;--mid:#a4312e;--gold:#b28a45;--line:rgba(17,17,17,.2);--cream-100:#e9dfd1;--gold-300:#dcc386;--rose-100:#efe7dc;--particle-alt:#45413c}
    .invitation-card[data-template="sunny-classroom"]{--paper:#fffbed;--ink:#775132;--soft:#7d6c4e;--deep:#3f6f5a;--mid:#e36f4b;--gold:#e0ad3d;--line:rgba(119,81,50,.18);--cream-100:#fff1bc;--gold-300:#ffd978;--rose-100:#fff2d5;--particle-alt:#63a6c7}
    .invitation-card[data-template="little-forest"]{--paper:#f7f5e5;--ink:#354c39;--soft:#667052;--deep:#284b39;--mid:#66885f;--gold:#bd9e48;--line:rgba(53,76,57,.2);--cream-100:#edf0dc;--gold-300:#e9d47d;--rose-100:#f5e4d1;--particle-alt:#79a5b0}
    .invitation-card[data-template="wedding"]{--paper:#fffaf1;--ink:#33241a;--soft:#705d4c;--deep:#6d4f31;--mid:#9b7551;--gold:#c7a15d;--line:rgba(109,79,49,.2);--cream-100:#f7ead6;--gold-300:#f4dba5;--rose-100:#fff4e6;--particle-alt:#6f8570}
    .invitation-card[data-template="modern-vow"]{--paper:#fffaf1;--ink:#2f291f;--soft:#74695a;--deep:#4a3928;--mid:#9d8058;--gold:#c4a060;--line:rgba(47,41,31,.2);--cream-100:#f4e7d4;--gold-300:#ecd09a;--rose-100:#fff6e8;--particle-alt:#7d927a}
    .invitation-card[data-template="blue-porcelain"]{--paper:#fbfdff;--ink:#17253f;--soft:#586982;--deep:#123a82;--mid:#2363c9;--gold:#b5964c;--line:rgba(18,58,130,.2);--cream-100:#e8f1fb;--gold-300:#e2c987;--rose-100:#edf5ff;--particle-alt:#6e91bd}
    .invitation-card[data-template="peony-tribute"]{--paper:#fff6e9;--ink:#512c35;--soft:#755c4f;--deep:#67161d;--mid:#a93c3f;--gold:#c49a4f;--line:rgba(103,22,29,.2);--cream-100:#f6e9df;--gold-300:#e6c47c;--rose-100:#f7dfcf;--particle-alt:#77815f}
    .invitation-card[data-template="red-silk"]{--paper:#fff6e9;--ink:#321c1c;--soft:#755c4f;--deep:#67161d;--mid:#a93c3f;--gold:#d4af65;--line:rgba(103,22,29,.22);--cream-100:#f2dfc2;--gold-300:#ecd08e;--rose-100:#f7dfcf;--particle-alt:#77815f}
    .invitation-card[data-template="golden-years"]{--paper:#f7f0e3;--ink:#46392a;--soft:#776957;--deep:#5e4a31;--mid:#9b7848;--gold:#c49a4f;--line:rgba(94,74,49,.2);--cream-100:#eadcc5;--gold-300:#e6c47c;--rose-100:#f3e0cf;--particle-alt:#77815f}
    .invitation-card[data-template="first-chapter"]{--paper:#f8efdf;--ink:#775543;--soft:#796958;--deep:#6f4936;--mid:#b97143;--gold:#d3a348;--line:rgba(119,85,67,.2);--cream-100:#f4e9d7;--gold-300:#ecd28a;--rose-100:#fae6d3;--particle-alt:#63a6c7}
    .invitation-card[data-template="little-star"]{--paper:#f7f2e6;--ink:#293957;--soft:#66708a;--deep:#18253f;--mid:#425b86;--gold:#d9bd72;--line:rgba(41,57,87,.22);--cream-100:#e7e8e5;--gold-300:#f6e4b0;--rose-100:#e7dfde;--particle-alt:#7191b4}
    .invitation-card[data-template="cherry-muse"]{--paper:#fff8ed;--ink:#651b2a;--soft:#86515b;--deep:#8d1729;--mid:#c83248;--gold:#c8985a;--line:rgba(166,31,50,.2);--cream-100:#f7eadb;--gold-300:#e8c995;--rose-100:#f8d9dc;--particle-alt:#d85768}
    .invitation-card[data-template="silver-afterglow"]{--paper:#f2f0f5;--ink:#24202d;--soft:#716b7d;--deep:#181622;--mid:#766886;--gold:#b9bdc7;--line:rgba(92,82,110,.22);--cream-100:#e7e3ec;--gold-300:#d7d8de;--rose-100:#e4d9ee;--particle-alt:#aa8ac2}
    .invitation-card[data-template="peach-table"]{--paper:#fff9f1;--ink:#5b302d;--soft:#86635b;--deep:#713d38;--mid:#b66f62;--gold:#c99a68;--line:rgba(113,61,56,.18);--cream-100:#f8eadb;--gold-300:#e9c79c;--rose-100:#f6d8ca;--particle-alt:#b27d6f}
    .invitation-card[data-template="midnight-toast"]{--paper:#f6f2e8;--ink:#1b1916;--soft:#6d6659;--deep:#0e0e0d;--mid:#3c3932;--gold:#cdb477;--line:rgba(205,180,119,.26);--cream-100:#eae3d2;--gold-300:#ead8a6;--rose-100:#eee4d3;--particle-alt:#8b826d}
    .invitation-card[data-template="bloom-portrait"]{--paper:#f5f1e7;--ink:#40273a;--soft:#6c645b;--deep:#4b2344;--mid:#697b5b;--gold:#b59b67;--line:rgba(75,35,68,.2);--cream-100:#e8eadc;--gold-300:#dcc79a;--rose-100:#e8d6df;--particle-alt:#7c906c}
    .invitation-card[data-template="signature-birthday"]{--paper:#fbf3e7;--ink:#651f2b;--soft:#806269;--deep:#651f2b;--mid:#9b4855;--gold:#bd9962;--line:rgba(101,31,43,.2);--cream-100:#f2e4d3;--gold-300:#dec18d;--rose-100:#efd8d8;--particle-alt:#906e72}
    .invitation-card[data-template="baby-cloud"]{--paper:#f7fbff;--ink:#2f4a63;--soft:#63798f;--deep:#3a6d96;--mid:#6ea7cf;--gold:#e3b96d;--line:rgba(58,109,150,.18);--cream-100:#e6f2fb;--gold-300:#f6dca8;--rose-100:#fdeef0;--particle-alt:#f0aec1}
    .invitation-card[data-template="baby-garden"]{--paper:#f9faf1;--ink:#31492f;--soft:#64785c;--deep:#2f5a3f;--mid:#6d9a63;--gold:#c8a95c;--line:rgba(47,90,63,.2);--cream-100:#e9f1da;--gold-300:#ecd89b;--rose-100:#f6e7dd;--particle-alt:#dba4b4}
    .invitation-card[data-template="grad-cap"]{--paper:#f7f5ee;--ink:#1b2440;--soft:#5b6478;--deep:#131b33;--mid:#33406b;--gold:#c8a552;--line:rgba(19,27,51,.2);--cream-100:#e6e3d6;--gold-300:#eed9a2;--rose-100:#eeeae0;--particle-alt:#8f98b5}
    .invitation-card[data-template="grad-bold"]{--paper:#fffdf4;--ink:#14261f;--soft:#4d6157;--deep:#0f5c4a;--mid:#e0592f;--gold:#f2c230;--line:rgba(15,92,74,.2);--cream-100:#d7f2c9;--gold-300:#ffe082;--rose-100:#ffeed8;--particle-alt:#1f9c86}
    .invitation-card[data-template="home-key"]{--paper:#fff7f0;--ink:#4a2a20;--soft:#836055;--deep:#7c3c26;--mid:#bd6a47;--gold:#cf9a5c;--line:rgba(124,60,38,.2);--cream-100:#f7e5d4;--gold-300:#eec89a;--rose-100:#f8ddcd;--particle-alt:#7d8f6a}
    .invitation-card[data-template="home-warm"]{--paper:#faf4e6;--ink:#3b3324;--soft:#736a53;--deep:#5a4a2c;--mid:#95793f;--gold:#c6a052;--line:rgba(90,74,44,.2);--cream-100:#efe5cd;--gold-300:#e6cd92;--rose-100:#f2e3cf;--particle-alt:#7f9070}

    .invitation-card[data-layout-family][data-design="botanical"] .invite-hero{min-height:520px;align-content:center;padding-inline:42px;background:linear-gradient(145deg,#edf1d9,#fbfbef);color:#102018}
    .invitation-card[data-layout-family][data-design="botanical"] .invite-hero::after{background:rgba(251,251,239,.78)}
    .invitation-card[data-layout-family][data-design="botanical"] .invite-hero-ornament{font-size:72px}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero{min-height:500px;align-content:start;padding:42px 34px 68px;text-align:left;background:#242b4b;color:#f1d698}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero::after{background:linear-gradient(100deg,rgba(19,23,48,.93),rgba(36,43,75,.72))}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-kicker{padding-bottom:16px;border-bottom:1px solid #9c966f}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero h1{margin-top:74px;font-size:clamp(36px,13vw,55px);font-size:min(55px,15.1cqi);line-height:.98;text-transform:uppercase}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero-ornament{position:absolute;top:72px;right:0;font-size:76px}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero-details{padding-top:16px;border-top:1px dashed #aaacba}
    .invitation-card[data-layout-family][data-design="midnight-cinema"] .invite-hero-stub{position:absolute;z-index:1;bottom:12px;left:34px;font-size:10px;letter-spacing:5px}
    .invitation-card[data-layout-family][data-design="modern"] .invite-hero{min-height:480px;align-content:start;padding:40px;text-align:left;background:#eadbca;color:#27231f}
    .invitation-card[data-layout-family][data-design="modern"] .invite-hero::after{background:rgba(234,219,202,.78)}
    .invitation-card[data-layout-family][data-design="modern"] .invite-hero-ornament{margin:52px 0 8px;font-size:150px;letter-spacing:-20px}
    .invitation-card[data-layout-family][data-design="modern"] .invite-hero-details{padding-top:14px;border-top:1px solid #a3917a}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero{min-height:480px;align-content:start;padding:36px;text-align:left;background:#e5ef77;color:#173daf}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero::after{background:rgba(229,239,119,.78)}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero h1{max-width:330px;margin-top:52px;font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:clamp(42px,12vw,54px);font-size:min(42px,11.7cqi);font-weight:900;line-height:.9;letter-spacing:-3px;text-transform:uppercase}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero-ornament{position:absolute;top:235px;right:18px;color:#e36b44;font-size:100px;transform:rotate(16deg)}
    .invitation-card[data-layout-family][data-design="color-pop"] .invite-hero-details{font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:15px;font-weight:800}
    .invitation-card[data-layout-family][data-design="royal"] .invite-hero{min-height:520px;align-content:center;background:#462b42;color:#f0dba7}
    .invitation-card[data-layout-family][data-design="royal"] .invite-hero::after{background:radial-gradient(circle,rgba(121,86,110,.15),rgba(29,14,27,.48))}
    .invitation-card[data-layout-family][data-design="royal"] .invite-kicker{padding-block:10px;border-block:1px solid #a18473}
    .invitation-card[data-layout-family][data-design="royal"] .invite-hero-ornament{font-size:78px}
    .invitation-card[data-layout-family][data-design="memory-film"] .invite-hero{min-height:570px;display:flex;flex-direction:column;align-items:flex-start;gap:24px;padding:42px 32px;text-align:left;background:#eee8dc;color:#2c2822}
    .invitation-card[data-layout-family][data-design="memory-film"] .invite-hero::after{background:transparent}
    .invitation-card[data-layout-family][data-design="memory-film"] .invite-hero-photo-frame{width:100%;height:320px;min-height:0;padding:12px 12px 42px;background:#fff;box-shadow:0 8px 18px #0002;transform:rotate(-4deg)}
    .invitation-card[data-layout-family][data-design="memory-film"] .invite-hero-copy{width:100%;padding-top:12px}
    .invitation-card[data-layout-family][data-design="memory-film"] .invite-hero h1{font-size:clamp(25px,8vw,32px);font-size:min(32px,8.7cqi)}
    .invitation-card[data-layout-family][data-design="black-tie"] .invite-hero{min-height:540px;align-content:center;background:#202727;color:#e5d7b2}
    .invitation-card[data-layout-family][data-design="black-tie"] .invite-hero::after{inset:30px 40px;border:1px solid #938568;border-radius:48% 48% 0 0;background:rgba(10,14,14,.28)}
    .invitation-card[data-layout-family][data-design="black-tie"] .invite-hero-ornament{font-size:30px}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero{min-height:540px;align-content:start;padding:36px;text-align:left;background:#ede9df;color:#202020}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero::after{background:linear-gradient(180deg,#ede9df 0 34%,transparent 34% 76%,#ede9df 76%)}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero-art{inset:34% 0 auto;height:42%}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero h1{font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:clamp(38px,13vw,58px);font-size:min(44px,12.2cqi);font-weight:900;line-height:.9;letter-spacing:-3px;text-transform:uppercase}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero h1,.invitation-card[data-layout-family][data-design="gallery-notice"] .invite-subtitle{width:fit-content;max-width:100%;padding:4px 12px 4px 0;background:var(--paper);box-shadow:10px 0 0 var(--paper)}
    .invitation-card[data-layout-family][data-design="gallery-notice"] .invite-hero-details{margin-top:250px}
    .invitation-card[data-layout-family][data-design="sunny-classroom"] .invite-hero{min-height:500px;align-content:start;background:#fff1bc;color:#3f6f5a}
    .invitation-card[data-layout-family][data-design="sunny-classroom"] .invite-hero::after{background:linear-gradient(#fff1bc 10%,rgba(255,241,188,.94) 44%,rgba(255,241,188,.08))}
    .invitation-card[data-layout-family][data-design="sunny-classroom"] .invite-hero-art{top:auto;height:55%;object-position:center bottom}
    .invitation-card[data-layout-family][data-design="sunny-classroom"] .invite-hero h1{font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-weight:800}
    .invitation-card[data-layout-family][data-design="sunny-classroom"] .invite-hero-details{display:inline-grid;padding:8px 18px;border-radius:999px;background:rgba(255,251,237,.88)}
    .invitation-card[data-layout-family][data-design="little-forest"] .invite-hero{min-height:520px;align-content:center;background:#edf0dc;color:#354c39}
    .invitation-card[data-layout-family][data-design="little-forest"] .invite-hero::after{background:linear-gradient(rgba(241,244,220,.9),rgba(241,244,220,.3) 52%,rgba(241,244,220,.86))}
    .invitation-card[data-layout-family][data-design="little-forest"] .invite-hero-ornament{width:106px;height:106px;padding:20px;border:1px solid #72885f;border-radius:50%}
    .invitation-card[data-layout-family][data-design="wedding"] .invite-hero{min-height:570px;align-content:center;margin:22px;border:1px solid #aeb89a;background:#fffaf1;color:#33241a}
    .invitation-card[data-layout-family][data-design="wedding"] .invite-hero::after{background:rgba(255,250,241,.88)}
    .invitation-card[data-layout-family][data-design="wedding"] .invite-hero-ornament{font-size:38px}
    .invitation-card[data-layout-family][data-design="modern-vow"] .invite-hero{min-height:620px;align-content:end;padding:52px 32px;text-align:left;color:#fff8ed}
    .invitation-card[data-layout-family][data-design="modern-vow"] .invite-hero::after{background:linear-gradient(rgba(36,25,18,.16),transparent 28%,rgba(33,25,16,.88))}
    .invitation-card[data-layout-family][data-design="modern-vow"] .invite-hero h1{font-size:clamp(38px,13vw,58px);font-size:min(58px,15.8cqi);line-height:1}
    .invitation-card[data-layout-family][data-design="modern-vow"] .invite-hero-details{padding-top:15px;border-top:1px solid #fff8}
    .invitation-card[data-layout-family][data-design="blue-porcelain"] .invite-hero{min-height:550px;align-content:center;margin:22px;border:1px solid #6889a3;background:#f4f4e9;color:#274e78}
    .invitation-card[data-layout-family][data-design="blue-porcelain"] .invite-hero::after{background:rgba(250,248,237,.68)}
    .invitation-card[data-layout-family][data-design="blue-porcelain"] .invite-hero-ornament{font-family:var(--font-ko,serif);font-size:96px;letter-spacing:12px;writing-mode:vertical-rl}
    .invitation-card[data-layout-family][data-design="peony-tribute"] .invite-hero{min-height:560px;align-content:start;padding:46px 36px 190px;text-align:left;background:#f6e9df;color:#6e3442}
    .invitation-card[data-layout-family][data-design="peony-tribute"] .invite-hero::after{background:linear-gradient(#f6e9df 10%,rgba(246,233,223,.74) 56%,rgba(246,233,223,.18))}
    .invitation-card[data-layout-family][data-design="peony-tribute"] .invite-hero-art{top:auto;height:56%}
    .invitation-card[data-layout-family][data-design="peony-tribute"] .invite-hero-ornament{margin-left:0;font-size:64px}
    .invitation-card[data-layout-family][data-design="red-silk"] .invite-hero{min-height:560px;align-content:center;background:#792f32;color:#f5dbab}
    .invitation-card[data-layout-family][data-design="red-silk"] .invite-hero::after{background:repeating-linear-gradient(90deg,rgba(121,47,50,.7) 0 2px,rgba(70,25,28,.64) 2px 4px)}
    .invitation-card[data-layout-family][data-design="red-silk"] .invite-hero-ornament{font-family:var(--font-ko,serif);font-size:112px;writing-mode:vertical-rl}
    .invitation-card[data-layout-family][data-design="golden-years"] .invite-hero{min-height:600px;display:flex;flex-direction:column;align-items:center;padding:38px;background:#f0e9db;color:#5c5038}
    .invitation-card[data-layout-family][data-design="golden-years"] .invite-hero::after{background:transparent}
    .invitation-card[data-layout-family][data-design="golden-years"] .invite-hero-photo-frame{width:74%;height:315px;border:5px solid #dfc48c;border-radius:48% 48% 0 0}
    .invitation-card[data-layout-family][data-design="golden-years"] .invite-hero-copy{padding-top:24px}
    .invitation-card[data-layout-family][data-design="golden-years"] .invite-hero-ornament{display:none}
    .invitation-card[data-layout-family][data-design="first-chapter"] .invite-hero{min-height:550px;align-content:start;padding:42px;text-align:left;background:#f4e9d7;color:#775543}
    .invitation-card[data-layout-family][data-design="first-chapter"] .invite-hero::after{background:linear-gradient(transparent,rgba(244,233,215,.8))}
    .invitation-card[data-layout-family][data-design="first-chapter"] .invite-hero-art{opacity:.28}
    .invitation-card[data-layout-family][data-design="first-chapter"] .invite-hero-ornament{margin:32px 0 0;color:#b97143;font-size:180px}
    .invitation-card[data-layout-family][data-design="first-chapter"] .invite-hero h1{font-size:clamp(30px,10vw,42px);font-size:min(42px,12.1cqi)}
    .invitation-card[data-layout-family][data-design="little-star"] .invite-hero{min-height:560px;align-content:center;background:#293957;color:#f6e4b0}
    .invitation-card[data-layout-family][data-design="little-star"] .invite-hero::after{background:radial-gradient(circle at 20% 18%,#fff7 0 1px,transparent 2px),radial-gradient(circle at 78% 32%,#fff9 0 1px,transparent 2px),radial-gradient(circle at 63% 72%,#fff7 0 1px,transparent 2px),rgba(24,37,63,.72);background-size:61px 67px,83px 91px,107px 73px,auto}
    .invitation-card[data-layout-family][data-design="little-star"] .invite-hero-ornament{font-size:112px}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero{height:auto;min-height:570px;align-content:start;padding:38px 34px 210px;text-align:left;background:#fff8ed;color:#a61f32}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero::after{background:linear-gradient(90deg,rgba(255,248,237,.96),rgba(255,248,237,.78) 68%,rgba(166,31,50,.18))}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-kicker{padding-bottom:12px;border-bottom:4px solid currentColor;font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-weight:900}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero h1{max-width:350px;margin-top:42px;font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:clamp(50px,14vw,72px);font-size:min(55px,15.2cqi);font-weight:900;line-height:.86;letter-spacing:-4px;text-transform:uppercase}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero-details{max-width:250px;padding-top:14px;border-top:1px solid currentColor;font-size:15px;font-weight:700}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif{position:absolute;z-index:1;right:34px;bottom:44px;width:142px;height:150px;border-top:3px solid #a61f32;transform:rotate(-12deg)}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif::before,.invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif::after{position:absolute;top:4px;width:58px;height:92px;border-left:3px solid #a61f32;border-radius:50%;content:""}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif::before{left:38px;transform:rotate(26deg)}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif::after{right:8px;transform:rotate(-26deg)}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif i{position:absolute;bottom:4px;width:54px;height:54px;border-radius:50%;background:#a61f32;box-shadow:inset -8px -8px 0 rgba(101,27,42,.22)}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif i:first-child{left:12px}.invitation-card[data-layout-family][data-design="cherry-muse"] .invite-cherry-motif i:last-child{right:2px;bottom:18px}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero{height:auto;min-height:620px;display:flex;flex-direction:column;gap:28px;padding:24px 24px 42px;text-align:left;background:#181622;color:#f7f2ff}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero::after{background:linear-gradient(180deg,rgba(24,22,34,.08),rgba(24,22,34,.3) 47%,rgba(24,22,34,.94) 66%)}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero-photo-strip{width:100%;height:330px;border:1px solid #d7d8de;box-shadow:12px 12px 0 #766886}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero-copy{width:100%;padding-left:10px}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero h1{font-size:clamp(40px,11vw,54px);font-size:min(53px,13.9cqi);font-style:normal;line-height:.95}
    .invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero-details{grid-template-columns:1fr;padding-top:14px;border-top:1px solid #d7d8de;font-size:15px}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero{height:auto;min-height:650px;display:flex;flex-direction:column;gap:32px;padding:32px;text-align:left;background:#fff9f1;color:#5b302d}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero::after{background:linear-gradient(145deg,rgba(255,249,241,.08),rgba(246,216,202,.26))}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero-table-inset{width:82%;height:330px;margin-left:auto;border:10px solid #f8eadb;box-shadow:-18px 18px 0 #e9c79c}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero-copy{width:88%;padding:4px 0 0}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero h1{font-size:clamp(38px,10vw,52px);font-size:min(52px,14.2cqi);line-height:1.04}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-hero-details{grid-template-columns:1fr;padding-left:16px;border-left:3px solid #b66f62;font-size:15px}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-hero{height:auto;min-height:590px;align-content:center;padding:58px 38px;text-align:center;background:#0e0e0d;color:#ead8a6}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-hero::after{inset:22px;border:1px solid rgba(234,216,166,.62);background:linear-gradient(180deg,rgba(14,14,13,.82),rgba(14,14,13,.94))}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-kicker{letter-spacing:.34em}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-hero h1{font-size:clamp(38px,11vw,48px);font-size:min(42px,11.8cqi);font-weight:400;line-height:1.05}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-hero-details{margin-inline:auto;padding-top:18px;border-top:1px solid rgba(234,216,166,.52);font-size:15px}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-toast-lines{position:absolute;z-index:1;inset:48px;pointer-events:none}
    .invitation-card[data-layout-family][data-design="midnight-toast"] .invite-toast-lines::before,.invitation-card[data-layout-family][data-design="midnight-toast"] .invite-toast-lines::after{position:absolute;left:50%;width:46px;height:1px;background:#ead8a6;content:""}.invitation-card[data-layout-family][data-design="midnight-toast"] .invite-toast-lines::before{top:0}.invitation-card[data-layout-family][data-design="midnight-toast"] .invite-toast-lines::after{bottom:0}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero{height:auto;min-height:710px;display:flex;flex-direction:column;align-items:center;gap:28px;padding:34px 30px 42px;background:#697b5b;color:#f8efe4}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero::after{background:linear-gradient(180deg,rgba(75,35,68,.06),rgba(75,35,68,.34) 55%,rgba(75,35,68,.9))}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero-portrait-arch{width:82%;height:430px;border:8px solid #f5f1e7;border-radius:48% 48% 4px 4px;box-shadow:0 0 0 1px #4b2344}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero-copy{width:100%;padding:22px 20px;background:#4b2344;text-align:center}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero h1{font-size:clamp(39px,10vw,54px);font-size:min(51px,13.7cqi);line-height:1}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero h1[data-title-script="ko"]{font-style:normal}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero-details{grid-template-columns:1fr;font-size:15px}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero{height:auto;min-height:680px;align-content:start;padding:72px 42px 60px;text-align:left;background:#fbf3e7;color:#651f2b}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero::after{background:linear-gradient(105deg,rgba(251,243,231,.97),rgba(251,243,231,.84) 72%,rgba(101,31,43,.12))}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero-copy{max-width:320px}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-kicker{margin-bottom:92px;border-bottom:1px solid #bd9962;padding-bottom:12px}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero h1{font-size:clamp(46px,12vw,64px);font-size:min(55px,15.8cqi);font-weight:400;line-height:1.02}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero h1[data-title-script="ko"]{font-style:normal}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero-details{margin-top:78px;font-size:15px;letter-spacing:.04em}
    .invitation-card[data-layout-family][data-design="signature-birthday"] .invite-signature-line{position:absolute;z-index:1;right:38px;bottom:42px;width:128px;height:48px;border-bottom:2px solid #651f2b;border-radius:50%;transform:rotate(-7deg)}
    .invitation-card[data-layout-family][data-design="baby-cloud"] .invite-hero{min-height:490px;align-content:center;padding-inline:36px;background:linear-gradient(180deg,#e6f2fb,#f7fbff);color:#2f4a63}
    .invitation-card[data-layout-family][data-design="baby-cloud"] .invite-hero::after{background:radial-gradient(circle at 76% 18%,rgba(255,255,255,.92) 0 88px,rgba(247,251,255,.74) 90px)}
    .invitation-card[data-layout-family][data-design="baby-cloud"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="baby-cloud"] .invite-hero-ornament{margin:12px auto 18px;font-size:78px}
    .invitation-card[data-layout-family][data-design="baby-cloud"] .invite-hero-details{display:inline-grid;padding:10px 20px;border-radius:999px;background:rgba(255,255,255,.82)}
    .invitation-card[data-layout-family][data-design="baby-garden"] .invite-hero{min-height:530px;align-content:end;padding:36px 34px 48px;text-align:left;background:#e9f1da;color:#31492f}
    .invitation-card[data-layout-family][data-design="baby-garden"] .invite-hero::after{background:linear-gradient(180deg,rgba(233,241,218,.38),rgba(233,241,218,.9))}
    .invitation-card[data-layout-family][data-design="baby-garden"] .invite-hero-ornament{width:96px;height:96px;margin:0 0 16px;padding:14px;border:1px solid #7d9a6c;border-radius:50%;font-size:56px;line-height:1.2}
    .invitation-card[data-layout-family][data-design="baby-garden"] .invite-hero-details{padding-top:14px;border-top:1px solid rgba(47,90,63,.36)}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-hero{min-height:540px;align-content:center;background:#131b33;color:#eed9a2}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-hero::after{inset:26px;border:1px solid rgba(238,217,162,.5);background:linear-gradient(180deg,rgba(19,27,51,.3),rgba(19,27,51,.74))}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-kicker{letter-spacing:.3em}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-hero-ornament{font-size:52px}
    .invitation-card[data-layout-family][data-design="grad-cap"] .invite-hero-details{margin-inline:auto;padding-top:18px;border-top:1px solid rgba(238,217,162,.5)}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero{min-height:480px;align-content:start;padding:36px;text-align:left;background:#d7f2c9;color:#0f5c4a}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero::after{background:rgba(215,242,201,.78)}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero h1{max-width:340px;margin-top:50px;font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:clamp(40px,11vw,52px);font-size:min(42px,11.7cqi);font-weight:900;line-height:.92;letter-spacing:-2px;text-transform:uppercase}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero-ornament{position:absolute;top:228px;right:20px;color:#e0592f;font-size:92px;transform:rotate(-14deg)}
    .invitation-card[data-layout-family][data-design="grad-bold"] .invite-hero-details{font-family:var(--font-en,sans-serif),var(--font-ko,sans-serif),sans-serif;font-size:15px;font-weight:800}
    .invitation-card[data-layout-family][data-design="home-key"] .invite-hero{min-height:510px;align-content:center;background:#7c3c26;color:#f7e5d4}
    .invitation-card[data-layout-family][data-design="home-key"] .invite-hero::after{background:radial-gradient(circle at 50% 30%,rgba(207,154,92,.26),rgba(58,26,16,.56))}
    .invitation-card[data-layout-family][data-design="home-key"] .invite-hero-art:not([data-custom-hero-image]){display:none}
    .invitation-card[data-layout-family][data-design="home-key"] .invite-kicker{padding-block:10px;border-block:1px solid rgba(247,229,212,.46)}
    .invitation-card[data-layout-family][data-design="home-key"] .invite-hero-ornament{font-size:70px}
    .invitation-card[data-layout-family][data-design="home-warm"] .invite-hero{min-height:560px;align-content:end;padding:46px 32px;text-align:left;background:linear-gradient(180deg,#5a4a2c,#3b3324);color:#faf4e6}
    .invitation-card[data-layout-family][data-design="home-warm"] .invite-hero::after{background:linear-gradient(180deg,rgba(40,30,16,.2) 22%,rgba(36,27,14,.86))}
    .invitation-card[data-layout-family][data-design="home-warm"] .invite-hero h1{font-size:clamp(34px,9vw,44px);font-size:min(44px,12cqi);line-height:1.08}
    .invitation-card[data-layout-family][data-design="home-warm"] .invite-hero-details{padding-top:15px;border-top:1px solid rgba(250,244,230,.5)}
    .invitation-card[data-template="white-letter"]{--paper:#fff;--ink:#2b2728;--soft:#6d6466;--deep:#3a3033;--mid:#6f5a5f;--gold:#7d6a6e;--line:#e9e4e5;--cream-100:#faf8f8;--gold-300:#d9cfd1;--rose-100:#f5f1f2;--particle-alt:#a99fa1}
    .invitation-card[data-template="quiet-branch"]{--paper:#fff;--ink:#2a2d28;--soft:#666b62;--deep:#3b4638;--mid:#5b6b55;--gold:#66755f;--line:#e4e8e1;--cream-100:#f7f9f6;--gold-300:#cdd7c8;--rose-100:#f0f4ee;--particle-alt:#9aa894}
    .invitation-card[data-template="single-photo"]{--paper:#fff;--ink:#292625;--soft:#6b6461;--deep:#413733;--mid:#76604f;--gold:#7f6a59;--line:#eae5e1;--cream-100:#faf8f6;--gold-300:#dccfc3;--rose-100:#f6f1ed;--particle-alt:#a79d95}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero,.invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero,.invitation-card[data-layout-family][data-design="single-photo"] .invite-hero{padding:64px 32px 56px;background:var(--paper);color:var(--ink)}
    .invitation-card[data-layout-family][data-design="white-letter"],.invitation-card[data-layout-family][data-design="quiet-branch"],.invitation-card[data-layout-family][data-design="single-photo"]{--family-soft:var(--paper)}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero::after,.invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero::after{background:rgba(255,255,255,.84)}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero{min-height:600px}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-kicker{margin-bottom:56px}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero h1{font-size:clamp(30px,9vw,40px);font-size:min(40px,11.8cqi);font-weight:400;line-height:1.3}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero-details{margin-top:56px}
    .invitation-card[data-layout-family][data-design="white-letter"] .invite-hero-details::before{width:1px;height:56px;margin:0 auto 52px;background:currentColor;opacity:.36;content:""}
    .invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero{min-height:620px}
    .invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero-ornament{width:120px;height:168px;margin:28px auto 32px;color:var(--mid)}
    .invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero h1{font-size:clamp(28px,8vw,36px);font-size:min(36px,11.8cqi);font-weight:400;line-height:1.3}
    .invitation-card[data-layout-family][data-design="quiet-branch"] .invite-hero-details{margin-top:36px}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero{min-height:0;gap:36px;padding:32px 32px 52px}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero::after{content:none}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero-single-photo{--hero-image-x:88%;position:relative;z-index:1;width:100%;aspect-ratio:4/5;overflow:hidden}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero-single-photo .invite-hero-art{position:relative;inset:auto;height:100%}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero h1{font-size:clamp(26px,8vw,34px);font-size:min(34px,11cqi);font-weight:400;line-height:1.3}
    .invitation-card[data-layout-family][data-design="single-photo"] .invite-hero-details{margin-top:24px}
    .invitation-card[data-design="white-letter"] .invite-meta,.invitation-card[data-design="quiet-branch"] .invite-meta,.invitation-card[data-design="single-photo"] .invite-meta{grid-template-columns:1fr;padding:12px 24px;background:var(--paper)}
    .invitation-card[data-design="white-letter"] .invite-meta div,.invitation-card[data-design="quiet-branch"] .invite-meta div,.invitation-card[data-design="single-photo"] .invite-meta div{background:var(--paper)}
    .invitation-card[data-layout-family="wedding-editorial"] .invite-calendar-links{justify-content:center}
    .invitation-card[data-design="white-letter"] .invite-message,.invitation-card[data-design="quiet-branch"] .invite-message,.invitation-card[data-design="single-photo"] .invite-message{padding:48px 32px;line-height:2;text-align:center}
    .invitation-card[data-template="cherry-muse"] .invite-meta span{color:var(--cream-50)}
    .invitation-card[data-template="silver-afterglow"] .invite-meta span{color:var(--cream-50)}
    .invitation-card[data-template="midnight-toast"] .invite-meta span{color:var(--cream-50)}
    .invitation-card[data-template="peach-table"] .invite-meta span{color:var(--deep)}
    .invitation-card[data-template="bloom-portrait"] .invite-meta span{color:var(--deep)}
    .invitation-card[data-template="signature-birthday"] .invite-meta span{color:var(--deep)}
    .invitation-card[data-template="peach-table"] .invite-stop-map-link{color:var(--deep)}
    .invitation-card[data-template="peach-table"] .invite-map{background:var(--deep)}
    .invitation-card[data-template="bloom-portrait"] .invite-stop-map-link{color:var(--deep)}
    .invitation-card[data-template="bloom-portrait"] .invite-map{background:var(--deep)}
    .invitation-card[data-layout-family][data-design] .invite-kicker,.invitation-card[data-layout-family][data-design] .invite-hero h1,.invitation-card[data-layout-family][data-design] .invite-subtitle,.invitation-card[data-layout-family][data-design] .invite-hero-details{color:inherit}
    @media(max-width:480px){.invitation-card[data-layout-family="wedding-editorial"] .invite-meta,.invitation-card[data-layout-family="kids-storybook"] .invite-meta,.invitation-card[data-layout-family="wedding-editorial"] .invite-profile{grid-template-columns:1fr}.invitation-card[data-layout-family][data-design="memory-film"] .invite-hero,.invitation-card[data-layout-family][data-design="golden-years"] .invite-hero{padding-inline:24px}.invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero{padding-inline:28px}.invitation-card[data-layout-family][data-design="silver-afterglow"] .invite-hero,.invitation-card[data-layout-family][data-design="peach-table"] .invite-hero{padding-inline:24px}.invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero{padding-inline:22px}.invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero{padding-inline:32px}}
    .invitation-card[data-layout-family]{word-break:keep-all}
    @media(min-width:481px){body:has(> .invitation-card[data-layout-family]){padding:56px 20px 72px}.invitation-card[data-layout-family]{border-radius:24px}}
  `;
  /* Guest-page refinement (2026-12), the two rules just above:
     - `keep-all` on the whole card, not only the hero title, so body copy,
       the date/place/host cells and stop notes wrap between Korean words
       instead of between syllables ("스튜/디오", a lone "요." on the last
       line). The card's own `overflow-wrap:anywhere` stays the last resort
       for an unspaced run, exactly as the hero title rule above relies on.
     - On a screen wider than a phone the card floats on its page background,
       so it gets rounded corners and real breathing room above and below.
       `body:has(> card)` keeps the padding to the standalone document: these
       styles are also injected into the studio page, whose body must not
       move. Phones (<=480px) keep the full-bleed card unchanged. */

  const birthdayBodyStyles = `
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-hero h1[data-title-script="ko"],.invitation-card[data-layout-family][data-design="signature-birthday"] .invite-hero h1[data-title-script="ko"],.invitation-card[data-layout-family][data-design="cherry-muse"] .invite-hero h1[data-title-script="ko"],.invitation-card[data-layout-family][data-design="peach-table"] .invite-hero h1[data-title-script="ko"]{font-style:normal;letter-spacing:-.04em;line-height:1.2;word-break:keep-all}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-message{padding:44px 30px;line-height:1.9;text-align:center}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-timeline{padding:20px 30px 40px;gap:28px}
    .invitation-card[data-layout-family][data-design="bloom-portrait"] .invite-stop{padding:20px 0;border:0;border-top:1px solid var(--line);background:transparent}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-stop{border:0;border-top:2px solid var(--deep);padding:22px 0;background:transparent;grid-template-columns:44px minmax(0,1fr)}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-stop-number{background:transparent;border:0;border-radius:0;color:var(--deep);font-size:30px;font-weight:800}
    .invitation-card[data-layout-family][data-design="cherry-muse"] .invite-stop h3{font-size:22px;font-weight:800;letter-spacing:-.04em}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-timeline{margin:16px 20px 32px;padding:24px 20px;border:1px solid var(--line);outline:1px solid var(--line);outline-offset:5px;background:#fffdf8;gap:0}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-stop{grid-template-columns:1fr;padding:24px 0;border:0;border-bottom:1px dashed var(--line);background:transparent;text-align:center}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-stop:last-child{border-bottom:0}
    .invitation-card[data-layout-family][data-design="peach-table"] .invite-stop-number{margin-inline:auto;border:0;background:transparent;color:var(--deep);font-size:12px;letter-spacing:.12em}
  `;

  const ensureStyles = (documentRef) => {
    if (!documentRef?.head || typeof documentRef.createElement !== "function") return null;
    const existing = documentRef.getElementById?.(STYLE_ID);
    if (existing) return existing;

    const style = documentRef.createElement("style");
    style.id = STYLE_ID;
    style.textContent = getStyles() + birthdayBodyStyles;
    documentRef.head.append(style);
    return style;
  };

  const render = (familyId, slots) => (renderers[familyId] || renderers[fallbackFamily])(slots);

  return Object.freeze({
    ensureStyles,
    getStyles: () => getStyles() + birthdayBodyStyles,
    render
  });
});
