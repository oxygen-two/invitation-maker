const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { createReporter, observeHttp } = require("./observability.cjs");
const { DEFAULT_HTTP_CONFIG } = require("./config/http.cjs");
const { DEFAULT_PUBLISHING_CONFIG, PUBLISHING_ERROR_MESSAGES } = require("./config/publishing.cjs");
const { serveErrorPage, serveStatic, staticFileFor } = require("./http/static.cjs");
const { clientIpFrom, getRequestOrigin } = require("./http/request-info.cjs");
const { readBody } = require("./http/read-body.cjs");
const { createMcpHandler } = require("./mcp/handler.cjs");
const { renderInvitationPage } = require("./publishing/invitation-page.cjs");
const { resolveMapLink } = require("./maps/link-resolver.cjs");
const { hourBucket } = require("./storage/counter-buckets.cjs");
const { mapRepositoryError, publishInvitation, refreshPublicationExpiry } = require("./publishing/use-case.cjs");
const {
  DEFAULT_PUBLISHED_LANGUAGE,
  isValidPublicId,
  sha256,
  tokenHashFromHeader,
  validateIdempotencyKey
} = require("./validation.cjs");

const json = (res, status, body, extraHeaders = {}) => {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex",
    "referrer-policy": "no-referrer",
    ...extraHeaders
  });
  res.end(JSON.stringify(body));
};

const empty = (res, status, extraHeaders = {}) => {
  res.writeHead(status, {
    "cache-control": "no-store",
    "x-robots-tag": "noindex",
    "referrer-policy": "no-referrer",
    ...extraHeaders
  });
  res.end();
};

const errorBody = (code) => ({
  error: {
    code,
    message: PUBLISHING_ERROR_MESSAGES[code] || PUBLISHING_ERROR_MESSAGES.BAD_REQUEST
  }
});

const sendError = (res, status, code) => json(res, status, errorBody(code));

const isAllowedOrigin = (req, config) => {
  const origin = req.headers.origin;
  if (!origin) return true;
  return origin === (config.allowedOrigin || getRequestOrigin(req));
};

const isExpired = (expiresAt, now = new Date()) => expiresAt && new Date(expiresAt).getTime() <= now.getTime();

// Tests inject a clock through the config; production always reads the wall clock.
const nowFrom = (config) => (typeof config?.clock === "function" ? config.clock() : new Date());

const handlePost = async (req, res, repository, config) => {
  if (!isAllowedOrigin(req, config)) return sendError(res, 403, "FORBIDDEN_ORIGIN");
  const tokenHash = tokenHashFromHeader(req.headers.authorization);
  if (!tokenHash) return sendError(res, 401, "TOKEN_REQUIRED");
  const idempotencyKey = req.headers["idempotency-key"];
  if (!validateIdempotencyKey(idempotencyKey)) return sendError(res, 400, "BAD_REQUEST");

  let raw;
  try {
    raw = await readBody(req, config.maxPayloadBytes);
  } catch (error) {
    return sendError(res, error.code === "BODY_TOO_LARGE" ? 413 : 400, error.code || "BAD_REQUEST");
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return sendError(res, 400, "BAD_JSON");
  }

  try {
    const result = await publishInvitation({
      body: parsed,
      clientKeyHash: sha256(`client:${clientIpFrom(req, config)}`),
      config,
      idempotencyKey,
      now: nowFrom(config),
      repository,
      tokenHash,
    });
    return json(res, 201, result);
  } catch (error) {
    if (["BAD_REQUEST", "BODY_TOO_LARGE"].includes(error.code)) {
      return sendError(res, error.code === "BODY_TOO_LARGE" ? 413 : 400, error.code);
    }
    const [status, code] = mapRepositoryError(error);
    return sendError(res, status, code);
  }
};

