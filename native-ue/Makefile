# User-facing build entry points. Unreal Build Tool and Automation Tool own compilation/cooking.
.DEFAULT_GOAL := help
.NOTPARALLEL:
SHELL := /bin/bash
PYTHON ?= python3
NODE ?= node
ARGS ?=
UE_ROOT ?= /Users/Shared/Epic Games/UE_5.9
WEB_GAME ?= $(if $(wildcard ../assets/vehicle-previews/polo2009.glb),$(abspath ..),$(abspath ../../silly-race))
CAR ?=
TRACK ?=
OUT ?= $(CURDIR)/GeneratedInput/logs/qa-$(shell date +%Y%m%d-%H%M%S)
# Keep executable test traces inside the project, not the macOS system temp folder.
TEST_TMP := $(CURDIR)/GeneratedInput/test-tmp
export WEB_GAME
export UE_ROOT

.PHONY: help setup build assets dev test test-assets test-parity test-sound test-runtime test-package package run clean
help:
	@printf '%s\n' 'make setup              First-time dependencies, assets, tests and editor build' \
	  'make build              Incremental C++ editor build (no asset re-import)' \
	  'make assets             Rebuild/import all assets (existing dependencies)' \
	  'make assets CAR=polo2009  Rebuild/import one car' \
	  'make assets TRACK=lake   Rebuild/import one track' \
	  'make dev ARGS="..."      Run development game via UnrealEditor' \
	  'make test               Asset, native parity and sound regression checks' \
	  'make test-runtime       Guarded offscreen editor-hosted setup check' \
	  'make test-package       Guarded offscreen standalone setup check' \
	  'make package            Build/cook/stage a Shipping macOS app' \
	  'make run ARGS="..."      Open the current standalone app (no UE editor)' \
	  'make clean              Remove only C++ build outputs; keep maps/assets/app/saves'

setup:
	bash Tools/setup-mac.sh

build:
	@mkdir -p GeneratedInput/logs
	$(PYTHON) Tools/ue.py build

assets: build
	bash Tools/assets-mac.sh "$(CAR)" "$(TRACK)"

dev:
	bash Tools/run-mac.sh $(ARGS)

test: test-assets test-parity test-sound

test-assets:
	$(PYTHON) Tests/test_assets.py

test-parity:
	@mkdir -p "$(TEST_TMP)"
	TMPDIR="$(TEST_TMP)" OCTANE_WEB="$${WEB_GAME:-}" $(NODE) --test Tests/*_parity.mjs

test-sound:
	@mkdir -p "$(TEST_TMP)"
	TMPDIR="$(TEST_TMP)" $(PYTHON) Tests/test_sound.py

test-runtime:
	$(PYTHON) Tools/ue.py shoot "$(OUT)" --check setup --track lake --car mazda6 --size 960x540 --quality balanced --alone --max-fps 30

test-package:
	$(PYTHON) Tools/capture-mac.py "$(OUT)" --packaged --check setup --track lake --car mazda6 --size 960x540 --quality balanced --max-fps 30

package:
	bash Tools/package-mac.sh

run:
	bash Tools/play-mac.sh $(ARGS)

clean:
	@echo 'Removing rebuildable C++ outputs only (Binaries and Intermediate).'
	rm -rf -- Binaries Intermediate
