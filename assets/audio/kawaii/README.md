# Silly Race / Kawaii sound direction v1
Original procedural sound cues (48kHz, 16-bit mono WAV). No external samples or music. The 14 approved cues are integrated into the WebAudio game sound bank. The audition timeline below plays clips with silence between them.
- 0.15 s: menu hover
- 1.70 s: select / confirm
- 3.25 s: item pickup
- 4.80 s: rare item
- 6.35 s: boost charge
- 7.90 s: boost burst
- 9.45 s: shield activation
- 11.00 s: drift / skid
- 12.55 s: bumper collision
- 14.10 s: ice power
- 15.65 s: cartoon projectile
- 17.20 s: warning
- 18.75 s: finish cheer
- 20.30 s: countdown / GO
Implementation: cues map to gameplay and menu events, with bounded pitch variation and short cooldowns. Engine and surface layers remain independent. Mute/master volume and optional items are respected. No sustained melody.

Regenerate in a temporary folder with Python, NumPy and SciPy: `python3 scripts/render-kawaii-cues.py --out /tmp/kawaii-race-sfx`. The audition WAV is not shipped with the game.