const handleGet = async (res, repository, id, config = {}) => {
  if (!repository) return sendError(res, 503, "REPOSITORY_UNAVAILABLE");
  if (!isValidPublicId(id)) return sendError(res, 404, "NOT_FOUND");
  try {
    const now = nowFrom(config);
    // The repository enforces expiry in its read (the Mongo one filters the
    // query), so an expired publication arrives here as a plain miss: the same
    // 404 it produced back when a TTL index deleted it.
    const record = await repository.get(id, { now });
    if (!record) return sendError(res, 404, "NOT_FOUND");
    // Second layer, for a repository that hands back expired records anyway:
    // deny before the refresh below, so a dead record is never revived.
    if (isExpired(record.expiresAt, now)) return sendError(res, 410, "EXPIRED");
    const expiresAt = await refreshPublicationExpiry({ record, repository, config, now });
    return json(res, 200, {
      invitation: record.invitation,
      // Always answered, so the shared page never has to guess: a record from
      // before publications carried a language reads as the product's home
      // language, which is what it was authored in.
      language: record.language || DEFAULT_PUBLISHED_LANGUAGE,
      expiresAt: expiresAt || null
    });
  } catch {
    return sendError(res, 503, "REPOSITORY_UNAVAILABLE");
  }
};

const handleDelete = async (req, res, repository, id) => {
  if (!repository) return sendError(res, 503, "REPOSITORY_UNAVAILABLE");
  if (!isValidPublicId(id)) return sendError(res, 404, "NOT_FOUND");
  const tokenHash = tokenHashFromHeader(req.headers.authorization);
  if (!tokenHash) return sendError(res, 401, "TOKEN_REQUIRED");
  try {
    const removed = await repository.remove({ id, tokenHash });
    if (!removed) {
      const record = await repository.get(id);
      if (!record) return empty(res, 204);
      return sendError(res, 403, "TOKEN_FORBIDDEN");
    }
    return empty(res, 204);
  } catch {
    return sendError(res, 503, "REPOSITORY_UNAVAILABLE");
  }
};

/* GET /i/<id>: the shared.html shell with the invitation's link-preview tags
   written in (see server/publishing/invitation-page.cjs). Anything that goes
   wrong degrades to the plain shell, never to an error page: the shell is
   what tells a guest whether the invitation exists. */
const readShell = async (config) => {
  if (!config.staticRoot) return null;
  try {
    return await fs.promises.readFile(path.join(config.staticRoot, "shared.html"), "utf8");
  } catch {
    return null;
  }
};

const handleInvitationPage = async (req, res, repository, id, config) => {
  const shellHtml = await readShell(config);
  if (shellHtml === null) return false;
  let html = shellHtml;
  if (isValidPublicId(id)) {
    try {
      html = await renderInvitationPage({
        shellHtml,
        repository,
        id,
        baseUrl: String(config.publicBaseUrl || config.allowedOrigin || "").replace(/\/+$/, ""),
        now: nowFrom(config)
      });
    } catch {
      html = shellHtml;
    }
  }
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex",
    "referrer-policy": "no-referrer"
  });
  res.end(req.method === "HEAD" ? undefined : html);
  return true;
};

/* GET /api/map-link?url=… — see server/maps/link-resolver.cjs. Each lookup
   costs up to a few outbound requests to NAVER or Google, so it is capped
   per client per hour when a repository is there to count with. */
const MAP_LINK_RATE_LIMIT_PER_HOUR = 60;
const handleMapLink = async (req, res, repository, config, rawUrl) => {
  if (req.method !== "GET") return sendError(res, 405, "METHOD_NOT_ALLOWED");
  if (!rawUrl || String(rawUrl).length > 2048) return sendError(res, 400, "BAD_REQUEST");
  if (repository && typeof repository.reserveQuota === "function") {
    const now = nowFrom(config);
    try {
      await repository.reserveQuota({
        key: `maplink:hour:${sha256(clientIpFrom(req, config))}:${hourBucket(now)}`,
        limit: config.mapLinkRateLimitPerHour ?? MAP_LINK_RATE_LIMIT_PER_HOUR,
        now,
        expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
        errorCode: "RATE_LIMITED"
      });
    } catch (error) {
      if (error?.code === "RATE_LIMITED") return json(res, 429, { error: { code: "RATE_LIMITED", message: "RATE_LIMITED" } });
      // Counting is a guard, not the feature: a storage hiccup lets it through.
    }
  }
  try {
    const result = await resolveMapLink(rawUrl, { fetch: config.mapLinkFetch });
    return json(res, 200, result);
  } catch (error) {
    if (error?.code === "INVALID_MAP_URL") return json(res, 400, { error: { code: "INVALID_MAP_URL", message: "INVALID_MAP_URL" } });
    if (error?.code === "URL_LOCATION_UNAVAILABLE") return json(res, 422, { error: { code: "URL_LOCATION_UNAVAILABLE", message: "URL_LOCATION_UNAVAILABLE" } });
    return json(res, 502, { error: { code: "SERVICE_UNAVAILABLE", message: "SERVICE_UNAVAILABLE" } });
  }
};

