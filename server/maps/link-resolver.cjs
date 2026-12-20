/* Turns a map link an author pasted (naver.me/…, maps.app.goo.gl/…, a NAVER
   place page) into the place's coordinates, so the invitation can pin it.

   The browser cannot do this itself: short links only reveal where they go
   in a redirect, which a cross-origin fetch never shows, and a NAVER place
   page is not readable from another origin. So the studio asks this server,
   and this server only ever talks to a closed list of map hosts:

   - Every hop of a redirect chain must land on one of those hosts, and the
     chain is at most MAX_HOPS long. No other URL is ever requested, so this
     cannot be used to reach anything else (no SSRF).
   - Google: maps.app.goo.gl redirects once to a google.*\/maps/place/… URL.
     That URL is returned as is; the studio's own parser reads the pinned
     place out of it (!3d<lat>!4d<lng>) and never trusts the @ camera centre.
   - NAVER: naver.me and map.naver.com/p/entry/place/<id> both name a place
     id. The mobile place page for that id embeds the place's record, whose
     `coordinate` is the place itself. NAVER does not document this page, so
     a change on their side makes this answer "unavailable" — the author's
     link still becomes the guest's button, exactly as before. */

const MAX_HOPS = 5;
const DEFAULT_TIMEOUT_MS = 6000;
const MAX_PAGE_BYTES = 3 * 1024 * 1024;

const NAVER_HOSTS = Object.freeze([
  "naver.me", "map.naver.com", "m.map.naver.com", "maps.naver.com",
  "m.place.naver.com", "pcmap.place.naver.com", "place.naver.com"
]);
const GOOGLE_SHORT_HOSTS = Object.freeze(["maps.app.goo.gl", "goo.gl"]);
const GOOGLE_MAPS_HOST = /^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/;

const resolverError = (code) => Object.assign(new Error(code), { code });

const inRange = (latitude, longitude) => Number.isFinite(latitude) && Number.isFinite(longitude)
  && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;

const parseHttps = (value) => {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password || url.port) return null;
  url.protocol = "https:";
  return url;
};

const isNaver = (url) => NAVER_HOSTS.includes(url.hostname);
const isGoogleShort = (url) => GOOGLE_SHORT_HOSTS.includes(url.hostname)
  && (url.hostname === "maps.app.goo.gl" || url.pathname.startsWith("/maps"));
const isGoogleMaps = (url) => GOOGLE_MAPS_HOST.test(url.hostname)
  && (url.hostname.startsWith("maps.") || url.pathname.startsWith("/maps"));
const isAllowed = (url) => isNaver(url) || isGoogleShort(url) || isGoogleMaps(url);

/* The place id in any of the NAVER URL shapes a share sheet produces. */
const naverPlaceId = (url) => {
  if (!isNaver(url)) return "";
  const fromPath = url.pathname.match(/\/(?:entry\/)?place\/(\d{4,})/) || url.pathname.match(/^\/[a-z]+\/(\d{4,})(?:\/|$)/);
  if (fromPath) return fromPath[1];
  const fromQuery = url.searchParams.get("id") || url.searchParams.get("placeId") || "";
  return /^\d{4,}$/.test(fromQuery) ? fromQuery : "";
};

const withTimeout = (fetchImpl, timeoutMs) => async (url, options = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

/* Follows redirects by hand so every hop is checked before it is requested.
   Stops at the first URL that is not itself a redirect, or at a Google maps
   URL, which already says everything the studio can trust. */
const followRedirects = async (start, request) => {
  let current = start;
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    if (isGoogleMaps(current)) return current;
    if (naverPlaceId(current) && current.hostname !== "naver.me") return current;
    const response = await request(current.href, { method: "GET", redirect: "manual", headers: { "user-agent": MOBILE_UA } });
    try { await response.body?.cancel?.(); } catch { /* nothing to free */ }
    if (response.status < 300 || response.status >= 400) return current;
    const next = parseHttps(new URL(response.headers.get("location") || "", current).href);
    if (!next || !isAllowed(next)) throw resolverError("URL_LOCATION_UNAVAILABLE");
    current = next;
  }
  throw resolverError("URL_LOCATION_UNAVAILABLE");
};

const readCapped = async (response, maxBytes) => {
  const reader = response.body?.getReader?.();
  if (!reader) return String(await response.text()).slice(0, maxBytes);
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    chunks.push(value);
    if (size >= maxBytes) {
      try { await reader.cancel(); } catch { /* stop reading */ }
      break;
    }
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
};

/* The place's own record in the page's embedded state, keyed by its id. */
const naverCoordinatesFromPage = (html, id) => {
  const start = html.indexOf(`"PlaceDetailBase:${id}"`);
  if (start === -1) return null;
  const slice = html.slice(start, start + 20000);
  const coordinate = slice.match(/"coordinate"\s*:\s*\{[^}]*?"x"\s*:\s*"?(-?\d+(?:\.\d+)?)"?\s*,\s*"y"\s*:\s*"?(-?\d+(?:\.\d+)?)"?/);
  if (!coordinate) return null;
  const longitude = Number(coordinate[1]);
  const latitude = Number(coordinate[2]);
  if (!inRange(latitude, longitude)) return null;
  const name = slice.match(/"name"\s*:\s*"((?:[^"\\]|\\.){1,120})"/)?.[1];
  let decodedName = "";
  try { decodedName = name ? JSON.parse(`"${name}"`) : ""; } catch { decodedName = ""; }
  return { latitude, longitude, name: decodedName };
};

const fetchNaverPlace = async (id, request) => {
  let current = new URL(`https://m.place.naver.com/place/${id}/home`);
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const response = await request(current.href, { method: "GET", redirect: "manual", headers: { "user-agent": MOBILE_UA, "accept-language": "ko-KR,ko;q=0.9" } });
    if (response.status >= 300 && response.status < 400) {
      try { await response.body?.cancel?.(); } catch { /* nothing to free */ }
      const next = parseHttps(new URL(response.headers.get("location") || "", current).href);
      if (!next || next.hostname !== "m.place.naver.com") return null;
      current = next;
      continue;
    }
    if (!response.ok) return null;
    return naverCoordinatesFromPage(await readCapped(response, MAX_PAGE_BYTES), id);
  }
  return null;
};

/* { url, latitude?, longitude?, name? } — url is where the link really
   points. Coordinates are present only for a NAVER place whose record was
   found; for Google the studio reads them out of `url` itself. */
const resolveMapLink = async (value, { fetch: fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) => {
  const start = parseHttps(value);
  if (!start || !isAllowed(start)) throw resolverError("INVALID_MAP_URL");
  if (typeof fetchImpl !== "function") throw resolverError("SERVICE_UNAVAILABLE");
  const request = withTimeout(fetchImpl, timeoutMs);
  let final;
  try {
    final = await followRedirects(start, request);
  } catch (error) {
    if (error.code) throw error;
    throw resolverError("SERVICE_UNAVAILABLE");
  }
  const id = naverPlaceId(final);
  if (id) {
    let place = null;
    try { place = await fetchNaverPlace(id, request); } catch { place = null; }
    if (place) return { url: final.href, ...place };
  }
  return { url: final.href };
};

module.exports = { naverCoordinatesFromPage, naverPlaceId, resolveMapLink, isAllowedMapUrl: (value) => Boolean(parseHttps(value) && isAllowed(parseHttps(value))) };
