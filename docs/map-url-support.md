# Map URL support and remaining integration

The URL field now takes priority over the display name for representative and course maps. Changing the display name while a URL is present preserves coordinates. Changing the URL invalidates coordinates and in-flight lookups. A URL is never sent to address geocoding, and failure never silently falls back to the display name.

Supported automatic positioning is limited to allowed Naver map hosts with explicit valid `lat` and `lng` query parameters. A map camera centre is not a place marker. Enable the dynamic-map checkbox to display the map; the Naver SDK still requires an authorized client/domain configuration.

## Share links (resolved on the server)

Share links from the apps (`naver.me/…`, `maps.app.goo.gl/…`) and NAVER place
pages (`map.naver.com/p/entry/place/<id>`, `m.place.naver.com/…/<id>`) carry
no coordinates. When the studio meets one, it asks `GET /api/map-link?url=…`
(`server/maps/link-resolver.cjs`):

- Only NAVER and Google map hosts are ever requested, every redirect hop is
  checked against that list, and a chain is at most five hops.
- Google: the short link's single redirect is returned; the studio reads the
  pinned place (`!3d`/`!4d`) from it with the rules below. A link whose full
  URL has only a camera centre stays unavailable.
- NAVER: the place id is looked up on the mobile place page, whose embedded
  record carries the place's own `coordinate`. That page is not a documented
  API; if NAVER changes it, links fall back to "unavailable" and still become
  the guest's button.
- Lookups are capped at 60 per client per hour (when a repository is
  configured). A studio served as plain static files has no endpoint and keeps
  the old behaviour.

Verified on 2026-12-20 against live links: `naver.me/xAtWyIdS` →
37.5741979, 126.9916936 (살롱순라 서순라길점), `naver.me/xGIPCJhK` →
37.5556083, 126.9206539, and `maps.app.goo.gl/XGoNpjJvSEnaEB5j7` →
37.5555419, 126.9206626.

## Guest buttons that open the apps

Every place in an invitation shows "네이버 지도" and "구글 지도" buttons after
the main map link. On Android they are rewritten at load to Chrome intents for
`com.nhn.android.nmap` (`nmap://place?lat&lng&name` or `nmap://search`) and
`com.google.android.apps.maps`, with the web map as `browser_fallback_url`.
On iPhone, Google's https link is a universal link that opens the app; NAVER
stays on its mobile web map, because `nmap://` has no fallback when the app
is missing. An author's link from either service is that service's target.

A shared invitation is drawn in a sandboxed frame, and Chrome ignores
`browser_fallback_url` for an intent that starts there: with no map app the
guest got a blank tab (Android 16, Chrome 134, 2026-12-23). The frame therefore
asks the page around it (`hostMapApps` in `shared-invitation.js`) to open the
intent. `maps.app.goo.gl` links are never made into intents, because the Google
Maps app does not accept that host by package; the plain link opens the app.
Without the app, though, Google Play services answers the short link and reopens
the web map as another app's tab, so Back leaves the browser. On Android the
shared page therefore looks up the full address (`GET /api/map-link`) when the
invitation is shown and opens that; the short link is the fallback.

## Verification

- `node --test tests/map-location.test.js`: URL priority, no name fallback, malformed/foreign URLs, coordinate bounds, existing geocoding behavior.
- `PLAYWRIGHT_MODULE=/absolute/path/to/playwright node scripts/verify-map-url.cjs`: local Chrome, 390/1440px, URL coordinates, renamed label, unsupported place-ID behavior, no local analytics dispatch. External map rendering is deliberately excluded; production SDK/domain validation remains separate.

## Google Maps (added 2026-09-18)

Each invitation now stores `mapProvider` (`"naver"` or `"google"`). Invitations saved or published before this field existed have no value and are read as `"naver"`, which is what they were. The author picks the service at the top of the main location group. A new invitation starts on Google Maps when the studio is in English and on NAVER Map otherwise; after that, only the author changes it.

The provider decides three things: which geocoder reads a typed address, which SDK draws the map, and where a guest's map button searches when the author gave no link. An author's own link always wins for the button.

