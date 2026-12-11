import { describe, expect, it } from "vitest";
import { computeHealthSummary, type HealthLead } from "./health-summary";
import { emptyEntry, type Entry } from "../scraper/entry";
import { placeKey, ScanStore } from "./scan-store";

const lead = (over: Partial<HealthLead> = {}): HealthLead => ({
  stage: "done",
  title: "Cafe",
  address: "1 Main St",
  phone: "+1 555 0100",
  webSite: "https://example.com",
  websitePhones: [],
  websiteFetchStatus: "success",
  ...over,
});

describe("computeHealthSummary", () => {
  it("counts finished tiles and averages results over them only", () => {
    const tiles = [
      { status: "ok", results: 10 },
      { status: "empty", results: 0 },
      { status: "failed", results: 0 },
      { status: "queued", results: 0 },
    ];
    const s = computeHealthSummary(tiles, [], 0);
    expect(s.tilesTotal).toBe(4);
    expect(s.tilesScanned).toBe(2);
    expect(s.avgResultsPerTile).toBe(5);
  });

  it("reports missing phone and website percentages", () => {
    const leads = [
      lead(),
      lead({ phone: "", websitePhones: [] }),
      lead({ phone: "", websitePhones: ["+1 555 0199"] }), // phone found on the website
      lead({ webSite: "" }),
    ];
    const s = computeHealthSummary([], leads, 0);
    expect(s.missingPhonePct).toBe(25);
    expect(s.missingWebsitePct).toBe(25);
  });

  it("separates skipped leads (not finished) from flagged leads (website unreadable)", () => {
    const leads = [
      lead({ stage: "found" }),
      lead({ websiteFetchStatus: "blocked" }),
      lead({ websiteFetchStatus: "not_found" }),
      lead({ websiteFetchStatus: "success" }),
    ];
    const s = computeHealthSummary([], leads, 0);
    expect(s.skippedLeads).toBe(1);
    expect(s.flaggedLeads).toBe(2);
  });

  it("scores completeness as the share of four fields filled", () => {
    const full = lead();
    const bare = lead({ address: "", phone: "", webSite: "", websitePhones: [] });
    expect(computeHealthSummary([], [full], 0).completenessScore).toBe(100);
    expect(computeHealthSummary([], [bare], 0).completenessScore).toBe(25);
    expect(computeHealthSummary([], [full, bare], 0).completenessScore).toBe(62.5);
  });

  it("returns zeros for an empty job instead of NaN", () => {
    const s = computeHealthSummary([], [], 0);
    expect(Object.values(s).every((v) => Number.isFinite(v))).toBe(true);
  });
});

function entry(id: string, extra: Partial<Entry> = {}): Entry {
  return {
    ...emptyEntry(),
    dataId: `0x1:0x${id}`,
    title: `Place ${id}`,
    latitude: 25,
    longitude: 55,
    ...extra,
  };
}

describe("ScanStore.healthSummary", () => {
  it("counts duplicates that the scan saw again, per job", () => {
    const s = new ScanStore(":memory:");
    const e = entry("aa");
    expect(s.addPlace("j1", "cafe", e)).toBe(true);
    expect(s.addPlace("j1", "cafe", e)).toBe(false);
    expect(s.addPlace("j1", "cafe", e)).toBe(false);
    expect(s.addPlace("j2", "cafe", e)).toBe(true);
    expect(s.healthSummary("j1").duplicatesSkipped).toBe(2);
    expect(s.healthSummary("j2").duplicatesSkipped).toBe(0);
    expect(placeKey(e)).toBeTruthy();
  });

  it("reads each lead's stage and website status from the stored entry", () => {
    const s = new ScanStore(":memory:");
    s.addPlace(
      "j",
      "cafe",
      entry("bb", { webSite: "https://x.test", websiteFetchStatus: "blocked" })
    );
    s.addPlace("j", "cafe", entry("cc", { phone: "+1 555 0123" }));
    const h = s.healthSummary("j");
    expect(h.leadsTotal).toBe(2);
    expect(h.skippedLeads).toBe(2); // neither has been completed yet
    expect(h.missingPhonePct).toBe(50);
  });
});
