# Data sources

## Real paired RPM logs (the live demo and `data/real/`)

| Item | Value |
| --- | --- |
| Source repository | https://github.com/alspitz/esc_test, pinned to commit `4078609e3a84923b9cdbfdea8daf9814364fa9c8` |
| License | MIT, Copyright (c) 2021 Alex Spitzer. Attribution kept here and in `THIRD_PARTY_NOTICES.md` |
| Machine log | `data/autoquad/f40_steps_5-2.csv`: the ESC32 speed controller's own RPM output, wall-clock stamps, 11,487 rows. SHA-256 `82ec831410b2ed721c248f4a872f0852c29fc8b4ce6801a9e78d42eef109c79e` |
| Reference log | `data/rcbench/Log_2019-11-05_171350.csv`: RCbenchmark thrust stand, column "Motor Electrical Speed (RPM)" from its RPM probe, 4,814 rows. SHA-256 `7d824dffa7af4e8b327a6eaacfd284b899833a538e5b152478461fb8b7939344` |
| What was measured | One T-Motor F40 Pro III 1600 kv motor with a 7 inch prop driven through duty-cycle steps (the test description in the source repository, `tests_sample.py`), 16.00 V supply |
| Calibration | Whatever the RCbenchmark stand states; no calibration certificate is published, so the sidecar says `reference-stated` and the demo carries no accuracy claim about either instrument |

Reproduce: `python3 scripts/fetch_data.py` downloads the two raw files from `raw.githubusercontent.com` (the canonical host is GitHub; there is no mirror), refuses any file whose SHA-256 differs, and writes `data/real/{machine,reference}.csv` and `sidecar.txt`. `python3 scripts/fetch_data.py --check` re-derives them and fails if they differ from the committed files (CI runs this). Raw files go to `data/raw/` and are git-ignored.

### Derivation (what is not raw)

1. Each log is binned to 100 ms and the median of the samples in a bin is kept. Bins with no sample become `missing` rows. The reference stand repeats or rewinds a few time stamps; those rows are dropped so time is strictly increasing.
2. The two instruments ran on different clocks. The machine log is shifted by the whole number of 100 ms bins (within +-30 s) that minimises the median absolute RPM difference between the two series: 13.0 s, median difference 23.8 RPM over 1,120 shared bins. This is an estimate, recorded in the sidecar as `clock_alignment_provenance`. `docs/validation.md` shows how the result moves when the offset is wrong.
3. The comparison rules in the sidecar (tolerance 100 RPM, reference uncertainty 50 RPM, rate limit 4,000 RPM/s, skew 100 ms) are the demo author's choices for a duty-step test, not instrument specifications. The page lets you change them.

No value is simulated. The machine log's first 13 s and last bins are `missing` because that log starts later and ends earlier than the reference after the shift.

## Synthetic teaching fixtures (`fixtures/`)

Typed by hand for the unit tests (planted bias, ramp, gap, rejected inputs). They are labelled synthetic in the sidecar (`calibration_status=synthetic-teaching-fixture`), are not shown in the live demo, and prove nothing about real instruments. See `docs/data-terms.md`.
