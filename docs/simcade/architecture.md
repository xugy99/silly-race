# Architecture — V1.0

Read [accepted decisions](decisions.md) first. Gameplay comes first. No new framework, bundler, full physics engine or backend. Keep the existing game and its Arcade cars.

```mermaid
flowchart TD
 SDK[Upstream SDK] --> SYNC[Versioned copy and consistency check]
 SYNC --> SIM[Simcade driver]
 INPUT[Keyboard / Gamepad / Autopilot] --> DRIVER[Vehicle driver]
 CLOCK[120 Hz simulation clock] --> DRIVER
 DRIVER --> SIM
 DRIVER --> ARC[Arcade driver]
 TRACK[Track data] --> MESH[Physical road and terrain]
 MESH --> SIM
 SIM --> STATE[Read-only snapshots]
 ARC --> STATE
 STATE --> COLL[Collision and rescue]
 COLL -->|Impulse or reset| DRIVER
 STATE --> RACE[Race rules]
 STATE --> RENDER[Interpolated rendering and camera]
 STATE --> FX[Audio and effects]
 STATE --> TEL[Telemetry buffer]
 TEL --> HUD[Player telemetry]
 TEL --> DEBUG[Developer debug]
```

## Ownership
- SDK source folder: vehicle dynamics, tires, suspension, drivetrain, aero and assists. Fix defects there, then copy into game. Record the upstream SHA-256 source fingerprint; check copied files for drift. Game-specific presets stay outside the copy.
- Game: track geometry, contacts, input, collision detection and response coordination, race rules, garage, visuals, audio and telemetry.
- Driver owns motion. Consumers read snapshots. Collision and rescue request changes through driver methods, never mutate state.
- Existing app owns session and frame loop; keep feature modules independent of app. Use existing race, tracks, vehicles, render and UI modules. Exact file placement is an implementation detail.
- First release: player McLaren and Puma use SDK; AI and other cars use Arcade. Developer URL override permits comparison. Both SDK cars become default together only after acceptance.

## Timing
Fixed 120 Hz (1/120 s); render interpolates at display rate. Local SDK substeps allowed only if needed. Telemetry samples at 30 Hz, numbers update about 10 Hz. AI controller frequency is a tuning detail. Race time follows simulation, not wall time. Cap catch-up and flag severe stalls.

## Boundaries
No direct motion writes from gameplay. No fake telemetry. No full mesh collision engine. Preserve existing routes, art and legacy gameplay. See [specification](specification.md), [plan](implementation-plan.md), [tests](test-plan.md).
