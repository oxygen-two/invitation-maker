# Anonymous publishing

This feature adds a small Node.js API to the existing HTML/CSS/JS maker. It stores a normalized invitation snapshot, including Base64 photos, in MongoDB. There is no build step for the maker, no account requirement, and no object storage dependency.

## Responsibilities

- `assets/studio/app.js` owns the existing editor and supplies its value, validation, and busy state to the publishing client.
- `assets/publishing/publishing.js` owns requests, publish status, link copying, and the browser's private publication records.
- `shared.html` and `assets/publishing/shared-invitation.js` fetch a public snapshot and render it using the existing invitation renderer in a sandboxed frame.
- `server/` owns configuration, server-side input validation, HTTP routing, and MongoDB persistence. Database code does not access the DOM; frontend code never receives a database connection string.
- `api/` adapts the same API implementation to Vercel. A static Python server still previews the maker, but cannot publish invitations. Vercel runs `npm run build:public` to copy public assets into `public/`; this is deployment packaging, not a frontend framework build.

Keep the existing renderer as the source of invitation output. Do not duplicate template HTML in the API. If object storage is added later, change the publication asset boundary and retain the standalone HTML export's embedded-photo behavior.

## Public and private identifiers

A public link looks like `/i/<22-character random Base62 id>`. Anyone with the link can read the invitation. A separate random management token authorizes deletion. It never appears in the share URL, public response, or analytics events.

The browser durably saves the token and retry identity before sending a publication request. Where supported, Web Locks serialize publication management across tabs; avoid concurrent management from multiple tabs on older browsers without Web Locks. If storage is unavailable, publication is blocked. This prevents a successful anonymous publication whose deletion credential was never saved. Clearing browser data loses access to that browser's management records; there is no account recovery in this version.

Publishing creates a snapshot. Editing a local draft does not change a previously published invitation. To share new content, create a new link and cancel the old publication if appropriate.

## API

`POST /api/invitations` accepts `{ "invitation": { ... }, "language": "ko" }`, with a UUID `Idempotency-Key` header and an `Authorization: Bearer <management-token>` header. The management token is 32 random bytes encoded as unpadded Base64url. Success returns `{ "id": "...", "url": "/i/...", "expiresAt": null }` (or an ISO expiry timestamp).

`language` is the language the author was writing in when they pressed Publish. It is optional, it must be one of the languages the i18n engine registers (today `ko` or `en`) or the request is rejected with `400 BAD_REQUEST`, and an omitted one is stored as `ko`. It sits beside the invitation rather than inside it because it describes the rendering a guest gets, not the author's content: the shared page builds the invitation's baked chrome from it, exactly as a downloaded standalone file is built from the `<html lang>` it was exported with. See `docs/i18n.md`.

A retry must reuse the same content, management token, and idempotency key. Do not generate a new key simply because a response was lost. A reused identity with different content is rejected.

`GET /api/invitations/:id` returns only `{ "invitation": { ... }, "language": "ko", "expiresAt": null }`. The language is always present: a record published before the field existed reads as `ko`, so the viewer never has to guess. The read enforces expiry itself: an expired publication is excluded by the database query, so it answers `404 NOT_FOUND` and `/i/{id}` shows the missing-invitation page. No public listing endpoint is provided.

`DELETE /api/invitations/:id` requires the management token and returns HTTP 204 on success. Cancellation removes the remotely stored snapshot; a recipient's already downloaded HTML cannot be recalled.

This is the author-side deletion route the [privacy policy](../privacy.html) points a visitor at (`/privacy#deletion`), for a guest who wants a link carrying their own details taken down, or for an author whose publishing browser is gone — there is no account, so no self-service path exists for either. `privacy.html` and `terms.html` name the real operator (오재성) and contact address (rojae@kakao.com); `tests/site-pages.test.js` asserts both pages carry them and forbids the `[OPERATOR]`/`[CONTACT_EMAIL]` placeholders they used to ship with from coming back.

## Cost and expiry policy

The request body and stored normalized invitation are each limited to **2,000,000 UTF-8 bytes**, including embedded images. Existing editor image compression remains in use. If the total is too large, reduce photos or their size before publishing. Do not silently discard photos to meet the limit.

