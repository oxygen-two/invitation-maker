const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { buildSearchPages } = require("../scripts/build-search-pages.cjs");
const { shouldCopyRootFile } = require("../scripts/build-public.cjs");
const { staticFileFor } = require("../server/http/static.cjs");
const occasions = require("../scripts/search-pages/occasions.cjs");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const ORIGIN = "https://invitation-maker-one.vercel.app";
const ROUTES = {
  "/en": "en.html",
  "/en/guide": "en-guide.html",
  ...Object.fromEntries(occasions.map(({ slug }) => [`/${slug}`, `${slug}.html`]))
};

test("the generated search pages are up to date with their sources", () => {
  for (const [file, html] of Object.entries(buildSearchPages())) {
    assert.ok(read(file) === html, `${file} is stale: run node scripts/build-search-pages.cjs and commit the result`);
  }
});

test("every search page is routed, shipped, listed in the sitemap and self-canonical", () => {
  const { routes } = JSON.parse(read("vercel.json"));
  const filesystem = routes.findIndex((route) => route.handle === "filesystem");
  const sitemap = read("sitemap.xml");
  for (const [url, file] of Object.entries(ROUTES)) {
    const index = routes.findIndex((route) => route.src === url && route.dest === `/${file}`);
    assert.ok(index >= 0 && index < filesystem, `${url} has no vercel route`);
    assert.equal(staticFileFor(root, url), path.join(root, file));
    assert.ok(shouldCopyRootFile(file));
    assert.ok(sitemap.includes(`<loc>${ORIGIN}${url}</loc>`), `${url} is not in the sitemap`);
    const html = read(file);
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}${url}">`), `${file} canonical`);
    assert.doesNotMatch(html, /noindex/);
    assert.doesNotMatch(html, /-site-verification/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, `${file} needs exactly one h1`);
  }
});

test("Korean and English versions name each other, and themselves, in hreflang", () => {
  for (const [korean, english, files] of [["/", "/en", ["index.html", "en.html"]], ["/guide", "/en/guide", ["guide.html", "en-guide.html"]]]) {
    for (const file of files) {
      const html = read(file);
      for (const [language, url] of [["ko", korean], ["en", english], ["x-default", english]]) {
        assert.ok(html.includes(`<link rel="alternate" hreflang="${language}" href="${ORIGIN}${url}">`), `${file}: ${language}`);
      }
    }
  }
});

test("the English pages carry no Korean outside the link back", () => {
  for (const file of ["en.html", "en-guide.html"]) {
    const html = read(file).replace('<a href="/welcome" hreflang="ko" lang="ko">한국어</a>', "");
    assert.doesNotMatch(html, /[가-힣]/, file);
    assert.match(html, /<html lang="en" data-i18n-lang="en"/);
  }
});

test("each occasion page is its own page, not the same one with a word swapped", () => {
  const seen = new Set();
  for (const { title, description, checklist, wording } of occasions) {
    for (const text of [title, description, ...checklist, ...wording.map((entry) => entry.text)]) {
      assert.ok(!seen.has(text), `repeated copy: ${text}`);
      seen.add(text);
    }
  }
});

/* Googlebot renders with an en-US browser. Before this rule the Korean landing
   turned English in front of it, and was indexed that way. */
test("a page's declared language beats the browser's, and only /en beats the visitor's own choice", () => {
  const vm = require("node:vm");
  const load = (attributes) => {
    const context = { document: { documentElement: { getAttribute: (name) => attributes[name] ?? null } }, URLSearchParams };
    vm.runInNewContext(read("assets/i18n/i18n.js"), context);
    return (options) => context.InvitationI18n.resolve({ search: "", stored: null, navigatorLanguages: ["en-US"], ...options }).language;
  };
  const korean = load({ "data-i18n-default": "ko" });
  assert.equal(korean(), "ko");
  assert.equal(korean({ stored: "en" }), "en");
  assert.equal(korean({ search: "?lang=en" }), "en");
  const english = load({ "data-i18n-lang": "en" });
  assert.equal(english({ stored: "ko", navigatorLanguages: ["ko-KR"] }), "en");
  assert.equal(load({})(), "en", "the studio still follows the browser");

  for (const file of ["index.html", "guide.html"]) assert.match(read(file), /<html lang="ko" data-i18n-default="ko"/);
});

test("the site icon is a crawlable file, not a data URI", () => {
  const ico = fs.readFileSync(path.join(root, "favicon.ico"));
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico[6], 48);
  assert.ok(shouldCopyRootFile("favicon.ico"));
  assert.equal(staticFileFor(root, "/favicon.ico"), path.join(root, "favicon.ico"));
  assert.ok(fs.existsSync(path.join(root, "assets/media/icon-192.png")));
  for (const file of ["index.html", "guide.html", "privacy.html", "terms.html"]) {
    assert.match(read(file), /<link rel="icon" href="\/favicon\.ico"/, file);
  }
});
