import { describe, expect, it } from "vitest";
import { healthMetrics } from "./health-dialog";

describe("healthMetrics", () => {
  const h = {
    tilesTotal: 40,
    tilesScanned: 35,
    avgResultsPerTile: 6.5,
    leadsTotal: 120,
    missingPhonePct: 12.5,
    missingWebsitePct: 30,
    duplicatesSkipped: 4,
    skippedLeads: 2,
    flaggedLeads: 7,
    completenessScore: 81.3,
  };

  it("shows every field with a readable value", () => {
    const m = healthMetrics(h);
    expect(m).toHaveLength(9);
    const byLabel = Object.fromEntries(m.map((x) => [x.label, x.value]));
    expect(byLabel["Completeness"]).toBe("81.3%");
    expect(byLabel["Tiles scanned"]).toBe("35 of 40");
    expect(byLabel["Results per tile"]).toBe("6.5");
    expect(byLabel["Missing phone"]).toBe("12.5%");
    expect(byLabel["Flagged leads"]).toBe("7");
  });

  it("gives every metric a hint so the number is never unexplained", () => {
    expect(healthMetrics(h).every((m) => m.hint.length > 0)).toBe(true);
  });
});
