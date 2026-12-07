import { describe, expect, it } from "vitest";
import { statusFromHttp, WEBSITE_FETCH_STATUSES } from "./website-status";
import { CSV_HEADERS, entryToCsvRow, type Entry } from "./entry";

describe("statusFromHttp", () => {
  it("maps every HTTP outcome to one status", () => {
    expect(statusFromHttp({})).toBe("success");
    expect(statusFromHttp({ reason: "js-shell" })).toBe("js_shell");
    expect(statusFromHttp({ reason: "bot-wall" })).toBe("blocked");
    expect(statusFromHttp({ reason: "http-error", httpStatus: 403 })).toBe("blocked");
    expect(statusFromHttp({ reason: "http-error", httpStatus: 404 })).toBe("not_found");
    expect(statusFromHttp({ reason: "http-error", httpStatus: 503 })).toBe("http_error");
    expect(statusFromHttp({ reason: "network" })).toBe("unreachable");
    expect(statusFromHttp({ reason: "bad-url" })).toBe("invalid_url");
    expect(statusFromHttp({ reason: "not-html" })).toBe("unsupported");
  });

  it("only returns values from the documented list", () => {
    for (const r of ["js-shell", "bot-wall", "network", "bad-url", "not-html", undefined]) {
      expect(WEBSITE_FETCH_STATUSES).toContain(statusFromHttp({ reason: r }));
    }
  });
});

describe("website_fetch_status CSV column", () => {
  const base = { websiteFetchStatus: "blocked" } as Partial<Entry> as Entry;

  it("is the last header", () => {
    expect(CSV_HEADERS[CSV_HEADERS.length - 1]).toBe("website_fetch_status");
  });

  it("is written as the last cell of each row", () => {
    const row = entryToCsvRow({
      ...base,
      emails: [],
      websitePhones: [],
      socials: [],
      creditCardsAccepted: [],
      people: [],
      subRatings: [],
    } as unknown as Entry);
    expect(row[row.length - 1]).toBe("blocked");
    expect(row.length).toBe(CSV_HEADERS.length);
  });

  it("falls back to not_checked for an entry saved before the column existed", () => {
    const old = {
      emails: [],
      websitePhones: [],
      socials: [],
      creditCardsAccepted: [],
      people: [],
      subRatings: [],
    } as unknown as Entry;
    const row = entryToCsvRow(old);
    expect(row[row.length - 1]).toBe("not_checked");
  });
});
