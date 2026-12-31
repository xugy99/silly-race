.DEFAULT_GOAL := help
.PHONY: help catalog web web-test web-build models native-setup native-build native-test native-package native-run
CAR ?=
ARGS ?=
help:
	@printf '%s\n' 'make web                 Run the browser game' \
	 'make web-test            Run browser unit tests' \
	 'make web-build           Create the static site in dist/' \
	 'make models CAR=golf     Export common portable vehicle model (omit CAR for all)' \
	 'make native-setup        Set up Unreal Engine game assets and build' \
	 'make native-build        Incremental Unreal C++ build' \
	 'make native-test         Unreal asset, parity and sound tests' \
	 'make native-package      Create the standalone Mac application' \
	 'make native-run          Open the standalone application' \
	 'make -C native-ue help   All native development targets'
web:
	./serve.sh
catalog:
	node scripts/generate-menu-catalog.mjs
web-test:
	node scripts/generate-menu-catalog.mjs --check
	node --test test/*.test.mjs
web-build:
	bash scripts/build-pages.sh dist
models:
	$(MAKE) -C native-ue export-models CAR="$(CAR)"
native-setup:
	$(MAKE) -C native-ue setup
native-build:
	$(MAKE) -C native-ue build
native-test:
	$(MAKE) -C native-ue test
native-package:
	$(MAKE) -C native-ue package
native-run:
	$(MAKE) -C native-ue run ARGS="$(ARGS)"