The initial server defaults allow 10 successful publications per IP per hour, 100 per service per day, and 1,000 cumulative successful publications. Limits are enforced by MongoDB atomic operations, not process-local memory. The cumulative cap is deliberately conservative: cancellation and expiry do not refund it. An operator must review usage before increasing it. This bounds published payload storage conservatively; database indexes, operational records, backups, and traffic are additional usage.

### Sliding expiry

A publication expires on a sliding window with a hard ceiling:

- Publishing stamps an expiry `PUBLISH_IDLE_WINDOW_DAYS` (default 7) ahead.
- Every successful public read of `GET /api/invitations/:id` pushes the expiry to `now + idle window`.
- The expiry is never pushed past `createdAt + PUBLISH_MAX_LIFETIME_DAYS` (default 30). The ceiling is computed from the stored publication time, never from a client-supplied value.
- An invitation that carries a `dateTime` also lives until `event + PUBLISH_EVENT_GRACE_DAYS` (default 7), and that floor outranks both the sliding window and the ceiling. Invitations are sent before the day they are for: under the ceiling alone a wedding link published two months ahead expired weeks before the wedding. The event time is the author's, so it only counts when it falls between the publication time and `createdAt + PUBLISH_MAX_EVENT_LEAD_DAYS` (default 400); the author's time zone is ignored because the grace window is measured in days.

```
D+0   published            expires D+7
D+5   viewed               expires D+12
D+25  viewed               expires D+30   (capped by the 30-day ceiling)
event D+60, never viewed   expires D+67   (the event floor outranks both)
D+30  expired              no longer readable; the record still exists
never viewed again         expires one idle window after the last view
```

These two numbers are what `privacy.html` and `terms.html` tell a visitor (`site.privacy.retention.*`, `site.terms.expiry.*`), described there as defaults an operator can change. `tests/site-pages.test.js` asserts the page copy against `DEFAULT_PUBLISHING_CONFIG`, so changing a default here without changing the policy pages fails the build.

An invitation that keeps getting opened stays readable for up to a month; one nobody opens stops being readable a week after its last view. `PUBLISH_MAX_LIFETIME_DAYS=0` disables expiry entirely. `PUBLISH_IDLE_WINDOW_DAYS=0` disables the sliding behaviour and leaves a plain `createdAt + max lifetime` expiry, which is how the retired `PUBLISH_TTL_DAYS` setting used to behave.

`finish.shareDialogPrivacy` in both `assets/i18n/dictionary-en.js` and `assets/i18n/dictionary-ko.js` states this rule in prose for the share dialog, which the author reads before publishing. It is a hardcoded sentence, not read from config, so it must be updated by hand — in both dictionaries — whenever these defaults change, or the dialog will promise a policy the server no longer enforces. The publish panel renders inside that same dialog, so `publish.consent` deliberately does not repeat the rule. The one-line versions, `finish.shareLastsDated` and `finish.shareLastsUndated`, must be updated with it.

Reads refresh the expiry with a single atomic, monotonic update, and only when the new value is more than `PUBLISH_EXPIRY_REFRESH_HOURS` (default 6) beyond the stored one. A busy invitation therefore costs at most a few writes per day, not one per view. Expiry is enforced before that refresh, so a request for an expired invitation can never push its expiry forward; a record already past its ceiling is still served as-is and never shortened by a read. The refresh is bookkeeping: if the write fails, the read still returns the invitation with its stored expiry.

Administrator reads never extend anything, and they deliberately still show expired records so an operator can inspect and revoke them. The admin service uses a separate read-only repository (`admin/storage/mongo-publications.cjs`), so an operator opening a record in the publication manager cannot keep it alive.

### MongoDB does not delete publications

`expiresAtDate` is a marker, not a deletion trigger. There is no TTL index on it: the publications collection carries a plain index on `expiresAtDate` so a read can filter on it and a future batch deletion service can scan for expired records cheaply. Deleting expired content is that service's job, and it does not exist yet — assume an expired record is still stored.

Enforcement therefore lives in the read path (`server/storage/mongo-publications.cjs`). `get` filters expired records inside the `findOne` query rather than after fetching, so an expired invitation's content never leaves the database, and `refreshExpiry` refuses to write to a record that is already past its expiry. `GET /api/invitations/:id` still answers `410 EXPIRED` if some other store hands back an expired record, but the MongoDB-backed deployment answers `404 NOT_FOUND`, exactly as it did when a TTL index had already removed the document.

