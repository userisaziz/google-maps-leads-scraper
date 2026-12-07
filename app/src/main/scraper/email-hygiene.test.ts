import { describe, expect, it } from "vitest";
import { dedupeValidEmails } from "./website-scraper";

describe("dedupeValidEmails: automated senders", () => {
  it.each([
    "noreply@shop.example",
    "no-reply@shop.example",
    "NoReply@shop.example",
    "donotreply@shop.example",
    "do-not-reply@shop.example",
    "mailer-daemon@shop.example",
  ])("drops %s", (email) => {
    expect(dedupeValidEmails([email])).toEqual([]);
  });

  it("keeps a real mailbox that merely starts with the same letters", () => {
    expect(dedupeValidEmails(["noriegal@shop.example"])).toEqual(["noriegal@shop.example"]);
  });
});

describe("dedupeValidEmails: tracking tokens", () => {
  it("drops a 24-character hex local part", () => {
    expect(dedupeValidEmails(["5f3a9c0d1e2b4a7f8c9d0e1f@shop.example"])).toEqual([]);
  });

  it("keeps a short hex-looking local part that could be a name", () => {
    expect(dedupeValidEmails(["cafe0bee@shop.example"])).toEqual(["cafe0bee@shop.example"]);
  });
});

describe("dedupeValidEmails: unchanged behaviour", () => {
  it("still lowercases, drops www from the domain, and removes duplicates", () => {
    expect(
      dedupeValidEmails(["Info@WWW.Shop.example", "info@shop.example", "info@shop.example"]),
    ).toEqual(["info@shop.example"]);
  });

  it("still drops image-like and example domains", () => {
    expect(dedupeValidEmails(["logo@2x.png", "me@example.com"])).toEqual([]);
  });
});
