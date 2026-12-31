# Application module boundaries

The Web editions share rules, session state, route geometry, models and networking. Unreal is a separate native implementation of the portable driving contract; neither engine should depend on the other's rendering or UI.

## Dependency direction

- `game.js` selects a profile and initializes one app. `src/edition.mjs` is the URL-bound compatibility facade; `src/editions/profiles.mjs` owns immutable rules and presentation profiles. New rules and model policy must be explicit inputs, not a read of `window.location` in a domain module.
- `src/app.js` assembles adapters. `src/app/` owns session creation, garage and race-launch transactions, and high-level lifecycle orchestration. It may use both domain and presentation APIs; lower layers must never import it.
- `src/race/`, `src/simcade/`, and `src/net/` implement game rules, physics and transport. They must not depend on DOM/UI or the composition root. Inject an explicit rules profile or a narrow effects callback where behavior differs. `src/tracks/` owns route geometry and world building, `src/vehicles/` owns car data and meshes, `src/render/` owns render resources, and `src/ui/` renders and handles interaction. Avoid importing UI from rendering or physics.
- `src/render/garage-assets.js` owns transient garage preview meshes; concurrent selections share a pending fit, eviction protects the visible/in-use car, and disposal happens once after pending operations settle. The garage controller owns selection ordering and invalidates stale asynchronous results. Do not stash GPU resources in arbitrary global maps. Any new async pipeline must document ownership, cancellation, error recovery, and retention budget.
- `assets/catalog/menu.mjs` is the canonical menu catalogue for the common vehicles and circuits. Web imports it; `make catalog` regenerates the native `MenuCatalog.generated.inl`. `make web-test` verifies the result; do not hand-edit generated output. Preserve engine-specific values where they are intentionally different, order and stable IDs. Car asset paths and rig provenance remain in `assets/vehicles/catalog.mjs`; route centerlines remain in `src/tracks/courses.mjs`. Network wire rules remain versioned, and any server changes require a coordinated server/client release and compatibility tests.
- Native `AOctaneGameMode` is the Unreal lifecycle adapter. Keep garage/menu, asynchronous streaming, graphics settings, and race operations in their specific `OctaneGameMode*.cpp` translation units, and use the corresponding grouped state in `OctaneGameMode.h`. The portable race/Simcade math stays independent. Do not concentrate new feature logic in `Tick` or share mutable feature fields across unrelated responsibilities.

## Extending the game

1. First decide whether a change is a shared rule (e.g. vehicle balance), presentation (e.g. a different camera/material), domain data, or platform adapter. New art styles should register a presentation and reuse an existing rules profile; do not clone the game tree or add edition checks in the physics loop.
2. Keep rendering behavior and driving semantics stable during refactors. Prefer small testable extractions and explicit dependencies to a generic service locator, global singleton, or new framework.
3. Add or extend module-boundary and behavioral tests when introducing a new contract. A source file's line count is a diagnostic, not a reason to split a cohesive algorithm mechanically. Review any new coupling, dependency cycle, or application monolith growth.
4. Run the whole `make web-test`, Simcade and relevant parity tests; smoke actual source and packaged Web editions, including garage-to-race, cockpit and room flows. UE changes require `make -C native-ue build`, `make -C native-ue test`, and silent viewport verification for impacted paths. Package and validate distribution changes. Keep visual and control results unchanged.

Architecture migration stages must be independently testable. Do not merge unrelated performance/art improvements with a structural change; if an existing bug is discovered, write a focused regression test and explain the change.