The `publishing_counters` collection keeps its TTL index on `expiresAt`. Those documents are rate-limit quota buckets — ephemeral bookkeeping, not user content — and must keep expiring on their own.

#### Required order: drop the index before backfilling

`scripts/drop-expiry-ttl-index.cjs` and `scripts/backfill-expiry.cjs` must run in that order — drop first, backfill second — on any database that ever ran a pre-policy version of this server. The retired TTL index deletes any document the instant its `expiresAtDate` is set and in the past (which is exactly what the backfill grace bucket, described below, produces for old records). Backfilling before dropping the index means MongoDB deletes the very records the backfill just finished stamping, silently, with no error from either script. Both scripts default to a dry run and both are safe to re-run, so there is no cost to always dropping the index first even when you are not sure whether it still exists.

#### Dropping the retired TTL index

Removing the index from the application code does not drop it from a database that already has it: every earlier connect created `expiresAtDate_1` with `expireAfterSeconds: 0`, and MongoDB keeps deleting until the index itself is gone. Until it is dropped, the server logs a warning on connect (MongoDB rejects redefining that index with different options; the API keeps serving).

```sh
# Dry run first: prints the index it would drop, changes nothing.
MONGODB_URI='mongodb://127.0.0.1:27017' MONGODB_DB='invitation_maker' \
  node scripts/drop-expiry-ttl-index.cjs

# Then perform the drop and recreate the plain scan index.
MONGODB_URI='mongodb://127.0.0.1:27017' MONGODB_DB='invitation_maker' \
  node scripts/drop-expiry-ttl-index.cjs --apply
```

The script drops one index, never a document, and never touches the counters collection. It refuses a non-loopback MongoDB host unless `PUBLISH_INDEX_DROP_ALLOW_REMOTE=1` is set — a separate opt-in from the backfill's, so an environment exported for a backfill cannot silently authorize a schema change. Deploy the expiry-enforcing API before dropping the index against production; dropping it first leaves expired invitations publicly readable until the deployment lands. Re-running the script is safe: it reports and exits when the index is already a plain one.

### Backfilling records published before this policy

Publications created earlier have `expiresAtDate: null`, which reads as "no expiry set" and stays readable forever. `node scripts/backfill-expiry.cjs` gives them an expiry. It defaults to a dry run, refuses non-loopback MongoDB hosts unless `PUBLISH_BACKFILL_ALLOW_REMOTE=1` is set, and requires `--apply` to write. It never deletes: it only sets `expiresAt`/`expiresAtDate`, after which the read path stops serving those records and the future batch deletion service removes them.

The expiry it plans is the one `server/publishing/expiry.cjs` computes for a live read — the same sliding window, ceiling and event floor the API writes with — so a backfilled record and a republished one agree about when a link dies. An invitation that names its event is therefore backfilled to a week after that event, not to the 30-day ceiling.

Records whose honest expiry is already in the past would stop being readable the instant it was written. Those get `now + idle window` instead, so a link shared today still works for a week; the dry-run summary reports that grace bucket separately, along with the total scanned, the records that already had an expiry, and the records newly given one. Records with no usable `createdAt` are treated the same way. Re-running the script is safe: records that already have an expiry are left untouched.

Do not trust arbitrary client-supplied forwarded-IP headers. Configure trusted proxy behavior only for a deployment that overwrites those headers and prevents direct bypass of that proxy.

## Deployment boundary

MongoDB Atlas needs a full server-side connection string, a dedicated database user, and network access from the API host. The hostname supplied during planning is not sufficient to authenticate. Keep credentials in deployment environment variables or a local ignored `.env`; never in HTML, browser scripts, screenshots, or committed files.

The API must be available on the same origin as the maker and `/i/` viewer. On Vercel this is handled by the function adapter and rewrite configuration. On a standalone Node host the Node server serves the public site and API together; use HTTPS at the reverse proxy for browser cryptography and clipboard support.

Do not interpret a local MongoDB test as verification of Atlas credentials, production access rules, or a deployed function. Those are separate deployment checks.

## Local development

Use Node.js 22 or newer. Install the lockfile dependencies with `npm ci`. Copy `.env.example` to a local `.env`, supply a development `MONGODB_URI`, then run `npm start`. The default address is `http://127.0.0.1:4173`.