const createHandler = ({ repository, config = {}, assistant = null } = {}) => {
  const report = createReporter(config.logSink);
  const mergedConfig = {
    ...DEFAULT_PUBLISHING_CONFIG,
    ...DEFAULT_HTTP_CONFIG,
    ...config,
    reportServerEvent: report
  };
  const mcpHandler = assistant ? createMcpHandler({ assistant, config: mergedConfig }) : null;

  return observeHttp(async (req, res) => {
    const parsed = new URL(req.url || "/", "http://localhost");
    if (mcpHandler && (parsed.pathname === "/mcp" || parsed.pathname === "/api/mcp.js")) {
      return mcpHandler(req, res);
    }
    if (parsed.pathname === "/api/map-link" || parsed.pathname === "/api/map-link.js") {
      return handleMapLink(req, res, repository, mergedConfig, req.query?.url || parsed.searchParams.get("url"));
    }
    const invitationId = req.query?.id || parsed.searchParams.get("id");
    const isGetLike = req.method === "GET" || req.method === "HEAD";
    // Production rewrites /i/<id> to /api/invitations.js?view=page&id=<id>
    // (vercel.json); `npm start` sees the original path.
    const pageMatch = parsed.pathname.match(/^\/i\/([^/]+)\/?$/);
    const pageView = (req.query?.view || parsed.searchParams.get("view")) === "page";
    if (isGetLike && (pageMatch || (pageView && invitationId))) {
      const served = await handleInvitationPage(req, res, repository, pageMatch ? pageMatch[1] : invitationId, mergedConfig);
      if (served) return;
    }
    if (parsed.pathname === "/api/invitations" || parsed.pathname === "/api/invitations.js") {
      if (invitationId) {
        if (req.method === "GET") return handleGet(res, repository, invitationId, mergedConfig);
        if (req.method === "DELETE") return handleDelete(req, res, repository, invitationId);
        return sendError(res, 405, "METHOD_NOT_ALLOWED");
      }
      if (req.method === "POST") return handlePost(req, res, repository, mergedConfig);
      return sendError(res, 405, "METHOD_NOT_ALLOWED");
    }

    const invitationMatch = parsed.pathname.match(/^\/api\/invitations\/([^/]+)$/);
    if (invitationMatch) {
      if (req.method === "GET") return handleGet(res, repository, invitationMatch[1], mergedConfig);
      if (req.method === "DELETE") return handleDelete(req, res, repository, invitationMatch[1]);
      return sendError(res, 405, "METHOD_NOT_ALLOWED");
    }

    if (req.method === "GET" || req.method === "HEAD") {
      const served = await serveStatic(req, res, mergedConfig, parsed.pathname);
      if (served) return;

      // Match production (Vercel filesystem + static 404 handler): an
      // unmatched, non-API GET/HEAD gets the designed 404 page instead of
      // the publishing API's JSON error. API clients (/api/...) always keep
      // getting JSON below, and non-GET/HEAD requests never render HTML.
      if (!parsed.pathname.startsWith("/api/")) {
        const servedNotFound = await serveErrorPage(req, res, mergedConfig, "404.html", 404);
        if (servedNotFound) return;
        res.writeHead(404, {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store"
        });
        res.end(req.method === "HEAD" ? undefined : "Not Found");
        return;
      }
    }
    return sendError(res, 404, "NOT_FOUND");
  }, { report });
};

module.exports = {
  createHandler,
  errorBody,
  isExpired,
  staticFileFor
};
