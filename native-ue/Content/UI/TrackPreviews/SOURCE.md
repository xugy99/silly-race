# Track-selection previews

These are screenshots rendered by the Mac native Unreal Engine game, not generated art or screenshots of the web game. They show the map at 33.3% of its lap, with the reference McLaren, the actual native track lighting and the trackside QA camera. They are illustrative of the course; they do not change the selected car, time, or race rules.

Captured with the existing native editor build at commit 92a104c on 2026-12-26 (Mac ARM64, UE 5.9) using:

```sh
python3 Tools/capture-mac.py <fresh-output-folder> --check stills --track <course-key> --at 0.333 --size 1024x576 --quality maximum
```

The selected source frame is `02-trackside-333.png`. The original capture process is offscreen, silent, and window/focus guarded. A center crop removes the driving HUD; conversion to JPEG quality 90 limits disk and decoded-memory costs. No scene, vehicle or lighting content has been painted or synthesized outside the game.

```sh
sips -c 351 624 --cropOffset 58 180 -s format jpeg -s formatOptions 90 02-trackside-333.png --out <course-key>.jpg
```

Each filename is the corresponding course catalogue key. The native selection UI preloads and decodes these fixed previews asynchronously, independently of the map being streamed for play.

The unified setup backgrounds (`<course-key>-scene.jpg`) were subsequently
captured with the native `scenic-gallery` QA run, which positions the camera on
each real circuit and excludes all vehicles and Slate UI. The guarded offscreen
Mac capture produced nine full 1280×720 PNG source images under
`/tmp/octane-scenic-gallery-1226`. The final JPEGs use quality 90, with no crop,
synthesis, or scenery alteration. This car-free background supports the separate
transparent native vehicle preview in race setup.