Switching provider keeps coordinates that were already found. Both services use WGS84, and re-geocoding a Korean venue name through Google could move a correct pin. Only maps that are on but have no position yet are looked up again.

### Links that give an automatic position

Links from either service are accepted whatever provider is selected.

| Link | Result |
|---|---|
| `google.*/maps/place/…/data=…!3d<lat>!4d<lng>` | The pinned place |
| `?q=<lat>,<lng>`, `?query=<lat>,<lng>`, `?destination=<lat>,<lng>` | That position |
| `/maps/search/<lat>,<lng>` | That position |
| `maps.app.goo.gl/…`, `goo.gl/maps/…` | Unavailable, button kept. Resolving a short link needs a server |
| `?q=<text>`, or only `@<lat>,<lng>,<zoom>` | Unavailable. A text search is not a position and `@` is the camera centre |

### Configuration

Set `site.googleMapsApiKey` in `invitation-data.json`. With no key, Google invitations show the "use the button below" status instead of a map, and the button still works.

Create the key in Google Cloud Console with both restrictions:

- **Application restriction:** HTTP referrers. Add `https://invitation-maker-one.vercel.app/*` and, for local work, `http://127.0.0.1:4173/*` and `http://localhost:4173/*`.
- **API restriction:** Maps JavaScript API and Geocoding API only.

Enter each site as its own row with the scheme and `/*`. A single row such as `a.com,127.0.0.1:4173` matches nothing. Key changes take up to five minutes to apply.

### Why maps are drawn in their own pages

Maps are never drawn in the invitation document. The studio preview and the published viewer show invitations in `about:srcdoc` frames, and both services reject that page when they authorize a key. Both findings come from Chrome.

- **NAVER:** `assets/integrations/naver-map.html` draws every NAVER map. From `srcdoc`, NAVER sends `about:srcdoc` as the page URL and answers `500 / Internal Server Error ... URI: about:srcdoc`, shown as "네이버 지도 Open API 인증이 실패했습니다". Observed on production on 2026-09-18. The same map loaded from a real production URL authorized and drew its marker. Before this, NAVER maps in the preview and in published invitations failed this way.
- **Google:** `assets/integrations/google-map.html` draws every Google map. Google authorizes the key with a delayed call about 30 to 40 seconds after a map appears. From `srcdoc` it reports the site as `null`, fails with `RefererNotAllowedMapError`, and replaces the map with its error screen. The nested real-URL page stays up, including inside the viewer's sandboxed, no-referrer frame.
- **Studio address lookup:** NAVER lookups run in the studio window, which has a real URL. Google lookups run in the sandboxed `google-geocoder.html`, because the geocoder inside the `srcdoc` preview never calls back and a same-origin Google copy broke the preview map.

Both map pages take coordinates and the public key in the URL fragment, which is never sent to a server, and report `ready` or `failed` back with `postMessage`. The NAVER client allows only its registered web service URLs, so NAVER maps show the fallback status on `127.0.0.1`; verify NAVER on the production domain.

Short checks hide the map failure because it arrives late. Any change to how Google maps load must be verified by keeping a map on screen for at least a minute.

Google maps use `gestureHandling: "cooperative"`, so a one-finger swipe scrolls the invitation instead of dragging the map. NAVER maps are unchanged.

A downloaded invitation opened from disk (`file:`) still shows the "use the button below" status for Google maps, as it already did for NAVER.

### Verification

- `node --test tests/map-location.test.js`: Google link parsing, look-alike hosts, Google geocoder statuses.
- `node --test tests/invitation-core.test.js`: provider default, Google loader output, provider-specific button links.
- `node --test tests/map-provider-publishing.test.js`: provider survives publishing and invalid values are rejected.
- Verified in Chrome on 2026-09-18: a Paris address resolved through the geocoder page, and the studio preview map stayed up with its pin past 60 seconds. A viewer-like sandboxed `srcdoc` frame with the nested map page stayed up past 90 seconds, while a direct `srcdoc` map failed at about 40 seconds.
- Not yet verified: a published `/i/{id}` page on production. It needs this branch deployed.
