import { describe, expect, it } from "vitest";
import { computeJobBounds } from "./map-bounds";

describe("computeJobBounds", () => {
  it("computes bounds from tile footprints so even a single tile has non-zero area", () => {
    const tiles = new Map([["cafe#1", { lat: -23.5505, lon: -46.6333, sizeKm: 2 }]]);
    const res = computeJobBounds(tiles, [], null);
    expect(res?.source).toBe("tiles");
    const [[minLat, minLon], [maxLat, maxLon]] = res!.bounds;
    expect(minLat).toBeLessThan(-23.5505);
    expect(maxLat).toBeGreaterThan(-23.5505);
    expect(minLon).toBeLessThan(-46.6333);
    expect(maxLon).toBeGreaterThan(-46.6333);
  });

  it("encompasses all tiles across the grid", () => {
    const tiles = new Map([
      ["k#1", { lat: 10, lon: 20, sizeKm: 1 }],
      ["k#2", { lat: 12, lon: 23, sizeKm: 1 }],
    ]);
    const res = computeJobBounds(tiles, [], null);
    expect(res?.source).toBe("tiles");
    const [[minLat, minLon], [maxLat, maxLon]] = res!.bounds;
    expect(minLat).toBeLessThan(10);
    expect(maxLat).toBeGreaterThan(12);
    expect(minLon).toBeLessThan(20);
    expect(maxLon).toBeGreaterThan(23);
  });

  it("falls back to leads when no tiles exist, skipping (0, 0)", () => {
    const res = computeJobBounds(
      new Map(),
      [
        { lat: 0, lon: 0 },
        { lat: 48.85, lon: 2.35 },
        { lat: 48.87, lon: 2.38 },
      ],
      null
    );
    expect(res).toEqual({
      source: "leads",
      bounds: [
        [48.85, 2.35],
        [48.87, 2.38],
      ],
    });
  });

  it("falls back to job config centre and radius when neither tiles nor leads exist", () => {
    const res = computeJobBounds(new Map(), [], { lat: "35.6762", lon: "139.6503", radius: 5000 });
    expect(res?.source).toBe("config");
    const [[minLat, minLon], [maxLat, maxLon]] = res!.bounds;
    expect(minLat).toBeLessThan(35.6762);
    expect(maxLat).toBeGreaterThan(35.6762);
    expect(minLon).toBeLessThan(139.6503);
    expect(maxLon).toBeGreaterThan(139.6503);
  });

  it("returns null when tiles, leads, and config are absent or invalid", () => {
    expect(computeJobBounds(new Map(), [], null)).toBeNull();
    expect(computeJobBounds(new Map(), [], { lat: "0", lon: "0", radius: 5000 })).toBeNull();
    expect(computeJobBounds(new Map(), [], { lat: "bad", lon: "coords", radius: 5000 })).toBeNull();
  });
});
