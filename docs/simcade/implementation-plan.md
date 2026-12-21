# Implementation plan — V1.0

Follow root AGENTS.md. Work one task at a time, in order; each task requires evidence and each milestone requires its gate. All tasks start pending. Update [progress](progress.md) after each task. Read [decisions](decisions.md), [architecture](architecture.md), [spec](specification.md), [tests](test-plan.md). No implementation is authorized by this document alone.

## M0 — Design and baseline

- [x] M0.01 — Check both project instructions and record the game commit and SDK source fingerprint.
- [x] M0.02 — Record legacy driving, FPS, controls and HUD baseline.
- [x] M0.03 — Run existing SDK tests and reproduce low-speed issue with fixed inputs.
- [x] M0.04 — Record model dimensions and wheel positions; map existing APIs.

**Gate:** Baseline evidence and known issues recorded; design docs reviewed.

## M1 — SDK stability

- [x] M1.01 — Locate root cause of low-speed movement.
- [x] M1.02 — Fix root cause upstream and add regression tests.
- [x] M1.03 — Verify 120 Hz and local substeps if needed.
- [x] M1.04 — Validate static spawn/reset and suspension.
- [x] M1.05 — Test launch, brake, reverse, steering and long runs.
- [x] M1.06 — Record upstream revision and full test evidence.

**Gate:** PHY-01–05,12–14 pass; no blocking SDK instability.

## M2 — Runtime

- [x] M2.01 — Create SDK copy/sync script and SHA-256 consistency check.
- [x] M2.02 — Define minimal driver and snapshots.
- [x] M2.03 — Wrap Arcade without behavior regression.
- [x] M2.04 — Implement Simcade adapter.
- [x] M2.05 — Implement fixed clock, catch-up and interpolation.
- [x] M2.06 — Unify keyboard/gamepad inputs and focus handling.
- [x] M2.07 — Add developer URL engine switch.

**Gate:** Both drivers independently testable; legacy regression passes.

## M3 — World physics

- [x] M3.01 — Build continuous physical road mesh.
- [x] M3.02 — Implement cached ray queries and fallback.
- [x] M3.03 — Add terrain, curb and surface materials.
- [x] M3.04 — Implement body contact proxy.
- [x] M3.05 — Add basic barrier impulse response.
- [x] M3.06 — Add early developer mesh, ray, force and contact visualization.

**Gate:** Stable road/curb/off-track contact and body landing.

## M4 — Puma asphalt

- [x] M4.01 — Align preset and model wheels.
- [x] M4.02 — Drive body and suspension visuals.
- [x] M4.03 — Tune asphalt setup.
- [x] M4.04 — Tune keyboard and gamepad.
- [x] M4.05 — Implement assist presets and overrides.
- [x] M4.06 — Implement handbrake and drift assist.
- [x] M4.07 — Drive Lakeside GP and record results.

**Gate:** Sport mode controllable; asphalt driving gate.

## M5 — Puma rally

- [x] M5.01 — Tune gravel and snow setups.
- [x] M5.02 — Add packed snow, ice and loose snow.
- [x] M5.03 — Test mixed grip and wet braking.
- [x] M5.04 — Tune drift entry/hold/exit.
- [x] M5.05 — Test existing Alpine jumps and landing.
- [x] M5.06 — Drive Alpine and record results.

**Gate:** Snow/gravel driving, jump and landing gate.

## M6 — McLaren

- [x] M6.01 — Align physical dimensions.
- [x] M6.02 — Tune stiff suspension and clearance.
- [x] M6.03 — Validate high-speed steering and braking.
- [x] M6.04 — Validate aero and X/Z control with automatic exit.
- [x] M6.05 — Test curbs and bottoming.
- [x] M6.06 — Drive Lakeside and record results.

**Gate:** Distinct F1 handling; PHY-08,11 pass.

## M7 — Race integration

- [x] M7.01 — Complete OBB and swept collision.
- [x] M7.02 — Add Arcade mass/inertia and bilateral response.
- [x] M7.03 — Implement safe rescue and wait.
- [x] M7.04 — Adapt autopilot controls.
- [x] M7.05 — Disable items for SDK player race.
- [x] M7.06 — Integrate simulation clock and invalid-best flag.
- [x] M7.07 — Verify laps, checkpoints, ranking and mixed races.

**Gate:** COL and RACE suites pass.

## M8 — Immersion

- [x] M8.01 — Garage setups, initial recommendation and persistence.
- [x] M8.02 — Four modes and live assist settings.
- [x] M8.03 — RPM/gear and tire/surface audio.
- [x] M8.04 — Smoke, snow, gravel, marks, sparks and landing FX.
- [x] M8.05 — Camera feedback and adjustable smoothing.
- [x] M8.06 — Compact telemetry off by default, T toggle.
- [x] M8.07 — Detailed telemetry and 30-second history.
- [ ] M8.08 — Verify camera layouts and separate debug.

**Gate:** UI and telemetry tests pass; human immersion check.

## M9 — Release

- [ ] M9.01 — Run SDK and game full regression.
- [ ] M9.02 — Run browser E2E and 12-combination matrix.
- [ ] M9.03 — Run long-session and development-machine performance checks.
- [ ] M9.04 — Complete human driving acceptance.
- [ ] M9.05 — Audit all 77 decisions and resolve blockers.
- [ ] M9.06 — Enable both SDK cars together and repeat smoke tests.

**Gate:** All gates pass; owner acceptance before release enablement.

