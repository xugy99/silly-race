# Technical specification — V1.0

Binding choices: [D01–D77](decisions.md). Names below are proposed JS contracts, not claims about existing SDK APIs. Check actual source before implementing.

## Driver and runtime (D25–32, D58, D62–64)
```js
// Conceptual interface
setInput(input)
step(dt)
getState()
getTelemetry()
applyImpulse(contactImpulse)
reset(spawnState)
```
Input: normalized throttle, brake, steering, handbrake, aero request. State: position, quaternion, linear/angular velocity, wheel rotation/steering/compression/contact. Telemetry: RPM, gear, forces, slip, load, surface, assists, aero where supported. Impulse: world impulse, contact point and bounded penetration correction. Spawn: pose, initial velocity. SI units, radians, seconds; convert for HUD. Confirm coordinate convention against both repositories. Snapshots must not expose mutable driver internals.

Each browser frame: sample input; accumulate elapsed time; for each fixed step update controls, step cars, resolve contacts, check recovery, update race and publish final snapshots; interpolate previous/current for render. Cap steps per frame; discard excess backlog when necessary and mark severe stalls as ineligible for best records. Pause/background/resume must not cause catch-up teleport. Clear interpolation on reset. Simulation clock advances only for executed steps. Handle input disconnect and focus loss.

Initialize pose from surface normal, ride height and static wheel loads. Detect nonfinite values, implausible speed/pose; restore last safe state, log cause, avoid advancing race progress. Fix SDK low-speed root cause upstream, not by masking motion in game. Test 120 Hz; local substeps only if necessary.

## World (D11–15, D33–37, D59)
Generate continuous simplified triangles from existing track samples, with curbs and off-track terrain. Visual and physical roads share source data. Each wheel ray returns nearest valid contact point, normal, distance and material or no hit. Cache route segment, search neighbors then global fallback; handle loop seam, jumps, bridges and overlapping heights. Do not raycast the entire visual scene. Four wheels may have different materials. Asphalt dry/wet, curb, grass, gravel, packed snow, loose snow and ice; retain SDK material interface. Rain changes grip; no dynamic puddle system. Alpine mainly packed snow with local ice/loose snow. Jumps arise from actual geometry and rigid body; no scripted airborne trajectory. Lightweight body contact proxy handles bottom, sides and roof, including landing and rollover.

## Controls and setup (D06–10, D16–20, D38–42, D48–50, D68, D77)
Keep visual dimensions; align physics wheelbase, track width, radius and wheel positions. Resolve SDK base preset -> game car override -> setup -> assist preset -> player overrides. Puma setups asphalt/gravel/ice-snow; recommend from first track only, then honor saved selection. Save per car in localStorage; validate values and fall back safely. Lock setup and engine selection at race start. Owner-approved mode routing (2026-12-21): Fun uses the original Arcade driver; Sport (default) uses the tuned Simcade profile; Pro and Simulation retain the existing profiles. Choose the engine via driving mode in the garage; permit live changes among Simcade profiles and individual TC, ABS, stability and countersteer without reset. Keyboard uses speed-dependent steering limit, rate and centering, short smoothing; gamepad keeps analog values. Resolve simultaneous input consistently. Autopilot retains path planner but outputs normal controls, never pose writes.

Puma Space: handbrake affects rear brakes and drive as supported; drift assist uses steering, drive and stability, never forced yaw/slip. McLaren Space: toggle X/Z aero; braking or risky steering returns to Z. Thresholds are tuning parameters. Reverse: near rest hold brake briefly before entering reverse; forward input brakes reverse motion then restores forward. Reset hold timer when released. Avoid abrupt direction changes.

## Collision and rescue (D21, D43–47, D57, D59–61, D66–67)
Car OBB and barrier segments; broad phase then contact normal/point, relative contact velocity, bounded linear/angular impulse and penetration correction. Swept tests for high speed; do not allow tunneling. Both cars respond; Arcade uses equivalent mass/inertia and speed/heading change via driver. Body proxy handles terrain contact. Avoid repeated energy injection. Collision events drive audio/sparks/camera. No full general solver.
Persistent rollover/stuck triggers rescue; manual reset remains. Use last legal safe location, not nearest forward point; preserve checkpoint/lap progress, clear motion and interpolation, reinitialize suspension. Short recovery wait counts in simulation time, no fixed penalty. Avoid immediate repeated rescue.

## Race (D22, D46, D57, D62–68, D73, D75)
SDK player race disables all items for all cars. SDK cars never use items. Arcade player races retain existing rules. AI stays Arcade initially. Race clock, laps, checkpoints and ranking use simulation state. Severe stall allows finish but excludes best record. Keep existing score categories; no assist-specific records. Test autopilot and mixed-car races. Developer engine override only; release both cars together.

## Experience (D08, D23–24, D51–54, D70–71, D76)
Drive body and wheels from SDK; use RPM/gear for engine sound, slip/material for tire sound and smoke/snow/gravel/marks, bottoming/impact for sparks and landing. Camera uses actual pose and G-force with adjustable smoothing/shake. Do not invent unavailable temperature/wear data.
Player Race Telemetry: off by default; T toggles without pausing or stealing input. Compact edge modules, semi-transparent, adapt to car and view; optional detailed layout. Common: speed, RPM, gear, inputs, four-wheel loads/slip/suspension/surface, G-G, assist state. F1: aero mode/downforce; Puma: AWD, drift/handbrake/airborne where available. 30 Hz sampling, 900 samples in fixed ring (30 seconds), smooth graphs, ~10 Hz numbers. Clear history on new race; avoid unnecessary UI work when hidden. Preserve driving view; no team control-room wall.
Separate developer debug switch: physical mesh, OBB, contact points, wheel rays, forces, suspension, G-G, timing and anomalies. Available early for tuning.

## Open implementation parameters
Catch-up cap, severe stall threshold, reverse hold, rescue delay, contact coefficients, assist tuning and key for detailed layout are not frozen numeric values. Measure and document them. If a change alters an accepted decision, stop and ask owner.
