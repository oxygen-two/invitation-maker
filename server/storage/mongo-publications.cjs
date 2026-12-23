const { MongoClient } = require("mongodb");
const { hourBucket, dayBucket, monthBucket } = require("./counter-buckets.cjs");

const errorWithCode = (code) => Object.assign(new Error(code), { code });

// MongoDB refuses to redefine an existing index with different options.
// IndexOptionsConflict (85) / IndexKeySpecsConflict (86) are what a deployment
// still carrying the retired TTL index reports for the plain expiry index.
const INDEX_CONFLICT_CODES = new Set([85, 86]);

// A record is live while its expiry is strictly in the future, matching the
// boundary the retired TTL index used (it removed documents at expiresAtDate).
// A missing or null expiry means "no expiry set" and stays live.
const liveExpiryFilter = (now) => ({
  $or: [
    { expiresAtDate: null },
    { expiresAtDate: { $exists: false } },
    { expiresAtDate: { $gt: now } }
  ]
});

const counterExpiry = (key, now) => {
  if (key.startsWith("hour:")) return new Date(now.getTime() + 2 * 60 * 60 * 1000);
  if (key.startsWith("day:")) return new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
  // A month bucket must outlive its month (up to 31 days) so a revoke late in
  // the month can still find it; 62 days covers that with room to spare.
  if (key.startsWith("month:")) return new Date(now.getTime() + 62 * 24 * 60 * 60 * 1000);
  return null;
};

