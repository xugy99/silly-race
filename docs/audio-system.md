# Audio system upgrade

## Status

Branch: `audio-system`. The first audible A/B audition is implemented.
It uses the existing game audio graph for A and a standalone original
combustion-cycle voice for B. Both use the same scripted RPM, load,
speed and shift sequence. This is a synthetic test trajectory, not a
recorded lap or a recording of a real MCL39/Puma. The owner approved the
initial synthesized character for runtime integration, then approved the
external sample auditions. McLaren and Puma now use locally bundled
sample banks as their primary audio; the procedural worklet is the fallback
while loading or if decoding fails. The [Mazda6](mazda6.md), Polo and Fabia each use a separate
synthetic four-cylinder profile. They skip the sample bank request.
Their exhaust, intake, turbo, gearbox and RPM ranges differ. These voices
are modeled estimates. Other cars and unsupported browsers retain
the legacy oscillator graph.

Simcade uses measured crank RPM, ICE torque (relative to each game's peak
torque), actual gear and shift state. Arcade estimates RPM and gear with its
existing dashboard calculation and applies a short cut on forward gear
changes. The sampled voice runs in the AudioWorklet. Its phase advances with
crank cycles. For each nearby RPM anchor, playback rate is actual RPM divided
by that sample's native RPM; the mixer interpolates adjacent RPM and load
layers. Shifting smoothly reduces load but does not arbitrarily change pitch.
The worklet uses only the active neighboring layers each block, with no
per-sample work on the render thread. No physics or launch defaults
changed. The existing wind, wheel-surface and UI event sounds remain.

```sh
node scripts/audio-audition.mjs /tmp/octane-audio
node --test test/engine-voice.test.mjs test/simcade-audio.test.mjs
```

Node 22 and macOS Chrome are required for the offline audition. The script
uses an isolated headless browser with no speaker output; it closes the
temporary loopback server and browser. Each 23-second WAV contains A (11 s),
one second silence and B (11 s), with matched target RMS where headroom allows.
It renders the real legacy Web Audio graph, not an imitation of it.

## Implementation sequence

- [x] A1 — Create distinct four-stroke V6 and inline-four prototype voices,
  and render matched A/B clips. Automated waveform tests pass.
- [x] A2 — Owner approved the external source auditions. Bundle 48 GameMog
  48 kHz FLAC loops: 16 RPM points × 3 load levels, native rates and source
  gain preserved. Bundle four Pól rally recordings as crossfaded mono PCM
  loops. Both sets are CC0 and their files have SHA-256 manifests.
  The Puma files are publicly offered compressed previews, not the original
  24-bit WAVs. The exact vehicle and RPM were not provided by the author.
  The first three share a strong ~73 Hz component; the high-throttle clip
  has a strong ~220 Hz component. Treating these as four-cylinder firing
  frequencies gives tentative 2200/6600 RPM anchors. At the lower anchor,
  use the three recordings for off/part/on load; at the upper anchor the
  single recording is attenuated on lift. Neither estimate is verified RPM.
- [x] A3 — Runtime voice layer and Arcade/Simcade integration implemented.
  Headless Chrome launch, actual RPM/gear mapping, pause/resume and mute/unmute
  passed for McLaren Lakeside and Puma Alpine in Sport and Fun; the offline
  worklet PCM was non-silent when active and zero after fade-out. Sample
  integration tests also verify exact RPM-to-pitch scaling, independently
  of road speed, and load/shift response. 205 Node tests, physics verification
  and static packaging passed. All four browser scenarios loaded the actual
  files (48 or 4) and the independent sampled output faded to zero. Browser smoke tests are not
  completed laps or human listening tests.
- [ ] A4 — Add independent rolling/slip/surface noise, suspension,
  landing and impact sounds from actual contacts.
- [ ] A5 — Mix cockpit vs exterior, nearest AI vehicles, attenuation,
  Doppler and track ambience. Add optional rally pace-note voice only
  after core driving audio is accepted.
- [ ] A6 — Test mixer controls, autoplay unlock, mute, pause,
  background/resume, repeated race lifecycle and resource release in Chrome
  and Firefox. Test all supported modes and both tracks. Measure audio CPU,
  frame-time percentiles and load against the existing baseline.
  Human listening and the owner's 100 FPS target are separate acceptance
  criteria; passing numeric tests does not establish either.

## Runtime smoke check

With a temporary loopback game server, use `OCTANE_ENGINE_VOICE=1` and the
existing muted Chrome runner. Choose McLaren/Lakeside or Puma/Alpine and
`engine=simcade&mode=sport` or `engine=arcade&mode=fun`. Pass
`mute=0&demo=0&lowfx=1&blur=0` in the test URL; the Chrome process itself is
muted to prevent desktop playback. The test checks the real runtime worklet
and an independently rendered offline signal. No user launch default changes.

## Sources and constraints

- [Forza Horizon 5 audio design](https://forza.net/news/forza-horizon-5-road-to-mexico-july-update):
  real recordings and cockpit acoustic response.
- [Wreckfest engine audio guide](https://www.audiokinetic.com/media/blog/LoopBasedCarEngineDesign/vehicle_audio_modding_guide_for_wreckfest-Wwise2019_2_9.pdf):
  RPM and load corresponding to sound rather than binding pitch to road speed.
- [McLaren MCL39 specifications](https://www.mclaren.com/racing/formula-1/2025/mcl39-technical-specification/)
  and [Ford Puma Rally1 specifications](https://www.fordpresse.be/content/documents/news/2022/2022_01_15_m_sport_ford_puma_hybrid_rally1_en.pdf):
  V6 and inline-four reference configurations. The game uses its own RPM limits.
- Candidate [low](https://freesound.org/people/P%C3%B3l/sounds/385930/)
  and [high](https://freesound.org/people/P%C3%B3l/sounds/385932/) rally engine
  samples by Pól are CC0, downloaded as public previews and auditioned.
- [GameMog asset library](https://gamemog.com/library), asset
  `audio-a1-engine-v4`: CC0 simulated 1.6 L V6 turbo hybrid sound bank
  created offline with Engine Simulator, not real McLaren recording.
  The 48 selected high-quality loops are unchanged publisher FLACs, verified
  against the publisher's public library hashes.
- [Engine Simulator](https://github.com/ange-yaghi/engine-sim) is a possible
  offline reference/generator; no code or assets were imported into A1.

Use free sources with clear rights to redistribute the actual files in a
public repository. Do not use game-extracted or merely royalty-free assets
whose license prohibits redistribution. All A1 audio is generated from
the repository's own voice code. The static game remains native ES modules
and Web Audio; do not change physics merely for audio.
