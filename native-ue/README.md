# Octane Native — Unreal Engine 5.9 / macOS

Independent native prototype for the existing Lakeside GP, single-player McLaren MCL39 concept. The browser game is unchanged. No browser, WebView, multiplayer, or AI competitors. The existing GLB is reused under its existing attribution; see [asset credits](../docs/asset-credits.md).

## macOS startup

Install Unreal Engine 5.9 and a supported Xcode, Python 3, Node.js and an existing Chrome/Chromium binary for local headless cockpit export (override `CHROME_BINARY` if needed). On recent Xcode versions, run `xcodebuild -downloadComponent MetalToolchain` if `xcrun -f metallib` fails. From a checkout of this branch:

```sh
cd native-ue
# Override only if UE is installed elsewhere:
# export UE_ROOT="/Users/Shared/Epic Games/UE_5.9"
bash Tools/setup-mac.sh
bash Tools/run-mac.sh
```

The setup first regenerates the exact circuit samples from the web game's route data, separates the four wheels from the original model, bakes native terrain and PBR materials, builds the editor target, and imports into a real Unreal map using an automated editor script. First import and shader compilation can take a while. Generated GLBs, Unreal assets and build products are intentionally not versioned. Re-run setup when vehicle or circuit source changes. Errors in asset identity, units, or pivot verification stop setup.

WASD / arrow keys or controller triggers and left stick; C changes cockpit/chase camera; R resets to grid. HUD shows speed, gear, RPM and lap time. The vehicle kernel is a fixed 120 Hz native prototype, not yet a full port of the browser Simcade engine.

```sh
bash Tools/run-mac.sh -quality=balanced -nosound
bash Tools/run-mac.sh -quality=cinematic
bash Tools/package-mac.sh
```

Defaults are a silent, 960×540 window and balanced quality (75% TSR, 2 GiB texture pool). Maximum uses 88% and 3 GiB; cinematic uses native input resolution and 4 GiB. Override with `-ResX=1280 -ResY=720 -quality=maximum`. Cinematic is for visual comparison, not a performance guarantee. Actual pool and shader usage are measured during native acceptance. Setup bounds simultaneous compiler actions by physical memory; set UE_JOBS=2 explicitly if the machine is busy.

## Silent visualization checks

```sh
python3 Tools/capture-mac.py /tmp/octane-preview-new
```

Captures six actual game viewport PNGs at three circuit positions, in cockpit and chase views. No foreground game window, audio or input capture; the runner checks window visibility and focus throughout and terminates the process if either is detected. It limits the background game to 24 FPS to leave headroom for desktop work; these stationary views are visual checks, not a timed lap or a performance benchmark.

## Rendering direction and acceptance

Native Metal SM6, physically based inherited asphalt/grass/stone textures, Lumen software GI and reflections, virtual shadow maps, TSR, independent 3D terrain tiles and mountains, instanced conifers, real cable bridge geometry, animated lake normals, physically scaled vehicle and wheel meshes. Nanite is requested for compatible opaque environment meshes and must be verified against actual macOS hardware support. The car keeps source geometry/material transparency. The web game’s detailed cockpit geometry and original textures are exported locally to two native meshes, with a separately animated steering assembly and live instrument text; the original exterior halo is hidden only from the cockpit camera. Procedural forest is a starting point, not a photogrammetry asset.

Source asset conversion, route continuity and fixed-step math tests passed. Native UE 5.9 compilation and the initial asset import/Metal SM6 game launch were verified on Apple Silicon. The first visible version did not meet the visual bar. The revised foliage, terrain and material pass still requires in-game visual and performance acceptance; **no photo-realism, browser superiority or 100 FPS claim is made.** On the Mac, check native import and camera, full lap in both views, car paint/decals/tire silhouettes, bridge/shoreline, terrain seams, foliage, shadows and water reflection; compare same viewpoints against browser. Record frame time p50/p95/p99, peak memory, shader warm-up, and GPU stats at 1080p and the display's native resolution; profile before changing quality. Iterate until visual quality exceeds the web version without unacceptable memory or performance.
