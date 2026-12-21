# Test plan — V1.0

Use SDK unit/fixed-input tests, game integration tests, browser E2E and human driving. Record command, revision, environment, inputs, actual result and evidence. Never claim a smoke test is a completed race. Numeric targets below are initial engineering candidates, calibrate in M0/M1 and document changes; do not weaken accepted behavior.

## SDK physics
| ID | Scenario | Expected |
|---|---|---|
| PHY-01 | Neutral stationary 60 s on level ground | Candidate displacement <= 5 cm; distinguish normal in-gear creep |
| PHY-02 | Full brake stationary 60 s; slope hold | No abnormal slip or oscillation |
| PHY-03 | Launch | No unintended reverse |
| PHY-04 | Forward/reverse | Hold delay; no sudden velocity jump |
| PHY-05 | Static suspension/reset | Settles without persistent oscillation |
| PHY-06 | Same initial speed dry/wet braking | Wet stopping distance longer |
| PHY-07 | Split grip | Reasonable independent wheel loads and forces |
| PHY-08 | High speed steering | No unexplained angular spike |
| PHY-09 | Jump | No tire grip without contact |
| PHY-10 | Landing/body contact | No persistent penetration or infinite bounce |
| PHY-11 | X vs Z at equal speed | X reduces drag and downforce; auto exit works |
| PHY-12 | Repeat fixed input | Reproducible in same environment |
| PHY-13 | 120 vs 180 Hz | Stable; measure differences, tune if needed |
| PHY-14 | 30 min run | No NaN/Infinity or numerical explosion |

Test TC/ABS, RWD/AWD, differential, handbrake, curbs, low-speed transitions and invalid inputs. Save deterministic input sequences and output summaries.

## Integration and collision
| ID | Scenario | Expected |
|---|---|---|
| COL-01 | Head-on | Both respond, reasonable deceleration |
| COL-02 | Side impact | Reasonable rotation |
| COL-03 | Rear impact | Both velocities respond |
| COL-04 | High-speed barrier | No tunneling |
| COL-05 | Mixed Arcade/SDK | Bilateral response |
| COL-06 | Repeated multi-car contacts | No artificial energy growth |
| COL-07 | Body ground contact | No persistent penetration |
| COL-08 | Rollover/stuck | Rescue works |
| RACE-01 | SDK player | All items disabled |
| RACE-02 | Arcade player | Existing items unchanged |
| RACE-03 | Rescue | No checkpoint/lap advantage; wait counts |
| RACE-04 | Severe stall | Continue; no best record |
| RACE-05 | Autopilot | Complete normal track through controls |
| RACE-06 | Live assists | Apply without reset; setup locked |

Also verify snapshot ownership, interpolation/reset, track seams and bridge heights, mixed surfaces, off-track return, configuration precedence and SDK copy consistency.

## Browser and regression
Run existing Node 22 suite: `node --test test/*.test.mjs`. Follow root AGENTS.md for temporary localhost Chrome tests, OCTANE_URL/OCTANE_DEBUG_PORT, muted execution and cleanup. Inspect existing test scripts before invoking. Verify static package with existing build script. Cover car selection, developer override, start/restart, keyboard combinations, gamepad disconnect, pause/tab resume, T toggle, compact/detail views, camera changes, localStorage, assist changes, legacy gameplay and multiple races. Verify telemetry against driver values, fixed 900-sample history, no fabricated data and no UI input capture.

## Matrix
Test McLaren and Puma asphalt/gravel/snow on Lakeside dry, Lakeside wet and Alpine (12 combinations). Wrong setups may be hard to drive but must not crash or become unrecoverable. Cover four assist modes and both input devices across representative combinations. Test existing Alpine jumps.

## Performance and human acceptance
D72: development computer only; record machine/browser, FPS, physics time and memory for diagnosis, no mandatory cross-device FPS target. Smooth normal and mixed races with telemetry on/off, stable 120 Hz and no persistent memory growth in 30 min.
Human checks: natural launch/stop/reverse, keyboard centering and gamepad control, recoverable Puma drift, distinct snow/gravel grip, natural jumps/landing, stable F1 high speed and aero difference, reasonable collision/rescue, audio/FX match motion, camera comfortable and adjustable, telemetry adds immersion without blocking view, legacy cars still fun. Complete actual races and record results. Both cars must pass before default enablement.
