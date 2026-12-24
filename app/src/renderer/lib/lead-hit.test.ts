import { describe, expect, it } from "vitest";
import { findNearestLead } from "./lead-hit";

// Linear projection: 1 degree = 1000 px.
const project = (lat: number, lon: number) => ({ x: lon * 1000, y: -lat * 1000 });

describe("findNearestLead", () => {
  it("picks the closest lead in a dense cluster rather than the last drawn", () => {
    const leads = [
      { lat: 0, lon: 0.002, title: "Closer", hasEmail: false }, // x = 2
      { lat: 0, lon: 0.01, title: "Farther but later", hasEmail: true }, // x = 10
    ];
    const match = findNearestLead(leads, { lat: 0, lon: 0, x: 0, y: 0 }, project, {
      hitRadiusPx: 14,
      latTolDeg: 0.02,
      lonTolDeg: 0.02,
    });
    expect(match?.lead.title).toBe("Closer");
    expect(match?.index).toBe(0);
    expect(match?.distancePx).toBeCloseTo(2, 5);
    expect(match?.overlapping).toBe(0);
  });

  it("returns null when all leads are outside the hit radius", () => {
    const leads = [{ lat: 0, lon: 0.02, title: "Too far", hasEmail: false }]; // x = 20
    const match = findNearestLead(leads, { lat: 0, lon: 0, x: 0, y: 0 }, project, {
      hitRadiusPx: 14,
      latTolDeg: 0.05,
      lonTolDeg: 0.05,
    });
    expect(match).toBeNull();
  });

  it("prefers a lead with email on ties and reports overlapping leads at the same spot", () => {
    const leads = [
      { lat: 0, lon: 0.003, title: "No Email", hasEmail: false },
      { lat: 0, lon: 0.003, title: "With Email", hasEmail: true },
      { lat: 0, lon: 0.0035, title: "Same Building", hasEmail: false },
    ];
    const match = findNearestLead(leads, { lat: 0, lon: 0.003, x: 3, y: 0 }, project, {
      hitRadiusPx: 14,
      latTolDeg: 0.02,
      lonTolDeg: 0.02,
    });
    expect(match?.lead.title).toBe("With Email");
    expect(match?.overlapping).toBe(2);
  });

  it("skips distant leads via lat/lon pre-filter without calling project", () => {
    let projected = 0;
    const leads = [
      { lat: 10, lon: 10, title: "Distant" },
      { lat: 0, lon: 0.004, title: "Nearby" },
    ];
    const match = findNearestLead(
      leads,
      { lat: 0, lon: 0, x: 0, y: 0 },
      (lat, lon) => {
        projected++;
        return project(lat, lon);
      },
      { hitRadiusPx: 14, latTolDeg: 0.02, lonTolDeg: 0.02 }
    );
    expect(projected).toBe(1);
    expect(match?.lead.title).toBe("Nearby");
  });
});
