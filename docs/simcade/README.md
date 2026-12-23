# Simcade: current design and acceptance

## Supported play

Simcade Sport is the default for McLaren, Puma, Polo, Fabia and the
[full-garage Mazda6](../mazda6.md) on
Lakeside GP and Alpine Pass. Fun uses Arcade; Pro and Simulation keep their respective physical
profiles. Other car/course combinations and AI use Arcade. Do not widen
the Simcade scope without approval.

The garage selects the engine/mode and, on the rally cars, the road setup.
Setup is locked once racing; physical driving profiles and individual
assists can change while paused. The fresh launch uses explicit URL
choices or defaults, not old race/assist preferences. See
[launch options](../launch-options.md) and the [player guide](../game-guide.md).

## Engineering constraints

- The game owns `src/simcade/`; no separate SDK checkout or sync command
  is needed. Use native ES modules and the existing runtime and track data.
- The driver owns motion. Inputs, impulses and resets go through the driver;
  collision, race, audio and rendering read snapshots. Keep fixed 120 Hz
  stepping, render interpolation and a bounded catch-up budget. A severe
  stall excludes the run from best records, not from finishing.
- Reuse the route to generate simplified road and off-road geometry. Sample
  each wheel separately; retain wet asphalt, curb, gravel, grass, packed
  snow, loose snow and ice behavior. Let geometry and suspension determine
  jumps; use a lightweight body proxy and bounded contacts rather than
  introducing a general-purpose collision solver.
- Preserve safe spawn, reverse hold, bilateral collision response and rescue
  to the last legal position without advancing progress. Rescue wait counts
  against the race clock. Keep existing score categories.
- Autopilot supplies normal driving controls. Preserve keyboard and standard
  gamepad input, physical rally drift and McLaren X/Z aero. Player Simcade
  disables items for the whole grid; eligible Arcade races keep theirs.
- Effects, camera and telemetry use real driver data. Player telemetry is
  off by default; compact/detail views and the 30-second history are
  separate from developer debugging. Camera settings do not change physics.

## Release acceptance

The original M9 checklist below covers McLaren and Puma. The
[Polo and Fabia checks](../rally.md) are separate and leave the human
and release decisions open.

M8 engineering checks were recorded as passed. Formal human immersion
acceptance is still open; the launch-default decision does not close it
or M9. Verify both cars by hand for controls, low-speed motion, drift,
jumps, sound, camera and telemetry before closing the human gate.

| Open task | Required evidence |
| --- | --- |
| M9.01 | Full SDK and game regression: run the [documented commands](../development.md) and record results. |
| M9.02 | Browser E2E and the 12-case release matrix: cover both cars, Lakeside dry/wet and Alpine, with representative asphalt, gravel and snow setups. Record crest, wrong-setup recovery, assist, camera, restart and race-finish results. |
| M9.03 | A 30-minute development-machine run with frame times, physics time and memory; compare runs with telemetry on and off. Record hardware, browser and settings. Full graphics is not a 100 FPS guarantee. |
| M9.04 | Human driving on both cars, including keyboard/gamepad, drift and recovery, audio/camera comfort and uninterrupted racing. |
| M9.05 | Complete the decision audit. Recheck playable surface scope, debug collision visualization, anomaly recovery without lap advancement, and tuning/setup precedence. |
| M9.06 | Confirm simultaneous support for both cars and rerun the release smoke tests after final acceptance. |

For each task record the revision, command or manual scenario, result,
evidence and remaining blocker. Automated results do not replace human
acceptance or a completed race. This checklist does not authorize a release.
