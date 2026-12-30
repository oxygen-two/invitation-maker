const test = require("node:test");
const assert = require("node:assert/strict");
const TemplateRenderers = require("../assets/invitation/template-renderers.js");
const InvitationCore = require("../assets/invitation/core.js");

const slots = {
  templateId: "sample",
  articleAttributes: 'data-template="sample"',
  particles: "[[PARTICLES]]",
  art: "data:image/webp;base64,AA==",
  kicker: "INVITATION",
  title: "[[TITLE]]",
  subtitle: "[[SUBTITLE]]",
  dateLabel: "[[DATE]]",
  location: "[[LOCATION]]",
  host: "[[HOST]]",
  message: "[[MESSAGE]]",
  meta: "[[META]]",
  items: "[[ITEMS]]",
  map: "[[MAP]]",
  mapLink: "[[MAP_LINK]]"
};
const fullSlotMarkers = ["[[PARTICLES]]", "[[TITLE]]", "[[SUBTITLE]]", "[[MESSAGE]]", "[[META]]", "[[ITEMS]]", "[[MAP]]", "[[MAP_LINK]]"];
const presetIds = [
  "botanical", "midnight-cinema", "modern", "color-pop", "royal", "memory-film",
  "black-tie", "gallery-notice", "sunny-classroom", "little-forest", "wedding", "modern-vow",
  "blue-porcelain", "peony-tribute", "red-silk", "golden-years", "first-chapter", "little-star",
  "cherry-muse", "silver-afterglow", "peach-table", "midnight-toast", "bloom-portrait", "signature-birthday",
  "baby-cloud", "baby-garden", "grad-cap", "grad-bold", "home-key", "home-warm",
  "white-letter", "quiet-branch", "single-photo"
];
const birthdayPresets = [
  { id: "cherry-muse", family: "celebration-poster", composition: "invite-cherry-motif" },
  { id: "silver-afterglow", family: "celebration-poster", composition: "invite-hero-photo-strip" },
  { id: "peach-table", family: "romantic-story", composition: "invite-hero-table-inset" },
  { id: "midnight-toast", family: "celebration-poster", composition: "invite-toast-lines" },
  { id: "bloom-portrait", family: "wedding-editorial", composition: "invite-hero-portrait-arch" },
  { id: "signature-birthday", family: "wedding-editorial", composition: "invite-signature-line" }
];
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const count = (html, value) => (html.match(new RegExp(escapeRegExp(value), "g")) || []).length;
const cssRule = (css, selector) => {
  const start = css.indexOf(`${selector}{`);
  assert.notEqual(start, -1, `Missing CSS rule: ${selector}`);
  return css.slice(start, css.indexOf("}", start) + 1);
};

test("renders every family with the complete safe slot set", () => {
  for (const family of ["romantic-story", "celebration-poster", "kids-storybook", "wedding-editorial", "korean-heritage"]) {
    const html = TemplateRenderers.render(family, slots);
    assert.match(html, new RegExp(`data-layout-family="${family}"`));
    for (const marker of fullSlotMarkers) {
      assert.match(html, new RegExp(escapeRegExp(marker)));
    }
  }
});

test("renders each required slot exactly once for every family", () => {
  for (const family of ["romantic-story", "celebration-poster", "kids-storybook", "wedding-editorial", "korean-heritage"]) {
    const html = TemplateRenderers.render(family, slots);

    for (const marker of fullSlotMarkers) {
      assert.equal(count(html, marker), 1, `${family} renders ${marker} once`);
    }
  }
});

test("unknown families fall back to romantic-story", () => {
  assert.match(TemplateRenderers.render("unknown", slots), /data-layout-family="romantic-story"/);
});

test("all 33 canonical presets render a unique trusted hero design", () => {
  const designs = presetIds.map((templateId) => {
    const html = TemplateRenderers.render("romantic-story", { ...slots, templateId });
    const design = html.match(/data-design="([^"]+)"/)?.[1];

    assert.equal(design, templateId, `${templateId} selects its canonical composition`);
    assert.match(html, /class="invite-hero[^" ]*/);
    assert.match(html, /\[\[DATE\]\]/);
    assert.match(html, /\[\[LOCATION\]\]/);
    assert.match(html, /\[\[HOST\]\]/);
    return design;
  });

  assert.equal(new Set(designs).size, 33);
});

