const test = require("node:test");
const assert = require("node:assert/strict");
const { counterKind, crossedPercent, createQuotaAlerts } = require("../server/quota-alerts.cjs");
const { createReporter } = require("../server/observability.cjs");
const { monthBucket } = require("../server/storage/counter-buckets.cjs");
const { DEFAULT_PUBLISHING_CONFIG, PUBLISHING_ERROR_MESSAGES, readPublishingConfigFromEnv } = require("../server/config/publishing.cjs");

test("the publishing limit is monthly, defaults to 1000, and the lifetime cap is gone", () => {
  assert.equal(DEFAULT_PUBLISHING_CONFIG.monthlyLimit, 1000);
  assert.equal("lifetimeLimit" in DEFAULT_PUBLISHING_CONFIG, false);
  assert.equal(readPublishingConfigFromEnv({ PUBLISH_MONTHLY_LIMIT: "250" }).monthlyLimit, 250);
  assert.equal(readPublishingConfigFromEnv({ PUBLISH_MONTHLY_LIMIT: "abc" }).monthlyLimit, 1000);
  assert.equal("lifetimeLimit" in readPublishingConfigFromEnv({ PUBLISH_LIFETIME_LIMIT: "5" }), false);
  assert.ok(PUBLISHING_ERROR_MESSAGES.MONTHLY_LIMIT);
  assert.equal(PUBLISHING_ERROR_MESSAGES.LIFETIME_LIMIT, undefined);
});

test("month buckets follow the UTC calendar month", () => {
  assert.equal(monthBucket(new Date("2026-09-30T23:59:59.999Z")), "2026-09");
  assert.equal(monthBucket(new Date("2026-10-01T00:00:00.000Z")), "2026-10");
});

test("only service-wide counters are watched", () => {
  assert.equal(counterKind("month:2026-09"), "publish_month");
  assert.equal(counterKind("day:2026-09-10"), "publish_day");
  assert.equal(counterKind("assist:day:2026-09-10"), "assist_day");
  assert.equal(counterKind("hour:abc:2026-09-10T03"), null);
  assert.equal(counterKind("assist:hour:abc:2026-09-10T03"), null);
  assert.equal(counterKind(null), null);
});

test("a threshold is reported only by the reservation that lands on it", () => {
  const hits = [];
  for (let count = 1; count <= 1000; count += 1) {
    const percent = crossedPercent(count, 1000);
    if (percent !== null) hits.push([count, percent]);
  }
  assert.deepEqual(hits, [[800, 80], [950, 95], [1000, 100]]);
  assert.deepEqual(
    [8, 9, 10].map((count) => crossedPercent(count, 10)),
    [80, null, 100],
    "with a tiny limit 80% and 95% share a count and the higher one wins"
  );
  assert.equal(crossedPercent(5, 0), null);
});

test("alerts reach the reporter as a closed-vocabulary warning", () => {
  const lines = [];
  const alert = createQuotaAlerts({ report: createReporter((line) => lines.push(line)) });
  alert({ key: "month:2026-09", count: 799, limit: 1000 });
  alert({ key: "month:2026-09", count: 800, limit: 1000 });
  alert({ key: "hour:client:2026-09-10T03", count: 8, limit: 10 });
  alert({ key: "assist:day:2026-09-10", count: 300, limit: 300 });
  const events = lines.map((line) => JSON.parse(line));
  assert.deepEqual(events.map(({ timestamp, ...rest }) => rest), [
    { event: "quota_near_limit", level: "warn", service: "public", counter: "publish_month", percent: 80, limit: 1000 },
    { event: "quota_near_limit", level: "warn", service: "public", counter: "assist_day", percent: 100, limit: 300 }
  ]);
});

test("a failing reporter never breaks a reservation", () => {
  const alert = createQuotaAlerts({ report: () => { throw new Error("sink down"); } });
  assert.doesNotThrow(() => alert({ key: "day:2026-09-10", count: 80, limit: 100 }));
});

test("the reporter drops anything outside the quota vocabulary", () => {
  const lines = [];
  createReporter((line) => lines.push(line))({ event: "quota_near_limit", counter: "month:secret", percent: 42, limit: -1, key: "x" });
  const { timestamp, ...rest } = JSON.parse(lines[0]);
  assert.deepEqual(rest, { event: "quota_near_limit", level: "warn", service: "public" });
});
