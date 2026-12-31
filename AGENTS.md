# Agent guide

## Scope and workflow

- Octane GP has two independent games in one repository: the static Three.js
  browser edition (`src/`) and Unreal Engine native edition (`native-ue/`).
  Use the existing modules; do not add a framework or bundler for incidental changes.
- Use the [shared vehicle asset contract](docs/shared-vehicle-assets.md) and
  `assets/vehicles/catalog.mjs` for vehicle IDs, source paths, and import choices.
  Do not duplicate or commit generated GLBs, Unreal packages, builds, logs, or caches.
  Existing native high-detail variants must not be downgraded silently.
- For UE-specific rules read [native-ue/AGENTS.md](native-ue/AGENTS.md).
- Check the branch and working tree before editing. Keep changes on the
  requested branch, preserve unrelated work, and do not commit, push, deploy,
  or change repository visibility unless explicitly requested.
- Use the [documentation index](docs/README.md) for player help, launch options,
  tests and asset credits. Keep the root README focused on starting the available editions and actual gameplay screenshots.

## Architecture invariants (required)

- Read [module boundaries](docs/design/module-boundaries.md). Keep `app.js` an assembly/lifecycle adapter: feature logic belongs in `src/app/`, domain modules or the matching render/UI feature. Do not let unrelated state accumulate in the application or UE GameMode tick.
- Share immutable rules profiles independently from presentation profiles. Add a new style through the presentation registry. Pass rules, settings and narrow callbacks explicitly into domain engines; do not introduce new imports of the URL-bound edition facade in domain modules or new DOM access in physics/network code.
- Source shared vehicle/circuit menu metadata once in `assets/catalog/menu.mjs`. Run `make catalog` to regenerate native declarations, never hand-edit generated data. Preserve stable asset IDs and wire protocol versioning.
- Every new async model/scene path needs a clear resource owner, request deduplication, stale-selection/cancellation handling, disposal and a bounded cache. Do not expose a white model or half-loaded scene to the player.
- Add tests for new module contracts and regressions, and run `test/module-boundaries.test.mjs` plus the full entry-point and platform validation. Do not optimize/refactor across incompatible editions or change handling/art just to make code simpler.

## Browser editions

Use one Pages root. `game.js` starts the edition selected by `src/edition.mjs`.
Missing or unknown `edition` values select Cartoon. Simulation uses the
pre-cartoon game from `ee553393e8694ad48b73e97afac67ca49cee7d26`. Modern uses the shared Arcade rules.
**Simulation uses only the eleven real vehicles in `realCars`.**
Apply the same list to garage, launch, rivals, saved paint, cinema and rooms.
Simulation uses `simulation-realistic-v1` and both Cartoon and Modern use `arcade-balance-v1`. `mode` always means driving mode. See [launch options](docs/launch-options.md).

Share the application, physics, route data, controls, models, transport and cache.
Add a renderer to the registry only for a different scene or presentation.
Keep common logic in place. Never make a game tree or an asset tree per edition.
Run the same browser test against the local and packaged site. Use a clean
browser profile for each run. Test both room types with the shared peer mesh.
Keep native code out of this browser routing change.

## Modern Web edition

For Modern-specific changes, read the [Extreme Circuit art guide](docs/design/modern-extreme-racing.md)
before visual work. Keep the six `modernCars` as full authored GLBs for the
garage, player and AI. Keep their original materials, glass, driver and wheel
rigs. The Modern presentation is Web only. Keep UE and the other two editions
unchanged. Music and the cartoon finish are exclusive to Cartoon.

Use semi-realistic 3D, realistic proportions and lighting, simplified details
and a mature racing feel. Review the lighting on paint, road and scenery
together. Compare the same moving camera at the start, bend and sector
on all nine courses. Use Cape Zephyr to check daylight and scale. Test
`src/tracks/modern/daylight.js` with the vendored Three build and check
both normal and Low FX rendering when changing the display curve.
Keep each trunk and crown on the same transform. After changes to planting
or terrain, run `node --test test/cartoon-world.test.mjs` and check roots,
rock bases and the view through the trees in the moving Chrome captures.

Use `src/modern.js` for presentation exports, `src/tracks/modern/` for the set
and `src/ui/modern-menu.js` plus `modern.css` for the interface. Use `arcade`
for shared Fun rules. Validate remote Arcade cars separately from the local
selector. Never bypass room checks or change the private server from here.

