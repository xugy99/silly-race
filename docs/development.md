# Development, testing and packaging

## Architecture

Read [application module boundaries](design/module-boundaries.md) before adding modules or editions. Use `make catalog` after changing common menu metadata; the Web test gate checks the generated native catalogue. Keep the composition root, rules, presentation, resource ownership and native state responsibilities separate. Run the module-boundary regression tests for changes to these contracts.

## Browser edition boundary

```text
index.html → game.js → src/edition.mjs → src/editions/profiles.mjs
                      └─ src/app.js → src/app/ controllers + shared domain services
                         ├─ src/cartoon.js    → stylized scene, lighting and minimap
                         ├─ src/modern.js     → Extreme Circuit, live six-car setup
                         └─ src/simulation.js → original scene, lighting and minimap
```

The simulation presentation comes from `ee553393e8694ad48b73e97afac67ca49cee7d26`.
The cartoon presentation comes from `0cbeb89`. All three use the same routes, Three.js,
vehicle loaders, control bindings, camera code, physics SDK and race loop.
Simulation renders the opening live with a real-car cast so the movie and garage
follow the same roster.
The original lighting uses reflections, local weather and time of day. The cartoon
scene uses its own scenery and an overhead map. The bicycle meshes differ in
materials and parts. These pieces have separate implementations. Garage preview,
navigation, racing, engine sound and HUD updates share their common code.

The HTML shell keeps the default controls. Simulation replaces the named comment
ranges with matching templates from `src/ui/simulation.html` before binding inputs.
Keep common controls in the shell. All three editions share the Pages manifest and
service worker. The shell loads the selected styles and markup by relative URL with
the release hash. The model allowlist is the union of the two approved catalogs.
Building the manifest does not preload models, music or movies.

The web URL selects presentation. The server config selects racing rules. The shared
transport validates each room update before peer negotiation. Keep contact, item,
roster and race state on the server. Reject a rules mismatch on join and reconnect.
Send `simulation-realistic-v1` for Simulation and `arcade-balance-v1` for Cartoon and Modern
on create, join, configure and every resume. Reject empty and mismatched room tags
before peer negotiation. Keep the current storage keys for Cartoon.

Run the headless check with a muted isolated profile. Use the same command with
the Pages output served under a subpath. Pass a trailing slash on the base URL.

```sh
OCTANE_URL=http://127.0.0.1:8123/ OCTANE_DEBUG_PORT=19875 \
  OCTANE_SHOT_DIR=screenshots node test/editions-browser.mjs
```