test("a Korean title stands upright in the hero and the intro, whatever the design", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  assert.match(cssRule(css, '.invitation-card[data-layout-family].invite-heroh1[data-title-script="ko"]'), /font-style:normal/);
  assert.doesNotMatch(css, /font-style:italic/, "no design may lean the title back over");
  assert.match(
    require("../assets/invitation/intro-effects.js").getStyles(),
    /\.intro-copy h1\[data-title-script="ko"\]\{[^}]*font-style:normal/
  );
});

test("birthday presets keep their approved families and genuinely distinct hero compositions", () => {
  for (const { id, family, composition } of birthdayPresets) {
    const html = TemplateRenderers.render(family, { ...slots, templateId: id });

    assert.match(html, new RegExp(`data-layout-family="${family}"`));
    assert.match(html, new RegExp(`data-design="${id}"`));
    assert.match(html, new RegExp(`class="[^"]*${composition}`));
    for (const marker of fullSlotMarkers) {
      assert.equal(count(html, marker), 1, `${id} renders ${marker} once`);
    }
  }
});

test("every birthday composition preserves custom hero crop attributes", () => {
  for (const { id, family } of birthdayPresets) {
    const html = TemplateRenderers.render(family, {
      ...slots,
      templateId: id,
      artAttributes: 'data-custom-hero-image style="--hero-image-scale:1.75;--hero-image-x:18%;--hero-image-y:82%"'
    });

    assert.match(html, /<img class="invite-hero-art"[^>]+data-custom-hero-image[^>]+--hero-image-scale:1\.75/);
    assert.equal(count(html, "data-custom-hero-image"), 1, `${id} renders one custom hero image`);
  }
});

test("birthday palettes, growing heroes, and exact hero text colors stay article scoped", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const heroColors = {
    "cherry-muse": "#a61f32",
    "silver-afterglow": "#f7f2ff",
    "peach-table": "#5b302d",
    "midnight-toast": "#ead8a6",
    "bloom-portrait": "#f8efe4",
    "signature-birthday": "#651f2b"
  };

  for (const { id } of birthdayPresets) {
    assert.match(css, new RegExp(`\\.invitation-card\\[data-template="${id}"\\]\\{[^}]*--paper:`));
    const heroRule = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-hero`);
    assert.match(heroRule, /height:auto/);
    assert.match(heroRule, /min-height:/);
    assert.match(heroRule, new RegExp(`color:${heroColors[id]}`));
  }
});

test("birthday custom photos retain readable copy while typography-only art stays custom-only", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  for (const { id } of birthdayPresets) {
    const overlay = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-hero::after`);
    assert.match(overlay, /background:/, `${id} supplies a custom-photo contrast layer`);
  }
  for (const id of ["cherry-muse", "midnight-toast", "signature-birthday"]) {
    assert.match(css, new RegExp(`data-design="${id}"[^}]+invite-hero-art:not\\(\\[data-custom-hero-image\\]\\)\\{display:none\\}`));
  }
});

test("silver and midnight default titles get a phone-safe measure without disabling long-copy wrapping", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const silverCopy = cssRule(css, '.invitation-card[data-layout-family][data-design="silver-afterglow"].invite-hero-copy');
  const silverTitle = cssRule(css, '.invitation-card[data-layout-family][data-design="silver-afterglow"].invite-heroh1');
  const midnightTitle = cssRule(css, '.invitation-card[data-layout-family][data-design="midnight-toast"].invite-heroh1');

  assert.match(silverCopy, /width:100%/);
  assert.match(silverTitle, /font-size:clamp\(40px,11vw,54px\)/);
  assert.match(midnightTitle, /font-size:clamp\(38px,11vw,48px\)/);
  assert.doesNotMatch(`${silverTitle}${midnightTitle}`, /white-space:nowrap/);
});