The publication manager is a separate local Node service and is not included in the Vercel/public build. Set `ADMIN_PASSWORD` in the ignored `.env`, then run `npm run admin`. Open `http://127.0.0.1:4174/admin` (or the configured host and port). The manager supports login, paginated publication listing, ID search, details, public links, and administrator revocation. Sessions are held in memory and end when the process restarts. If the service is reachable from another device, put it behind HTTPS before using a real password.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MONGODB_URI` | unset | Server-only MongoDB connection string; missing means publication is unavailable. |
| `MONGODB_DB` | `invitation_maker` | Dedicated invitation database. |
| `PUBLISH_MAX_BYTES` | `2000000` | Server byte cap; the browser also enforces the 2MB product limit. |
| `PUBLISH_IDLE_WINDOW_DAYS` | `7` | Sliding window: how long a publication stays readable after its last view. `0` disables sliding. |
| `PUBLISH_MAX_LIFETIME_DAYS` | `30` | Hard ceiling measured from the publication time. `0` disables expiry entirely. |
| `PUBLISH_EVENT_GRACE_DAYS` | `7` | How long past its own event an invitation stays readable. `0` disables the event floor. |
| `PUBLISH_MAX_EVENT_LEAD_DAYS` | `400` | How far ahead an author-supplied event may still extend a publication. |
| `PUBLISH_EXPIRY_REFRESH_HOURS` | `6` | Minimum expiry movement before a read is allowed to write. |
| `PUBLISH_RATE_LIMIT_PER_HOUR` | `10` | Per-client publication rate ceiling. |
| `PUBLISH_TOTAL_DAILY_LIMIT` | `100` | Service-wide daily publication ceiling. |
| `PUBLISH_MONTHLY_LIMIT` | `1000` | Service-wide publications per calendar month (UTC). Resets on the 1st; revoking a link with its management token returns its slot to the month it was published in. An operator revoke from the admin does not. `0` disables it. Replaces the retired `PUBLISH_LIFETIME_LIMIT`, which is now ignored. |
| `PUBLISH_ALLOWED_ORIGIN` | unset | Set the exact HTTPS maker origin in production, especially behind a TLS-terminating proxy. |
| `PUBLISH_TRUST_PROXY` | `false` | Only enable behind a trusted proxy that controls forwarded client-IP headers. |
| `HOST` / `PORT` | `127.0.0.1` / `4173` | Standalone listener. |
| `ADMIN_PASSWORD` | unset | Required for `npm run admin`; never commit it. |
| `ADMIN_HOST` / `ADMIN_PORT` | `0.0.0.0` / `4174` | Admin listener. |
| `ADMIN_SESSION_TTL_MS` | `28800000` | In-memory session lifetime (8 hours). |
| `ADMIN_PAGE_SIZE` | `20` | Default admin list page size; requests are capped at 100. |
| `PUBLIC_BASE_URL` | unset | Optional base URL used for links shown in the admin screen. |
| `ADMIN_TRUST_PROXY` | `false` | Only enable behind a trusted HTTPS-terminating proxy (e.g. Cloudtype); makes the session cookie honor `x-forwarded-proto` so it gets `Secure`. Off by default because that header is otherwise spoofable. |

Run `npm test` for unit and HTTP checks. `node scripts/verify-publishing-mongo.cjs` tests actual MongoDB persistence using a separate disposable test database; use a local development MongoDB connection. Run the browser scripts with a running API and an existing Playwright installation:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright node scripts/verify-publishing.cjs
PLAYWRIGHT_MODULE=/absolute/path/to/playwright node scripts/verify-studio.cjs
```

`INVITATION_BASE_URL` changes the browser target. The publishing browser script creates and deletes real test publications, so run it only against a disposable local/test deployment. Screenshots are written under `output/playwright/publishing/`.

The API's 2MB JSON read response avoids sending duplicated standalone HTML through a serverless function. Rendering the standalone document happens in the recipient browser. Actual expiry and cancellation checks still happen on the server.

Reference: [MongoDB TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/) describes the automatic deletion this collection deliberately no longer uses, and still applies to `publishing_counters`; [Vercel function limits](https://vercel.com/docs/functions/limitations#request-body-size) documents the 4.5MB request/response ceiling.
