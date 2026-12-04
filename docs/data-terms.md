# Data terms

- `data/real/` is derived from MIT-licensed logs by `scripts/fetch_data.py`. Source, license, checksums and the derivation are in `docs/data-sources.md`. It is redistributed under the original MIT terms.
- The CSV and sidecar files under `fixtures/` are original synthetic teaching data written for MachineSight and released under the repository MIT license. They show no real machine. Checksums are in `fixtures/MANIFEST.md`.
- Do not add a field capture unless the commit records where it came from, who may distribute it, the instrument calibration status and the time base. Logs that contain names, contact details, hostnames or credentials do not belong here.
