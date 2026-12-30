const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { MAX_ITEMS, MAX_PHOTOS, MAX_STOPS, buildStandaloneHtml, buildFontsUrl, englishFonts, koreanFonts, getInvitationStyle, normalizeInvitation } = require("../assets/invitation/core.js");
const InvitationIntro = require("../assets/invitation/intro-effects.js");
const InvitationCore = require("../assets/invitation/core.js");
const TemplateCatalog = require("../assets/invitation/template-catalog.js");
const TemplateArt = require("../assets/invitation/template-art.js");

const root = path.resolve(__dirname, "..");
const SAFE_JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
const SAFE_PNG = "data:image/png;base64,iVBORw0KGgo=";
const SAFE_WEBP = "data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAQAcJaQAA3AA/vuUAAA=";
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const invitationDataFrom = (html) => {
  const match = html.match(/<script id="invitation-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(match);
  return JSON.parse(match[1]);
};
const invitationCardOpeningTagFrom = (html) => {
  const match = html.match(/<article class="invitation-card"[^>]*>/);
  assert.ok(match);
  return match[0];
};
const invitationBodyFrom = (html) => {
  const match = html.match(/(<article class="invitation-card"[\s\S]*?<\/article>)\s*<script id="invitation-data"/);
  assert.ok(match);
  return match[1];
};
const cssRule = (css, selector) => {
  const start = css.indexOf(`${selector}{`);
  assert.notEqual(start, -1, `Missing CSS rule: ${selector}`);
  return css.slice(start, css.indexOf("}", start) + 1);
};
const loadCoreWithoutIntro = () => {
  const module = { exports: {} };
  /* Every optional dependency is missing; escaping is not one of them. It is
     the last thing between an author's text and the markup it lands in, so
     core is allowed to render without an intro engine and never without it. */
  const missingIntro = (request) => {
    if (request === "../shared/text.js") return require("../assets/shared/text.js");
    const error = new Error(`Cannot find module '${request}'`);
    error.code = "MODULE_NOT_FOUND";
    throw error;
  };

  vm.runInNewContext(read("assets/invitation/core.js"), {
    globalThis: {},
    module,
    require: missingIntro
  }, { filename: "assets/invitation/core.js" });

  return module.exports;
};

test("normalizeInvitation allowlists intro effects", () => {
  assert.equal(normalizeInvitation({ introEffect: "curtain" }).introEffect, "curtain");
  assert.equal(normalizeInvitation({ introEffect: "script" }).introEffect, "none");
});

test("InvitationCore fails open when the intro dependency is unavailable", () => {
  const unavailableCore = loadCoreWithoutIntro();
  const invitation = unavailableCore.normalizeInvitation({ introEffect: "curtain", title: "Fallback invite" });
  const html = unavailableCore.buildStandaloneHtml({ introEffect: "curtain", title: "Fallback invite" });

  assert.equal(invitation.introEffect, "none");
  assert.equal(invitationDataFrom(html).introEffect, "none");
  assert.match(html, /Fallback invite/);
  assert.doesNotMatch(html, /data-intro-overlay|data-intro-runtime|invitation-intro/);
});

test("active standalone intro is self-contained and canonical", () => {
  const html = buildStandaloneHtml({ introEffect: "envelope", title: "Invite" });

  assert.match(html, /data-intro-effect="envelope"/);
  assert.match(html, /data-intro-runtime/);
  assert.equal(invitationDataFrom(html).introEffect, "envelope");
});

test("standalone intro inherits the selected template palette and fonts from its body host", () => {
  const html = buildStandaloneHtml({
    introEffect: "dawn",
    templateId: "botanical",
    englishFont: "great-vibes",
    koreanFont: "gmarket-sans"
  });

  assert.equal(
    getInvitationStyle({ englishFont: "great-vibes", koreanFont: "gmarket-sans" }),
    "--font-en:'Great Vibes', 'Brush Script MT', cursive;--font-ko:'Gmarket Sans', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif"
  );
  assert.match(html, /<body[^>]*data-template="botanical"[^>]*style="--font-en:'Great Vibes', 'Brush Script MT', cursive;--font-ko:'Gmarket Sans', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif"/);
  assert.match(html, /var\(--paper,var\(--cream-50,#fffaf2\)\)/);
  assert.match(html, /var\(--deep,var\(--wine-900,#42101f\)\)/);
  assert.match(html, /var\(--font-en,var\(--font-ko,serif\)\)/);
});

test("none omits standalone intro markup styles and runtime", () => {
  const html = buildStandaloneHtml({ introEffect: "none" });

  assert.doesNotMatch(html, /data-intro-overlay|data-intro-runtime|invitation-intro/);
});

test("every intro preset exports its canonical overlay", () => {
  for (const effect of Object.keys(InvitationIntro.PRESETS)) {
    const html = buildStandaloneHtml({ introEffect: effect });

    assert.match(html, new RegExp(`data-intro-effect="${effect}"`));
    assert.equal(invitationDataFrom(html).introEffect, effect);
  }
});

test("photo-focus standalone export reuses a safe photo and falls back without one", () => {
  const withPhoto = buildStandaloneHtml({
    introEffect: "photo-focus",
    items: [{ id: "intro-photo", type: "photo", src: SAFE_WEBP, alt: "Focus photo" }]
  });
  const withoutPhoto = buildStandaloneHtml({ introEffect: "photo-focus" });

  assert.match(withPhoto, /data-intro-photo/);
  assert.match(withPhoto, new RegExp(SAFE_WEBP));
  assert.doesNotMatch(withPhoto, /data-photo-fallback/);
  assert.match(withoutPhoto, /data-photo-fallback/);
  assert.doesNotMatch(withoutPhoto, /data-intro-photo/);
});

test("buildStandaloneHtml embeds invitation data without external JSON dependency", () => {
  const html = buildStandaloneHtml({
    templateId: "black-tie",
    title: "서울숲 저녁 초대",
    subtitle: "산책과 와인",
    location: "서울숲",
    mapUrl: "https://map.naver.com/example",
    stops: "18:00|MEET|서울숲역|2번 출구에서 만나요"
  });

  assert.match(html, /<!doctype html>/);
  assert.match(html, /data-template="black-tie"/);
  assert.match(html, /서울숲 저녁 초대/);
  assert.match(html, /서울숲역/);
  assert.match(html, /https:\/\/map\.naver\.com\/example/);
  assert.doesNotMatch(html, /courses\.json/);
});

test("preview body and standalone HTML resolve the same layout family", () => {
  for (const layoutFamily of TemplateCatalog.FAMILY_IDS) {
    const input = {
      layoutFamily,
      title: layoutFamily,
      items: [{ id: "notice", type: "notice", heading: "안내", body: "내용" }]
    };
    assert.match(invitationCardOpeningTagFrom(InvitationCore.renderInvitationBody(input)), new RegExp(`data-layout-family="${layoutFamily}"`));
    assert.match(invitationCardOpeningTagFrom(InvitationCore.buildStandaloneHtml(input)), new RegExp(`data-layout-family="${layoutFamily}"`));
  }
});

test("standalone HTML embeds only the selected template art data URL", () => {
  const botanicalArt = TemplateArt.getDataUrl("botanical");
  const bluePorcelainArt = TemplateArt.getDataUrl("blue-porcelain");
  const html = buildStandaloneHtml({ templateId: "botanical" });

  assert.notEqual(botanicalArt, "");
  assert.notEqual(bluePorcelainArt, "");
  assert.match(html, new RegExp(botanicalArt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.doesNotMatch(html, new RegExp(bluePorcelainArt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("typographic ticket and poster presets export without unused built-in art", () => {
  for (const templateId of ["midnight-cinema", "color-pop"]) {
    assert.equal(TemplateArt.getDataUrl(templateId), "");
    assert.doesNotMatch(buildStandaloneHtml({ templateId }), /class="invite-hero-art"/);
  }
});

test("normalizes a safe hero image independently from ordered content photos", () => {
  const invitation = normalizeInvitation({
    heroImage: {
      src: SAFE_WEBP,
      scale: 178,
      positionX: -4,
      positionY: 81.239
    },
    items: Array.from({ length: MAX_PHOTOS + 1 }, (_, index) => ({
      id: `photo-${index}`,
      type: "photo",
      src: SAFE_PNG
    }))
  });

  assert.deepEqual(invitation.heroImage, {
    src: SAFE_WEBP,
    scale: 180,
    positionX: 0,
    positionY: 81.24
  });
  assert.equal(invitation.items.filter((item) => item.type === "photo").length, MAX_PHOTOS);
});

test("rejects unsafe hero images and keeps legacy invitations on template art", () => {
  const unsafe = normalizeInvitation({
    templateId: "botanical",
    heroImage: {
      src: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      scale: 200,
      positionX: 10,
      positionY: 90
    }
  });
  const legacy = normalizeInvitation({ templateId: "botanical" });

  assert.equal(unsafe.heroImage, null);
  assert.equal(legacy.heroImage, null);
  assert.match(InvitationCore.renderInvitationBody(legacy), new RegExp(TemplateArt.getDataUrl("botanical").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("custom hero image replaces template art in preview and standalone output", () => {
  const input = {
    templateId: "botanical",
    heroImage: {
      src: SAFE_WEBP,
      scale: 175,
      positionX: 24.5,
      positionY: 72.25
    }
  };
  const templateArt = TemplateArt.getDataUrl("botanical");
  const preview = InvitationCore.renderInvitationBody(input);
  const standalone = buildStandaloneHtml(input);
  const exported = invitationDataFrom(standalone);

  for (const html of [preview, standalone]) {
    assert.match(html, new RegExp(SAFE_WEBP.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.doesNotMatch(html, new RegExp(templateArt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(html, /data-custom-hero-image/);
    assert.match(html, /--hero-image-scale:1\.75/);
    assert.match(html, /--hero-image-x:24\.5%/);
    assert.match(html, /--hero-image-y:72\.25%/);
  }
  assert.deepEqual(exported.heroImage, input.heroImage);
});

test("every production preset normalizes and renders through the canonical output paths", () => {
  const data = JSON.parse(read("invitation-data.json"));
  const catalog = TemplateCatalog.normalizeCatalog(data);

  for (const preset of catalog.templates) {
    const invitation = normalizeInvitation({
      ...preset.defaults,
      templateId: preset.id,
      layoutFamily: preset.familyId
    });

    assert.equal(invitation.templateId, preset.id);
    assert.equal(invitation.layoutFamily, preset.familyId);
    assert.ok(invitation.title.trim(), `${preset.id} has a title`);
    assert.ok(invitation.message.trim(), `${preset.id} has a message`);
    assert.ok(invitation.items.length > 0, `${preset.id} has ordered content`);
    assert.match(InvitationCore.renderInvitationBody(invitation), new RegExp(`data-template="${preset.id}"`));
    assert.match(InvitationCore.buildStandaloneHtml(invitation), /<script id="invitation-data" type="application\/json">/);
  }
});

test("new birthday presets preserve identity, family, custom crop, and escaped metadata through export", () => {
  const data = JSON.parse(read("invitation-data.json"));
  const catalog = TemplateCatalog.normalizeCatalog(data);
  const expectedFamilies = {
    "cherry-muse": "celebration-poster",
    "silver-afterglow": "celebration-poster",
    "peach-table": "romantic-story",
    "midnight-toast": "celebration-poster",
    "bloom-portrait": "wedding-editorial",
    "signature-birthday": "wedding-editorial"
  };

  for (const [templateId, familyId] of Object.entries(expectedFamilies)) {
    const preset = TemplateCatalog.getPreset(catalog, templateId);
    assert.ok(preset, `${templateId} remains available after catalog normalization`);

    const invitation = normalizeInvitation({
      ...preset.defaults,
      templateId,
      layoutFamily: familyId,
      title: `<Birthday & ${templateId}>`,
      subtitle: `\"${templateId}\" <script>alert(1)</script>`,
      heroImage: {
        src: SAFE_WEBP,
        scale: 185,
        positionX: 23.5,
        positionY: 74.25
      }
    });
    const html = buildStandaloneHtml(invitation);
    const exported = invitationDataFrom(html);

    assert.equal(exported.templateId, templateId);
    assert.equal(exported.layoutFamily, familyId);
    assert.deepEqual(exported.heroImage, {
      src: SAFE_WEBP,
      scale: 185,
      positionX: 23.5,
      positionY: 74.25
    });
    assert.match(html, new RegExp(`data-template="${templateId}"`));
    assert.match(html, /--hero-image-scale:1\.85/);
    assert.match(html, /--hero-image-x:23\.5%/);
    assert.match(html, /--hero-image-y:74\.25%/);
    assert.match(html, new RegExp(`&lt;Birthday &amp; ${templateId}&gt;`));
    assert.match(html, new RegExp(`&quot;${templateId}&quot; &lt;script&gt;alert\\(1\\)&lt;/script&gt;`));
    assert.doesNotMatch(invitationBodyFrom(html), /<script>alert\(1\)<\/script>/);
  }
});

test("core supplies escaped editable hero metadata to every canonical preset", () => {
  const input = {
    templateId: "midnight-cinema",
    dateLabel: '<time data-bad="1">오늘</time>',
    location: '<img src=x onerror="bad">',
    host: "A & B"
  };
  const preview = InvitationCore.renderInvitationBody(input);

  assert.match(preview, /data-design="midnight-cinema"/);
  assert.match(preview, /&lt;time data-bad=&quot;1&quot;&gt;오늘&lt;\/time&gt;/);
  assert.match(preview, /&lt;img src=x onerror=&quot;bad&quot;&gt;/);
  assert.match(preview, /A &amp; B/);
  assert.doesNotMatch(preview, /<time data-bad|<img src=x/);
});

test("standalone export contains byte-identical canonical invitation body markup", () => {
  const input = {
    templateId: "golden-years",
    title: "긴 제목 ".repeat(24),
    dateLabel: "2026년 10월 24일",
    location: "가족 정원",
    host: "가족 드림",
    items: [
      { id: "notice", type: "notice", heading: "안내", body: "편안한 마음으로 오세요." },
      { id: "course", type: "course", time: "12:00", place: "가족 정원" }
    ]
  };

  assert.equal(invitationBodyFrom(InvitationCore.buildStandaloneHtml(input)), InvitationCore.renderInvitationBody(input).trim());
});

test("normalizeInvitation parses editable stop lines", () => {
  const invitation = normalizeInvitation({
    stops: "14:00|CAFE|카페|조용한 자리\n16:00|WALK|산책로|천천히 걷기"
  });

  assert.equal(invitation.stops.length, 2);
  assert.deepEqual(invitation.stops[1], {
    time: "16:00",
    label: "WALK",
    place: "산책로",
    note: "천천히 걷기",
    mapUrl: "",
    mapEnabled: false,
    mapLatitude: null,
    mapLongitude: null,
    mapZoom: 16
  });
});

test("normalizeInvitation preserves ordered course and photo items", () => {
  const invitation = normalizeInvitation({
    items: [
      { id: "course-1", type: "course", time: "14:00", place: "서울숲" },
      { id: "photo-1", type: "photo", src: SAFE_WEBP, alt: "산책 사진", caption: "첫 산책" },
      { id: "course-2", type: "course", time: "16:00", place: "성수 카페" }
    ]
  });

  assert.deepEqual(invitation.items.map(({ id, type }) => ({ id, type })), [
    { id: "course-1", type: "course" },
    { id: "photo-1", type: "photo" },
    { id: "course-2", type: "course" }
  ]);
  assert.equal(invitation.items[1].src, SAFE_WEBP);
  assert.equal(invitation.items[1].alt, "산책 사진");
  assert.equal(invitation.items[1].caption, "첫 산책");
});

test("normalizes all five ordered item types and preserves their order", () => {
  const invitation = normalizeInvitation({
    templateId: "wedding",
    items: [
      { id: "profile-1", type: "profile", name: "김민준", role: "신랑", description: "서로의 평생 친구" },
      { id: "notice-1", type: "notice", heading: "주차 안내", body: "지하 2층을 이용해주세요." },
      { id: "course-1", type: "course", time: "14:00", place: "그랜드홀" },
      { id: "link-1", type: "link", label: "참석 여부", value: "9월 30일까지", url: "https://example.com/rsvp" },
      { id: "photo-1", type: "photo", src: SAFE_WEBP, alt: "두 사람" }
    ]
  });

  assert.equal(invitation.layoutFamily, "wedding-editorial");
  assert.deepEqual(invitation.items.map(({ type }) => type), ["profile", "notice", "course", "link", "photo"]);
});

test("rejects executable item links and keeps safe contact schemes", () => {
  const invitation = normalizeInvitation({ items: [
    { id: "bad", type: "link", label: "Bad", url: "javascript:alert(1)" },
    { id: "tel", type: "link", label: "전화", url: "tel:01012345678" },
    { id: "sms", type: "link", label: "문자", url: "sms:01012345678" }
  ] });

  assert.equal(invitation.items[0].url, "");
  assert.equal(invitation.items[1].url, "tel:01012345678");
  assert.equal(invitation.items[2].url, "sms:01012345678");
});

test("renders new item text escaped and unsafe links as non-clickable information", () => {
  const html = buildStandaloneHtml({ items: [
    { id: "notice", type: "notice", heading: "<img src=x>", body: "준비물" },
    { id: "profile", type: "profile", name: "하린", role: "주인공", description: "첫 생일" },
    { id: "link", type: "link", label: "회신", value: "문의", url: "javascript:alert(1)" }
  ] });

  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /invite-profile/);
  assert.match(html, /invite-link-info/);
  assert.doesNotMatch(html, /href="javascript:/);
});

/* RSVP phase one: a contact item turns into buttons a guest can tap. */
const contactActionsFrom = (html, label) => {
  const match = html.match(new RegExp(`<section class="invite-link-info invite-contact">\\s*<p class="invite-item-eyebrow">${label}</p>[\\s\\S]*?</section>`));
  return match ? match[0] : "";
};
const hrefOf = (block, kind) => block.match(new RegExp(`data-contact="${kind}" href="([^"]+)"`))?.[1] ?? "";

test("a reply item with a phone number gets call and text buttons with a drafted reply", () => {
  const html = buildStandaloneHtml({ title: "민준 & 서연 결혼합니다", items: [
    { id: "link-1", type: "link", label: "참석 회신", value: "신랑 010-1234-5678", url: "" }
  ] });
  const block = contactActionsFrom(html, "참석 회신");

  assert.ok(block, "contact block not rendered");
  assert.equal(hrefOf(block, "call"), "tel:01012345678");
  const sms = hrefOf(block, "sms").replace(/&amp;/g, "&");
  assert.match(sms, /^sms:01012345678\?&body=/);
  const body = decodeURIComponent(sms.split("body=")[1]);
  assert.match(body, /민준 & 서연 결혼합니다/);
  assert.match(body, /참석 여부/);
  assert.match(block, />문자로 회신</);
});

test("a contact that does not ask for a reply opens an empty text", () => {
  const html = buildStandaloneHtml({ items: [
    { id: "link-1", type: "link", label: "문의", value: "전화", url: "tel:02-123-4567" }
  ] });
  const block = contactActionsFrom(html, "문의");

  assert.equal(hrefOf(block, "call"), "tel:021234567");
  assert.equal(hrefOf(block, "sms"), "sms:021234567");
  assert.match(block, />문자 보내기</);
});

test("a KakaoTalk link becomes a KakaoTalk button and other links keep their card", () => {
  const html = buildStandaloneHtml({ items: [
    { id: "kakao", type: "link", label: "참석 회신", value: "오픈채팅", url: "https://open.kakao.com/o/abc" },
    { id: "web", type: "link", label: "참석 여부", value: "9월 30일까지", url: "https://example.com/rsvp" },
    { id: "fake", type: "link", label: "연락", value: "카카오", url: "https://kakao.com.evil.example/o/abc" },
    { id: "date", type: "link", label: "일정", value: "2026-09-30", url: "" }
  ] });

  const kakao = contactActionsFrom(html, "참석 회신");
  assert.equal(hrefOf(kakao, "kakao"), "https://open.kakao.com/o/abc");
  assert.match(kakao, />카카오톡으로 회신</);
  assert.match(html, /<a class="invite-link-action" href="https:\/\/example\.com\/rsvp"/);
  assert.equal(contactActionsFrom(html, "연락"), "");
  assert.equal(contactActionsFrom(html, "일정"), "");
});

test("a phone number beside a web link keeps the link as its own button", () => {
  const html = buildStandaloneHtml({ items: [
    { id: "link-1", type: "link", label: "연락처", value: "+82 10-1234-5678", url: "https://example.com/form" }
  ] });
  const block = contactActionsFrom(html, "연락처");

  assert.equal(hrefOf(block, "call"), "tel:+821012345678");
  assert.equal(hrefOf(block, "link"), "https://example.com/form");
});

test("contact buttons follow the invitation's language", () => {
  const html = buildStandaloneHtml({ title: "Our day", items: [
    { id: "link-1", type: "link", label: "RSVP", value: "010-1234-5678", url: "" }
  ] }, { language: "en" });
  const block = contactActionsFrom(html, "RSVP");

  assert.match(block, />Reply by text</);
  assert.match(decodeURIComponent(hrefOf(block, "sms").split("body=")[1]), /Replying to "Our day"/);
});

test("normalizeInvitation migrates legacy stops to course items only when items are absent", () => {
  const legacy = normalizeInvitation({ stops: [{ place: "성수역" }] });
  const canonical = normalizeInvitation({
    items: [{ id: "course-1", type: "course", place: "서울숲" }],
    stops: [{ place: "성수역" }]
  });

  assert.equal(legacy.items[0].type, "course");
  assert.equal(legacy.items[0].place, "성수역");
  assert.deepEqual(canonical.items.map(({ id, place }) => ({ id, place })), [
    { id: "course-1", place: "서울숲" }
  ]);
});

test("normalizeInvitation keeps ordered item IDs unique and drops unknown or unsafe variants", () => {
  const invitation = normalizeInvitation({
    items: [
      { id: "same-id", type: "course", place: "서울숲" },
      { id: "same-id", type: "photo", src: SAFE_WEBP, alt: "중복 ID 사진" },
      { type: "course", place: "성수 카페" },
      { id: "unsafe-photo", type: "photo", src: "https://example.com/photo.webp" },
      { id: "unknown", type: "video", src: SAFE_WEBP },
      { id: "empty-course", type: "course", label: "" }
    ]
  });

  assert.deepEqual(invitation.items.map(({ type, place, alt }) => ({ type, place, alt })), [
    { type: "course", place: "서울숲", alt: undefined },
    { type: "photo", place: undefined, alt: "중복 ID 사진" },
    { type: "course", place: "성수 카페", alt: undefined }
  ]);
  assert.equal(new Set(invitation.items.map((item) => item.id)).size, 3);
  assert.equal(invitation.items.every((item) => typeof item.id === "string" && item.id.length > 0), true);
  assert.equal(invitation.items[0].id, "same-id");
});

test("normalizeInvitation accepts JPEG PNG and WebP photo source data URLs", () => {
  const invitation = normalizeInvitation({
    items: [
      { id: "jpeg", type: "photo", src: SAFE_JPEG },
      { id: "png", type: "photo", src: SAFE_PNG },
      { id: "webp", type: "photo", src: SAFE_WEBP }
    ]
  });

  assert.deepEqual(invitation.items.map((item) => item.id), ["jpeg", "png", "webp"]);
});

test("normalizeInvitation rejects malformed photo source data URLs", () => {
  const unsafeSources = [
    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
    "https://example.com/photo.webp",
    "data:image/png;base64,AAAA*",
    "data:image/png;base64,A===",
    "data:image/png;base64,AA==AAAA",
    "data:image/png;base64,A",
    "data:image/png;base64,AAA"
  ];
  const invitation = normalizeInvitation({
    items: unsafeSources.map((src, index) => ({
      id: `unsafe-${index}`,
      type: "photo",
      src
    }))
  });

  assert.equal(invitation.items.length, 0);
});

test("unsafe photo sources are dropped before mixed invitation rendering", () => {
  const html = buildStandaloneHtml({
    items: [
      { id: "course-safe", type: "course", place: "SAFE COURSE" },
      { id: "photo-unsafe", type: "photo", src: "data:image/svg+xml;base64,PHN2Zz4=" }
    ]
  });

  assert.match(html, /SAFE COURSE/);
  assert.doesNotMatch(html, /photo-unsafe|image\/svg\+xml|<figure class="invite-photo">/);
});

test("mixed invitation items render in exact order and number courses only", () => {
  const html = buildStandaloneHtml({
    items: [
      { id: "course-first", type: "course", place: "FIRST COURSE" },
      { id: "photo-middle", type: "photo", src: SAFE_WEBP, alt: "MIDDLE PHOTO" },
      { id: "course-second", type: "course", place: "SECOND COURSE" }
    ]
  });
  const firstCourseIndex = html.indexOf("FIRST COURSE");
  const photoIndex = html.indexOf('<figure class="invite-photo">');
  const secondCourseIndex = html.indexOf("SECOND COURSE");

  assert.ok(firstCourseIndex < photoIndex);
  assert.ok(photoIndex < secondCourseIndex);
  assert.deepEqual([...html.matchAll(/invite-stop-number">(\d{2})/g)].map((match) => match[1]), ["01", "02"]);
});

test("mixed invitation photos escape text and omit blank captions", () => {
  const html = buildStandaloneHtml({
    items: [
      {
        id: "photo-captioned",
        type: "photo",
        src: SAFE_WEBP,
        alt: '\"><img src=x onerror="ALT_ATTACK">',
        caption: '<b data-attack="CAPTION_ATTACK">Us & them</b>'
      },
      { id: "photo-blank", type: "photo", src: SAFE_PNG, alt: "Blank caption", caption: "" }
    ]
  });

  assert.match(html, /alt="&quot;&gt;&lt;img src=x onerror=&quot;ALT_ATTACK&quot;&gt;"/);
  assert.match(html, /<figcaption>&lt;b data-attack=&quot;CAPTION_ATTACK&quot;&gt;Us &amp; them&lt;\/b&gt;<\/figcaption>/);
  assert.equal((html.match(/<figure class="invite-photo">/g) || []).length, 2);
  assert.equal((html.match(/<figcaption>/g) || []).length, 1);
  assert.doesNotMatch(html, /<img src=x onerror="ALT_ATTACK">|<b data-attack="CAPTION_ATTACK">/);
});

test("standalone canonical JSON stores items without stops and preserves Base64 photos", () => {
  const html = buildStandaloneHtml({
    items: [
      { id: "course-json", type: "course", place: "SERIALIZED COURSE" },
      { id: "photo-json", type: "photo", src: SAFE_WEBP, alt: "Exported photo", caption: "Exact bytes" }
    ]
  });
  const invitationData = invitationDataFrom(html);

  assert.equal(Object.hasOwn(invitationData, "stops"), false);
  assert.deepEqual(invitationData.items.map(({ id, type }) => ({ id, type })), [
    { id: "course-json", type: "course" },
    { id: "photo-json", type: "photo" }
  ]);
  assert.equal(invitationData.items[1].src, SAFE_WEBP);
});

test("mixed canonical item maps share one NAVER map-frame script", () => {
  const html = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    items: [
      {
        id: "course-map-first",
        type: "course",
        place: "FIRST MAP",
        mapEnabled: true,
        mapLatitude: 37.5446,
        mapLongitude: 127.0559
      },
      { id: "photo-between-maps", type: "photo", src: SAFE_WEBP },
      {
        id: "course-map-second",
        type: "course",
        place: "SECOND MAP",
        mapEnabled: true,
        mapLatitude: 37.548,
        mapLongitude: 127.041
      }
    ]
  });
  const firstMapIndex = html.indexOf('data-map-key="stop-0"');
  const photoIndex = html.indexOf('<figure class="invite-photo">');
  const secondMapIndex = html.indexOf('data-map-key="stop-1"');

  assert.equal((html.match(/data-dynamic-map data-latitude/g) || []).length, 2);
  assert.equal((html.match(/\/assets\/integrations\/naver-map\.html/g) || []).length, 1);
  assert.doesNotMatch(html, /oapi\.map\.naver\.com/);
  assert.notEqual(firstMapIndex, -1);
  assert.notEqual(photoIndex, -1);
  assert.notEqual(secondMapIndex, -1);
  assert.ok(firstMapIndex < photoIndex);
  assert.ok(photoIndex < secondMapIndex);
});

test("mixed photo styles share a natural aspect ratio and overflow contract", () => {
  const previewCss = read("assets/studio/style.css").replace(/\s+/g, "");
  const standaloneCss = buildStandaloneHtml({
    items: [{ id: "photo-style", type: "photo", src: SAFE_WEBP }]
  }).match(/<style>([\s\S]*?)<\/style>/)?.[1].replace(/\s+/g, "") || "";

  for (const css of [previewCss, standaloneCss]) {
    const figureRule = cssRule(css, ".invite-photo");
    const imageRule = cssRule(css, ".invite-photoimg");
    const captionRule = cssRule(css, ".invite-photofigcaption");

    assert.match(figureRule, /max-width:100%/);
    assert.match(figureRule, /overflow:hidden/);
    assert.doesNotMatch(figureRule, /border|background|box-shadow|border-radius/);
    assert.match(imageRule, /display:block/);
    assert.match(imageRule, /width:100%/);
    assert.match(imageRule, /height:auto/);
    assert.match(captionRule, /max-width:100%/);
    assert.match(captionRule, /padding:8px4px0/);
    assert.match(captionRule, /overflow-wrap:anywhere/);
  }
});

test("normalizeInvitation enforces photo limits and total ordered item limit", () => {
  const items = [
    ...Array.from({ length: MAX_PHOTOS + 1 }, (_, index) => ({
      id: `photo-${index}`,
      type: "photo",
      src: SAFE_WEBP,
      alt: `사진 ${index}`
    })),
    ...Array.from({ length: MAX_ITEMS }, (_, index) => ({
      id: `course-${index}`,
      type: "course",
      place: `장소 ${index}`
    }))
  ];
  const invitation = normalizeInvitation({ items });

  assert.equal(invitation.items.length, MAX_ITEMS);
  assert.equal(invitation.items.filter((item) => item.type === "photo").length, MAX_PHOTOS);
  assert.deepEqual(invitation.items.slice(0, 2).map((item) => item.id), ["photo-0", "photo-1"]);
});

test("normalizeInvitation preserves independent map settings for each stop", () => {
  const invitation = normalizeInvitation({
    stops: [
      {
        time: "14:00",
        label: "CAFE",
        place: "첫 번째 장소",
        note: "커피",
        mapUrl: "https://map.naver.com/first",
        mapEnabled: true,
        mapLatitude: "37.5446",
        mapLongitude: "127.0559",
        mapZoom: "18"
      },
      {
        time: "16:00",
        label: "WALK",
        place: "두 번째 장소",
        mapEnabled: true,
        mapLatitude: "120",
        mapLongitude: "127.1"
      }
    ]
  });

  assert.equal(invitation.stops[0].mapEnabled, true);
  assert.equal(invitation.stops[0].mapLatitude, 37.5446);
  assert.equal(invitation.stops[0].mapLongitude, 127.0559);
  assert.equal(invitation.stops[0].mapZoom, 18);
  assert.equal(invitation.stops[0].mapUrl, "https://map.naver.com/first");
  assert.equal(invitation.stops[1].mapEnabled, false);
  assert.equal(normalizeInvitation({ stops: [{ label: "MAP", mapUrl: "javascript:alert(1)" }] }).stops.length, 0);
  assert.equal(Object.hasOwn(normalizeInvitation({ clientSecret: "must-not-survive" }), "clientSecret"), false);
});

test("normalizeInvitation preserves supported particle effects and rejects unknown values", () => {
  for (const effect of ["none", "petals", "hearts", "sparkle", "fireflies", "bubbles", "snow", "leaves", "confetti"]) {
    assert.equal(normalizeInvitation({ particleEffect: effect }).particleEffect, effect);
  }

  assert.equal(normalizeInvitation({ particleEffect: "unknown" }).particleEffect, "none");
  assert.equal(normalizeInvitation({}).particleEffect, "none");
});

test("normalizeInvitation preserves supported fonts and rejects unknown font values", () => {
  const invitation = normalizeInvitation({
    englishFont: "great-vibes",
    koreanFont: "gmarket-sans"
  });

  assert.equal(invitation.englishFont, "great-vibes");
  assert.equal(invitation.koreanFont, "gmarket-sans");
  assert.equal(normalizeInvitation({ englishFont: "comic-sans" }).englishFont, "cormorant-garamond");
  assert.equal(normalizeInvitation({ koreanFont: "unknown" }).koreanFont, "gowun-batang");
});

test("Gmarket Sans remains an editable English display-font choice", () => {
  const invitation = normalizeInvitation({ englishFont: "gmarket-sans" });

  assert.equal(invitation.englishFont, "gmarket-sans");
  assert.equal(
    getInvitationStyle(invitation),
    "--font-en:'Gmarket Sans', system-ui, sans-serif;--font-ko:'Gowun Batang', 'Nanum Myeongjo', Batang, AppleMyungjo, serif"
  );
});

test("normalizeInvitation clamps particle scales and migrates legacy particle sizes", () => {
  const invitation = normalizeInvitation({
    particleScale: "175",
    particleAmount: "150"
  });

  assert.equal(invitation.particleScale, 175);
  assert.equal(invitation.particleAmount, 150);
  assert.equal(normalizeInvitation({ particleScale: 400 }).particleScale, 200);
  assert.equal(normalizeInvitation({ particleAmount: 900 }).particleAmount, 500);
  assert.equal(normalizeInvitation({ particleAmount: 0 }).particleAmount, 25);
  assert.equal(normalizeInvitation({ particleScale: "invalid" }).particleScale, 100);
  assert.equal(normalizeInvitation({ particleAmount: "invalid" }).particleAmount, 100);
  assert.equal(normalizeInvitation({ particleSize: "small" }).particleScale, 70);
  assert.equal(normalizeInvitation({ particleSize: "large" }).particleScale, 145);
});

test("normalizeInvitation validates dynamic map settings", () => {
  const invitation = normalizeInvitation({
    mapEnabled: true,
    mapLatitude: "37.5446",
    mapLongitude: "127.0559",
    mapZoom: "99"
  });

  assert.equal(invitation.mapEnabled, true);
  assert.equal(invitation.mapLatitude, 37.5446);
  assert.equal(invitation.mapLongitude, 127.0559);
  assert.equal(invitation.mapZoom, 21);
  assert.equal(normalizeInvitation({ mapEnabled: true, mapLatitude: 120, mapLongitude: 127 }).mapEnabled, false);
  assert.equal(normalizeInvitation({ mapUrl: "" }).mapUrl, "");
});

test("normalizeInvitation bounds the number of course cards", () => {
  const stops = Array.from({ length: MAX_STOPS + 5 }, (_, index) => ({
    label: `STOP-${index}`,
    place: `장소 ${index}`
  }));

  assert.equal(normalizeInvitation({ stops }).stops.length, MAX_STOPS);
});

test("normalizeInvitation drops course cards with no meaningful content", () => {
  const invitation = normalizeInvitation({
    stops: [
      { label: "PLACE" },
      { time: "", label: "", place: "", note: "", mapUrl: "" },
      { mapEnabled: true },
      { time: "15:00", label: "CAFE", place: "연무장길 카페" }
    ]
  });

  assert.equal(invitation.stops.length, 1);
  assert.equal(invitation.stops[0].place, "연무장길 카페");
});

test("standalone HTML embeds the selected particle effect with reduced motion support", () => {
  const html = buildStandaloneHtml({
    title: "꽃잎이 흐르는 초대",
    particleEffect: "petals",
    particleScale: 175,
    particleAmount: 150
  });

  assert.match(html, /data-particle="petals"/);
  assert.match(html, /data-scale="175"/);
  assert.match(html, /data-amount="150"/);
  assert.match(html, /--particle-scale:1\.75/);
  assert.match(html, /class="particle-layer"/);
  assert.equal((html.match(/<span style="--x:/g) || []).length, 24);
  assert.match(html, /prefers-reduced-motion:reduce/);
  assert.match(html, /will-change:transform/);
  assert.doesNotMatch(html, /will-change:top/);
});

test("standalone HTML handles every particle effect and amount scale", () => {
  for (const effect of ["sparkle", "petals", "hearts", "fireflies", "bubbles", "snow", "leaves", "confetti"]) {
    for (const amount of [25, 100, 200, 500]) {
      const html = buildStandaloneHtml({ particleEffect: effect, particleAmount: amount });
      assert.match(html, new RegExp(`data-effect="${effect}"`));
      assert.match(html, new RegExp(`data-amount="${amount}"`));
      assert.equal((html.match(/<span style="--x:/g) || []).length, Math.round(16 * amount / 100));
    }
  }

  assert.doesNotMatch(buildStandaloneHtml({ particleEffect: "none" }), /class="particle-layer"/);
});

test("standalone particle profiles include effect markers and transform-only animations", () => {
  const profileMarkers = {
    sparkle: /box-shadow:0 0 8px 2px var\(--particle-glow\)/,
    petals: /border-radius:70% 0 70% 0/,
    hearts: /content:"❤"/,
    fireflies: /particle-pulse var\(--pulse-duration\)/,
    bubbles: /border:1px solid var\(--particle-edge\)/,
    snow: /background:var\(--tone\)/,
    leaves: /border-radius:80% 0 70% 10%/
  };

  for (const [effect, marker] of Object.entries(profileMarkers)) {
    const html = buildStandaloneHtml({ particleEffect: effect });

    assert.match(html, new RegExp(`data-effect="${effect}"`));
    assert.match(html, marker);
  }

  const css = buildStandaloneHtml({ particleEffect: "fireflies" }).match(/<style>([\s\S]*?)<\/style>/)?.[1] || "";
  assert.match(css, /@keyframes particle-fall/);
  assert.match(css, /@keyframes particle-rise/);
  assert.match(css, /@keyframes particle-pulse/);
  const particleKeyframes = css.match(/@keyframes particle-fall[\s\S]*?@media/)?.[0] || "";
  assert.doesNotMatch(particleKeyframes, /(?:top|left|width|height)\s*:/);
});

test("preview and standalone keep the full selected particle amount on mobile", () => {
  const previewCss = read("assets/studio/style.css");
  const standaloneCss = buildStandaloneHtml({ particleEffect: "fireflies" }).match(/<style>([\s\S]*?)<\/style>/)?.[1] || "";

  assert.doesNotMatch(previewCss, /\.particle-layer span:nth-child\(n\+/);
  assert.doesNotMatch(standaloneCss, /\.particle-layer span:nth-child\(n\+/);
  assert.equal((buildStandaloneHtml({ particleEffect: "fireflies", particleAmount: 500 }).match(/<span style="--x:/g) || []).length, 80);
});

test("particle palettes adapt to each template and render above all invitation content", () => {
  const previewCss = read("assets/studio/style.css");
  const standaloneCss = buildStandaloneHtml({ particleEffect: "sparkle" }).match(/<style>([\s\S]*?)<\/style>/)?.[1] || "";

  for (const css of [previewCss, standaloneCss]) {
    assert.match(css, /--particle-light:/);
    assert.match(css, /--particle-accent:/);
    assert.match(css, /--particle-edge:/);
    assert.match(css, /\.particle-layer\s*\{[^}]*z-index:\s*10[^}]*pointer-events:\s*none/s);
    assert.doesNotMatch(css, /\.invitation-card\s*>\s*:not\(\.particle-layer\)[^{]*\{[^}]*z-index/s);
    assert.match(css, /background:\s*var\(--particle-light\)/);
  }
});

test("standalone HTML conditionally embeds NAVER maps through the real-URL map page", () => {
  const enabledHtml = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    clientSecret: "must-not-be-embedded",
    mapEnabled: true,
    mapLatitude: 37.5446,
    mapLongitude: 127.0559,
    mapZoom: 16,
    mapUrl: "https://map.naver.com/example"
  });
  const disabledHtml = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    mapEnabled: false
  });

  assert.match(enabledHtml, /data-dynamic-map/);
  assert.match(enabledHtml, /data-map-status role="status" aria-live="polite"/);
  // Loading NAVER in the about:srcdoc invitation fails authorization.
  assert.doesNotMatch(enabledHtml, /oapi\.map\.naver\.com/);
  assert.match(enabledHtml, /\/assets\/integrations\/naver-map\.html/);
  assert.match(enabledHtml, /key: "public-client-id"/);
  assert.match(enabledHtml, /37\.5446/);
  assert.match(enabledHtml, /127\.0559/);
  assert.match(enabledHtml, /location\.protocol === "file:"/);
  assert.match(enabledHtml, /event\.data\.state === "failed"\) fail\(canvas\)/);
  assert.match(enabledHtml, /if \(!canvas\.dataset\.mapState\) fail\(canvas\); \}, 15000\)/);
  assert.match(enabledHtml, /https:\/\/map\.naver\.com\/example/);
  assert.match(enabledHtml, /id="invitation-data" type="application\/json"/);
  assert.doesNotMatch(enabledHtml, /must-not-be-embedded|clientSecret/);
  assert.doesNotMatch(disabledHtml, /naver-map\.html|oapi\.map\.naver\.com/);
});

test("standalone HTML renders multiple course maps with one shared map-frame script", () => {
  const html = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    stops: [
      {
        time: "14:00",
        label: "CAFE",
        place: "첫 장소",
        mapUrl: "https://map.naver.com/first",
        mapEnabled: true,
        mapLatitude: 37.5446,
        mapLongitude: 127.0559,
        mapZoom: 17
      },
      {
        time: "17:00",
        label: "WALK",
        place: "두 번째 장소",
        mapUrl: "https://map.naver.com/second",
        mapEnabled: true,
        mapLatitude: 37.548,
        mapLongitude: 127.041,
        mapZoom: 15
      }
    ]
  });

  assert.equal((html.match(/data-dynamic-map data-latitude/g) || []).length, 2);
  assert.equal((html.match(/\/assets\/integrations\/naver-map\.html/g) || []).length, 1);
  assert.match(html, /data-latitude="37\.5446"/);
  assert.match(html, /data-latitude="37\.548"/);
  assert.match(html, /https:\/\/map\.naver\.com\/first/);
  assert.match(html, /https:\/\/map\.naver\.com\/second/);
  assert.match(html, /querySelectorAll\("\[data-dynamic-map\]"\)/);
});

test("enabled course maps get a place-search fallback when no map URL is provided", () => {
  const html = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    stops: [{
      place: "성수연방 카페",
      mapEnabled: true,
      mapLatitude: 37.5446,
      mapLongitude: 127.0559
    }]
  });

  assert.match(html, /https:\/\/map\.naver\.com\/p\/search\/%EC%84%B1%EC%88%98%EC%97%B0%EB%B0%A9%20%EC%B9%B4%ED%8E%98/);
});

test("place names get useful NAVER search links without manual map URLs", () => {
  const html = buildStandaloneHtml({
    location: "성수역 3번 출구",
    mapEnabled: false,
    stops: [{ time: "14:00", label: "MEET", place: "서울숲" }]
  });

  assert.match(html, /https:\/\/map\.naver\.com\/p\/search\/%EC%84%B1%EC%88%98%EC%97%AD%203%EB%B2%88%20%EC%B6%9C%EA%B5%AC/);
  assert.match(html, /https:\/\/map\.naver\.com\/p\/search\/%EC%84%9C%EC%9A%B8%EC%88%B2/);
});

test("every enabled map keeps a fallback even when its label and URL are blank", () => {
  const html = buildStandaloneHtml({
    naverMapClientId: "public-client-id",
    location: "",
    mapUrl: "",
    mapEnabled: true,
    mapLatitude: 37.5446,
    mapLongitude: 127.0559,
    stops: [{
      label: "MAP",
      mapEnabled: true,
      mapLatitude: 37.548,
      mapLongitude: 127.041
    }]
  });

  assert.equal((html.match(/href="https:\/\/map\.naver\.com\/"/g) || []).length, 2);
});

test("standalone HTML preserves the preview typography", () => {
  const html = buildStandaloneHtml({
    title: "성수에서 보내는 하루",
    subtitle: "카페에서 시작하는 오후",
    message: "함께 오래 기억할 하루를 만들고 싶어요."
  });

  assert.match(html, /fonts\.googleapis\.com\/css2\?family=Cormorant\+Garamond/);
  assert.match(html, /family=Gowun\+Batang/);
  assert.match(html, /family=Noto\+Sans\+KR/);
  assert.doesNotMatch(html, /family=Playfair|family=DM\+Serif|family=Great\+Vibes|family=Libre\+Baskerville|family=Nanum|family=Song\+Myung|family=Noto\+Serif/);
  assert.match(html, /body\{[^}]*font-family:"Noto Sans KR",sans-serif/);
  assert.match(html, /--font-en:'Cormorant Garamond'/);
  assert.match(html, /--font-ko:'Gowun Batang'/);
  assert.match(html, /\.invite-hero h1\{[^}]*font-family:var\(--font-en\),var\(--font-ko\),serif/);
  assert.match(html, /\.invite-subtitle\{[^}]*font-family:var\(--font-ko\),serif/);
  assert.match(html, /overflow-wrap:anywhere/);
});

test("standalone HTML preserves selected English and Korean fonts", () => {
  const html = buildStandaloneHtml({
    title: "A Day in Seongsu",
    englishFont: "great-vibes",
    koreanFont: "gmarket-sans"
  });

  assert.match(html, /--font-en:'Great Vibes'/);
  assert.match(html, /--font-ko:'Gmarket Sans'/);
  assert.match(html, /"englishFont":"great-vibes"/);
  assert.match(html, /"koreanFont":"gmarket-sans"/);
  assert.match(html, /GmarketSansMedium\.woff/);
});

test("buildFontsUrl requests only the invitation's two families plus Noto Sans KR", () => {
  const url = buildFontsUrl({ englishFont: "cormorant-garamond", koreanFont: "gowun-batang" });

  assert.match(url, /^https:\/\/fonts\.googleapis\.com\/css2\?/);
  assert.match(url, /family=Cormorant\+Garamond/);
  assert.match(url, /family=Gowun\+Batang/);
  assert.match(url, /family=Noto\+Sans\+KR/);
  assert.equal((url.match(/family=/g) || []).length, 3, `expected exactly 3 families, got: ${url}`);
});

test("buildFontsUrl never requests Gmarket Sans, which is self-hosted", () => {
  const url = buildFontsUrl({ englishFont: "gmarket-sans", koreanFont: "gmarket-sans" });

  assert.doesNotMatch(url, /Gmarket/);
  assert.equal((url.match(/family=/g) || []).length, 1, `expected only the chrome font, got: ${url}`);
});

test("the standalone document's fonts link carries no family beyond the two chosen plus chrome", () => {
  const html = buildStandaloneHtml({
    templateId: "royal",
    englishFont: "cormorant-garamond",
    koreanFont: "gowun-batang"
  });
  const [, fontsHref] = html.match(/<link href="([^"]+fonts\.googleapis\.com[^"]+)" rel="stylesheet">/) || [];
  assert.ok(fontsHref, "fonts stylesheet link not found");
  const fontsUrl = fontsHref.replace(/&amp;/g, "&");

  assert.equal((fontsUrl.match(/family=/g) || []).length, 3, `expected exactly 3 families, got: ${fontsUrl}`);
});

test("every font id maps to a fallback stack ending in a generic family", () => {
  const genericFamilies = new Set(["serif", "sans-serif", "cursive"]);
  for (const fonts of [englishFonts, koreanFonts]) {
    for (const [id, { family, fallback }] of Object.entries(fonts)) {
      assert.ok(family, `${id} has no family name`);
      assert.ok(fallback, `${id} has no fallback stack`);
      const lastLink = fallback.split(",").map((part) => part.trim()).pop();
      assert.ok(genericFamilies.has(lastLink), `${id}'s fallback "${fallback}" does not end in a generic family`);
    }
  }
});

test("map provider defaults to NAVER for invitations saved before Google support", () => {
  assert.equal(normalizeInvitation({}).mapProvider, "naver");
  assert.equal(normalizeInvitation({ mapProvider: "google" }).mapProvider, "google");
  assert.equal(normalizeInvitation({ mapProvider: "kakao" }).mapProvider, "naver");
  assert.equal(normalizeInvitation({ googleMapsApiKey: "AIza_valid-Key123" }).googleMapsApiKey, "AIza_valid-Key123");
  assert.equal(normalizeInvitation({ googleMapsApiKey: "bad key\"><script>" }).googleMapsApiKey, "");
});

test("standalone HTML draws Google maps through the real-URL map page, never in the srcdoc document", () => {
  const html = buildStandaloneHtml({
    mapProvider: "google",
    naverMapClientId: "public-client-id",
    googleMapsApiKey: "AIzaPublicKey",
    location: "Tour Eiffel",
    mapEnabled: true,
    mapLatitude: 48.8583701,
    mapLongitude: 2.2944813,
    stops: [{ time: "18:00", label: "DINNER", place: "Le Jules Verne", mapEnabled: true, mapLatitude: 48.8582, mapLongitude: 2.2945 }]
  }, { language: "en" });

  // Loading Google directly in an about:srcdoc invitation fails authorization.
  assert.doesNotMatch(html, /maps\.googleapis\.com/);
  assert.doesNotMatch(html, /oapi\.map\.naver\.com/);
  assert.match(html, /\/assets\/integrations\/google-map\.html/);
  assert.match(html, /key: "AIzaPublicKey"/);
  assert.match(html, /lang: "en"/);
  assert.match(html, /event\.data\?\.type !== "invitation-map"/);
  assert.match(html, /location\.protocol === "file:"/);
  assert.equal((html.match(/data-map-provider="google"/g) || []).length, 2);
  assert.match(html, /https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=Tour%20Eiffel/);
  assert.match(html, /https:\/\/www\.google\.com\/maps\/search\/\?api=1&amp;query=Le%20Jules%20Verne/);
  // The main button follows the provider; the guest's "open in app" row
  // offers both services on purpose.
  assert.doesNotMatch(html, /class="invite-map" href="https:\/\/map\.naver\.com/);
  assert.match(html, /class="invite-map-app" data-service="naver"/);
});

test("the Google map page keeps one-finger scrolling and reports its state to the invitation", () => {
  const page = read("assets/integrations/google-map.html");
  assert.match(page, /gestureHandling: "cooperative"/);
  assert.match(page, /window\.gm_authFailure = \(\) => report\("failed"\)/);
  assert.match(page, /type: "invitation-map", state/);
  assert.match(page, /location\.hash/);
  assert.match(page, /<meta name="robots" content="noindex">/);
});

test("a Google invitation without a key shows the button fallback instead of a loader", () => {
  const html = buildStandaloneHtml({
    mapProvider: "google",
    naverMapClientId: "public-client-id",
    location: "",
    mapEnabled: true,
    mapLatitude: 48.8583701,
    mapLongitude: 2.2944813
  });
  assert.doesNotMatch(html, /maps\.googleapis\.com|oapi\.map\.naver\.com/);
  // No label: the guest's button still opens the pinned coordinates.
  assert.match(html, /query=48\.8583701%2C2\.2944813/);
});

test("an author's own map link wins over the provider search link", () => {
  const html = buildStandaloneHtml({
    mapProvider: "google",
    location: "Somewhere",
    mapUrl: "https://map.naver.com/?lat=37.5&lng=127"
  });
  assert.match(html, /class="invite-map" href="https:\/\/map\.naver\.com\/\?lat=37\.5&amp;lng=127"/);
  assert.doesNotMatch(html, /class="invite-map" href="https:\/\/www\.google\.com/);
  // A NAVER link is also what the NAVER app button falls back to.
  assert.match(html, /data-service="naver" href="https:\/\/map\.naver\.com\/\?lat=37\.5&amp;lng=127"/);
});

test("the NAVER map page reports authorization failures to the invitation", () => {
  const page = read("assets/integrations/naver-map.html");
  assert.match(page, /window\.navermap_authFailure = \(\) => report\("failed"\)/);
  assert.match(page, /oapi\.map\.naver\.com\/openapi\/v3\/maps\.js\?ncpKeyId=/);
  assert.match(page, /type: "invitation-map", state/);
  assert.match(page, /location\.hash/);
  assert.match(page, /<meta name="robots" content="noindex">/);
});

/* The contract the shared viewer leans on: the language a published record
   carries is the language its frame is built in, and a record without one
   still produces the Korean document every earlier publication was. */
test("a standalone document is built in the language it is handed, and Korean when handed none", () => {
  const invitation = { title: "Dinner at ours", items: [{ id: "n1", type: "notice", heading: "Parking", body: "Level 2" }] };

  assert.match(buildStandaloneHtml(invitation, { language: "en" }), /<html lang="en">/);
  assert.match(buildStandaloneHtml(invitation, { language: "ko" }), /<html lang="ko">/);
  assert.match(buildStandaloneHtml(invitation), /<html lang="ko">/);
  assert.match(buildStandaloneHtml(invitation, {}), /<html lang="ko">/);
  // A stored value the product no longer ships must not break a guest's page.
  assert.match(buildStandaloneHtml(invitation, { language: "xx" }), /<html lang="ko">/);

  assert.equal(InvitationCore.readStandaloneLanguage(buildStandaloneHtml(invitation, { language: "en" })), "en");
});

/* Copy lives in the dictionaries, so these assertions name the key and
   resolve it rather than repeating the sentence. */
const InvitationI18n = require("../assets/i18n/i18n.js");
InvitationI18n.register("ko", require("../assets/i18n/dictionary-ko.js"));
InvitationI18n.register("en", require("../assets/i18n/dictionary-en.js"));
const en = (key, values) => InvitationI18n.t(key, values, "en");
const enCopy = (key, values) => new RegExp(en(key, values).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

/* An .ics is a real file format with real rules, so these assertions read the
   calendar out of the data URI and check the lines a calendar app actually
   needs rather than asserting on the markup that carries them. */
const calendarFileFrom = (markup) => {
  const match = markup.match(/href="data:text\/calendar;charset=utf-8,([^"]*)"/);
  assert.ok(match, `no calendar data URI in ${markup.slice(0, 120)}`);
  // The href has been through escapeHtml on its way into the attribute.
  const href = match[1].replace(/&amp;/g, "&").replace(/&#039;/g, "'").replace(/&quot;/g, '"');
  return decodeURIComponent(href);
};

test("an invitation with a picked date offers a calendar file for it", () => {
  const link = InvitationCore.renderCalendarLink({
    dateTime: "2026-12-19T17:00",
    timeZone: "Europe/London",
    title: "Rin & Jae",
    location: "Rooftop lounge, 2F"
  }, "en");

  assert.match(link, /<a class="invite-calendar-link"/);
  assert.match(link, /download="invitation\.ics"/);
  assert.match(link, enCopy("invitation.addToCalendar"));

  const ics = calendarFileFrom(link);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /VERSION:2\.0/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /DTSTART;TZID=Europe\/London:20261219T170000/);
  assert.match(ics, /DTEND;TZID=Europe\/London:20261219T190000/);
  assert.match(ics, /\r\nUID:[^\r\n]+\r\n/);
  assert.match(ics, /\r\nDTSTAMP:\d{8}T\d{6}Z\r\n/);
  assert.match(ics, /SUMMARY:Rin & Jae/);
  // RFC 5545 escapes the comma inside a text value; it must not read as a list.
  assert.match(ics, /LOCATION:Rooftop lounge\\, 2F/);
  assert.match(ics, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  // Folded to the 75-octet line limit, and no line may exceed it.
  for (const line of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(line, "utf8") <= 75, `line too long: ${line}`);
  }
});

test("the same invitation always produces the same calendar file", () => {
  const invitation = { dateTime: "2026-12-19T17:00", timeZone: "Europe/London", title: "Rin & Jae" };
  assert.equal(InvitationCore.renderCalendarLink(invitation, "en"), InvitationCore.renderCalendarLink(invitation, "en"));
  assert.notEqual(
    InvitationCore.renderCalendarLink(invitation, "en"),
    InvitationCore.renderCalendarLink({ ...invitation, title: "Someone else" }, "en")
  );
});

test("a date with no time zone becomes a floating calendar entry rather than a wrong one", () => {
  const ics = calendarFileFrom(InvitationCore.renderCalendarLink({ dateTime: "2026-12-19T17:00", title: "Party" }, "en"));
  assert.match(ics, /DTSTART:20261219T170000\r\n/);
  assert.doesNotMatch(ics, /TZID=/);
});

test("the calendar link comes with a Google Calendar route that needs no download", () => {
  const link = InvitationCore.renderCalendarLink({
    dateTime: "2026-12-19T17:00",
    timeZone: "Asia/Seoul",
    title: "Rin & Jae",
    location: "Rooftop lounge, 2F"
  }, "ko");
  const match = link.match(/<a class="invite-calendar-link invite-calendar-google" href="([^"]*)" target="_blank" rel="noopener noreferrer">/);
  assert.ok(match, link);
  const url = new URL(match[1].replace(/&amp;/g, "&"));
  assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
  assert.equal(url.searchParams.get("action"), "TEMPLATE");
  assert.equal(url.searchParams.get("text"), "Rin & Jae");
  assert.equal(url.searchParams.get("dates"), "20261219T170000/20261219T190000");
  assert.equal(url.searchParams.get("ctz"), "Asia/Seoul");
  assert.equal(url.searchParams.get("location"), "Rooftop lounge, 2F");
});

test("a Google Calendar link without a zone leaves the times floating", () => {
  const link = InvitationCore.renderCalendarLink({ dateTime: "2026-12-19T17:00", title: "Party" }, "en");
  const href = link.match(/invite-calendar-google" href="([^"]*)"/)[1].replace(/&amp;/g, "&");
  assert.equal(new URL(href).searchParams.has("ctz"), false);
  assert.equal(new URL(href).searchParams.has("location"), false);
});

test("no picked date, no calendar file", () => {
  assert.equal(InvitationCore.renderCalendarLink({ dateLabel: "Some Saturday" }, "en"), "");
  assert.equal(InvitationCore.renderCalendarLink({ dateTime: "not a date" }, "en"), "");
  assert.doesNotMatch(buildStandaloneHtml({ dateLabel: "Some Saturday" }), /text\/calendar/);
});

test("a calendar link cannot break out of the document it travels in", () => {
  const html = buildStandaloneHtml({
    dateTime: "2026-12-19T17:00",
    timeZone: "Europe/London",
    title: '"><script>alert(1)</script>',
    location: "A & B\nsecond line"
  }, { language: "en" });

  assert.doesNotMatch(html, /"><script>alert\(1\)<\/script>/);
  const ics = calendarFileFrom(html);
  assert.match(ics, /SUMMARY:"><script>alert\(1\)<\/script>/);
  // A raw newline inside a value would end the property line early.
  assert.match(ics, /LOCATION:A & B\\nsecond line/);
});

test("a calendar file escapes semicolons and backslashes, alongside the comma and newline it already escapes", () => {
  const ics = calendarFileFrom(InvitationCore.renderCalendarLink({
    dateTime: "2026-12-19T17:00",
    title: "Rin; Jae",
    location: "A\\B"
  }, "en"));
  // RFC 5545 §3.3.11: a bare semicolon inside a text value would otherwise be
  // read as a parameter delimiter.
  assert.match(ics, /SUMMARY:Rin\\; Jae/);
  // A backslash must be doubled first, or it would escape whatever follows it.
  assert.match(ics, /LOCATION:A\\\\B/);
});

test("a standalone document tells a guest whose clock disagrees which zone the times are in", () => {
  const html = buildStandaloneHtml({
    dateTime: "2026-12-19T17:00",
    timeZone: "Europe/London",
    title: "Rin & Jae"
  }, { language: "en" });

  assert.match(html, /<p class="invite-timezone-note" data-invitation-time-zone="Europe\/London" hidden>/);
  assert.match(html, enCopy("invitation.timeZoneNote", { zone: "Europe/London" }));
  // Hidden until the guest's own device says otherwise.
  assert.match(html, /Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone/);
  assert.match(html, /note\.hidden = false/);

  const withoutZone = buildStandaloneHtml({ dateTime: "2026-12-19T17:00" }, { language: "en" });
  // The stylesheet always carries the rule; what must be absent is the note.
  assert.doesNotMatch(withoutZone, /<p class="invite-timezone-note"/);
});

test("a picked date with no words of its own is formatted for the language it is rendered in", () => {
  const invitation = { dateTime: "2026-12-19T17:00", timeZone: "Europe/London", dateLabel: "" };

  assert.match(buildStandaloneHtml(invitation, { language: "en-GB" }), /19 Dec 2026, 17:00/);
  assert.match(buildStandaloneHtml(invitation, { language: "en-US" }), /Sat, Dec 19, 2026 · 5:00 PM/);
  assert.match(buildStandaloneHtml(invitation, { language: "ko" }), /2026\.12\.19 \(토\) 17:00/);
  // The region steers the date only; the document is still an English one.
  assert.match(buildStandaloneHtml(invitation, { language: "en-GB" }), /<html lang="en">/);
});

test("an invitation that only ever had a dateLabel keeps working untouched", () => {
  const legacy = normalizeInvitation({ dateLabel: "2026.09.12 SAT 14:00" });

  assert.equal(legacy.dateLabel, "2026.09.12 SAT 14:00");
  assert.equal(legacy.dateTime, "");
  assert.equal(legacy.timeZone, "");
  const html = buildStandaloneHtml(legacy, { language: "en" });
  assert.match(html, /2026\.09\.12 SAT 14:00/);
  assert.doesNotMatch(html, /text\/calendar/);
  assert.doesNotMatch(html, /<p class="invite-timezone-note"/);
});

test("a time zone the browser cannot name is dropped rather than carried", () => {
  assert.equal(normalizeInvitation({ dateTime: "2026-12-19T17:00", timeZone: "Mars/Olympus" }).timeZone, "");
  assert.equal(normalizeInvitation({ dateTime: "2026-12-19T17:00", timeZone: "Europe/London" }).timeZone, "Europe/London");
  assert.equal(normalizeInvitation({ dateTime: "2026-12-19T17:00:30" }).dateTime, "2026-12-19T17:00");
});

test("a page points at the artwork file while a kept file carries the picture inside it", () => {
  const TemplateArtIndex = require("../assets/invitation/template-art-index.js");
  const invitation = { templateId: "botanical", title: "Art test" };

  // Every decorated template the index knows resolves to a real file.
  for (const templateId of TemplateArtIndex.templateIds) {
    assert.match(TemplateArtIndex.getUrl(templateId), /^\/assets\/invitation\/template-art\/[a-z-]+\.webp$/);
    assert.ok(fs.existsSync(path.join(root, TemplateArtIndex.getUrl(templateId).slice(1))), templateId);
  }

  // A portable document inlines what it was handed, so it opens with no network.
  const portable = buildStandaloneHtml(invitation, { artSrc: "data:image/webp;base64,UklGRiQ=" });
  assert.match(portable, /data:image\/webp;base64,UklGRiQ=/);

  // The studio and a guest's page render the same invitation without it.
  const online = InvitationCore.renderInvitationBody(invitation, { artSrc: "" });
  assert.ok(online.length > 0);
});

test("the art index is small enough to load on every page", () => {
  const index = fs.statSync(path.join(root, "assets/invitation/template-art-index.js")).size;
  const inlined = fs.statSync(path.join(root, "assets/invitation/template-art.js")).size;
  // The inlined module is ~1.5MB. Pages must not carry it to show one picture.
  assert.ok(index < 8 * 1024, `index is ${index} bytes`);
  assert.ok(inlined > 64 * index);
});


test("the guest gets NAVER Map and Google Maps buttons that launch the apps", () => {
  const targets = InvitationCore.buildMapAppTargets({ mapLatitude: 37.5741694, mapLongitude: 126.9916905 }, "살롱순라");
  assert.equal(targets.naver.web, "https://map.naver.com/p/search/%EC%82%B4%EB%A1%B1%EC%88%9C%EB%9D%BC");
  assert.equal(targets.naver.app, "nmap://place?lat=37.5741694&lng=126.9916905&name=%EC%82%B4%EB%A1%B1%EC%88%9C%EB%9D%BC&appname=invitation-maker");
  assert.equal(targets.google.web, "https://www.google.com/maps/search/?api=1&query=37.5741694%2C126.9916905");

  const byName = InvitationCore.buildMapAppTargets({ mapLatitude: null, mapLongitude: null }, "Seoul Forest");
  assert.equal(byName.naver.app, "nmap://search?query=Seoul%20Forest&appname=invitation-maker");
  assert.equal(byName.google.web, "https://www.google.com/maps/search/?api=1&query=Seoul%20Forest");

  assert.equal(InvitationCore.buildMapAppTargets({ mapLatitude: null, mapLongitude: null }, ""), null);
  assert.equal(InvitationCore.renderMapAppLinks({}, "", "ko"), "");
});

test("a pasted share link from either service becomes that service's button", () => {
  const naver = InvitationCore.buildMapAppTargets({ mapUrl: "https://naver.me/5abcDEF", mapLatitude: null, mapLongitude: null }, "카페");
  assert.equal(naver.naver.web, "https://naver.me/5abcDEF");
  assert.match(naver.google.web, /query=%EC%B9%B4%ED%8E%98/);
  const google = InvitationCore.buildMapAppTargets({ mapUrl: "https://maps.app.goo.gl/AbC123", mapLatitude: null, mapLongitude: null }, "");
  assert.equal(google.google.web, "https://maps.app.goo.gl/AbC123");
  assert.equal(google.naver, null);
  // A look-alike host is not either service.
  const fake = InvitationCore.buildMapAppTargets({ mapUrl: "https://naver.me.evil.test/x", mapLatitude: null, mapLongitude: null }, "");
  assert.equal(fake, null);
});

test("a standalone invitation rewrites the app buttons to intents only on Android", () => {
  const html = buildStandaloneHtml({ location: "Seoul Forest", mapEnabled: false }, { language: "ko" });
  assert.match(html, /class="invite-map-app" data-service="naver" href="https:\/\/map\.naver\.com\/p\/search\/Seoul%20Forest"[^>]*data-android-package="com\.nhn\.android\.nmap"/);
  assert.match(html, /data-service="google"[^>]*data-android-package="com\.google\.android\.apps\.maps"/);
  assert.match(html, /if \(!\/Android\/i\.test\(navigator\.userAgent/);
  assert.match(html, /S\.browser_fallback_url=/);
});

test("a Google short link stays a web link, which is what opens the Google Maps app", () => {
  const html = InvitationCore.renderMapAppLinks({ mapUrl: "https://maps.app.goo.gl/AbC123" }, "카페", "ko");
  const google = html.match(/<a[^>]*data-service="google"[^>]*>/)[0];
  assert.match(google, /href="https:\/\/maps\.app\.goo\.gl\/AbC123"/);
  assert.doesNotMatch(google, /data-android-package/);
});

test("a shared page only launches NAVER and Google map addresses for its invitation", () => {
  const { buildMapAppLaunchUrl } = InvitationCore;
  const web = "https://map.naver.com/p/search/cafe";
  assert.equal(
    buildMapAppLaunchUrl({ service: "naver", app: "nmap://search?query=cafe&appname=invitation-maker", web }),
    `intent://search?query=cafe&appname=invitation-maker#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(web)};end`
  );
  const googleWeb = "https://www.google.com/maps/search/?api=1&query=cafe";
  assert.match(
    buildMapAppLaunchUrl({ service: "google", app: googleWeb, web: googleWeb }),
    /^intent:\/\/www\.google\.com\/maps\/search\/\?api=1&query=cafe#Intent;scheme=https;package=com\.google\.android\.apps\.maps;/
  );
  // Anything else is only ever the web link.
  assert.equal(buildMapAppLaunchUrl({ service: "naver", app: "nmap://search?query=x#Intent;package=evil;end", web }), web);
  assert.equal(buildMapAppLaunchUrl({ service: "naver", app: "tel://search?query=1", web }), web);
  assert.equal(buildMapAppLaunchUrl({ service: "google", app: "https://evil.test/maps", web: googleWeb }), googleWeb);
  assert.equal(buildMapAppLaunchUrl({ service: "bank", app: "nmap://search?query=x", web }), web);
  assert.equal(buildMapAppLaunchUrl({ service: "naver", app: "nmap://search?query=x", web: "javascript:alert(1)" }), "");
  assert.equal(buildMapAppLaunchUrl(), "");
});

test("a shared page answers only its own invitation frame about map apps", () => {
  const { hostMapApps } = require("../assets/publishing/shared-invitation.js");
  const replies = [];
  const opened = [];
  const contentWindow = { postMessage: (data) => replies.push(data) };
  let listener;
  hostMapApps({ contentWindow }, {
    addEventListener: (type, handler) => { listener = handler; },
    open: (...args) => opened.push(args)
  });
  const open = { type: "invitation:map-app-open", service: "naver", app: "nmap://search?query=cafe", web: "https://map.naver.com/p/search/cafe" };
  listener({ source: {}, data: { type: "invitation:map-app-ready" } });
  listener({ source: {}, data: open });
  assert.deepEqual([replies, opened], [[], []]);
  listener({ source: contentWindow, data: { type: "invitation:map-app-ready" } });
  listener({ source: contentWindow, data: open });
  assert.deepEqual(replies, [{ type: "invitation:map-app-host" }]);
  assert.match(opened[0][0], /^intent:\/\/search\?query=cafe#Intent;/);
});

test("a shared page opens the full address behind a Google short link once it knows it", async () => {
  const { hostMapApps } = require("../assets/publishing/shared-invitation.js");
  const short = "https://maps.app.goo.gl/AbC123";
  const full = "https://www.google.co.kr/maps/place/Cafe/@37.5,126.9,19z/data=!3d37.5!4d126.9";
  const setup = (fetch) => {
    const opened = [];
    const contentWindow = { postMessage() {} };
    let listener;
    hostMapApps({ contentWindow }, {
      addEventListener: (type, handler) => { listener = handler; },
      open: (url) => opened.push(url)
    }, fetch);
    return { opened, send: (data) => listener({ source: contentWindow, data }) };
  };
  const ready = { type: "invitation:map-app-ready", links: [short, short, "https://map.naver.com/p/search/cafe"] };
  const open = { type: "invitation:map-app-open", service: "google", app: null, web: short };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  const requests = [];
  const page = setup(async (url) => { requests.push(url); return { ok: true, json: async () => ({ url: full }) }; });
  page.send(ready);
  page.send(open);
  await settle();
  page.send(open);
  assert.deepEqual(requests, [`/api/map-link?url=${encodeURIComponent(short)}`]);
  assert.equal(page.opened[0], short);
  assert.match(page.opened[1], /^intent:\/\/www\.google\.co\.kr\/maps\/place\/Cafe\/.*;package=com\.google\.android\.apps\.maps;/);

  for (const answer of [{ ok: false }, { ok: true, json: async () => ({ url: "https://evil.test/maps" }) }]) {
    const failed = setup(async () => answer);
    failed.send(ready);
    await settle();
    failed.send(open);
    assert.deepEqual(failed.opened, [short]);
  }
});

test("every inline script in a standalone invitation parses", () => {
  const vm = require("node:vm");
  const html = buildStandaloneHtml({ location: "Seoul Forest", dateTime: "2027-01-23T18:30", timeZone: "Asia/Seoul", mapEnabled: true, mapLatitude: 37.54, mapLongitude: 127.04, naverMapClientId: "id" }, { language: "ko" });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  assert.ok(scripts.length >= 2);
  for (const source of scripts) assert.doesNotThrow(() => new vm.Script(source), source.slice(0, 120));
});

test("a family line reads as one sentence in each language", () => {
  const items = [{ id: "family-1", type: "family", parents: "김영수 · <박미경>", relation: "아들", name: "민준" }];
  const korean = InvitationCore.renderInvitationBody({ items }, { language: "ko" });
  assert.match(korean, /<span>김영수 · &lt;박미경&gt;의 아들<\/span> <strong>민준<\/strong>/);

  const english = InvitationCore.renderInvitationBody(
    { items: [{ id: "family-1", type: "family", parents: "Peter & Joan", relation: "Son", name: "Henry" }] },
    { language: "en" }
  );
  assert.match(english, /<span>Son of Peter &amp; Joan<\/span> <strong>Henry<\/strong>/);

  const parentsOnly = InvitationCore.renderInvitationBody({ items: [{ type: "family", parents: "김영수", name: "민준" }] }, { language: "ko" });
  assert.match(parentsOnly, /<span>김영수<\/span> <strong>민준<\/strong>/);
  assert.equal(normalizeInvitation({ items: [{ type: "family", relation: "아들" }] }).items.length, 0);
});

test("an account is folded, escaped, and copyable only when it has a number", () => {
  const account = { id: "account-1", type: "account", label: "신랑측", bank: "가나<은행>", number: "000-0000", holder: "김민준" };
  const html = buildStandaloneHtml({ items: [account] }, { language: "ko" });
  assert.match(html, /<details class="invite-account">/);
  assert.match(html, /data-copy-account="가나&lt;은행&gt; 000-0000"/);
  assert.match(html, /<script>document\.addEventListener\("click"/);

  const withoutNumber = InvitationCore.renderInvitationBody({ items: [{ ...account, number: "" }] }, { language: "ko" });
  assert.doesNotMatch(withoutNumber, /data-copy-account/);
  assert.doesNotMatch(buildStandaloneHtml({ items: [] }), /document\.addEventListener\("click"/);
});

test("the date, place and host labels follow the invitation's language", () => {
  assert.match(InvitationCore.renderInvitationBody({}, { language: "ko" }), /<span>일시<\/span>[\s\S]*<span>장소<\/span>[\s\S]*<span>초대하는 사람<\/span>/);
  assert.match(InvitationCore.renderInvitationBody({}, { language: "en" }), /<span>Date<\/span>[\s\S]*<span>Place<\/span>[\s\S]*<span>Host<\/span>/);
});
