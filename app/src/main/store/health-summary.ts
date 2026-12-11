/**
 * Run Health Summary: a data-quality report for one job, computed from what the
 * scan already stored. Pure (no I/O) so the definitions below are tested directly.
 *
 * Definitions (change them here and in docs/HEALTH-SUMMARY.md together):
 * - tilesScanned: base-grid tiles that finished ("ok" or "empty").
 * - avgResultsPerTile: total results over finished tiles, rounded to one decimal.
 * - skippedLeads: leads found but not finished (enrichment stopped or never ran).
 * - flaggedLeads: finished leads whose website could not be read (blocked, not found,
 *   HTTP error, unreachable, invalid URL, unsupported, browser failed). These are
 *   worth checking by hand before outreach.
 * - duplicatesSkipped: results the scan saw again and did not store twice.
 * - completeness: for each lead, the share of four fields filled (title, address,
 *   phone, website), averaged over all leads, 0-100.
 */
import type { WebsiteFetchStatus } from "../scraper/website-status";

export interface HealthTile {
  status: string;
  results: number;
}

export interface HealthLead {
  stage: string;
  title: string;
  address: string;
  phone: string;
  webSite: string;
  websitePhones: string[];
  websiteFetchStatus?: WebsiteFetchStatus;
}

export interface HealthSummary {
  tilesTotal: number;
  tilesScanned: number;
  avgResultsPerTile: number;
  leadsTotal: number;
  missingPhonePct: number;
  missingWebsitePct: number;
  duplicatesSkipped: number;
  skippedLeads: number;
  flaggedLeads: number;
  completenessScore: number;
}

const FLAGGED: ReadonlySet<WebsiteFetchStatus> = new Set([
  "blocked",
  "not_found",
  "http_error",
  "unreachable",
  "invalid_url",
  "unsupported",
  "browser_failed",
]);

const pct = (part: number, whole: number): number =>
  whole === 0 ? 0 : Math.round((part / whole) * 1000) / 10;

export function computeHealthSummary(
  tiles: HealthTile[],
  leads: HealthLead[],
  duplicatesSkipped: number
): HealthSummary {
  const finished = tiles.filter((t) => t.status === "ok" || t.status === "empty");
  const totalResults = finished.reduce((sum, t) => sum + t.results, 0);

  let noPhone = 0;
  let noWebsite = 0;
  let skipped = 0;
  let flagged = 0;
  let completeness = 0;
  for (const l of leads) {
    const hasPhone = l.phone.trim() !== "" || l.websitePhones.length > 0;
    const hasWebsite = l.webSite.trim() !== "";
    if (!hasPhone) noPhone++;
    if (!hasWebsite) noWebsite++;
    if (l.stage !== "done") skipped++;
    else if (l.websiteFetchStatus && FLAGGED.has(l.websiteFetchStatus)) flagged++;
    const filled = [l.title, l.address, hasPhone ? "x" : "", hasWebsite ? "x" : ""].filter(
      (v) => v.trim() !== ""
    ).length;
    completeness += filled / 4;
  }

  return {
    tilesTotal: tiles.length,
    tilesScanned: finished.length,
    avgResultsPerTile:
      finished.length === 0 ? 0 : Math.round((totalResults / finished.length) * 10) / 10,
    leadsTotal: leads.length,
    missingPhonePct: pct(noPhone, leads.length),
    missingWebsitePct: pct(noWebsite, leads.length),
    duplicatesSkipped,
    skippedLeads: skipped,
    flaggedLeads: flagged,
    completenessScore:
      leads.length === 0 ? 0 : Math.round((completeness / leads.length) * 1000) / 10,
  };
}
