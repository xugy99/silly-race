# Octane GP

A browser-based 3D racing game built with Three.js.

![Garage and track preview](screenshots/main.png)

![Driving across Lakeside GP bridge](screenshots/drive.png)

## Play online

Once GitHub Pages is enabled (**Settings → Pages → GitHub Actions**), play directly at:
[https://xugy99.github.io/silly-race/](https://xugy99.github.io/silly-race/)

## Launch locally

Install Python 3 and use a WebGL-capable browser. From the repository root:

```sh
./serve.sh
```

Open [http://127.0.0.1:8123/](http://127.0.0.1:8123/) and select **Start Race** for a solo McLaren run on Lakeside GP.
Open the [full garage](http://127.0.0.1:8123/?full=1) for the other cars and tracks.
Press **Ctrl+C** in the terminal to stop the server. No build step is required.

To open directly with the McLaren F1 Concept, use [McLaren F1 Concept](http://127.0.0.1:8123/?car=mclaren&demo=0&sharp=1&items=off&mute=1).

## Credits

- **McLaren F1 Concept model:** [F1 2025 McLaren MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34) by **shunqi** ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- See [the game guide](docs/game-guide.md) for controls, tracks, and full asset credits.

## License

This project is licensed under the [MIT License](LICENSE). Third-party 3D models, textures, and libraries retain their respective licenses as noted in [the game guide](docs/game-guide.md).