const createMongoPublicationsRepository = ({
  uri,
  dbName,
  collectionName = "published_invitations",
  countersCollectionName = "publishing_counters",
  rateLimitPerHour = 10,
  totalDailyLimit = 100,
  monthlyLimit = 1000,
  // Called with { key, count, limit } after every successful reservation, so
  // the caller can warn before a service-wide quota runs out. Never awaited
  // and never allowed to fail the reservation.
  onQuotaUsage = null
} = {}) => {
  let client = null;
  let setupPromise = null;

  const connect = async () => {
    if (!uri || !dbName) throw errorWithCode("REPOSITORY_UNAVAILABLE");
    if (!client) client = new MongoClient(uri);
    await client.connect();
    return client.db(dbName);
  };

  // A plain, non-TTL index on `expiresAtDate`. MongoDB must not delete
  // publications: `expiresAtDate` is only a marker that the public read below
  // enforces and an external batch job acts on. The index keeps both that read
  // filter and the job's "find expired records" scan cheap.
  //
  // Deployments created before this change still carry the retired TTL index
  // (`expiresAtDate_1` with `expireAfterSeconds: 0`), and MongoDB rejects the
  // redefinition. Serving is unaffected either way, so warn instead of taking
  // the API down until an operator runs the drop script.
  const createExpiryScanIndex = async (invitations) => {
    try {
      await invitations.createIndex({ expiresAtDate: 1 });
    } catch (error) {
      if (!INDEX_CONFLICT_CODES.has(error?.code)) throw error;
      console.warn(`[publications] ${collectionName}.expiresAtDate still carries the retired TTL index, so MongoDB keeps deleting expired publications. Drop it with: node scripts/drop-expiry-ttl-index.cjs --apply`);
    }
  };

  const setupIndexes = async () => {
    const db = await connect();
    await Promise.all([
      db.collection(collectionName).createIndex({ id: 1 }, { unique: true }),
      db.collection(collectionName).createIndex({ tokenHash: 1, idempotencyKeyHash: 1 }, { unique: true }),
      createExpiryScanIndex(db.collection(collectionName)),
      db.collection(countersCollectionName).createIndex({ key: 1 }, { unique: true }),
      // Counters keep their TTL index on purpose: rate-limit quota buckets are
      // ephemeral bookkeeping, not user content, and must expire on their own.
      db.collection(countersCollectionName).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    ]);
    return db;
  };

  const db = async () => {
    if (!setupPromise) {
      setupPromise = setupIndexes().catch((error) => {
        setupPromise = null;
        throw error;
      });
    }
    return setupPromise;
  };

  const collection = async () => (await db()).collection(collectionName);
  const counters = async () => (await db()).collection(countersCollectionName);

  // One atomic slot on a named counter. `limit <= 0` disables the counter.
  // Every quota in the service (publishing, assistant drafting) goes through
  // here so the same TTL-indexed collection and the same upsert race handling
  // serve both.
  const reserveQuota = async ({ key, limit, now, expiresAt = null, errorCode }) => {
    if (limit <= 0) return null;
    const countersCollection = await counters();
    const filter = { key, count: { $lt: limit } };
    const increment = { $set: { updatedAt: now }, $inc: { count: 1 } };
    const result = await countersCollection.findOneAndUpdate(
      filter,
      { ...increment, $setOnInsert: { key, createdAt: now, ...(expiresAt ? { expiresAt } : {}) } },
      { upsert: true, returnDocument: "after" }
    ).catch((error) => {
      if (error.code !== 11000) throw error;
      // The counter exists, which means either that it is full or that a
      // concurrent request created it first. Try again without the upsert:
      // it takes a slot if one is free and returns null only when full.
      return countersCollection.findOneAndUpdate(filter, increment, { returnDocument: "after" });
    });
    if (!result) throw errorWithCode(errorCode);
    if (typeof onQuotaUsage === "function") {
      try { onQuotaUsage({ key, count: result.count, limit }); } catch { /* alerts never fail a reservation */ }
    }
    return key;
  };

  // Never below zero: a release can race a bucket that already expired and was
  // recreated, and a negative count would hand out extra slots.
  const releaseQuota = async (key) => {
    if (!key) return;
    await (await counters()).updateOne({ key, count: { $gt: 0 } }, { $inc: { count: -1 } });
  };

  const publishingErrorCode = (key) => (key.startsWith("hour:") ? "RATE_LIMIT" : key.startsWith("day:") ? "TOTAL_DAILY_LIMIT" : "MONTHLY_LIMIT");
  const reserveCounter = (key, limit, now) => reserveQuota({ key, limit, now, expiresAt: counterExpiry(key, now), errorCode: publishingErrorCode(key) });
  const releaseCounter = releaseQuota;

  const publish = async (input) => {
    const invitations = await collection();
    const existing = await invitations.findOne({
      tokenHash: input.tokenHash,
      idempotencyKeyHash: input.idempotencyKeyHash
    });
    if (existing) {
      if (existing.contentHash !== input.contentHash) throw errorWithCode("IDEMPOTENCY_CONFLICT");
      return { id: existing.id, expiresAt: existing.expiresAt || null };
    }

    const now = input.now || new Date();
    let id = input.id;
    let attempts = 0;
    const maxAttempts = input.createId ? 5 : 1;

    while (attempts < maxAttempts) {
      attempts += 1;
      const reserved = [];
      try {
        reserved.push(await reserveCounter(`hour:${input.clientKeyHash}:${hourBucket(now)}`, rateLimitPerHour, now));
        reserved.push(await reserveCounter(`day:${dayBucket(now)}`, totalDailyLimit, now));
        const monthKey = `month:${monthBucket(now)}`;
        reserved.push(await reserveCounter(monthKey, monthlyLimit, now));

        await invitations.insertOne({
          id,
          invitation: input.invitation,
          // Absent for records published before the field existed; the read
          // path answers for those, so nothing is back-filled here.
          language: input.language || null,
          tokenHash: input.tokenHash,
          idempotencyKeyHash: input.idempotencyKeyHash,
          contentHash: input.contentHash,
          clientKeyHash: input.clientKeyHash,
          createdAt: now,
          expiresAt: input.expiresAt || null,
          expiresAtDate: input.expiresAt ? new Date(input.expiresAt) : null,
          // The monthly bucket this publication was counted in, so a revoke
          // can give the slot back. Absent on records published before the
          // monthly limit, and null when the limit is disabled.
          quotaMonthKey: monthlyLimit > 0 ? monthKey : null
        });
        return { id, expiresAt: input.expiresAt || null };
      } catch (error) {
        await Promise.all(reserved.map(releaseCounter));
        if (error.code !== 11000) throw error;

        const winner = await invitations.findOne({
          tokenHash: input.tokenHash,
          idempotencyKeyHash: input.idempotencyKeyHash
        });
        if (winner) {
          if (winner.contentHash !== input.contentHash) throw errorWithCode("IDEMPOTENCY_CONFLICT");
          return { id: winner.id, expiresAt: winner.expiresAt || null };
        }

        if (!input.createId || attempts >= maxAttempts) throw errorWithCode("PUBLIC_ID_COLLISION");
        id = input.createId();
      }
    }

    throw errorWithCode("PUBLIC_ID_COLLISION");
  };

  // The public read owns expiry enforcement. Nothing deletes expired documents
  // any more, so an expired record is still on disk and must never be served:
  // it behaves exactly as it did when the TTL index had removed it.
  //
  // The expiry is part of the query, not a check after `findOne`, so an expired
  // invitation's content never leaves the database. `now` comes from the caller
  // (the request's single clock) and falls back to the wall clock.
  const get = async (id, { now = new Date() } = {}) => {
    const record = await (await collection()).findOne({ id, ...liveExpiryFilter(now) });
    if (!record) return null;
    return {
      id: record.id,
      invitation: record.invitation,
      // The language the author published in, or null for a record made before
      // the field existed. The HTTP layer turns null into the default.
      language: record.language || null,
      // Stored publication time; the sliding-expiry ceiling is derived from it
      // and never from anything the client sends. Not part of the API response.
      createdAt: record.createdAt || null,
      expiresAt: record.expiresAt || null
    };
  };

  // One atomic, monotonic update guarded twice:
  //   - the record must still be live, so a read can never resurrect a record
  //     that is already past its expiry (the document still exists now that
  //     nothing deletes it, so this guard is what keeps it dead);
  //   - the stored expiry must be missing or older than the new one, so
  //     concurrent reads can never move an expiry backwards and a lost race is
  //     simply a no-op.
  const refreshExpiry = async ({ id, expiresAt, now = new Date() }) => {
    if (!id || !expiresAt) return false;
    const next = new Date(expiresAt);
    if (Number.isNaN(next.getTime())) return false;
    const result = await (await collection()).updateOne(
      {
        id,
        $and: [
          liveExpiryFilter(now),
          {
            $or: [
              { expiresAtDate: null },
              { expiresAtDate: { $exists: false } },
              { expiresAtDate: { $lt: next } }
            ]
          }
        ]
      },
      { $set: { expiresAt: next.toISOString(), expiresAtDate: next } }
    );
    return result.modifiedCount === 1;
  };

  // Revoking returns the publication's monthly slot. Only the monthly bucket:
  // the hourly and daily counters are abuse guards and keep counting what was
  // actually published. A bucket from an earlier month has expired or no
  // longer limits anyone, so releasing it is harmless.
  const remove = async ({ id, tokenHash }) => {
    const removed = await (await collection()).findOneAndDelete({ id, tokenHash }, { projection: { quotaMonthKey: 1 } });
    if (!removed) return false;
    if (removed.quotaMonthKey) {
      try { await releaseQuota(removed.quotaMonthKey); } catch { /* the link is already gone; a lost slot is not an error */ }
    }
    return true;
  };

  const close = async () => {
    if (client) await client.close();
    client = null;
    setupPromise = null;
  };

  const dropDatabase = async () => {
    if (!client) return;
    await client.db(dbName).dropDatabase();
  };

  return {
    publish,
    get,
    refreshExpiry,
    remove,
    reserveQuota,
    releaseQuota,
    close,
    dropDatabase
  };
};

module.exports = {
  createMongoPublicationsRepository
};
