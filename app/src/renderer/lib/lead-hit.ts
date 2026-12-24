/**
 * Nearest-point hit detection for canvas-rendered lead markers.
 * Uses a cheap lat/lon bounding-box pre-filter before projecting only nearby
 * candidates to screen pixels, so hover/click snapping stays instant even with
 * thousands of leads and always picks the closest point in dense clusters.
 */
export interface ScreenPoint {
  x: number;
  y: number;
}

export interface NearestLeadMatch<T> {
  lead: T;
  index: number;
  distancePx: number;
  /** Number of additional leads within 2px of the matched lead's screen position. */
  overlapping: number;
}

export interface LeadHitOptions {
  hitRadiusPx: number;
  latTolDeg: number;
  lonTolDeg: number;
}

export function findNearestLead<T extends { lat: number; lon: number; hasEmail?: boolean }>(
  leads: ReadonlyArray<T>,
  cursor: { lat: number; lon: number; x: number; y: number },
  project: (lat: number, lon: number) => ScreenPoint,
  options: LeadHitOptions
): NearestLeadMatch<T> | null {
  const { hitRadiusPx, latTolDeg, lonTolDeg } = options;
  if (leads.length === 0 || hitRadiusPx <= 0) return null;

  const candidates: Array<{ lead: T; index: number; pt: ScreenPoint; dist: number }> = [];
  let best: { lead: T; index: number; pt: ScreenPoint; dist: number } | null = null;

  for (let i = 0; i < leads.length; i++) {
    const lead = leads[i];
    if (
      Math.abs(lead.lat - cursor.lat) > latTolDeg ||
      Math.abs(lead.lon - cursor.lon) > lonTolDeg
    ) {
      continue;
    }
    const pt = project(lead.lat, lead.lon);
    const dist = Math.hypot(pt.x - cursor.x, pt.y - cursor.y);
    if (dist > hitRadiusPx) continue;
    const item = { lead, index: i, pt, dist };
    candidates.push(item);
    if (
      !best ||
      dist < best.dist - 0.5 ||
      (Math.abs(dist - best.dist) <= 0.5 && lead.hasEmail && !best.lead.hasEmail)
    ) {
      best = item;
    }
  }

  if (!best) return null;

  let overlapping = 0;
  for (const c of candidates) {
    if (c.index === best.index) continue;
    if (Math.hypot(c.pt.x - best.pt.x, c.pt.y - best.pt.y) <= 2) overlapping++;
  }

  return {
    lead: best.lead,
    index: best.index,
    distancePx: best.dist,
    overlapping,
  };
}