test("birthday hero details stay readable and long English title words stay intact on phones", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  for (const { id } of birthdayPresets) {
    const details = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-hero-details`);
    assert.match(details, /font-size:15px/, `${id} keeps date, place, and host at 15px`);
  }

  /* These two designs used to carry `word-break:normal` of their own. It was
     meant to protect long English words, but `normal` is precisely the value
     that lets Korean break between any two syllables, so "축하해주세요" came
     apart mid-word — 572 of the 1132 measured failures in B-4 were these two
     designs' Korean titles. They now inherit `keep-all` from the base rule
     like every other design, and must not re-declare a break behaviour. */
  for (const id of ["silver-afterglow", "midnight-toast"]) {
    const title = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-heroh1`);
    assert.doesNotMatch(title, /word-break:/);
    assert.doesNotMatch(title, /overflow-wrap:/);
  }
});

test("birthday information labels and peach and bloom map links use accessible scoped colors", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const darkMetaIds = ["cherry-muse", "silver-afterglow", "midnight-toast"];
  const lightMetaIds = ["peach-table", "bloom-portrait", "signature-birthday"];

  for (const id of darkMetaIds) {
    assert.match(css, new RegExp(`data-template="${id}"[^}]+invite-metaspan[^}]+color:var\\(--cream-50\\)`));
  }
  for (const id of lightMetaIds) {
    assert.match(css, new RegExp(`data-template="${id}"[^}]+invite-metaspan[^}]+color:var\\(--deep\\)`));
  }
  for (const id of ["peach-table", "bloom-portrait"]) {
    assert.match(css, new RegExp(`data-template="${id}"[^}]+invite-stop-map-link[^}]+color:var\\(--deep\\)`));
    assert.match(css, new RegExp(`data-template="${id}"[^}]+invite-map\\{[^}]*background:var\\(--deep\\)`));
  }
});

/* Every hero title says which script it is written in, for every design and
   both scripts. It used to be emitted only for four designs and only for
   Korean, which was enough for the font-style tweak it was invented for but
   not for the wrap fallback that now depends on it: an unmarked Latin title in
   a `lang="ko"` export was indistinguishable from a Korean one. */
test("every hero title is marked with the script it is written in", () => {
  const families = ["romantic-story", "celebration-poster", "kids-storybook", "wedding-editorial", "korean-heritage"];

  for (const id of presetIds) {
    for (const family of families) {
      const korean = TemplateRenderers.render(family, { ...slots, templateId: id, title: "하린의 생일" });
      const english = TemplateRenderers.render(family, { ...slots, templateId: id, title: "BIRTHDAY PORTRAIT" });

      assert.match(korean, /<h1 data-title-script="ko">하린의 생일<\/h1>/, `${id}/${family} Korean title`);
      assert.match(english, /<h1 data-title-script="en">BIRTHDAY PORTRAIT<\/h1>/, `${id}/${family} English title`);
    }
  }

  // A title mixing the two counts as Korean: that is the one that needs the
  // fallback, since the Korean run is the part with no break opportunity.
  assert.match(
    TemplateRenderers.render("celebration-poster", { ...slots, templateId: "cherry-muse", title: "2026 하린" }),
    /data-title-script="ko"/
  );
});

