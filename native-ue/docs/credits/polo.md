# Volkswagen Polo WRC

## Source

[Volkswagen Polo WRC Edition 2022](https://sketchfab.com/3d-models/volkswagen-polo-wrc-edition-2022-348d7e08d21c446b8d69944e1de0be07) by NDesigns ([@nussaimnoushathu](https://sketchfab.com/nussaimnoushathu), Instagram [@nussaim.ft](https://www.instagram.com/nussaim.ft/)), licence [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model shown is the finished car of the Octane GP web game, `assets/vehicle-previews/polo.glb` plus the parts that the web game adds while it runs.

## Changes made for the web game

- The mesh is lighter and lined up, and the wheels are separate parts.
- The No. 24 paint and its texture layout are new. It is not a real 2022 WRC entry.
- Cabin, controls, instruments, gloves and arms are added. These are the web project's own work.

## Changes made here

- The shape, wheels, paint and text are the same as in the web game.
- The parts are joined by material, moved to the Unreal axes and given Unreal materials.
- The mirrors and the numbers on the dash are live.
- The lamp covers are clearer and the headlamps glow warm white.

## Facts about the source

- The materials in the file have ordinary names, such as `Livery`, `Window_Glass` and `Rubber_Black`. We saw nothing in them that points to a game.
- The author and the licence are the ones written on the download page and in the file. We did not check the history of the model any further, and there is no approval by the car maker.
- This build is local and is not published.

## Tools

`Tools/export_web_car.py` saves the web car and `Tools/cars/web_car.py` converts it. The names and badges belong to their owners; this is not an official product.
