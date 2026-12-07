#!/usr/bin/env python3
"""Summarise benchmark CSV exports.

Reads one or more CSV files exported by a scraper, groups them by setup and
area, and prints coverage metrics. Standard library only.

Usage:
  summarize.py --run setup=gosom,area=dense,file=raw/gosom-dense-1.csv [--run ...]
  summarize.py --run-dir raw/        # reads raw/<setup>__<area>__<run>.csv

A place is identified by place_id, then cid, then title+address. Rows with
none of these are counted but cannot be deduplicated, and are reported.

Recall is measured against the union of all setups' unique places in the
same area, not against an assumed total. See benchmarks/README.md.
"""

from __future__ import annotations

import argparse
import csv
import json
import statistics
import sys
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path


@dataclass
class Run:
    setup: str
    area: str
    run_id: str
    path: Path
    wall_seconds: float | None = None


@dataclass
class RunStats:
    setup: str
    area: str
    run_id: str
    rows: int = 0
    unique_places: int = 0
    duplicate_rows: int = 0
    unkeyed_rows: int = 0
    with_website: int = 0
    with_phone: int = 0
    with_email: int = 0
    place_keys: set[str] = field(default_factory=set)
    wall_seconds: float | None = None

    def pct(self, n: int) -> float:
        return round(100.0 * n / self.unique_places, 1) if self.unique_places else 0.0


def place_key(row: dict[str, str]) -> str | None:
    """Return the stable key for a row, or None if it has none."""
    for col in ("place_id", "cid"):
        value = (row.get(col) or "").strip()
        if value:
            return f"{col}:{value}"
    title = (row.get("title") or "").strip().lower()
    address = (row.get("address") or "").strip().lower()
    if title and address:
        return f"name:{title}|{address}"
    return None


def read_run(run: Run) -> RunStats:
    stats = RunStats(setup=run.setup, area=run.area, run_id=run.run_id, wall_seconds=run.wall_seconds)
    seen: dict[str, dict[str, str]] = {}
    with run.path.open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            stats.rows += 1
            key = place_key(row)
            if key is None:
                stats.unkeyed_rows += 1
                continue
            if key in seen:
                stats.duplicate_rows += 1
                continue
            seen[key] = row
    stats.place_keys = set(seen)
    stats.unique_places = len(seen)
    for row in seen.values():
        if (row.get("website") or "").strip():
            stats.with_website += 1
        if (row.get("phone") or "").strip():
            stats.with_phone += 1
        if (row.get("emails") or "").strip():
            stats.with_email += 1
    return stats


def parse_run_spec(spec: str) -> Run:
    fields = dict(item.split("=", 1) for item in spec.split(",") if "=" in item)
    missing = {"setup", "area", "file"} - fields.keys()
    if missing:
        raise SystemExit(f"--run is missing {sorted(missing)}: {spec}")
    path = Path(fields["file"])
    run_id = fields.get("run", path.stem)
    wall = float(fields["wall"]) if "wall" in fields else None
    return Run(setup=fields["setup"], area=fields["area"], run_id=run_id, path=path, wall_seconds=wall)


def runs_from_dir(directory: Path) -> list[Run]:
    runs = []
    for path in sorted(directory.glob("*.csv")):
        parts = path.stem.split("__")
        if len(parts) != 3:
            raise SystemExit(f"File name must be <setup>__<area>__<run>.csv: {path.name}")
        setup, area, run_id = parts
        runs.append(Run(setup=setup, area=area, run_id=run_id, path=path))
    return runs


def summarise(stats: list[RunStats]) -> dict:
    # Union of unique places per area, across every setup. This is the
    # denominator for recall; it is what the tools found together, not a total.
    union: dict[str, set[str]] = defaultdict(set)
    for s in stats:
        union[s.area] |= s.place_keys

    groups: dict[tuple[str, str], list[RunStats]] = defaultdict(list)
    for s in stats:
        groups[(s.area, s.setup)].append(s)

    report = []
    for (area, setup), runs in sorted(groups.items()):
        def median(values: list[float]) -> float | None:
            return round(statistics.median(values), 1) if values else None

        uniques = [r.unique_places for r in runs]
        recalls = [
            round(100.0 * r.unique_places / len(union[area]), 1) if union[area] else 0.0 for r in runs
        ]
        report.append(
            {
                "area": area,
                "setup": setup,
                "runs": len(runs),
                "median_unique_places": median(uniques),
                "median_rows": median([r.rows for r in runs]),
                "median_duplicate_pct": median(
                    [round(100.0 * r.duplicate_rows / r.rows, 1) if r.rows else 0.0 for r in runs]
                ),
                "median_with_website_pct": median([r.pct(r.with_website) for r in runs]),
                "median_with_phone_pct": median([r.pct(r.with_phone) for r in runs]),
                "median_with_email_pct": median([r.pct(r.with_email) for r in runs]),
                "median_recall_pct_of_union": median(recalls),
                "median_wall_seconds": median([r.wall_seconds for r in runs if r.wall_seconds is not None]),
                "unkeyed_rows": sum(r.unkeyed_rows for r in runs),
                "union_size_for_area": len(union[area]),
            }
        )
    return {"groups": report}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--run", action="append", default=[], help="setup=..,area=..,file=..[,run=..][,wall=..]")
    parser.add_argument("--run-dir", type=Path, help="directory of <setup>__<area>__<run>.csv files")
    parser.add_argument("--json", action="store_true", help="print JSON instead of a table")
    args = parser.parse_args(argv)

    runs = [parse_run_spec(spec) for spec in args.run]
    if args.run_dir:
        runs += runs_from_dir(args.run_dir)
    if not runs:
        parser.error("give at least one --run or --run-dir")

    stats = [read_run(run) for run in runs]
    result = summarise(stats)

    if args.json:
        json.dump(result, sys.stdout, indent=2)
        print()
        return 0

    headers = [
        "area", "setup", "runs", "median_unique_places", "median_duplicate_pct",
        "median_with_website_pct", "median_with_phone_pct", "median_with_email_pct",
        "median_recall_pct_of_union", "median_wall_seconds",
    ]
    print("\t".join(headers))
    for row in result["groups"]:
        print("\t".join("" if row[h] is None else str(row[h]) for h in headers))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