test("bloom and signature use normal title styling only when the rendered title contains Hangul", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  for (const id of ["bloom-portrait", "signature-birthday"]) {
    const koreanTitle = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-heroh1[data-title-script="ko"]`);
    assert.match(koreanTitle, /font-style:normal/);
  }

  /* The Korean type tweak used to be written `[data-design]` and was held to
     four designs only by the marker being rare. Now that every title carries
     one, it has to name those four itself or it would silently restyle the
     Korean titles of all thirty. */
  const scoped = css.match(/([^{}]*)\{font-style:normal;letter-spacing:-\.04em[^}]*\}/);
  assert.notEqual(scoped, null, "the Korean hero type rule is gone");
  assert.deepEqual(
    [...scoped[1].matchAll(/data-design="([^"]+)"/g)].map((match) => match[1]).sort(),
    ["bloom-portrait", "cherry-muse", "peach-table", "signature-birthday"]
  );
});

test("unknown preset IDs retain the generic family hero without trusting the ID as a design marker", () => {
  const html = TemplateRenderers.render("kids-storybook", { ...slots, templateId: 'not-a-preset\" onmouseover="bad' });

  assert.match(html, /data-layout-family="kids-storybook"/);
  assert.doesNotMatch(html, /data-design=/);
  assert.doesNotMatch(html, /onmouseover/);
  assert.doesNotMatch(TemplateRenderers.render("romantic-story", { ...slots, templateId: "__proto__" }), /data-design=/);
});

test("heritage heroes use the approved occasion symbols without inventing people", () => {
  assert.match(TemplateRenderers.render("korean-heritage", { ...slots, templateId: "blue-porcelain" }), />古稀<\/span>/);
  assert.match(TemplateRenderers.render("korean-heritage", { ...slots, templateId: "red-silk" }), />還甲<\/span>/);
});

test("built-in art is rendered only when an art data URL is supplied", () => {
  const withArt = TemplateRenderers.render("celebration-poster", slots);
  const withoutArt = TemplateRenderers.render("celebration-poster", { ...slots, art: "" });

  assert.match(withArt, /<img class="invite-hero-art" src="data:image\/webp;base64,AA==" alt="" aria-hidden="true">/);
  assert.doesNotMatch(withoutArt, /invite-hero-art/);
});

test("custom hero art carries normalized crop variables without changing built-in art markup", () => {
  const custom = TemplateRenderers.render("romantic-story", {
    ...slots,
    artAttributes: 'data-custom-hero-image style="--hero-image-scale:1.5;--hero-image-x:20%;--hero-image-y:80%"'
  });
  const builtIn = TemplateRenderers.render("romantic-story", slots);

  assert.match(custom, /<img class="invite-hero-art"[^>]+data-custom-hero-image[^>]+--hero-image-scale:1\.5/);
  assert.doesNotMatch(builtIn, /data-custom-hero-image|--hero-image-scale/);
});

test("hero art styles preserve cover cropping and apply the custom focal point", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const rule = cssRule(css, '.invitation-card[data-layout-family].invite-hero-art');

  assert.match(rule, /object-fit:cover/);
  assert.match(rule, /object-position:var\(--hero-image-x,50%\)var\(--hero-image-y,50%\)/);
  assert.match(rule, /transform:scale\(var\(--hero-image-scale,1\)\)/);
  assert.match(rule, /transform-origin:var\(--hero-image-x,50%\)var\(--hero-image-y,50%\)/);
});

test("canonical hero styles expand for long editable text and scope every preset palette to its article", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const heroRule = cssRule(css, ".invitation-card[data-layout-family].invite-hero");

  assert.match(heroRule, /height:auto/);
  assert.match(heroRule, /overflow-wrap:anywhere/);
  for (const templateId of presetIds) {
    assert.match(css, new RegExp(`\\.invitation-card\\[data-template="${templateId}"\\]\\{[^}]*--paper:`));
  }
});

test("memory-film keeps its approved full-width vertical album composition", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const heroRule = cssRule(css, '.invitation-card[data-layout-family][data-design="memory-film"].invite-hero');
  const frameRule = cssRule(css, '.invitation-card[data-layout-family][data-design="memory-film"].invite-hero-photo-frame');

  assert.match(heroRule, /flex-direction:column/);
  assert.match(frameRule, /width:100%/);
});

test("mobile styles preserve the canonical portrait heroes and poster art stays custom-only", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  assert.doesNotMatch(css, /@media\(max-width:480px\)\{\.invitation-card\[data-layout-family\]\.invite-hero\{min-height:330px/);
  assert.match(css, /data-design="midnight-cinema"[^}]+invite-hero-art:not\(\[data-custom-hero-image\]\)\{display:none\}/);
  assert.match(css, /data-design="color-pop"[^}]+invite-hero-art:not\(\[data-custom-hero-image\]\)\{display:none\}/);
});

test("canonical preset rules outrank family-specific overlays and colors", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  for (const templateId of presetIds) {
    assert.match(css, new RegExp(`\\.invitation-card\\[data-layout-family\\]\\[data-design="${templateId}"\\]`));
  }
  assert.match(css, /\[data-design\]\.invite-kicker,[^{]+\{color:inherit\}/);
  assert.match(cssRule(css, '.invitation-card[data-layout-family][data-design="botanical"].invite-hero'), /color:#102018/);
});

test("poster and storybook typography remain legible at the approved phone width", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const heading = cssRule(css, ".invitation-card[data-layout-family].invite-heroh1");
  const posterTitle = cssRule(css, '.invitation-card[data-layout-family][data-design="color-pop"].invite-heroh1');
  const storybookArt = cssRule(css, '.invitation-card[data-layout-family][data-design="first-chapter"].invite-hero-art');

  assert.match(heading, /word-break:keep-all/);
  // `anywhere` used to live here and broke Latin words mid-word (B-4), and
  // `break-word` replaced it without fixing the cause. Neither is needed now
  // that the size is measured against the box the title actually gets.
  assert.match(heading, /overflow-wrap:normal/);
  assert.match(posterTitle, /font-size:min\(\d+px,[\d.]+cqi\)/);
  assert.match(storybookArt, /opacity:\.28/);
});

test("color-pop and classroom retain their approved accent copy colors", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  assert.match(cssRule(css, '.invitation-card[data-layout-family][data-design="color-pop"].invite-hero'), /color:#173daf/);
  assert.match(cssRule(css, '.invitation-card[data-layout-family][data-design="sunny-classroom"].invite-hero'), /color:#3f6f5a/);
});

test("gallery title and subtitle keep an opaque paper field above its artwork", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const copyRule = cssRule(css, '.invitation-card[data-layout-family][data-design="gallery-notice"].invite-heroh1,.invitation-card[data-layout-family][data-design="gallery-notice"].invite-subtitle');

  assert.match(copyRule, /background:var\(--paper\)/);
  assert.match(copyRule, /width:fit-content/);
  assert.match(copyRule, /max-width:100%/);
});

test("modern and color-pop tint arbitrary custom photos behind dark copy", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const modernOverlay = cssRule(css, '.invitation-card[data-layout-family][data-design="modern"].invite-hero::after');
  const colorPopOverlay = cssRule(css, '.invitation-card[data-layout-family][data-design="color-pop"].invite-hero::after');

  assert.match(modernOverlay, /background:rgba\(234,219,202,\.78\)/);
  assert.match(colorPopOverlay, /background:rgba\(229,239,119,\.78\)/);
});

test("ensureStyles inserts one reusable family style element", () => {
  const appended = [];
  const document = {
    head: { append: (node) => appended.push(node) },
    createElement: () => ({ id: "", textContent: "" }),
    getElementById: () => null
  };
  TemplateRenderers.ensureStyles(document);
  assert.equal(appended.length, 1);
  assert.equal(appended[0].id, "invitation-template-family-styles");
  assert.match(appended[0].textContent, /data-layout-family="korean-heritage"/);
});

test("renderer styles only use standalone-defined variables or explicit fallbacks", () => {
  const standaloneCss = InvitationCore.buildStandaloneHtml().match(/<style>([\s\S]*?)<\/style>/)?.[1] || "";
  const rendererCss = TemplateRenderers.getStyles();
  const definedTokens = new Set([...standaloneCss.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
  const unresolved = [];

  for (const match of rendererCss.matchAll(/var\(\s*(--[\w-]+)([^)]*)\)/g)) {
    const [, token, tail] = match;
    if (!definedTokens.has(token) && !tail.trim().startsWith(",")) {
      unresolved.push(token);
    }
  }

  assert.deepEqual([...new Set(unresolved)].sort(), []);
});

/* B-4 — a word in a hero title must never be cut in half.

   Two earlier attempts treated this as a choice of `overflow-wrap` value.
   `anywhere` offered a break between every pair of characters and produced
   "BIRTHDA / Y!"; `break-word` replaced it and only breaks a word that cannot
   fit, which sounded like the fix but changed nothing, because the words
   genuinely did not fit. A title sized in `vw` kept growing after the card
   stopped at 430px, so at 520px and wider a design asked for 72px of heavy
   uppercase inside a 350px column.

   So the contract has two halves, and this test pins the CSS half:

     - the base rule settles wrapping for every design: `keep-all`, so Korean
       never breaks between syllables, and `overflow-wrap:normal`, so no Latin
       word is ever cut. Korean keeps `anywhere` as a last resort — an unspaced
       Korean run offers no break opportunity at all — and that is the ONLY
       scope in which a mid-word break may be re-enabled;
     - every hero size is container-relative (`cqi` against the hero), so the
       ratio of type size to box width no longer depends on the viewport.

   The other half cannot be asserted from a string: whether the words actually
   fit is a question for a layout engine, and scripts/verify-hero-wrap.cjs asks
   it — 30 designs x 48 sample titles x ko/en x 320-1440px. */
test("hero title wrapping is settled once on the base rule, and only Korean may break a word", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const base = cssRule(css, ".invitation-card[data-layout-family].invite-heroh1");

  assert.match(base, /word-break:keep-all/);
  assert.match(base, /overflow-wrap:normal/);
  // Hyphenation is not part of this: these titles are uppercase or mixed-
  // language, where a hyphenation dictionary has nothing to offer.
  assert.doesNotMatch(css, /invite-heroh1[^{}]*\{[^}]*hyphens:/);

  /* Exactly two hero title rules may speak about wrapping: the base rule, and
     the Korean last resort. A third one is a regression either way round — a
     design re-enabling `break-word`/`anywhere` cuts Latin words again, and a
     design re-declaring `normal` outranks the Korean rule (same specificity,
     declared later) and silently drops the fallback for unspaced Korean. */
  const wrapRules = [];
  for (const [, selectorList, body] of css.matchAll(/([^{}]*)\{([^}]*)\}/g)) {
    const wrap = body.match(/(?:overflow-wrap|word-break):[\w-]+/g);
    // `.invite-hero` itself keeps `anywhere` for the subtitle and the location
    // line, which are prose and may carry an unbreakable URL; only the title
    // is under this contract.
    if (!wrap || !selectorList.split(",").some((one) => /invite-heroh1/.test(one))) continue;
    wrapRules.push(`${selectorList.split(",")[0]} -> ${wrap.join(" ")}`);
  }

  assert.deepEqual(wrapRules, [
    '.invitation-card[data-layout-family].invite-heroh1 -> word-break:keep-all overflow-wrap:normal',
    '.invitation-card[data-layout-family].invite-heroh1[data-title-script="ko"] -> overflow-wrap:anywhere',
    '.invitation-card[data-layout-family][data-design="bloom-portrait"].invite-heroh1[data-title-script="ko"] -> word-break:keep-all'
  ]);

  /* The document's language must not decide this. `:lang(ko)` reached every
     element in an export — and exports default to lang="ko" — so it handed
     `anywhere` to Latin titles in most documents and withheld it from Korean
     titles in English ones. */
  assert.doesNotMatch(css, /invite-heroh1:lang\(/);
});

/* The sizes are the half of the fix that does the work, so their shape is
   pinned too: a `vw` fallback for browsers without container queries, then the
   `cqi` declaration that actually ships. A design that reverts to a bare `vw`
   size reintroduces B-4 exactly, and would otherwise do so silently. */
test("every hero title size is measured against its own box, not the viewport", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const hero = cssRule(css, ".invitation-card[data-layout-family].invite-hero");
  assert.match(hero, /container-type:inline-size/);

  const viewportSized = [];
  for (const [, selectorList, body] of css.matchAll(/([^{}]*invite-heroh1[^{}]*)\{([^}]*)\}/g)) {
    if (!/font-size:/.test(body)) continue;
    const sizes = [...body.matchAll(/font-size:([^;}]+)/g)].map((match) => match[1]);
    if (!sizes.some((size) => size.includes("cqi"))) viewportSized.push(selectorList.trim());
    // The container-relative declaration has to come last, or the `vw`
    // fallback in front of it would win.
    else if (!sizes.at(-1).includes("cqi")) viewportSized.push(`${selectorList.trim()} (cqi not last)`);
  }

  assert.deepEqual(viewportSized, []);
});

test("every fixed hero title size becomes a clamp so 390px never forces a mid-word break", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");
  const fixed = [...css.matchAll(/([^{}]*invite-heroh1[^{}]*)\{([^}]*)\}/g)]
    .filter(([, , body]) => /font-size:\d+px/.test(body))
    .map(([, selector]) => selector.trim());

  assert.deepEqual(fixed, []);
});

/* The catalog is the source of truth for which designs exist, so this test
   walks it rather than a list retyped here: every template in
   invitation-data.json has to survive the three code paths a design is seen
   through (the gallery thumbnail and the preview both render the body; the
   export renders the standalone document) without throwing, and has to name
   a family and an occasion the catalog actually knows. */
test("every template in the production catalog renders through every path", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const TemplateCatalog = require("../assets/invitation/template-catalog.js");
  const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../invitation-data.json"), "utf8"));
  const catalog = TemplateCatalog.normalizeCatalog(data);
  const occasionIds = new Set(catalog.occasions.map(({ id }) => id));

  // Normalization silently drops a template whose family or occasion is
  // unknown, so comparing the raw file against the catalog is what catches a
  // typo in either field.
  assert.deepEqual(
    data.templates.map(({ id }) => id),
    catalog.templates.map(({ id }) => id),
    "a template was dropped by catalog normalization"
  );
  assert.equal(new Set(data.templates.map(({ id }) => id)).size, data.templates.length, "duplicate template id");

  for (const preset of catalog.templates) {
    assert.ok(TemplateCatalog.FAMILY_IDS.includes(preset.familyId), `${preset.id} names an unknown family`);
    assert.ok(occasionIds.has(preset.occasionId), `${preset.id} names an unknown occasion`);

    const invitation = InvitationCore.normalizeInvitation({
      ...preset.defaults,
      templateId: preset.id,
      layoutFamily: preset.familyId
    });

    // Gallery thumbnail and preview: the rendered body.
    const body = InvitationCore.renderInvitationBody(invitation, { language: "en" });
    assert.match(body, new RegExp(`data-template="${preset.id}"`));
    assert.match(body, new RegExp(`data-layout-family="${preset.familyId}"`));
    assert.match(body, new RegExp(`data-design="${preset.id}"`), `${preset.id} has no trusted hero design`);
    // Standalone export.
    const standalone = InvitationCore.buildStandaloneHtml(invitation, { language: "en" });
    assert.match(standalone, new RegExp(`data-template="${preset.id}"`));
    assert.ok(standalone.includes(preset.id));
    // And the renderer called directly, the way a thumbnail does it.
    assert.doesNotThrow(() => TemplateRenderers.render(preset.familyId, { ...slots, templateId: preset.id }));
  }
});

test("the six new occasion designs carry their own palette and hero rules", () => {
  const css = TemplateRenderers.getStyles().replace(/\s+/g, "");

  for (const id of ["baby-cloud", "baby-garden", "grad-cap", "grad-bold", "home-key", "home-warm"]) {
    assert.match(css, new RegExp(`\\.invitation-card\\[data-template="${id}"\\]\\{[^}]*--paper:`), `${id} palette`);
    const heroRule = cssRule(css, `.invitation-card[data-layout-family][data-design="${id}"].invite-hero`);
    assert.match(heroRule, /min-height:/);
    assert.match(heroRule, /color:#/);
  }
});