For the [full Modern review](design/modern-extreme-racing.md#running-the-review),
run `python3 scripts/review-modern.py`. It starts temporary loopback servers for
source and a fresh Pages build. Each run gets its own muted headless Chrome profile.

Read [AGENTS.md](../AGENTS.md) first for scope, module ownership and review
rules. Octane GP is a static Three.js app with native ES modules. Python 3
serves the local game; Node.js 22 runs the regression tools. The playable
game does not need npm dependencies or a bundler.

## Regression checks

Run from the repository root:

```sh
node --test test/*.test.mjs
node --test test/simcade/*.test.mjs
node test/simcade/verify_physics.mjs
output="$(mktemp -d)/pages"
scripts/build-pages.sh "$output"
git diff --check
```

For [Mazda6](mazda6.md) changes, run `node --test test/mazda6.test.mjs`
and the full garage check below. The garage check samples glove clearance
and checks the imported steering assembly. Also capture Sport and Simulation
in the full garage on Lakeside and Alpine. Record lap progress, contacts
and any use of drive assist separately from human acceptance.

The [Polo Highline](polo-2009.md) published package must pass the complete asset
gate before the default garage offers the car. The release checklist and
source-rights evidence are in [Polo release readiness](polo-2009-release.md);
only the reviewed derivative and six CC0 maps are allowlisted, not the original download or private reference files.

For a targeted run, use the test file closest to the change (for example,
`node --test test/launch-options.test.mjs`). The
[Simcade acceptance checklist](simcade/README.md#release-acceptance) describes the broader acceptance
matrix. A passing automated suite is not a human driving sign-off.

## Browser checks

On macOS with Chrome installed at its default path, select free loopback
ports and start a temporary server in a separate terminal:

```sh
./serve.sh 8124
```

Then run (example ports; change them if in use):

```sh
OCTANE_DEBUG_PORT=9335 OCTANE_URL='http://127.0.0.1:8124/index.html?full=0&engine=arcade&lowfx=1&blur=0&mute=1&demo=0' node test/cdp-test.mjs
OCTANE_DEBUG_PORT=9336 OCTANE_URL='http://127.0.0.1:8124/index.html?mute=1&demo=0' node test/garage-test.mjs
```

Stop only that temporary server with **Ctrl+C**. See the test scripts for
scenario switches (such as `OCTANE_FULL_RACE=1`). A smoke check only
covers the paths it exercises; call it a completed lap only if the run
actually finished one. For visual changes, match car, course, view,
weather, time and resolution. For FPS, record hardware, browser and
graphics settings along with frame-time percentiles and test segment.

### Polo and Fabia

The [rally checks](rally.md) run against a local server or a staged
Pages build. The browser runner starts muted Chrome with an isolated
profile, selects the car from the URL, presses Enter, checks the active
engine and captures the three cameras. Set `OCTANE_RALLY_DETAIL=1` for
shifts, Space, steering, release and telemetry on Simcade tracks.

```sh
OCTANE_URL=http://127.0.0.1:8124/index.html OCTANE_DEBUG_PORT=9338 \
OCTANE_SHOT_DIR="$(mktemp -d)" OCTANE_RALLY_DETAIL=1 \
OCTANE_RALLY_CASES=polo:lake:sport,skoda:lake:sport,polo:alpine:sport,skoda:alpine:sport,polo:lake:simulation,skoda:lake:simulation,polo:alpine:simulation,skoda:alpine:simulation \
node test/rally-browser.mjs
```

Each case writes PNGs and a JSON report. The timing sample covers two
seconds in the cockpit. Use `OCTANE_RALLY_QUICK=1` for a faster visual
pass without timing, for example on `skoda:forest:fun,polo:city:fun`.

Use `OCTANE_RALLY_INPUT=1` with the default two Sport cases to check
the old Fabia link, the other side of each car, simulated gamepad
input, disconnect, restart and silent offline worklet output.
Set `OCTANE_RALLY_UNLOCKED=1` without quick mode for a five-second
sample with Chrome's frame limiter and GPU vsync disabled. For live demo
stills use `OCTANE_FILM_DEFAULT=1 OCTANE_FILM_STILLS=1` with
`test/cinema-browser.mjs` and the local Simulation entry URL.

### Cinematic trailer

The reel is defined in `src/cinema/screenplay.mjs`. Preserve all nine courses
and the original and imported vehicle choices. Target 30 seconds including a short closing title, with a 2.39:1 letterbox,
intentional impact pauses and speed ramps. Keep shots short, use staged
continuity for match cuts, and validate each planned cut in the actual browser.
The dedicated smoke runs the complete trailer, checks every shot and scripted
action, bounds the playback duration, and verifies skip/garage restoration:

```sh
OCTANE_DEBUG_PORT=9337 OCTANE_URL='http://127.0.0.1:8124/index.html?edition=simulation&full=1&mute=1&demo=0' node test/cinema-browser.mjs
```

Simulation plays the live opening reel. For the default-launch capture path,
use the Simulation URL with no other launch flags and `OCTANE_FILM_DEFAULT=1`.
Set `OCTANE_FILM_RECORD=1` and `OCTANE_SHOT_DIR` to capture the real,
muted browser frames and timing metadata. The retired encoded trailer remains
an archived video under `assets/cinema/`; it is not part of the runtime package.

## Static package and publishing

The build script stages the browser entry point, runtime source and
allowed runtime assets, including the Three.js notice and the Puma, Polo and Fabia credits.
It does not include repository documentation, screenshots, gallery, tools
or local attachments. The [Pages workflow](../.github/workflows/pages.yml)
runs game tests and packages the site; deployment is only from `main`,
not from a PR or a push to `physics`. Do not deploy or change repository
visibility without authorization.

On the `web/cartoon-racing` experiment only, the static package is for
local evaluation. It needs the four local fan-model GLBs (rose, ember,
abyss, star) and the six local pig-racer LOD GLBs in
`assets/vehicle-previews/`. These files remain ignored; a fresh clone
without the private assets cannot package the complete eight-car edition.
Do not push, merge into a publishing branch, or deploy these fan-model
assets until their redistribution rights and release plan are confirmed.

The [vehicle art guide](vehicle-art.md) documents the optional offline
garage-model tooling. Keep provenance, modifications and license links
with future imported art.

## Cross-course feature acceptance

A shared race or HUD feature applies to every supported course by default.
Do not implement or accept it on only a prototype course. Exercise all entries
in `COURSES` (including full-garage-only tracks), plus the relevant engines,
camera views, time/weather and quality variants. Keep course-specific behavior
explicit, and document a justified exception rather than silently omitting a
course. For visual features, retain real in-game screenshots for every course;
verify the shared garage and legacy dashboard paths if they consume the same
data. For render changes, measure frame times with the feature on/off under
matched conditions before declaring performance acceptance.

The cartoon Web navigation test runs an eight-car race on every course.
It checks the full loop, all eight markers, the lap seam, speed and gear,
and the separate garage overview. It saves chase and cockpit screenshots.
Run it with a temporary loopback server.

```sh
OCTANE_DEBUG_PORT=9337 OCTANE_NAV_PERF=1 OCTANE_URL='http://127.0.0.1:8124/index.html' node test/navigation-browser.mjs
```

`OCTANE_NAV_PERF=1` adds timed runs with the map on and off at Lakeside and
Alpine. Use `CARTOON_LOWFX=1` for reduced effects. The game caches the
route on a 384 × 256 canvas and updates the dots up to 30 times per second.

### Cockpit steering grip regression

The visual wheel follows the actual steering signal; do not limit the road
wheel angle to disguise a driver animation defect. For full-lock road cars,
`steering-grip.mjs` alternates independently planted hand strokes and short
regrips on the circular rim, then settles both hands when steering stops.
Handbrake actuation preserves contact with the other hand. Racing yokes keep
both hands on their authored handles; body/sleeve joints follow the wheel
without rotating the shoulder or torso. The six cartoon racing yokes share
the existing F1 visual lock: ±1.65 rad (about ±94.5 degrees), not the multi-turn
road wheel angle. Tire steering and physics stay unchanged. The six imported cartoon drivers
retain their original GLBs; `pig-steering-grip.js` skins the original material
components at runtime, leaving static torso and body vertices unchanged.

Reproduction on the actual Web build: Comet/Manta previously rotated their
yoke and gloves while keeping sleeves fixed; the other four pig racers kept
both gloves and sleeves fixed to the body while the yoke rotated. Mazda6's
Simcade wheel reached about 457 degrees from centre at full lock while the
old `tanh` hand pose saturated at approximately 61 degrees. The repair
preserves full wheel travel and replaces that angular mismatch with repeated
human-scale regrips. The same round-rim model is used by Polo and procedural
road cockpits; existing paddle/lever motions retain their independent wrists.

Run `node --test test/steering-grip.test.mjs` for continuous phase, stationary
lock, contact and actual GLTF-coordinate vertex transform regression. Serve the
static game locally and run the real Cartoon and Simulation cockpit matrix:

```sh
OCTANE_URL=http://127.0.0.1:8123/ node test/cockpit-grip-browser.mjs
```

`OCTANE_CARS` accepts comma-separated `edition:car` overrides;
`OCTANE_LOWFX=0` runs the normal quality variant. Captures include neutral,
left/right full lock and real moving steering. `OCTANE_HANDBRAKE=1` additionally
checks release and regrip on imported road/rally cars. The same local game can
be smoke tested in Firefox with `node test/cockpit-grip-firefox.mjs`.
The native driver rig is tested
separately; see the [native development guide](../native-ue/docs/development.md).
