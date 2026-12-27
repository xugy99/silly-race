# Native vehicle previews

The 27 `<course>-<car>.jpg` files are full frames from the native game. See [road car capture](../../../docs/road-photos.md) for the source and commands. The Mazda6, Polo 2009 and Golf hero PNGs are local comparison files only. They are no longer loaded or tracked. See [model credits](../../../docs/credits) for authors, licences and source history.

## Other cars

The unified selector uses native Unreal Engine 5.9 renders of the existing
vehicle models. Each transparent PNG is generated offline using its rendered
scene colour, the native isolated vehicle opacity matte, and the difference
between the same rendered ground with and without the vehicle. This retains
the original mesh, livery and actual ground-contact shadow. The background
pixels outside the vehicle and shadow are transparent.

Day and canonical night versions are rendered independently in the game.
The runtime selects the matching lighting version for the chosen circuit and
composites it with that circuit's native scenic background. No AI-generated car
or screenshot of the design mockup is bundled.

```sh
python3 Tools/capture-mac.py DAY --check garage-heroes --track lake --car mclaren --quality maximum --size 1280x720 --option time=Automatic
python3 Tools/capture-mac.py NIGHT --check garage-heroes --track city --car mclaren --quality maximum --size 1280x720 --option time=Automatic
```

Production filenames are `<key>-hero.png` and `<key>-night-hero.png`, from frames
00–12; frame 13 checks rapid selection. The optional real-time 3D paint garage
remains available. Captured hero paint illustrates the model and is not a
separate render for every custom paint choice.
