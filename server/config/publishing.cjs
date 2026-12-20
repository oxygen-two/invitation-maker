const DEFAULT_PUBLISHING_CONFIG = Object.freeze({
  // Sliding expiry: a publication lives `idleWindowDays` past its last public
  // read, and never longer than `maxLifetimeDays` after it was published.
  // `expiryRefreshThrottleHours` bounds how often a read may write.
  // An invitation also lives `eventGraceDays` past the event it announces, so
  // a link sent weeks ahead is still open on the day. The event time is the
  // author's, so `maxEventLeadDays` bounds how far ahead it may reach.
  eventGraceDays: 7,
  expiryRefreshThrottleHours: 6,
  idleWindowDays: 7,
  maxEventLeadDays: 400,
  maxLifetimeDays: 30,
  maxPayloadBytes: 2_000_000,
  // Service-wide publications per calendar month (UTC). Replaces the retired
  // lifetime cap: it resets on the 1st, and revoking a link in the month it was
  // published gives its slot back.
  monthlyLimit: 1000,
  publicIdLength: 22,
  rateLimitPerHour: 10,
  tokenBytes: 32,
  totalDailyLimit: 100
});

const PUBLISHING_ERROR_MESSAGES = Object.freeze({
  BAD_JSON: "Request body must be valid JSON.",
  BAD_REQUEST: "Request does not match the publishing API contract.",
  BODY_TOO_LARGE: "Invitation payload is too large.",
  FORBIDDEN_ORIGIN: "This origin is not allowed to publish invitations.",
  IDEMPOTENCY_CONFLICT: "This idempotency key was already used with different content.",
  MONTHLY_LIMIT: "The service monthly publishing quota has been reached.",
  METHOD_NOT_ALLOWED: "This method is not allowed for the requested resource.",
  NOT_FOUND: "Invitation was not found.",
  RATE_LIMIT: "Too many invitations were published from this client.",
  REPOSITORY_UNAVAILABLE: "Publishing storage is unavailable.",
  TOKEN_FORBIDDEN: "The management token does not match this invitation.",
  TOKEN_REQUIRED: "A valid management token is required.",
  TOTAL_DAILY_LIMIT: "The service daily publishing quota has been reached.",
  EXPIRED: "Invitation has expired."
});

const integerFromEnv = (env, name, fallback) => {
  const value = Number.parseInt(env[name] || "", 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

const readPublishingConfigFromEnv = (env = process.env) => ({
  eventGraceDays: integerFromEnv(env, "PUBLISH_EVENT_GRACE_DAYS", DEFAULT_PUBLISHING_CONFIG.eventGraceDays),
  expiryRefreshThrottleHours: integerFromEnv(env, "PUBLISH_EXPIRY_REFRESH_HOURS", DEFAULT_PUBLISHING_CONFIG.expiryRefreshThrottleHours),
  maxEventLeadDays: integerFromEnv(env, "PUBLISH_MAX_EVENT_LEAD_DAYS", DEFAULT_PUBLISHING_CONFIG.maxEventLeadDays),
  idleWindowDays: integerFromEnv(env, "PUBLISH_IDLE_WINDOW_DAYS", DEFAULT_PUBLISHING_CONFIG.idleWindowDays),
  maxLifetimeDays: integerFromEnv(env, "PUBLISH_MAX_LIFETIME_DAYS", DEFAULT_PUBLISHING_CONFIG.maxLifetimeDays),
  maxPayloadBytes: integerFromEnv(env, "PUBLISH_MAX_BYTES", DEFAULT_PUBLISHING_CONFIG.maxPayloadBytes),
  monthlyLimit: integerFromEnv(env, "PUBLISH_MONTHLY_LIMIT", DEFAULT_PUBLISHING_CONFIG.monthlyLimit),
  rateLimitPerHour: integerFromEnv(env, "PUBLISH_RATE_LIMIT_PER_HOUR", DEFAULT_PUBLISHING_CONFIG.rateLimitPerHour),
  totalDailyLimit: integerFromEnv(env, "PUBLISH_TOTAL_DAILY_LIMIT", DEFAULT_PUBLISHING_CONFIG.totalDailyLimit)
});

module.exports = {
  DEFAULT_PUBLISHING_CONFIG,
  PUBLISHING_ERROR_MESSAGES,
  readPublishingConfigFromEnv
};
