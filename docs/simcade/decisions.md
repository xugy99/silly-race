# Simcade integration — accepted decisions V1.0

Status: frozen; approved by owner. All 77 decisions are binding. Later decisions refine earlier ones (D57 refines D46, D64 refines D30). Do not change without owner approval. Implementation details and tuning are not new approvals.

## Architecture

| ID | Choice | Decision |
|---|---|---|
| D01 | B | McLaren and Puma first; other cars keep Arcade |
| D02 | A | Copy SDK source into game repository |
| D03 | B | Fix SDK upstream, then sync |
| D04 | B | Developer-only URL engine switch |
| D05 | A | Native ES modules; prefer zero new dependencies |

## Vehicle

| ID | Choice | Decision |
|---|---|---|
| D06 | B | Keep McLaren art; adapt physics preset |
| D07 | C | Player selects Puma setup in garage |
| D08 | B | SDK drives body and suspension |
| D09 | A | 120 Hz main physics |
| D10 | B | Allow loss of control and tilt; rescue after rollover |

## Environment

| ID | Choice | Decision |
|---|---|---|
| D11 | B | Simplified physical road from track data |
| D12 | B | Independent wheel surfaces: asphalt, curb, grass, gravel, ice/snow |
| D13 | B | Rain reduces grip and increases braking distance |
| D14 | B | Alpine mainly packed snow with local ice and loose snow |
| D15 | B | SDK calculates jumps through suspension and rigid body |

## Driving

| ID | Choice | Decision |
|---|---|---|
| D16 | B | Sport default |
| D17 | C | Four difficulty presets plus individual assists |
| D18 | C | Physical drift with adjustable assist |
| D19 | C | McLaren Space controls X-Mode |
| D20 | B | Unified keyboard and gamepad |

## Integration

| ID | Choice | Decision |
|---|---|---|
| D21 | B | Keep collision detection approach; use rigid body impulses |
| D22 | B | AI remains Arcade in first phase |
| D23 | C | Full telemetry-driven audio, camera, smoke, marks, sparks and landing |
| D24 | C | Full developer physics panel |

## Runtime

| ID | Choice | Decision |
|---|---|---|
| D25 | B | Minimal driver: input, step, state, reset, impulse, telemetry |
| D26 | B | Driver exclusively owns motion; game reads snapshots |
| D27 | A | Fixed 120 Hz accumulator and render interpolation |
| D28 | B | Cap catch-up; allow simulation slowdown during severe stalls |

## Stability

| ID | Choice | Decision |
|---|---|---|
| D29 | B | Fix SDK root cause; test stationary, launch and low speed |
| D30 | B | Hold brake after stopping to reverse; forward input restores forward |
| D31 | B | Initialize from surface normal, ride height and static suspension load |
| D32 | B | Detect nonfinite values, abnormal speed and attitude; restore safe state and log |

## Surface

| ID | Choice | Decision |
|---|---|---|
| D33 | B | Continuous simplified triangle mesh from centerline |
| D34 | B | Segment cache, nearby search, global fallback |
| D35 | B | Simplified off-track terrain allows return to road |
| D36 | B | Curb height geometry and material cause suspension vibration |
| D37 | B | Keep SDK material interface; add game snow presets |

## Controls

| ID | Choice | Decision |
|---|---|---|
| D38 | B | Speed-dependent steering angle, rate and centering |
| D39 | B | Short input smoothing; preserve analog gamepad |
| D40 | B | Assist presets with individual TC, ABS, stability and countersteer overrides |
| D41 | B | Drift through steering, drive force and stability assist |
| D42 | B | Space toggles aero; braking or risky steering returns to Z-Mode |

## Collision and rescue

| ID | Choice | Decision |
|---|---|---|
| D43 | B | Car OBB and simplified barrier segments |
| D44 | B | Linear and angular impulses, bounded extreme impulses and penetration correction |
| D45 | B | Both cars respond; Arcade receives equivalent speed and heading changes |
| D46 | C | SDK cars cannot use any items |
| D47 | B | Automatic rescue after persistent rollover or stuck state; manual reset remains |

## Garage

| ID | Choice | Decision |
|---|---|---|
| D48 | B | Puma asphalt, gravel and ice/snow setups; tune new snow setup |
| D49 | B | SDK base plus game vehicle overrides plus player assists |
| D50 | B | Store setup and assists per car in localStorage |

## Telemetry

| ID | Choice | Decision |
|---|---|---|
| D51 | C | T toggles player telemetry; separate developer debug switch |
| D52 | B | Semi-transparent edge modules adapt to camera and car |
| D53 | B | Sample 30 Hz, smooth graphs, update numbers about 10 Hz |
| D54 | B | In-memory ring buffer for last 30 seconds |

## Quality

| ID | Choice | Decision |
|---|---|---|
| D55 | B | SDK unit, fixed-input, game integration and browser regression tests |
| D56 | B | Stage gates: SDK, Puma asphalt, Puma snow, McLaren, game rules, telemetry/performance |

## Physics boundaries

| ID | Choice | Decision |
|---|---|---|
| D57 | B | Disable items for entire race when player selects SDK car |
| D58 | B | Allow local tire/suspension substeps if needed |
| D59 | B | Lightweight body contact proxy; no full physics engine |
| D60 | B | Lightweight swept collision |
| D61 | B | Equivalent mass and inertia for Arcade cars |

## Race rules

| ID | Choice | Decision |
|---|---|---|
| D62 | B | Unified simulation clock for race and physics |
| D63 | B | Continue after severe stalls but exclude result from best records |
| D64 | B | Hold brake briefly near rest before reverse |
| D65 | B | Keep autopilot path planning; adapt throttle, brake and steering |
| D66 | B | Rescue to last legal safe position without advancing progress |
| D67 | B | Short recovery wait; no fixed time penalty |
| D68 | C | Lock setup during race; allow assist changes |

## Engineering

| ID | Choice | Decision |
|---|---|---|
| D69 | B | Sync script, upstream SHA-256 source fingerprint and consistency check |
| D70 | B | Compact telemetry by default with detailed layout option |
| D71 | B | Real pose and G-force camera feedback with adjustable smoothing and shake |
| D72 | A | Smooth on development computer only |
| D73 | B | Enable both SDK cars together after full tests and human acceptance |
| D74 | B | Separate architecture, ADR, spec, plan and test plan |

## Final rules

| ID | Choice | Decision |
|---|---|---|
| D75 | C | Keep existing score system; no assist categories |
| D76 | A | Telemetry off by default; T opens it |
| D77 | C | Recommend initial Puma setup from first track; honor saved selection thereafter |

Owner-approved update (2026-12-20): D69 uses a SHA-256 fingerprint of the SDK source package because the upstream folder has no Git history. Fix and test defects in that folder, then sync the tested source into the game in M2.01. This replaces the upstream commit requirement.

