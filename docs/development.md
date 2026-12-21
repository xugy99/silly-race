# Development, testing and packaging

Read [AGENTS.md](../AGENTS.md) first for scope, module ownership and review
rules. Octane GP is a static Three.js app with native ES modules. Python 3
serves the local game; Node.js 22 runs the regression tools. The playable
game does not need npm dependencies or a bundler.

## Regression checks

Run from the repository root:

```sh
node --test test/*.test.mjs
node --test test/simcade/*.test.mjs
node test/simcade/verify_physics.mjs
output="$(mktemp -d)/pages"
scripts/build-pages.sh "$output"
git diff --check
```

For a targeted run, use the test file closest to the change (for example,
`node --test test/launch-options.test.mjs`). The
[Simcade acceptance checklist](simcade/README.md#release-acceptance) describes the broader acceptance
matrix. A passing automated suite is not a human driving sign-off.

## Browser checks

On macOS with Chrome installed at its default path, select free loopback
ports and start a temporary server in a separate terminal:

```sh
./serve.sh 8124
```

Then run (example ports; change them if in use):

```sh
OCTANE_DEBUG_PORT=9335 OCTANE_URL='http://127.0.0.1:8124/index.html?engine=arcade&lowfx=1&blur=0&mute=1' node test/cdp-test.mjs
OCTANE_DEBUG_PORT=9336 OCTANE_URL='http://127.0.0.1:8124/index.html?mute=1' node test/garage-test.mjs
```

Stop only that temporary server with **Ctrl+C**. See the test scripts for
scenario switches (such as `OCTANE_FULL_RACE=1`). A smoke check only
covers the paths it exercises; call it a completed lap only if the run
actually finished one. For visual changes, match car, course, view,
weather, time and resolution. For FPS, record hardware, browser and
graphics settings along with frame-time percentiles and test segment.

## Static package and publishing

The build script stages the browser entry point, runtime source and
allowed runtime assets, including the Three.js notice and Puma credit.
It does not include repository documentation, screenshots, gallery, tools
or local attachments. The [Pages workflow](../.github/workflows/pages.yml)
runs game tests and packages the site; deployment is only from `main`,
not from a PR or a push to `physics`. Do not deploy or change repository
visibility without authorization.

The [vehicle art guide](vehicle-art.md) documents the optional offline
garage-model tooling. Keep provenance, modifications and license links
with future imported art.
