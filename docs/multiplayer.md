# Octane GP – Web multiplayer V1

## Accepted decisions (2026-12-27)

| ID | Decision |
|---|---|
| D01 | Server owner alone creates private password-protected named rooms with a separate administrator key; guests need room code/password and unique nickname, 2–8 human drivers, server AI fills the configured grid up to eight. |
| D02 | Independent Go race server; source is in a separate private repository. |
| D03 | Existing client vehicle physics; server owns race clock, progress, finish order and shared events. Not fully authoritative physics. |
| D04 | In-memory rooms and results only. No database or signup. |
| D05 | Host chooses track, weather, laps, difficulty, mode, grid, items, assist and spectator allowance. Players choose cars and personal graphics/control settings. All clients load before common countdown. |
| D06 | Lightweight server-arbitrated contact impulses, not independent local rival collisions. |
| D07 | V1 one fixed Asian deployment, chosen by RTT/loss; configurable endpoint. Northflank free Sandbox preferred. |
| D08 | Go server calculates AI. |
| D09 | Disconnect: AI temporarily takes over, reconnect within 60 seconds. Host migration, DNF after expiry. |
| D10 | WSS + JSON control, binary poses/snapshots at 20 Hz; browser simulation keeps its own frame rate. |
| D11 | Roster locked when racing begins; spectators may still join using password and nickname. |
| D12 | All four driving modes and server-arbitrated Fun items, keeping existing car/track physics availability. |
| D13 | Wait for all human drivers to finish or DNF, with no first-place deadline. |
| D14 | Up to eight spectators outside the grid. |
| D15 | Preset quick messages only, no free text or voice. |
| D16 | Local pause opens personal menu; AI temporarily drives this car. |
| D17 | Host configures voluntary drive assist, independent of disconnect/pause takeover. |
| D18 | Any available car, no balance-of-performance adjustment. |
| D19 | One race per room; show results, then release room, no persistent records. |

## Prototype and testing

The web client does not contain server code or server credentials.
The MULTIPLAYER button opens the private-room form with a configurable
WSS endpoint, password and nickname (unencrypted WS only for same-device loopback development). Only the owner can create rooms using the independent server-side secret `ROOM_CREATOR_KEY`. Guests join or spectate without it; it is never stored in browser storage or room links. Online is browser-only in V1;
native offline UI retains its current behavior. Do not add non-functional
online controls to UE.

Run the private server on port 8080 or point the browser to its deployed WSS
endpoint using the Server field. Start the web edition as normal. A room
link contains the endpoint and room code but never the password.

- Room control messages use JSON (create, join, configure, choose, ready,
  prepare, loaded, drive, takeover, item/special, quick, leave).
- Binary input pose v1: type 1, little-endian seq u32, six f32 fields
  (x, y, z, yaw, speed, steering). Snapshot v1: type 2, tick u32, count u8,
  then each 36-byte record (racer ID, flags, lap, reserved, eight f32:
  x, y, z, yaw, speed, steering, course distance, lateral offset).
- Remote display interpolates recent confirmed states; no round-trip wait
  before applying local controls. Server checks movement envelope and
  projects onto the shared route.
- Initial local acceptance: two independent muted Chrome participants, password
  rejection, ready/load barrier, shared server AI, keyboard pose comparison,
  Fun item activation, a third spectator with five camera choices, refresh
  reconnect retaining player ID, and an entire Lakeside lap for two players
  with shared final result using Fun driving assist. Cross-browser/network
  latency, full mode/track matrix, collision fairness, and physical controller
  testing remain explicit gates.
- Internet deployment requires TLS/WSS, including when the game is hosted locally over HTTP. Plain WS is permitted only for loopback-to-loopback development; no public raw TCP/UDP endpoints or downgrade fallback. Northflank HTTPS ingress terminates TLS and forwards to the private Go HTTP service. The browser verifies the public TLS certificate normally.

Run browser regression: node --test test/*.test.mjs.
For the independent browser test, run web server on port 19821 and the
private server on 19820, then node test/multiplayer-browser.mjs. Set the same `ROOM_CREATOR_KEY` on the local server and `OCTANE_CREATOR_KEY` for the test client (use a test-only key, never a production secret).
Configure OCTANE_URL, OCTANE_WS and OCTANE_SHOT_DIR if needed.

The owner approved publication after local regression. Public Northflank deployment and live RTT validation remain separate gates. In the setup screen, controller X opens multiplayer; use the D-pad to navigate and A to select, B to close. A keyboard is required for credentials.
