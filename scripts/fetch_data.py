#!/usr/bin/env python3
"""Fetch the real paired RPM logs and derive the MachineSight demo inputs.

Source: github.com/alspitz/esc_test (MIT), pinned commit. Two independent
instruments recorded the same motor: the ESC32 speed controller's own RPM
readout (the "machine" log) and the RCbenchmark thrust stand's RPM probe (the
"reference" log). Raw files are verified by SHA-256 and kept out of git
(data/raw/). The derived 100 ms logs in data/real/ are committed.

Usage: python3 scripts/fetch_data.py [--check]
  --check  re-derive and fail if the output differs from data/real/.
"""
import csv, datetime as dt, hashlib, json, os, statistics, sys, urllib.request

COMMIT = "4078609e3a84923b9cdbfdea8daf9814364fa9c8"
BASE = f"https://raw.githubusercontent.com/alspitz/esc_test/{COMMIT}/data/"
RAW = {
    "reference": ("rcbench/Log_2019-11-05_171350.csv", "7d824dffa7af4e8b327a6eaacfd284b899833a538e5b152478461fb8b7939344"),
    "machine": ("autoquad/f40_steps_5-2.csv", "82ec831410b2ed721c248f4a872f0852c29fc8b4ce6801a9e78d42eef109c79e"),
}
STEP_MS = 100
SEARCH_S = 30.0
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
RAW_DIR = os.path.join(ROOT, "data", "raw")
OUT_DIR = os.path.join(ROOT, "data", "real")


def fetch(rel, sha):
    path = os.path.join(RAW_DIR, os.path.basename(rel))
    if not os.path.exists(path):
        os.makedirs(RAW_DIR, exist_ok=True)
        with urllib.request.urlopen(BASE + rel, timeout=60) as r, open(path, "wb") as f:
            f.write(r.read())
    got = hashlib.sha256(open(path, "rb").read()).hexdigest()
    if got != sha:
        sys.exit(f"checksum mismatch for {rel}: {got} != {sha}")
    return path


def read_reference(path):  # RCbenchmark: Time (s), ..., col 12 = Motor Electrical Speed (RPM)
    t, v, last = [], [], -1.0
    for row in list(csv.reader(open(path, encoding="utf-8-sig")))[1:]:
        try:
            ts, rpm = float(row[0]), float(row[12])
        except (ValueError, IndexError):
            continue
        if ts <= last:  # the stand logs a few repeated/rewound stamps; keep time strictly increasing
            continue
        last = ts
        t.append(ts); v.append(rpm)
    return t, v


def read_machine(path):  # ESC32 log: wall-clock stamp, col 4 = RPM
    t, v = [], []
    for row in list(csv.reader(open(path)))[1:]:
        try:
            ts = dt.datetime.strptime(row[0], "%Y-%m-%d %H:%M:%S:%f").timestamp()
            rpm = float(row[4])
        except (ValueError, IndexError):
            continue
        t.append(ts); v.append(rpm)
    return [x - t[0] for x in t], v


def bins(t, v, shift_ms):
    out = {}
    for ts, rpm in zip(t, v):
        out.setdefault(int(round(ts * 1000)) // STEP_MS + shift_ms // STEP_MS, []).append(rpm)
    return {k: statistics.median(x) for k, x in out.items() if k >= 0}


def estimate_offset(rt, rv, mt, mv):
    """Shift (ms, multiple of STEP_MS) added to machine time that minimises the
    median absolute RPM difference between the two binned series."""
    ref = bins(rt, rv, 0)
    best = None
    for shift in range(-int(SEARCH_S * 1000), int(SEARCH_S * 1000) + 1, STEP_MS):
        m = bins(mt, mv, shift)
        common = [k for k in ref if k in m]
        if len(common) < 300:
            continue
        err = statistics.median(abs(ref[k] - m[k]) for k in common)
        if best is None or err < best[0]:
            best = (err, shift, len(common))
    return best


def write_log(path, series):
    n = max(series) + 1
    with open(path, "w", newline="\n") as f:
        f.write("elapsed_ms,rpm,quality\n")
        for k in range(n):
            if k in series:
                f.write(f"{k * STEP_MS},{series[k]:.3f},ok\n")
            else:
                f.write(f"{k * STEP_MS},0.000,missing\n")


def main():
    rt, rv = read_reference(fetch(*RAW["reference"]))
    mt, mv = read_machine(fetch(*RAW["machine"]))
    err, shift, common = estimate_offset(rt, rv, mt, mv)
    ref, mac = bins(rt, rv, 0), bins(mt, mv, shift)
    # Machine time is expressed on the reference clock, so the sidecar offset is 0.
    first = min(min(ref), min(mac))
    ref = {k - first: x for k, x in ref.items()}
    mac = {k - first: x for k, x in mac.items()}
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp = OUT_DIR if "--check" not in sys.argv else os.path.join(ROOT, "out", "check")
    os.makedirs(tmp, exist_ok=True)
    write_log(os.path.join(tmp, "machine.csv"), mac)
    write_log(os.path.join(tmp, "reference.csv"), ref)
    with open(os.path.join(tmp, "sidecar.txt"), "w", newline="\n") as f:
        f.write(f"""schema_version=1
sampling_interval_ms={STEP_MS}
machine_source_id=esc32-own-rpm-readout
reference_source_id=rcbenchmark-rpm-probe
validated_time_offset_ms=0
allowed_skew_ms=100
reference_uncertainty_rpm=50
comparison_tolerance_rpm=100
max_reference_rate_rpm_per_s=4000
clock_alignment_provenance=estimated-min-median-abs-diff-shift-{shift}ms-over-pm30s-at-100ms-bins
calibration_status=reference-stated
time_base=elapsed_ms
""")
    info = {"commit": COMMIT, "shift_ms": shift, "median_abs_diff_rpm": err, "common_bins": common}
    print(json.dumps(info))
    if "--check" in sys.argv:
        for n in ("machine.csv", "reference.csv", "sidecar.txt"):
            a = open(os.path.join(tmp, n), "rb").read()
            b = open(os.path.join(OUT_DIR, n), "rb").read()
            if a != b:
                sys.exit(f"{n} differs from committed data/real/{n}")
        print("data/real matches a fresh derivation")


if __name__ == "__main__":
    main()
