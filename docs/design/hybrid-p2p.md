# Hybrid P2P transport (Web)

The Go server remains authoritative for room membership, AI, countdown,
pose validation, collisions, pickups, power-ups, lap progress and results.
The existing encrypted WSS connection is always kept alive and still sends
the same binary poses at 20 Hz. P2P is a best-effort visual optimization,
not a second gameplay authority.

## Connections

- The authenticated, password-protected room relays ICE/SDP signaling only
  between online player members who opted into AUTO. The lower member ID
  initiates negotiation. Spectators and AI do not establish peer links.
- DataChannel uses unordered, unretransmitted binary snapshots, DTLS
  encryption, strict lengths, finite/range checks and monotonic sequences.
  No gameplay commands, secrets, results or asset downloads go over it.
- Use ICE via configurable STUN and optional TURN. A direct link may be
  available on a LAN or across compatible NATs; CGNAT/firewalls can prevent
  it. Same-region Internet peers often benefit, but measure actual paths.
  UPnP setup is not required.
- AUTO compares fresh application RTT against measured WSS RTT, with a
  small tolerance, loss and jitter gates. Stale samples, incompatible
  peers, connection failure or bad quality immediately return to WSS.
  At most one relay-only retry occurs per failed/poor direct negotiation.
- Opponent visual hints are bounded against the latest authoritative
  snapshot; lap, route progress, flags and rank are never replaced.
- WSS mode can be selected in the connect panel. This prevents peer ICE
  negotiation and avoids exposing candidate IP addresses to other drivers.
  A user who stays in AUTO may expose public/local network addresses to
  authenticated room peers through WebRTC ICE; this is intrinsic to direct
  networking, not a game account data transfer.

## Deployment and tests

The private server supports optional STUN URLs and TURN REST credentials.
Set up a regional TURN service with UDP and TCP/TLS 443 endpoints if direct
traffic is poor. Use short-lived TURN credentials issued by the server; the
shared secret remains private in server environment variables. Do not add
public TURN secrets to Web assets. When TURN is unavailable the existing
WSS path requires no new infrastructure.

Test the existing WSS workflow with two players, AI, reconnect and
spectators. Test real browser DataChannel in AUTO and relay mode, then
disconnect the peer link and assert both clients continue in the same room.
Cross-ISP, public NAT and TLS/443 quality require two actual devices and
configured regional infrastructure; a same-Mac loopback test does not
establish public connectivity. Use the diagnostic path, RTT and loss fields
to verify each route.

### Initial local verification

Chrome and Firefox completed authenticated signaling on the same Mac, but
host-only ICE candidates did not connect on that network. A local TCP TURN
fixture (Pion TURN v4.1.4, ephemeral REST credentials, loopback-only relay)
connected two separate Chrome browser instances, exchanged binary game
poses, showed Relay at 3–4 ms RTT / 0% observed loss, and returned to WSS
during a race without leaving. The same test also loaded a spectator and
switched camera views. No production NAT, WAN or TURN/TLS 443 test has
been performed. A same-region two-device test remains required.

Run the browser integration with the local private server:
`OCTANE_P2P_TEST=relay OCTANE_UI_ONLY=1 OCTANE_GRID=2 OCTANE_CREATOR_KEY=… node test/multiplayer-browser.mjs`.
Set its endpoint and debug ports using the existing test variables;
configure the private server with a test TURN endpoint. Set
`OCTANE_P2P_TEST=1` to assert Direct instead. Do not treat WSS fallback
as a successful direct test.

The lightweight eight-browser-tab test (`node test/peer-mesh-browser.mjs`)
also opened all 28 peer pairs (seven per player) through the local TCP TURN
fixture. AUTO selected the relay only where competitive with local WSS,
and the test closed one player's peer transport without closing the room.
An additional public Cloudflare STUN attempt on the same Mac still failed
to establish a direct UDP path; WSS continued to work. This is a measured
network limitation, not evidence that direct will work across every ISP.

On production builds the private server defaults to the free Cloudflare
public STUN endpoint unless the operator explicitly sets `STUN_URLS`.
A TURN service remains optional and separately configured; do not assume
Northflank itself provides UDP/TURN relay capabilities.
