// server/quota-alerts.cjs
// Warns operators before a service-wide quota runs out. The repository calls
// the returned function after every successful reservation with the counter's
// new count; a warning fires only on the reservation that lands exactly on a
// threshold, so each threshold reports once per period (per bucket) without
// any extra state or database reads. A slot released and taken again can
// cross the same line twice; that is rare and harmless.
//
// Only service-wide counters are watched. Per-client hourly counters say
// nothing about the service running out, and would be noise.

const QUOTA_ALERT_PERCENTS = Object.freeze([80, 95, 100]);

const counterKind = (key) => {
  if (typeof key !== "string") return null;
  if (key.startsWith("month:")) return "publish_month";
  if (key.startsWith("day:")) return "publish_day";
  if (key.startsWith("assist:day:")) return "assist_day";
  return null;
};

// The count at which `percent` of `limit` is first reached. Small limits can
// map two percents to the same count; the higher one wins so a single
// reservation never reports twice.
const crossedPercent = (count, limit, percents = QUOTA_ALERT_PERCENTS) => {
  if (!Number.isInteger(count) || !Number.isInteger(limit) || limit <= 0) return null;
  let hit = null;
  for (const percent of percents) {
    if (count === Math.ceil((limit * percent) / 100)) hit = percent;
  }
  return hit;
};

const createQuotaAlerts = ({ report = () => {}, percents = QUOTA_ALERT_PERCENTS } = {}) => ({ key, count, limit }) => {
  try {
    const counter = counterKind(key);
    if (!counter) return;
    const percent = crossedPercent(count, limit, percents);
    if (percent === null) return;
    report({ event: "quota_near_limit", counter, percent, limit });
  } catch { /* An alert must never change the outcome of a publish or draft. */ }
};

module.exports = { QUOTA_ALERT_PERCENTS, counterKind, crossedPercent, createQuotaAlerts };
