# Octane GP — native macOS

Unreal Engine 5.9 racing game. The browser game remains independent in the repository root.

## Start

Requires Apple Silicon macOS, Unreal Engine 5.9, Xcode (including the Metal toolchain), Python 3, Node.js 22, GNU Make, Google Chrome, and at least 60 GB free disk space for a fresh development setup.

```sh
cd native-ue
make setup       # first time: prepare dependencies, assets, and build
make package     # compile and package a standalone macOS app
make run         # launch the app without Unreal Editor
```

For development, `make build && make dev` runs the current C++ changes without packaging. Pass game options as `make run ARGS="-track=lake -car=mclaren"`.

Set `UE_ROOT` if UE is installed outside `/Users/Shared/Epic Games/UE_5.9`. The shared asset sources are in the same repository. `WEB_GAME` defaults to this repository, so no sibling checkout is required. Override it only with a compatible checkout containing the shared catalog.

Run `make help` for all commands. See [player guide](docs/player-guide.md), [developer guide](docs/development.md), [content guide](docs/content-guide.md), [runtime loading](docs/loading.md), and [asset credits](../docs/asset-credits.md).