Run `python3 scripts/review-modern.py` with local loopback access. Keep the
episode stills private. Label concepts and actual screenshots separately.
**Push Modern only when explicitly authorized by the owner. Do not merge or publish before owner approval of real captures.**

## Cartoon Web edition branch (owner-approved)

On `web/cartoon-racing`, Web and native UE deliberately have different art
and gameplay presentation. Do not modify `native-ue/` or main to mirror
this experimental Web interface. Keep shared model dimensions and original
assets intact. The Cartoon garage exposes only six pig racers, Polo 2009, Mazda6 and Pelican Sprint, one
Fun/Arcade mode, fixed daytime without weather, and optional race items.
Preserve all nine route centerlines/geometry and keyboard/gamepad access.
Use the [Arcade Balance v1](docs/design/arcade-balance.md) profile for the
cartoon Web edition; update the matched private server catalog and rerun
the balance tests whenever vehicle or item behavior changes.
For multiplayer transports follow [Hybrid P2P](docs/design/hybrid-p2p.md):
WSS remains the race authority; direct channels only carry bounded visual
poses. Test data-channel failure and WSS fallback before release.
Use English for all built-in player-facing Web text, including vehicle
names, menus, HUD, alerts and multiplayer. Keep stable vehicle IDs, player
input, source credits and authentic vehicle badges unchanged.
Treat generated fan assets as private local test artifacts unless publication
is explicitly approved. The owner approved these six specific cartoon Web
racer meshes and their LODs for release on 2026-12-29; this does not extend
to other assets. Verify real browser screenshots and performance;
never use concept art as an implementation screenshot.

The owner-approved [Web cartoon art direction](docs/design/web-cartoon-art-language.md)
and its Concept A image are the binding visual reference for Web scene, car
material, track furniture, effects and interface work. Read it before changing
Web visuals; compare actual gameplay screenshots to A and apply its review
checklist. It supersedes the UE visual parity rule for the cartoon Web branch
only; preserve shared input/asset contracts.

## Cross-platform cockpit contract

- Keep visual steering angle authoritative. A driver shoulder is anchored to
  the seat, the wrist must follow the actual handle/rim, and a road wheel
  with multi-turn lock must use alternating regrips (not rotate the arms
  rigidly or cap their angle separately from the wheel). Validate neutral,
  left/right full lock, moving turns and release; preserve handbrake/paddles.
- Keep original authored GLBs and derive driver articulations at runtime or
  native import. Never permanently change the exterior for a cockpit fix.
  Run the Web and native cockpit regression gates before publishing.

## Cross-platform interface contract

- Unreal Engine is the reference for layout, visual hierarchy, terminology,
  selection flow, and interaction in both editions. When changing menus,
  setup, garage, settings, loading, pause or results, compare the browser
  implementation with `native-ue/Source/OctaneNative/UI/` and update both
  editions in the same change. Keep all shared UI features consistent.
- Every in-game keyboard action must have a reachable gamepad equivalent. Keep
  the [controller reference](docs/controls.md) and both in-game help screens
  consistent; test controller-only menu and driving flows, including role/mode
  changes. Document hardware-specific and platform-only differences.
- Reuse the same preview artwork and font files instead of duplicating assets.
  Respect actual platform support: document engine-specific differences,
  never display a non-functional option, and do not change physics merely
  to achieve UI parity.
- Capture matched screenshots of both versions for each changed screen,
  test keyboard and pointer flows, and verify a race starts with the chosen
  car, track and configuration. Preserve explicit URL parameter behavior.

## Browser Simcade integration workflow

Read [current Simcade design and acceptance](docs/simcade/README.md)
before changing physics, handling, controls or their tests.

- Do not start implementation without an owner request. When continuing
  release acceptance, work on one numbered task at a time in order. Do not
  skip gates or expand scope.
- Before editing, check the branch, dirty files and relevant tests. Run
  targeted checks, review the diff and record evidence against the current
  acceptance checklist. Mark a task done only after acceptance.
- At each milestone, review all tasks, run its gate tests and record results.
  Do not start the next milestone until the gate passes. Human acceptance
  must be performed by a human; do not mark it passed from automation alone.
- If blocked, record the reason and stop dependent work. If an accepted
  decision needs to change, ask the owner with a batch of clear options.
  Never silently change an accepted design or weaken an acceptance criterion.
- The Simcade physics engine lives in `src/simcade/` as part of the game's
  source code; maintain and test it directly here.
