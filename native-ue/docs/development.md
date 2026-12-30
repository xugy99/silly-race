# Native UE development guide

## Architecture

`OctaneNative.uproject` declares a single Runtime module. `Source/OctaneNative.Target.cs` is the standalone game target; `Source/OctaneNativeEditor.Target.cs` is the editor target. Unreal Build Tool discovers C++ files below the module and Unreal Header Tool generates reflection code from the unchanged reflected names.

| Folder | Responsibility |
|---|---|
| `Source/OctaneNative/Core/` | Game mode and lifecycle, settings, session and shared types |
| `Source/OctaneNative/Vehicle/` | Car actor, catalog, rival presentation, async vehicle resources |
| `Source/OctaneNative/Simcade/` | Portable physics, input filters, drivetrain, suspension, tires, air and assists |
| `Source/OctaneNative/Race/` | Race rules, track queries, pure arcade simulation, UE race and item adapters |
| `Source/OctaneNative/World/` | Weather, vegetation, flooding and circuit data |
| `Source/OctaneNative/Render/` | Camera, mirrors, film, visual effects |
| `Source/OctaneNative/Audio/` | Portable sound mixer and UE audio integration |
| `Source/OctaneNative/UI/` | Slate menus, setup previews, HUD and telemetry |
| `Source/OctaneNative/QA/` | Guarded runtime verification and capture hooks |
| `Tools/` | Asset pipeline and command-line orchestration; `cars/`, `tracks/`, `props/`, `sounds/`, `effects/` are domain-specific authoring tools |
| `Tests/` | Portable C++ and Node parity, Python asset and runtime tests |
| `Config/`, `Content/` | Project config and native UE asset packages |

Keep Unreal root directory names and package paths intact. Use PascalCase for C++ feature folders/files and UE types (keep engine conventions), snake_case for Python modules, kebab-case for command-line shell scripts. Keep cross-feature includes module-relative; portable math can use relative includes for its standalone tests. This is a source layout refactor, not a new module per directory. Two early prototype tests referenced removed headers (`OctaneDrive.h`, `OctaneRouteAssist.h`); they and their unused generated route/vegetation fixtures were retired in favor of the active parity and asset suites.

## Build entry points

Run from `native-ue/`. `make help` lists the supported commands. Override paths using `UE_ROOT=/path/to/UE_5.9` or `WEB_GAME=/path/to/compatible-checkout`. By default the source is this same repository; see [shared asset contract](../../docs/shared-vehicle-assets.md).

- `make setup`: prepares tool dependencies and source assets (Blender, routes, textures, audio), bakes models/courses, runs asset and parity checks, builds the Development Editor module, imports assets via editor commandlets. This is the expensive first-time operation. Xcode's Metal toolchain may need `xcodebuild -downloadComponent MetalToolchain`.
- `make build`: invokes UBT for `OctaneNativeEditor Mac Development`, incrementally. Detects and imports only stale cockpit-driver rig assets; no other resource generation.
- `make assets CAR=mazda6`: incremental editor build, export/bake and import the selected car only. `make assets CAR=golf MODEL_SOURCE=shared` consumes the common web-authored GLB instead of the existing native-detail variant (use `MODEL_SOURCE=detailed` to restore it). `make export-models CAR=golf` creates the portable GLB without replacing native assets. `make assets TRACK=lake` rebakes/imports just the requested track. Requires an initialized workspace; existing shared assets are reused. `make assets` rebuilds/imports everything. To refresh source route definitions, run `node Tools/export_route.mjs "$WEB_GAME"` with the intended web checkout first.
- `make dev`: editor-hosted development (`UnrealEditor <project> -game`), not a packaged application. May display the engine splash and use more memory. For interactive diagnosis only. Use `make build` before it when C++ changed.
- `make package`: UAT's BuildCookRun compiles the separate Shipping game target; cooks maps and assets for Metal/macOS, stages them, packages/archives under `Builds/Mac/OctaneNative-Mac-Shipping.app` and checks its signature. It uses the memory guard and logs to `GeneratedInput/logs/package.log`. It does not open the game. On a fresh local worktree, if Zen Server stalls on an unavailable network interface, retry the generated-output cook using `OCTANE_COOK_OPTIONS=-SkipZenStore make package`; this does not change project settings or the user’s network. Local app signing is not equivalent to notarization or a distributable release.
- `make run`: opens only the standalone packaged App with no editor and `-nosplash`; refuses missing or out-of-date packages rather than launching stale code. Build with `make package` if it reports that the game changed. Both `make run ARGS="-track=lake -car=polo2009"` and `make dev ARGS="..."` accept temporary game options.
- `make clean`: explicitly removes only `Binaries/` and `Intermediate/`; does not remove raw/generated inputs, maps, `Builds/`, saves, or cache. Recompile before development. Close project processes first.

