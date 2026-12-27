# GitHub Pages cache and release management

The browser edition is still plain native ES modules and GitHub Pages. There
is no new server, bundler or dependency. The local source server (`make web`)
remains unchanged so development does not get trapped behind a service worker.

## What happens during a Pages startup

- The Pages build creates `version.json`, a deterministic release ID and SHA-256
  digest/size for every shipped resource. Generated HTML includes a complete
  import map with content-versioned module URLs, plus an embedded manifest
  fallback. Source HTML is unchanged.
- The small bootstrap checks the current manifest using a fresh HTTP request.
  An old HTML document automatically reloads with the new release ID instead
  of mixing old JavaScript with new assets. A still-propagating deployment
  gives a clear retry message rather than repeatedly reloading.
- A scoped Service Worker caches verified bytes for the individual asset hash.
  It only handles same-origin static GET/HEAD requests within the game path,
  never WebSockets, room passwords or remote endpoints. Unchanged large assets
  retain their cache keys across builds. The worker verifies new downloads
  against their expected SHA-256; mismatch is rejected rather than cached.
- Each tab pins its manifest. An already-open race keeps its version, even when
  another tab loads a new release. No forced reload during a race; a return to
  the garage or fresh navigation picks up the current release. An old asset
  that was not cached and has already been replaced on Pages cannot be fetched
  as the old version; fail safely rather than mixing versions.
- Cold startup fetches only assets actually needed. On warm startup an
  unchanged GLB, texture and module is returned directly from Cache Storage.
  HEAD availability checks use the pinned release inventory. The worker
  opportunistically removes resources outside active/current/previous releases.

GitHub Pages currently serves HTTP with a ten-minute freshness lifetime.
We do not try to configure unsupported server headers. The content hash
URLs also work with ordinary HTTP caches. If the browser disables service
workers/cache storage or evicts them, the game still starts via ordinary
versioned module URLs and HTTP requests; the stronger asset cache guarantees
require a supported, active Service Worker. Offline use is opportunistic,
not a promise that all cars/tracks have been downloaded.

## Validate
- `make web-test` validates deterministic content IDs and import maps.
- `make web-build` produces a Pages artifact.
- `node test/cache-browser.mjs` verifies cold/warm loads, v1-to-v2 changes,
  active old tabs, content integrity rejection, and cached offline startup.
- `node test/cache-game-browser.mjs` runs the built game with a clean browser
  profile, then reloads it to verify the selected GLB is not redownloaded.
  Both browser checks are headless on macOS and require installed Chrome.

The tests use an isolated local HTTP server simulating GitHub Pages responses.
The actual production deployment is verified separately after GitHub Actions.
