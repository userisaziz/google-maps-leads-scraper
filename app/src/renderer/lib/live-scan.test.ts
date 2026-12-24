import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearIdleLiveScan,
  clearLiveScan,
  getLiveScanState,
  openJob,
  upsertLiveLead,
  type LiveLead,
} from "./live-scan";
import type { Job, LeadPoint, TileRow } from "./wails";

function sampleJob(id: string, status = "completed"): Job {
  return {
    id,
    name: `Job ${id}`,
    date: "2026-12-01T00:00:00Z",
    status,
    data: {
      keywords: ["coffee"],
      lang: "en",
      zoom: 15,
      lat: "-23.5505",
      lon: "-46.6333",
      depth: 10,
      email: true,
      fast_mode: false,
      radius: 5000,
      max_time: 900,
      proxies: [],
      delay: 0,
    },
  };
}

function sampleTile(tile = 1): TileRow {
  return {
    keyword: "coffee",
    tile,
    parent: null,
    phase: "base",
    depth: 0,
    lat: -23.5505,
    lon: -46.6333,
    zoom: 15,
    sizeKm: 1,
    status: "ok",
    results: 20,
    newResults: 10,
    inTile: 10,
    attempts: 1,
    httpStatus: 200,
    detail: null,
  };
}

function mockWindowApi(overrides: {
  getJobTiles?: (id: string) => Promise<TileRow[]>;
  getJobSummary?: (id: string) => Promise<{
    tilesTotal: number;
    tilesDone: number;
    tilesFailed: number;
    places: number;
    placesDone: number;
    withEmail: number;
    withPhone: number;
  }>;
  getJobMarkers?: (id: string) => Promise<LeadPoint[]>;
}) {
  const win = {
    api: {
      getJobTiles: overrides.getJobTiles ?? vi.fn(async () => [sampleTile()]),
      getJobSummary:
        overrides.getJobSummary ??
        vi.fn(async () => ({
          tilesTotal: 1,
          tilesDone: 1,
          tilesFailed: 0,
          places: 1,
          placesDone: 1,
          withEmail: 1,
          withPhone: 0,
        })),
      getJobMarkers: overrides.getJobMarkers ?? vi.fn(async () => []),
    },
  };
  vi.stubGlobal("window", win);
  return win.api;
}

describe("upsertLiveLead", () => {
  it("appends new leads and enforces maxLeads", () => {
    const a: LiveLead = { lat: 1, lon: 2, title: "A", hasEmail: false, email: "" };
    const b: LiveLead = { lat: 3, lon: 4, title: "B", hasEmail: true, email: "b@x.com" };
    const c: LiveLead = { lat: 5, lon: 6, title: "C", hasEmail: false, email: "" };
    expect(upsertLiveLead([a, b], c, 2)).toEqual([b, c]);
  });

  it("updates an existing pin in place instead of duplicating when enriched on resume", () => {
    const before: LiveLead = {
      lat: -23.55,
      lon: -46.63,
      title: "Cafe",
      hasEmail: false,
      email: "",
    };
    const after: LiveLead = {
      lat: -23.55,
      lon: -46.63,
      title: "Cafe",
      hasEmail: true,
      email: "hi@cafe.br",
    };
    expect(upsertLiveLead([before], after)).toEqual([after]);
  });
});

describe("openJob and clearIdleLiveScan", () => {
  afterEach(() => {
    clearLiveScan();
    vi.unstubAllGlobals();
  });

  it("loads persisted tiles, summary, leads, and origin when opening a past job", async () => {
    const pins: LeadPoint[] = [
      {
        lat: -23.55,
        lon: -46.63,
        title: "Cafe SP",
        address: "Av. Paulista, 1000",
        category: "Cafe",
        phone: "+55 11 99999-0000",
        hasEmail: true,
        email: "oi@cafe.br",
      },
    ];
    mockWindowApi({ getJobMarkers: vi.fn(async () => pins) });

    await openJob(sampleJob("j1", "completed"), "jobs");
    const s = getLiveScanState();
    expect(s.jobId).toBe("j1");
    expect(s.openedFrom).toBe("jobs");
    expect(s.tiles.size).toBe(1);
    expect(s.leads).toEqual(pins);
  });

  it("ignores stale openJob responses when another job is opened right after", async () => {
    let resolveFirst!: (v: LeadPoint[]) => void;
    const firstLeads = new Promise<LeadPoint[]>((r) => {
      resolveFirst = r;
    });
    mockWindowApi({
      getJobMarkers: vi.fn((id: string) =>
        id === "slow"
          ? firstLeads
          : Promise.resolve([
              {
                lat: 10,
                lon: 20,
                title: "Fast Lead",
                address: "",
                category: "",
                phone: "",
                hasEmail: false,
                email: "",
              },
            ])
      ),
    });

    const slowPromise = openJob(sampleJob("slow"), "jobs");
    await openJob(sampleJob("fast"), "dashboard");
    resolveFirst([
      {
        lat: 1,
        lon: 2,
        title: "Slow Lead",
        address: "",
        category: "",
        phone: "",
        hasEmail: false,
        email: "",
      },
    ]);
    await slowPromise;

    const s = getLiveScanState();
    expect(s.jobId).toBe("fast");
    expect(s.openedFrom).toBe("dashboard");
    expect(s.leads.map((l) => l.title)).toEqual(["Fast Lead"]);
  });

  it("clearIdleLiveScan clears completed jobs but preserves running jobs", async () => {
    mockWindowApi({});
    await openJob(sampleJob("done", "completed"), "jobs");
    clearIdleLiveScan();
    expect(getLiveScanState().jobId).toBeNull();

    await openJob(sampleJob("live", "running"), "jobs");
    clearIdleLiveScan();
    expect(getLiveScanState().jobId).toBe("live");
  });
});
