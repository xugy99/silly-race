# Shared interface

UE `Source/OctaneNative/UI/Menus.cpp` and `Painter.h` define the reference
layout. The browser has the same ink, paper, papaya palette, typefaces and
track/car preview imagery. It directly loads the existing tracked UE UI
photos and fonts, not duplicates. The same paths are copied into Pages.

- Unified setup: a live selected car/circuit photo composition, both choices
  in one bottom strip, actual circuit outline, car specifications, and
  configuration. P opens a separate real-time 3D garage for custom paint.
- Dedicated car and circuit screens retain the detailed selections; the
  browser's additional rotating 3D circuit/car preview remains accessible.
- Configure race: native controls for driving, laps, grid count, difficulty,
  items, time, weather and car setup, connected to existing browser state.
  Enter opens configuration from setup, and starts the race from configuration.
  ESC returns a page. Arrow keys and pointer controls are supported; browser
  standard gamepad menu polling is mapped without requiring a new engine.
- Pause: resume, restart, mirrors, graphics, full keyboard-control reference
  and return to main setup. Render scale and shadow changes apply immediately.
- Platform-specific graphics options remain engine-specific; the browser does
  not advertise UE-only Anti-Aliasing, Nanite, global illumination, or other
  unsupported switches. Vans and trucks are browser-only and retain their
  real-time browser geometry in setup instead of fabricated UE photographs.
- Physics, mesh data, track construction and camera behavior are not replaced
  by this UI migration.

Verify `node --test test/native-menu-contract.test.mjs` to check every
car/circuit preview pairing and the common interface palette. Run
`test/native-menu-browser.mjs` against a local or staged Pages server with
`OCTANE_URL`, `OCTANE_DEBUG_PORT` and optional `OCTANE_SHOT_DIR` to
capture real setup, car and track screens, configure the grid, start a race,
pause, modify live graphics, and resume. Physical gamepad input must be
verified on a connected controller separately.
