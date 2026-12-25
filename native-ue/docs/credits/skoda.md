# Škoda Fabia R5

## Source

[Skoda Fabia R5 Rally Car](https://sketchfab.com/3d-models/skoda-fabia-r5-rally-car-fe062f0fd05e43a6a32a88a1aa39ef14) by [SenturyUK](https://sketchfab.com/senturyuk), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model shown is the finished car of the Octane GP web game, `assets/vehicle-previews/skoda.glb` plus the parts that the web game adds while it runs.

## Changes made for the web game

- The mesh is lighter, and the wheels are separate parts.
- The No. 17 paint and its texture layout are new.
- Cockpit trim, instruments, moving controls, gloves and arms are added. These are the web project's own work.

## Changes made here

- The shape, wheels, paint and text are the same as in the web game.
- The parts are joined by material, moved to the Unreal axes and given Unreal materials.
- The mirrors and the numbers on the dash are live.

## Facts about the source

- The materials in the file have plain numbers for names, such as `mat_7`, `mat_9` and `TIRES.001`. They do not tell where the model was made.
- The author and the licence are the ones written on the download page and in the file. We did not check the history of the model any further, and there is no approval by the car maker.
- This build is local and is not published.

## Tools

`Tools/export_web_car.py` saves the web car and `Tools/cars/web_car.py` converts it. The names and badges belong to their owners; this is not an official product.
