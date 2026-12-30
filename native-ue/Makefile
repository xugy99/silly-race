# User-facing build entry points. Unreal Build Tool and Automation Tool own compilation/cooking.
.DEFAULT_GOAL := help
.NOTPARALLEL:
SHELL := /bin/bash
PYTHON ?= python3
NODE ?= node
ARGS ?=
UE_ROOT ?= /Users/Shared/Epic Games/UE_5.9
PARITY_WEB := $(if $(filter undefined,$(origin WEB_GAME)),,$(WEB_GAME))
WEB_GAME ?= $(abspath ..)
MODEL_SOURCE ?= default
CAR ?=
TRACK ?=
OUT ?= $(CURDIR)/GeneratedInput/logs/qa-$(shell date +%Y%m%d-%H%M%S)
# Keep executable test traces inside the project, not the macOS system temp folder.
TEST_TMP := $(CURDIR)/GeneratedInput/test-tmp
export WEB_GAME
export MODEL_SOURCE
export UE_ROOT

.PHONY: help setup build assets export-models validate-models dev test test-assets test-parity test-sound test-cockpit-grip test-runtime test-package package run clean
help:
	@printf '%s\n' 'make setup              First-time dependencies, assets, tests and editor build' \
	  'make build              Incremental C++ editor build; migrate stale driver rigs only' \
	  'make assets             Rebuild/import all assets (existing dependencies)' \
	  'make export-models CAR=golf  Export shared GLB; no Unreal imports' \
	  'make validate-models    Test all portable exports and seven UE import paths' \
	  'make assets CAR=polo2009  Rebuild/import one car' \
	  'make assets CAR=golf MODEL_SOURCE=shared  Use the same web-authored model' \
	  'make assets TRACK=lake   Rebuild/import one track' \
	  'make dev ARGS="..."      Run development game via UnrealEditor' \
	  'make test               Asset, native parity, cockpit grip and sound checks' \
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
	$(PYTHON) Tools/ensure_driver_rigs.py

assets: build
	bash Tools/assets-mac.sh "$(CAR)" "$(TRACK)"

export-models:
	$(PYTHON) Tools/export_web_car.py "$(WEB_GAME)" $(if $(CAR),$(CAR),$(shell $(NODE) --input-type=module -e 'import {VEHICLE_ASSETS} from "../assets/vehicles/catalog.mjs";console.log(Object.keys(VEHICLE_ASSETS).join(" "));'))

validate-models: build
	bash Tools/validate_shared_models.sh

dev:
	bash Tools/run-mac.sh $(ARGS)

test: test-assets test-parity test-sound test-cockpit-grip

test-cockpit-grip:
	@mkdir -p "$(TEST_TMP)"
	$(CXX) -std=c++17 Tests/cockpit_grip_test.cpp -o "$(TEST_TMP)/cockpit-grip"
	"$(TEST_TMP)/cockpit-grip"
	$(PYTHON) Tests/cockpit_grip_asset_test.py

test-assets:
	$(PYTHON) Tests/test_assets.py

test-parity:
	@mkdir -p "$(TEST_TMP)"
	@set -eo pipefail; if [ -n "$(PARITY_WEB)" ]; then \
	  TMPDIR="$(TEST_TMP)" OCTANE_WEB="$(abspath $(PARITY_WEB))" $(NODE) --test Tests/*_parity.mjs; \
	else \
	  web=$$(mktemp -d "$(TEST_TMP)/web-baseline.XXXXXX"); trap 'rm -rf -- "$$web"' EXIT; \
	  git -C .. archive ee553393e8694ad48b73e97afac67ca49cee7d26 src three.module.js assets/vehicles/catalog.mjs | tar -xf - -C "$$web"; \
	  TMPDIR="$(TEST_TMP)" OCTANE_WEB="$$web" $(NODE) --test Tests/*_parity.mjs; \
	fi

test-sound:
	@mkdir -p "$(TEST_TMP)"
	TMPDIR="$(TEST_TMP)" $(PYTHON) Tests/test_sound.py

test-runtime:
	$(PYTHON) Tools/ue.py shoot "$(OUT)" --check setup --track lake --car mazda6 --size 960x540 --quality balanced --alone --max-fps 30

test-package:
	$(PYTHON) Tools/capture-mac.py "$(OUT)" --packaged --check setup --track lake --car mazda6 --size 960x540 --quality balanced --max-fps 30

package:
	$(PYTHON) Tools/ensure_driver_rigs.py --build-if-needed
	bash Tools/package-mac.sh

run:
	bash Tools/play-mac.sh $(ARGS)

clean:
	@echo 'Removing rebuildable C++ outputs only (Binaries and Intermediate).'
	rm -rf -- Binaries Intermediate
