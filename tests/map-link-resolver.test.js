const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");

const { resolveMapLink, naverPlaceId, naverCoordinatesFromPage } = require("../server/maps/link-resolver.cjs");
const { createHandler } = require("../server/http.cjs");
const MapLocation = require("../assets/integrations/map-location.js");

/* A scripted web: url -> { status, location?, body? }. Records every URL
   requested so a test can prove nothing outside the map hosts was touched. */
const fakeWeb = (pages) => {
  const requested = [];
  const fetch = async (url) => {
    requested.push(url);
    const page = pages[url];
    if (!page) return new Response("missing", { status: 404 });
    const headers = page.location ? { location: page.location } : { "content-type": "text/html" };
    return new Response(page.body ?? "", { status: page.status, headers });
  };
  return { fetch, requested };
};

const placePage = (id, { x, y, name }) => `<html><script>window.__APOLLO_STATE__ = {"PlaceDetailBase:${id}":{"__typename":"PlaceDetailBase","id":"${id}","name":"${name}","coordinate":{"__typename":"Coordinate","x":"${x}","y":"${y}","mapZoomLevel":12}},"Other:1":{"coordinate":{"x":"1","y":"2"}}};</script></html>`;

test("a naver.me share link resolves to the place's own coordinates", async () => {
  const web = fakeWeb({
    "https://naver.me/xAtWyIdS": { status: 307, location: "https://m.place.naver.com/share?id=1266673496&appMode=detail" },
    "https://m.place.naver.com/place/1266673496/home": { status: 302, location: "/restaurant/1266673496/home" },
    "https://m.place.naver.com/restaurant/1266673496/home": { status: 200, body: placePage("1266673496", { x: "126.9916936", y: "37.5741979", name: "살롱순라 서순라길점" }) }
  });
  const result = await resolveMapLink("https://naver.me/xAtWyIdS", { fetch: web.fetch });
  assert.deepEqual(result, {
    url: "https://m.place.naver.com/share?id=1266673496&appMode=detail",
    latitude: 37.5741979,
    longitude: 126.9916936,
    name: "살롱순라 서순라길점"
  });
  assert.ok(web.requested.every((url) => /^https:\/\/(naver\.me|m\.place\.naver\.com)\//.test(url)), web.requested.join("\n"));
});

test("a map.naver.com place page needs no redirect at all", async () => {
  const web = fakeWeb({
    "https://m.place.naver.com/place/1075942085/home": { status: 200, body: placePage("1075942085", { x: "126.9206539", y: "37.5556083", name: "로렐스튜디오" }) }
  });
  const result = await resolveMapLink("https://map.naver.com/p/entry/place/1075942085?placePath=%2Fhome", { fetch: web.fetch });
  assert.equal(result.latitude, 37.5556083);
  assert.equal(result.longitude, 126.9206539);
  assert.deepEqual(web.requested, ["https://m.place.naver.com/place/1075942085/home"]);
});

test("a Google short link returns the full URL and is never followed past Google Maps", async () => {
  const full = "https://www.google.co.kr/maps/place/Laurel+Studio/@37.5559465,126.9216287,19z/data=!4m7!3m6!1s0x1:0x2!8m2!3d37.5555419!4d126.9206626";
  const web = fakeWeb({ "https://maps.app.goo.gl/XGoNpjJvSEnaEB5j7": { status: 302, location: full } });
  const result = await resolveMapLink("https://maps.app.goo.gl/XGoNpjJvSEnaEB5j7", { fetch: web.fetch });
  assert.deepEqual(result, { url: full });
  assert.deepEqual(web.requested, ["https://maps.app.goo.gl/XGoNpjJvSEnaEB5j7"]);
  // The studio's own parser reads the pinned place, not the @ camera centre.
  assert.deepEqual(MapLocation.coordinatesFromUrl(result.url), { latitude: 37.5555419, longitude: 126.9206626 });
});

test("the resolver refuses anything that is not a map host, and any redirect that leaves them", async () => {
  for (const url of ["https://example.com/x", "http://127.0.0.1/", "https://naver.me.evil.test/a", "file:///etc/passwd", "https://user:pw@naver.me/a", "https://naver.me:8443/a"]) {
    await assert.rejects(resolveMapLink(url, { fetch: async () => { throw new Error("must not fetch"); } }), { code: "INVALID_MAP_URL" });
  }
  const web = fakeWeb({ "https://naver.me/evil": { status: 302, location: "http://169.254.169.254/latest/meta-data" } });
  await assert.rejects(resolveMapLink("https://naver.me/evil", { fetch: web.fetch }), { code: "URL_LOCATION_UNAVAILABLE" });
  assert.deepEqual(web.requested, ["https://naver.me/evil"]);
});

test("a redirect loop and a dead service both end cleanly", async () => {
  const loop = fakeWeb({ "https://naver.me/a": { status: 302, location: "https://naver.me/a" } });
  await assert.rejects(resolveMapLink("https://naver.me/a", { fetch: loop.fetch }), { code: "URL_LOCATION_UNAVAILABLE" });
  await assert.rejects(resolveMapLink("https://naver.me/a", { fetch: async () => { throw new Error("offline"); } }), { code: "SERVICE_UNAVAILABLE" });
});

test("a NAVER place page that changed shape answers with the link alone", async () => {
  const web = fakeWeb({ "https://m.place.naver.com/place/123456/home": { status: 200, body: "<html>nothing here</html>" } });
  assert.deepEqual(await resolveMapLink("https://map.naver.com/p/entry/place/123456", { fetch: web.fetch }), { url: "https://map.naver.com/p/entry/place/123456" });
});

test("place ids are read from every NAVER link shape, and only the place's own coordinate counts", () => {
  assert.equal(naverPlaceId(new URL("https://map.naver.com/p/entry/place/1266673496")), "1266673496");
  assert.equal(naverPlaceId(new URL("https://m.place.naver.com/share?id=1266673496")), "1266673496");
  assert.equal(naverPlaceId(new URL("https://m.place.naver.com/restaurant/1266673496/home")), "1266673496");
  assert.equal(naverPlaceId(new URL("https://pcmap.place.naver.com/place/1266673496/home")), "1266673496");
  assert.equal(naverPlaceId(new URL("https://naver.me/xAtWyIdS")), "");
  assert.equal(naverCoordinatesFromPage(placePage("9", { x: "200", y: "37", name: "bad" }), "9"), null);
  assert.equal(naverCoordinatesFromPage(placePage("9", { x: "127", y: "37", name: "x" }), "10"), null);
});

const get = async (handler, path) => {
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`);
    return { status: response.status, body: await response.json() };
  } finally {
    server.close();
    await once(server, "close");
  }
};

test("GET /api/map-link answers the resolver's result and its failures as JSON", async () => {
  const web = fakeWeb({ "https://m.place.naver.com/place/1266673496/home": { status: 200, body: placePage("1266673496", { x: "126.99", y: "37.57", name: "살롱" }) } });
  const handler = createHandler({ repository: null, config: { mapLinkFetch: web.fetch } });
  const ok = await get(handler, `/api/map-link?url=${encodeURIComponent("https://map.naver.com/p/entry/place/1266673496")}`);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.latitude, 37.57);
  const bad = await get(handler, `/api/map-link?url=${encodeURIComponent("https://example.com")}`);
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, "INVALID_MAP_URL");
  const missing = await get(handler, "/api/map-link");
  assert.equal(missing.status, 400);
});

test("map-link lookups are capped per client per hour", async () => {
  const counts = new Map();
  const repository = {
    async reserveQuota({ key, limit, errorCode }) {
      const count = counts.get(key) || 0;
      if (count >= limit) throw Object.assign(new Error(errorCode), { code: errorCode });
      counts.set(key, count + 1);
      return key;
    }
  };
  const web = fakeWeb({});
  const handler = createHandler({ repository, config: { mapLinkFetch: web.fetch, mapLinkRateLimitPerHour: 1 } });
  const url = `/api/map-link?url=${encodeURIComponent("https://map.naver.com/p/entry/place/1")}`;
  assert.notEqual((await get(handler, url)).status, 429);
  assert.equal((await get(handler, url)).status, 429);
});

test("the studio pins a share link through the server, and keeps it a button when it cannot", async () => {
  const pinned = await MapLocation.resolve(null, "place", "https://naver.me/xAtWyIdS", {
    expandLink: async () => ({ url: "https://m.place.naver.com/share?id=1", latitude: 37.5741979, longitude: 126.9916936 })
  });
  assert.deepEqual(pinned, { latitude: 37.5741979, longitude: 126.9916936 });

  const fromGoogle = await MapLocation.resolve(null, "place", "https://maps.app.goo.gl/abc", {
    expandLink: async () => ({ url: "https://www.google.com/maps/place/X/data=!3d37.5!4d127.1" })
  });
  assert.deepEqual(fromGoogle, { latitude: 37.5, longitude: 127.1 });

  await assert.rejects(MapLocation.resolve(null, "place", "https://maps.app.goo.gl/abc", {
    expandLink: async () => ({ url: "https://www.google.com/maps/place/X/@37.5,127.1,17z" })
  }), { code: "URL_LOCATION_UNAVAILABLE" });
  await assert.rejects(MapLocation.resolve(null, "place", "https://naver.me/xAtWyIdS", {
    expandLink: async () => { throw new Error("HTTP 404"); }
  }), { code: "URL_LOCATION_UNAVAILABLE" });
  // Without a resolver, nothing changes.
  await assert.rejects(MapLocation.resolve(null, "place", "https://naver.me/xAtWyIdS"), { code: "URL_LOCATION_UNAVAILABLE" });
});
