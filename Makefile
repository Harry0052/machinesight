.PHONY: build test lint coverage fetch-data wasm demo demo-build e2e screenshot fuzz clean

build:
	cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
	cmake --build build

test: build
	ctest --test-dir build --output-on-failure

lint:
	bash scripts/lint.sh

coverage:
	bash scripts/coverage.sh

fetch-data:
	python3 scripts/fetch_data.py

wasm:
	bash scripts/build-wasm.sh

demo-build:
	bash scripts/build-site.sh

# Build the site and serve it at http://127.0.0.1:$(DEMO_PORT)/ (default 4173).
demo: demo-build
	cd demo && npm run preview

e2e: demo-build
	cd demo && npx playwright test --trace off

screenshot: demo-build
	cd demo && npm run screenshot

fuzz:
	cmake -S . -B build-fuzz -G Ninja -DCMAKE_C_COMPILER=clang -DCMAKE_BUILD_TYPE=Debug -DMACHINESIGHT_FUZZ=ON
	cmake --build build-fuzz
	./build-fuzz/fuzz_csv -max_total_time=30 -max_len=2048 fixtures/demo
	./build-fuzz/fuzz_sidecar -max_total_time=30 fixtures/demo

clean:
	rm -rf build build-* out demo/dist demo/public/data demo/public/machinesight.wasm
