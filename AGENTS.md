# Agent guide

## Scope and workflow

- Octane GP is a static Three.js browser game. Use the existing modules; do not
  add a framework or bundler for incidental changes.
- Check the branch and working tree before editing. Keep changes on the
  requested branch, preserve unrelated work, and do not commit, push, deploy,
  or change repository visibility unless explicitly requested.
- Read [the game guide](docs/game-guide.md) for controls, tracks, asset credits,
  and the optional McLaren build. Keep README limited to startup instructions.

## Simcade integration workflow

The owner approved design V1.0 (D01–D77). Before any Simcade task, read
[architecture](docs/simcade/architecture.md),
[decisions](docs/simcade/decisions.md),
[specification](docs/simcade/specification.md),
[implementation plan](docs/simcade/implementation-plan.md),
[test plan](docs/simcade/test-plan.md), and
[progress](docs/simcade/progress.md).

- Do not start implementation without an owner request. Start at the first
  unfinished task in M0–M9. Work on one numbered task at a time; do not skip
  dependencies or expand scope. If asked to continue, repeat this workflow
  sequentially, not in parallel across milestones.
- Before editing, check branch, dirty files, task dependencies, relevant ADRs
  and acceptance tests. Record the task as in progress.
- Implement the smallest change, run relevant tests, review the diff and
  check for regressions. Record commands, actual results, evidence, blockers
  and next task in progress.md. Mark the task done only after acceptance.
- At each milestone, review all tasks, run its gate tests and record results.
  Do not start the next milestone until the gate passes. Human acceptance
  must be performed by a human; do not mark it passed from automation alone.
- If blocked, record the reason and stop dependent work. If an accepted
  decision needs to change, ask the owner with a batch of clear options.
  Never silently change an ADR or weaken an acceptance criterion.
- The Simcade physics engine lives in `src/simcade/` as part of the game's
  source code; maintain and test it directly here.
- Keep docs and tests current. Preserve existing Arcade behavior and use
  native ES modules. Do not add a full physics engine or fake telemetry.
- Keep both SDK cars behind developer-only selection until both pass final
  acceptance. Do not commit, push or deploy without explicit permission.

## Architecture and code map

The browser loads native ES modules. Default play is a solo McLaren run at
Lakeside GP. The full garage and all other courses are available with
`?full=1`.

```text
index.html -> game.js -> src/app.js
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
assets. Do not publish local-only model binaries or use game-extracted assets.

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
  Keep GitHub Pages deployment opt-in and the source repository private.
