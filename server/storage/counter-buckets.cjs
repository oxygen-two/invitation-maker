// server/storage/counter-buckets.cjs
// Shared bucket keys for the hourly/daily/monthly counters both publishing and the
// assistant's drafting quota keep in the same Mongo collection.
const hourBucket = (date) => date.toISOString().slice(0, 13);
const dayBucket = (date) => date.toISOString().slice(0, 10);
const monthBucket = (date) => date.toISOString().slice(0, 7);

module.exports = { hourBucket, dayBucket, monthBucket };
