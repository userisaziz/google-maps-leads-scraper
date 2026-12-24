/**
 * Compute Leaflet map bounds for a job from its tiles, leads, or config.
 * Pure, so it is easy to test without a DOM or Leaflet instance.
 */
import type { LiveLead, LiveTile } from "@/lib/live-scan";
import type { JobData } from "@/lib/wails";

const KM_PER_DEG = 111.32;

export type JobBoundsSource = "tiles" | "leads" | "config";

export interface JobBoundsResult {
  bounds: [[number, number], [number, number]];
  source: JobBoundsSource;
}

export function computeJobBounds(
  tiles: ReadonlyMap<string, Pick<LiveTile, "lat" | "lon" | "sizeKm">>,
  leads: ReadonlyArray<Pick<LiveLead, "lat" | "lon">>,
  config: Pick<JobData, "lat" | "lon" | "radius"> | null | undefined
): JobBoundsResult | null {
  if (tiles.size > 0) {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const t of tiles.values()) {
      if (!Number.isFinite(t.lat) || !Number.isFinite(t.lon)) continue;
      const sizeKm = Number.isFinite(t.sizeKm) && t.sizeKm > 0 ? t.sizeKm : 0;
      const halfLat = sizeKm / KM_PER_DEG / 2;
      const cosLat = Math.max(Math.cos((t.lat * Math.PI) / 180), 0.01);
      const halfLon = sizeKm / (KM_PER_DEG * cosLat) / 2;
      minLat = Math.min(minLat, t.lat - halfLat);
      maxLat = Math.max(maxLat, t.lat + halfLat);
      minLon = Math.min(minLon, t.lon - halfLon);
      maxLon = Math.max(maxLon, t.lon + halfLon);
    }
    if (Number.isFinite(minLat)) {
      return {
        bounds: [
          [minLat, minLon],
          [maxLat, maxLon],
        ],
        source: "tiles",
      };
    }
  }

  if (leads.length > 0) {
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const l of leads) {
      if (!Number.isFinite(l.lat) || !Number.isFinite(l.lon)) continue;
      if (l.lat === 0 && l.lon === 0) continue;
      minLat = Math.min(minLat, l.lat);
      maxLat = Math.max(maxLat, l.lat);
      minLon = Math.min(minLon, l.lon);
      maxLon = Math.max(maxLon, l.lon);
    }
    if (Number.isFinite(minLat)) {
      return {
        bounds: [
          [minLat, minLon],
          [maxLat, maxLon],
        ],
        source: "leads",
      };
    }
  }

  if (config) {
    const lat = parseFloat(config.lat);
    const lon = parseFloat(config.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
      const radiusM =
        typeof config.radius === "number" && Number.isFinite(config.radius) && config.radius > 0
          ? config.radius
          : 1000;
      const radiusKm = Math.max(radiusM / 1000, 0.1);
      const dLat = radiusKm / KM_PER_DEG;
      const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
      const dLon = radiusKm / (KM_PER_DEG * cosLat);
      return {
        bounds: [
          [lat - dLat, lon - dLon],
          [lat + dLat, lon + dLon],
        ],
        source: "config",
      };
    }
  }

  return null;
}