- Keep docs and tests current. Preserve existing Arcade behavior and use
  native ES modules. Do not add a full physics engine or fake telemetry.
- Preserve the current approved launch defaults and car/course support.
  Default enablement does not close the separate formal human/release gates.

## Browser architecture and code map

The browser loads native ES modules. Cartoon is the default. Use `?edition=simulation` for the real-car garage, solo practice and Simcade settings.

```text
index.html -> game.js -> src/edition.mjs -> src/app.js
                           |
          +----------------+----------------+
          race / tracks / vehicles / render / ui / cinema
                           |
                        shared
```

| Directory or file | Responsibility |
| --- | --- |
| `index.html`, `game.js` | UI markup, import map and browser entry. |
| `src/app.js` | Owns the game session, selection, input, race lifecycle and frame loop. Exposes the browser test API (`window.__game`). |
| `src/race/` | Race settings in `config.js`; live player, AI, laps and collisions in `simulation.js`; pure handling and rules in `vehicle-physics.mjs`, `race-dynamics.mjs`, `items.mjs` and `abilities.mjs`. |
| `src/simcade/` | 6-DOF Simcade vehicle physics engine, presets, suspension, tire, drivetrain, aero and assist modules. |
| `src/tracks/` | Route definitions in `courses.mjs`; sampled route and queries in `track-data.js`; road geometry in `road-geometry.js`; world selection in `course-world.js`; other course builders in `classic-course.js`, `landscapes.js` and related files. |
| `src/tracks/lakeside/` | Dusk lighting, terrain and water in `lakeside.js`; bridge and pits in `lake-circuit.js`; islands, cabins and birds in `lake-shore.js`. |
| `src/vehicles/` | Model definitions in `catalog.js`; procedural models in `car-factory.js`, `car-detail.js` and body modules; imported McLaren in `mclaren-art.js` and `mclaren-cockpit.js`. |
| `src/render/` | Driving camera, environment lighting, mirror, reflection, film effects, particles, tire marks, item effects and audio. |
| `src/ui/` | Garage presentation, track preview, HUD, toast messages and minimap. `game.css` holds UI styles. |
| `src/cinema/` | Idle demo and staged camera shots; `screenplay.mjs` defines the shots. |
| `src/shared/` | Common math, textures, seeded random numbers and mesh batching. |
| `assets/`, `three.module.js` | Local art, textures, loaders and vendored Three.js r160. |
| `test/`, `scripts/` | Node tests, Chrome integration tests, asset tools and static packaging. |
| `docs/`, `previews/` | Game guide, asset credits and visual previews. |

Pass each subsystem the scene, track or race state it needs. Keep transient
state inside that subsystem and avoid importing `app.js` from feature modules.
Build the selected course once and reuse it on race restart. Keep route queries
and physics separate from visual builders. Do not change physics, collision
behavior or routes for a visual-only task. Keep car-specific shading in the
vehicle module. Asset URLs used by loaders are relative to the game page.

For a new track, add its definition in `courses.mjs` and connect its scene
builder through `course-world.js`. For a new car, update the catalog, physics
data and model builder. Update its items, abilities and previews as needed.

Record origin, author, permitted use and modifications before adding third-party
assets. Do not publish local-only model binaries or use game-extracted assets. The specific Polo Highline derivative in the Pages allowlist has an owner-approved release based on the upstream CC BY declaration; see docs/polo-2009-release.md. This does not authorize publishing other private assets.

## Verify changes

- Run `node --test test/*.test.mjs` with Node.js 22.
- For runtime changes, run the relevant Mac Chrome smoke test in `test/`
  against a temporary server bound to `127.0.0.1` on an unused port. Use
  `OCTANE_URL` and a separate `OCTANE_DEBUG_PORT`; keep tests muted and shut
  down the test server afterward. Do not leave a visible preview or restart
  the owner's server unless asked.
- For visual changes, capture the same car, view, resolution, and lighting
  before and after. Check gameplay in the browser and distinguish smoke checks
  from a completed race. Keep the McLaren launcher's `items=off` and `mute=1`
  defaults.
- Verify the static package with `scripts/build-pages.sh <output-directory>`.
  Do not deploy or change repository visibility without explicit permission.
- See [development](docs/development.md) for current commands. Update
  [launch options](docs/launch-options.md) when flags or defaults change.

- Shared race and HUD features must support every course in `COURSES`, not
  only the prototype track. Follow the cross-course acceptance rules in
  [development](docs/development.md#cross-course-feature-acceptance).
