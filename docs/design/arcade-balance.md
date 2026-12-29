# Arcade Balance v1 (cartoon Web)

All nine vehicles use a versioned arcade profile, not real OEM vehicle
power. Preserve axle centres, rolling radii, dimensions, model rigs, actual
mass and the original non-cartoon/native profiles. The race UI displays
arcade acceleration, handling, braking and speed ratings rather than
fictional engine power.

## Targets, dry asphalt

| Car | 0–100 s | Top km/h | Specialty |
| --- | ---: | ---: | --- |
| Flame Tiger | 3.15 | 290 | versatile solar boost |
| Sonic Leopard | 3.35 | 300 | straight-line burst |
| Crimson Mirage | 3.05 | 282 | cornering and shield |
| Thunderwing | 3.10 | 294 | acceleration burst |
| Frost Phantom | 3.30 | 284 | cornering stability |
| Starfall | 3.25 | 296 | braking and balanced boost |
| Polo | 3.00 | 280 | short wheelbase and sustained boost |
| Mazda6 | 3.35 | 298 | stable high-speed running |
| Pelican Sprint | 3.05 | 286 | agile sustained boost |

Gravel and snow use common environment factors applied to every profile.
An identical circular curvature/braking/acceleration envelope drives AI
targets for all nine racers. Difficulty varies driver pace, not car stats
or starting position. No hidden competitor speed catch-up in this edition.

## Power-ups

- Boosts have distinct short-burst / sustained / corner / defensive styles.
  Speed can temporarily exceed each base limiter and coasts down afterward.
- Ice, lightning, missiles and exhaust hits have deliberately small speed
  penalties, reduced control disruption and a 4-second immunity window.
  Impacts do not erase an active boost. Shield absorbs one attack.
- Collecting a boost box refreshes boost and gives a reservable cooldown
  discount. Special boxes recharge up to 3 seconds instead of resetting
  every attack instantly. A dual box applies both.
- Pickup bonus increases smoothly by measured distance/time behind the
  leading active racer, capped at 20%. The bonus improves cooldown/refill
  only after an actual collection, never the base vehicle speed.
- Items remain optional. All balance is independent of asset models.

## Validation

`node --test test/arcade-balance.test.mjs`: all nine sprint targets,
three-lap centerline driver for all 81 car/track pairs, boost limiter,
shield and immunity, catch-up cap. No-item mean normalized lap spread
1.76%; per-circuit fastest/slowest spread 1.11–2.08%.

`node scripts/balance-report.mjs`: 81 deterministic eight-car races,
rotating omitted car and grid slots across all nine tracks, with actual
pickup/ability/boost/longitudinal physics. Each car entered 72 races.
Final wins: Flame Tiger 8, Sonic Leopard 5, Crimson Mirage 14,
Thunderwing 6, Frost Phantom 8, Starfall 10, Polo 12, Mazda6 9,
Pelican Sprint 9. Win rates 6.9–19.4%. This centerline benchmark does
not model physical collisions, human skill, network latency or all 3D
driving nuances. Actual playtesting is still the final acceptance gate.

## Multiplayer compatibility

Cartoon rooms explicitly advertise `edition: arcade-balance-v1`. The
matching private Go server uses the generated versioned catalog to
validate roster, AI speed plan, boost, item pickups, and impact parameters
without changing legacy rooms. Incompatible servers/rooms are rejected
with a status message. Generate the server's balance catalog from exactly
this Web tree via its `balance.mjs`. Publish both versions together only
after integration tests; no silent mixing of old and new editions.
