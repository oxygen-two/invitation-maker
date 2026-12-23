const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { once } = require("node:events");

const { createHandler } = require("../server/http.cjs");
const { previewFor, renderInvitationPage, formatDateTime } = require("../server/publishing/invitation-page.cjs");

const root = path.resolve(__dirname, "..");
const ID = "AbCdEfGhIjKlMnOpQrStUv";

const repositoryWith = (records) => {
  const reads = [];
  return {
    reads,
    refreshes: 0,
    async get(id) {
      reads.push(id);
      return records[id] || null;
    },
    async refreshExpiry() {
      this.refreshes += 1;
    }
  };
};

const fetchPage = async (handler, pathName) => {
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}${pathName}`);
    return { status: response.status, headers: response.headers, body: await response.text() };
  } finally {
    server.close();
    await once(server, "close");
  }
};

const record = {
  id: ID,
  language: "ko",
  expiresAt: null,
  invitation: {
    title: "지수 & 민호 결혼합니다",
    subtitle: "봄날의 약속",
    dateTime: "2027-04-17T12:30",
    location: "더채플 앳 청담"
  }
};

test("a published link carries the invitation's own preview card for messenger crawlers", async () => {
  const repository = repositoryWith({ [ID]: record });
  const handler = createHandler({
    repository,
    config: { staticRoot: root, publicBaseUrl: "https://invite.example" }
  });
  const page = await fetchPage(handler, `/i/${ID}`);

  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);
  assert.equal(page.headers.get("x-robots-tag"), "noindex");
  assert.match(page.body, /<meta property="og:title" content="지수 &amp; 민호 결혼합니다">/);
  assert.match(page.body, /<meta property="og:description" content="2027년 4월 17일 토 오후 12:30 · 더채플 앳 청담">/);
  assert.match(page.body, /<meta property="og:url" content="https:\/\/invite\.example\/i\/AbCdEfGhIjKlMnOpQrStUv">/);
  assert.match(page.body, /<meta property="og:image" content="https:\/\/invite\.example\/assets\/media\/social-preview-v2\.png">/);
  // Still the guest viewer, still kept out of search.
  assert.match(page.body, /id="shared-invitation-frame"/);
  assert.match(page.body, /<meta name="robots" content="noindex">/);
  // Unfurling a link is not a guest reading it.
  assert.equal(repository.refreshes, 0);
});

test("production's rewritten form of the link is served the same page", async () => {
  const handler = createHandler({ repository: repositoryWith({ [ID]: record }), config: { staticRoot: root } });
  const page = await fetchPage(handler, `/api/invitations.js?view=page&id=${ID}`);
  assert.equal(page.status, 200);
  assert.match(page.body, /og:title" content="지수 &amp; 민호 결혼합니다"/);
  // No configured base URL: no absolute URL tags built from the Host header.
  assert.doesNotMatch(page.body, /og:url|og:image"/);
});

test("a missing, expired or unreachable invitation still gets the plain viewer shell", async () => {
  const expired = { ...record, expiresAt: "2000-01-01T00:00:00.000Z" };
  for (const repository of [
    repositoryWith({}),
    repositoryWith({ [ID]: expired }),
    { async get() { throw new Error("down"); } },
    null
  ]) {
    const handler = createHandler({ repository, config: { staticRoot: root } });
    const page = await fetchPage(handler, `/i/${ID}`);
    assert.equal(page.status, 200);
    assert.match(page.body, /id="shared-invitation-frame"/);
    assert.doesNotMatch(page.body, /og:title/);
  }
});

test("a slow database cannot hold the guest's page hostage", async () => {
  const html = await renderInvitationPage({
    shellHtml: "<html><head></head><body></body></html>",
    repository: { get: () => new Promise(() => {}) },
    id: ID,
    timeoutMs: 20
  });
  assert.equal(html, "<html><head></head><body></body></html>");
});

test("the preview text never breaks out of its attribute", async () => {
  const html = await renderInvitationPage({
    shellHtml: "<html><head></head><body></body></html>",
    repository: repositoryWith({ [ID]: { invitation: { title: '"><script>alert(1)</script>' } } }),
    id: ID
  });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /og:title" content="&quot;&gt;&lt;script&gt;/);
});

test("preview text falls back sensibly and follows the invitation's language", () => {
  assert.deepEqual(previewFor({ language: "en", invitation: { title: "", subtitle: "Come along" } }), {
    title: "Invitation",
    description: "Come along",
    language: "en"
  });
  assert.equal(previewFor({ invitation: { title: "생일", dateLabel: "토요일 저녁" } }).description, "토요일 저녁");
  assert.equal(formatDateTime("2027-04-17T19:05", "en"), "Saturday, April 17, 2027 at 7:05 PM".replace("Saturday", "Sat"));
  assert.equal(formatDateTime("not a date", "ko"), "");
});
