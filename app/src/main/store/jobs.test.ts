import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it } from "vitest";
import { JobStore, type JobRecord } from "./jobs";

// Same native-ABI guard as campaigns.test.ts; run with `npm run test:native`.
let nativeAvailable = true;
try {
  new JobStore(":memory:").close();
} catch {
  nativeAvailable = false;
}

function job(id: string): JobRecord {
  return {
    id,
    name: `Job ${id}`,
    date: "2026-01-01T00:00:00Z",
    status: "completed",
    data: { keywords: ["plumber"], radius: 12000, strategy: "quick" },
  };
}

describe.skipIf(!nativeAvailable)("JobStore", () => {
  it("renames a job and leaves its scan settings and status alone", () => {
    const s = new JobStore(":memory:");
    s.create(job("a"));
    expect(s.rename("a", "Riyadh plumbers")).toBe(true);
    expect(s.get("a")).toEqual({
      id: "a",
      name: "Riyadh plumbers",
      date: "2026-01-01T00:00:00Z",
      status: "completed",
      data: { keywords: ["plumber"], radius: 12000, strategy: "quick" },
    });
  });

  it("says so for an unknown job, and only touches the one it was asked about", () => {
    const s = new JobStore(":memory:");
    s.create(job("a"));
    s.create(job("b"));
    expect(s.rename("zzz", "Nobody")).toBe(false);
    s.rename("a", "Renamed a");
    expect(s.get("b")!.name).toBe("Job b");
    const names = s.all().map((j) => j.name);
    expect(names.includes("Renamed a")).toBe(true);
    expect(names.includes("Job b")).toBe(true);
  });

  it("keeps the new name across a second connection to the same file", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jobs-")), "jobs.db");
    const a = new JobStore(file);
    a.create(job("x"));
    a.rename("x", "Dubai clinics");
    const b = new JobStore(file);
    expect(b.get("x")?.name).toBe("Dubai clinics");
    a.close();
    b.close();
  });
});