## Verification

```sh
make test                     # asset, parity and sound checks
make test-parity              # portable C++ matches pre-cartoon web baseline
make test-assets
make test-sound
make test-cockpit-grip        # steering phase and actual source asset partition
python3 Tests/circuits.py      # broader native course checks
make test-runtime             # guarded UE editor-hosted setup
make test-package             # guarded standalone app setup
python3 Tools/ue.py shoot /tmp/octane-lake --check drive --track lake --car mclaren --alone
```

Native physics parity deliberately uses the original pre-cartoon Web revision `ee553393e8694ad48b73e97afac67ca49cee7d26` (the root AGENTS.md baseline), extracted read-only into a temporary directory by default. `make test-parity WEB_GAME=/absolute/path/to/checkout` explicitly compares another checkout. Current editions have different vehicle catalogs, performance rules and item tables; differences from these are not cockpit regressions.

Use a fresh path for viewport captures. `shoot` runs the actual game offscreen, muted and guarded against focus changes; do not substitute a prototype image for a renderer result. Capture output, frame time, exact graphics options and whether the run is solo or grid. The test does not write personal bests. For package testing, signed output is a build check, not automatically a confirmed interactive launch. The Shipping QA writes into its own macOS App Sandbox temporary directory and copies results out afterwards. Interactive physical input remains a manual check.

## Generated data and Git

Track source, config, authoring scripts, tests, docs, fonts and curated native preview images with origin/credits. `Content/Generated/` and `Content/Maps/` are regenerated by the import pipeline. `GeneratedInput/` holds baked inputs and logs. `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/`, `.cache/`, engine-generated `Build/` and `Builds/` are ignored. Keep the shipping app outside Git. Player saves are not source code and must not be modified during build/QA.

### Cockpit grip animation

Car import derives a cockpit-only steering/driver variant from the authored
GLB. The original exterior and portable shared model remain untouched. The
runtime turns the wheel by its own steering ratio, maps both hands to the
same wheel frame, and moves sleeves from a fixed shoulder to their rotating
wrist. Round road/rally wheels use alternating release/regrip strokes for long
locks, while yokes retain continuous contact. Existing local caches are automatically migrated by `make build` or
`make package` using their versioned driver metadata and the original baked GLBs.
Re-import one car manually with `python3 Tools/ue.py car <key>`; the
derived meshes and anchors are generated assets. Run the portable
`Tests/cockpit_grip_test.cpp` across both steering directions and multiple
turns in addition to actual cockpit captures. F1/McLaren and cartoon race
wheels/yokes stop at ±94.54° of visual travel, independently of tire physics;
full-size round steering wheels retain their multi-turn ratios. The Golf
source has no visible hand/forearm mesh, so its wheel is tested alone.

```sh
python3 Tools/ue.py shoot /tmp/octane-grip-poses --check cockpit-grip --track lake --car mazda6 --option OctaneGripAll --alone --size 960x540
python3 Tools/ue.py shoot /tmp/octane-grip-drive --check drive --track lake --car mazda6 --option mode=Simulation --option OctaneGripDrive --alone --size 960x540
```

The first command renders six held steering poses for every native car; the
second captures both steering directions while the real driving assist races,
records actual wheel degrees and speed in `drive-grip.txt`, and exits after
both frames are recorded.
