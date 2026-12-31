# Native UE development rules

Applies to `native-ue/`. Keep the browser implementation independent and consume the repository-wide vehicle source catalog; read `../docs/shared-vehicle-assets.md`. Use `MODEL_SOURCE=shared` when the same web-authored geometry is required; keep existing detailed art as explicitly identified alternatives.

- Apply the root AGENTS.md cross-platform interface contract. Unreal is the interface reference; synchronize equivalent browser screens and test matched screenshots.
- Read `docs/development.md` before changing code or build scripts. Check the current branch and preserve unrelated working-tree changes. Do not commit, push, or deploy unless requested.
- Keep Unreal conventions for `Source/`, `Content/`, `Config/`, and generated folders. Use PascalCase for C++ source/feature directories, snake_case for Python modules and kebab-case for shell entry points. Preserve UE module names, reflected class names and asset package paths when reorganizing C++.
- Keep feature code in its owning directory under `Source/OctaneNative/`. Use module-relative cross-feature includes and local includes for files within the same feature. The portable `Simcade/` and core race math must remain testable without UE. Avoid platform or rendering logic in those portable headers.
- Use `make help`, `make build`, `make test`, `make assets CAR=...` or `TRACK=...`, and `make package`. Do not regenerate all assets for a C++ change. `make run` is packaged play, while `make dev` is editor-hosted development. Do not launch either on the owner's desktop for automated QA.
- Use guarded silent `Tools/ue.py shoot` for real viewport captures. Test visual changes against each affected vehicle, view, track, and lighting condition. Use the same hardware/quality for before/after performance. Never label a mockup or a static injected input as a real driving test.
- Keep authoring inputs, deterministic generators, source code, configuration, tests, permitted curated UI images and credits in source control. Do not commit generated Unreal maps, imported assets, build results, logs or caches. Preserve asset licence attribution.
- Validate `make build`, `make test`, and targeted runtime checks before declaring a change complete. For distribution changes, package the actual target and verify the output. Do not overwrite player settings or start visible windows/audio during QA.

- Follow [application module boundaries](../docs/design/module-boundaries.md). Keep the GameMode lifecycle adapter small; garage/menu, streaming, race and graphics operations live in the matching translation unit and grouped state. Shared menu declarations are generated from `assets/catalog/menu.mjs` via root `make catalog`; never hand-edit the generated include.
