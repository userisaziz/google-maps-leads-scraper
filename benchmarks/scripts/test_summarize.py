"""Tests for summarize.py. Run: python3 -m unittest discover -s benchmarks/scripts"""

import csv
import tempfile
import unittest
from pathlib import Path

import summarize

HEADER = ["title", "address", "place_id", "cid", "website", "phone", "emails"]


def write_csv(path: Path, rows: list[dict[str, str]]) -> Path:
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=HEADER)
        writer.writeheader()
        for row in rows:
            writer.writerow({k: row.get(k, "") for k in HEADER})
    return path


class SummariseTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_duplicates_are_counted_once_by_place_id(self):
        path = write_csv(
            self.dir / "a.csv",
            [
                {"place_id": "p1", "title": "Cafe A", "phone": "1"},
                {"place_id": "p1", "title": "Cafe A", "phone": "1"},  # duplicate
                {"place_id": "p2", "title": "Cafe B", "website": "https://b.example"},
            ],
        )
        stats = summarize.read_run(summarize.Run("s", "dense", "1", path))
        self.assertEqual(stats.rows, 3)
        self.assertEqual(stats.unique_places, 2)
        self.assertEqual(stats.duplicate_rows, 1)
        self.assertEqual(stats.with_website, 1)
        self.assertEqual(stats.with_phone, 1)

    def test_falls_back_to_cid_then_name_and_address(self):
        path = write_csv(
            self.dir / "b.csv",
            [
                {"cid": "c1", "title": "X", "address": "1 St"},
                {"title": "Y", "address": "2 St"},
                {"title": "Y", "address": "2 St"},  # same name and address: duplicate
                {"title": "Z"},  # no usable key
            ],
        )
        stats = summarize.read_run(summarize.Run("s", "dense", "1", path))
        self.assertEqual(stats.unique_places, 2)
        self.assertEqual(stats.unkeyed_rows, 1)

    def test_email_counts_only_non_empty_cells(self):
        path = write_csv(
            self.dir / "c.csv",
            [
                {"place_id": "p1", "emails": "info@a.example, sales@a.example"},
                {"place_id": "p2", "emails": ""},
            ],
        )
        stats = summarize.read_run(summarize.Run("s", "dense", "1", path))
        self.assertEqual(stats.with_email, 1)

    def test_recall_is_against_union_of_setups_in_same_area(self):
        a = write_csv(self.dir / "a.csv", [{"place_id": "p1"}, {"place_id": "p2"}])
        b = write_csv(self.dir / "b.csv", [{"place_id": "p2"}, {"place_id": "p3"}, {"place_id": "p4"}])
        other_area = write_csv(self.dir / "o.csv", [{"place_id": "p9"}])
        stats = [
            summarize.read_run(summarize.Run("ours", "dense", "1", a)),
            summarize.read_run(summarize.Run("gosom", "dense", "1", b)),
            summarize.read_run(summarize.Run("gosom", "sparse", "1", other_area)),
        ]
        result = summarize.summarise(stats)
        rows = {(r["area"], r["setup"]): r for r in result["groups"]}
        # Union for dense is {p1, p2, p3, p4} = 4 places.
        self.assertEqual(rows[("dense", "ours")]["union_size_for_area"], 4)
        self.assertEqual(rows[("dense", "ours")]["median_recall_pct_of_union"], 50.0)
        self.assertEqual(rows[("dense", "gosom")]["median_recall_pct_of_union"], 75.0)
        # The sparse area has its own union, not the dense one.
        self.assertEqual(rows[("sparse", "gosom")]["median_recall_pct_of_union"], 100.0)

    def test_median_across_runs(self):
        runs = []
        for i, n in enumerate([10, 20, 30], start=1):
            path = write_csv(self.dir / f"r{i}.csv", [{"place_id": f"p{j}"} for j in range(n)])
            runs.append(summarize.read_run(summarize.Run("ours", "dense", str(i), path)))
        result = summarize.summarise(runs)
        self.assertEqual(result["groups"][0]["runs"], 3)
        self.assertEqual(result["groups"][0]["median_unique_places"], 20)


if __name__ == "__main__":
    unittest.main()
