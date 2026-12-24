import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";
import { ArrowLeft, Grid, PanelLeftOpen, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { toast } from "sonner";
import { GridOverlay, computeGridCellCount } from "@/components/grid-overlay";
import { LiveLeadsLayer, LiveScanPanel, LiveTilesLayer } from "@/components/live-scan";
import { ResultsDialog } from "@/components/results-dialog";
import { LocationSearch } from "@/components/location-search";
import {
  DEFAULT_FORM,
  ScrapeConfigPanel,
  type ScrapeFormState,
} from "@/components/scrape-config-panel";
import { useExportJob, useExportJobGeoJson, useJobs, useStartScrape } from "@/hooks/use-jobs";
import { clearIdleLiveScan, clearLiveScan, trackJob, useLiveScan } from "@/lib/live-scan";
import { computeJobBounds, type JobBoundsSource } from "@/lib/map-bounds";
import { api } from "@/lib/wails";
import { formFromJob } from "@/lib/job-form";
import { useMapPalette } from "@/lib/map-palette";
import type { View } from "@/lib/navigation";
import { cn } from "@/lib/utils";

// Fix Leaflet default marker icons under a bundler.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

/** Captures the Leaflet map instance for imperative control. */
function MapInstance({ mapRef }: { mapRef: React.MutableRefObject<L.Map | null> }) {
  const map = useMap();
  mapRef.current = map;
  return null;
}

/** Forwards map clicks to the parent. */
function ClickHandler({ onClick }: { onClick: (lat: number, lon: number) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

const SOURCE_RANK: Record<JobBoundsSource, number> = {
  config: 1,
  leads: 2,
  tiles: 3,
};

/**
 * Fits the map to the active job's area once Leaflet is ready.
 * Mounted inside <MapContainer> so useMap() guarantees the L.Map instance
 * exists even when a past job is already loaded before MapView mounts.
 */
function FitJobBounds() {
  const map = useMap();
  const live = useLiveScan();
  const fittedRef = useRef<{ jobId: string; rank: number } | null>(null);

  useEffect(() => {
    if (!live.jobId) {
      fittedRef.current = null;
      return;
    }
    const res = computeJobBounds(live.tiles, live.leads, live.config);
    if (!res) return;
    const rank = SOURCE_RANK[res.source];
    if (fittedRef.current?.jobId === live.jobId && fittedRef.current.rank >= rank) return;

    const jobId = live.jobId;
    const id = requestAnimationFrame(() => {
      map.invalidateSize();
      map.fitBounds(res.bounds, { padding: [48, 48], maxZoom: 16 });
      fittedRef.current = { jobId, rank };
    });
    return () => cancelAnimationFrame(id);
  }, [map, live.jobId, live.tiles, live.leads, live.config]);

  return null;
}

/** Jobs in these states are opened to be looked at, so the settings rail folds away. */
const INSPECTED = new Set(["completed", "paused", "interrupted", "failed", "cancelled"]);

interface MapViewProps {
  onNavigate: (view: View) => void;
}

export function MapView({ onNavigate }: MapViewProps) {
  const live = useLiveScan();
  const [form, setForm] = useState<ScrapeFormState>(() =>
    live.jobId && live.config
      ? { ...DEFAULT_FORM, ...formFromJob({ name: live.jobName, data: live.config }) }
      : DEFAULT_FORM
  );
  const [showGrid, setShowGrid] = useState(true);

  // Start new scans with the default request method from Settings → Plugins,
  // unless the user already picked one in this form.
  useEffect(() => {
    let cancelled = false;
    api
      .getPluginSettings()
      .then((s) => {
        if (cancelled) return;
        setForm((f) =>
          f.searchTransport === DEFAULT_FORM.searchTransport
            ? { ...f, searchTransport: s.searchTransport }
            : f
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const mapRef = useRef<L.Map | null>(null);

  const startScrape = useStartScrape();

  // Opening or resuming a job loads the settings it was started with into the
  // form (keywords, name, centre, radius, strategy…), once per job. A scan
  // started from this form already matches it, so it carries no settings here.
  const formFilledFor = useRef<string | null>(live.jobId && live.config ? live.jobId : null);
  useEffect(() => {
    if (!live.jobId) {
      formFilledFor.current = null;
      return;
    }
    if (!live.config || formFilledFor.current === live.jobId) return;
    formFilledFor.current = live.jobId;
    setForm((f) => ({ ...f, ...formFromJob({ name: live.jobName, data: live.config }) }));
  }, [live.jobId, live.jobName, live.config]);
  const palette = useMapPalette();
  const liveActive = live.jobId !== null;

  // Opening a finished job (or any job via Show on map) is about inspecting
  // what it found, not setting a scan up, so the settings rail folds away and
  // gives the map its width. Once per job: a manual reopen is not undone by
  // the next status tick, and closing the board brings the settings back.
  const [panelOpen, setPanelOpen] = useState(
    () => !(live.jobId && (INSPECTED.has(live.status) || live.openedFrom !== null))
  );
  const foldedFor = useRef<string | null>(
    live.jobId && (INSPECTED.has(live.status) || live.openedFrom !== null) ? live.jobId : null
  );
  useEffect(() => {
    if (!live.jobId) {
      foldedFor.current = null;
      setPanelOpen(true);
      return;
    }
    if (
      (!INSPECTED.has(live.status) && live.openedFrom === null) ||
      foldedFor.current === live.jobId
    )
      return;
    foldedFor.current = live.jobId;
    setPanelOpen(false);
  }, [live.jobId, live.status, live.openedFrom]);
  const startNewScrape = useCallback(() => {
    clearLiveScan();
    setPanelOpen(true);
  }, []);
  const backOrigin = live.openedFrom ?? "jobs";
  const backLabel = backOrigin === "dashboard" ? "Back to Dashboard" : "Back to Jobs";
  const goBack = useCallback(() => {
    clearIdleLiveScan();
    onNavigate(backOrigin);
  }, [backOrigin, onNavigate]);
  const exportJob = useExportJob();
  const exportJobGeoJson = useExportJobGeoJson();
  const [resultsFor, setResultsFor] = useState<{ id: string; name: string } | null>(null);

  // The live board and the settings rail dock beside the map and change its
  // width: tell Leaflet.
  useEffect(() => {
    const id = requestAnimationFrame(() => mapRef.current?.invalidateSize());
    return () => cancelAnimationFrame(id);
  }, [liveActive, panelOpen]);
  // Keep the jobs cache warm so the Jobs view is instant after navigating.
  useJobs(true);

  const lat = parseFloat(form.lat) || 25.2048;
  const lon = parseFloat(form.lon) || 55.2708;

  const gridCellCount = useMemo(
    () => computeGridCellCount(lat, lon, form.radius, form.zoom),
    [lat, lon, form.radius, form.zoom]
  );

  const patch = useCallback((p: Partial<ScrapeFormState>) => setForm((f) => ({ ...f, ...p })), []);

  const setCenter = useCallback(
    (newLat: number, newLon: number, pan = true) => {
      patch({ lat: newLat.toFixed(6), lon: newLon.toFixed(6) });
      if (pan && mapRef.current) mapRef.current.panTo([newLat, newLon]);
    },
    [patch]
  );

  const handleMarkerDrag = useCallback(
    (e: L.DragEndEvent) => {
      const pos = (e.target as L.Marker).getLatLng();
      setCenter(pos.lat, pos.lng, false);
    },
    [setCenter]
  );

  const handleLocationSelect = useCallback(
    (
      newLat: number,
      newLon: number,
      bounds: { south: number; north: number; west: number; east: number } | null
    ) => {
      patch({ lat: newLat.toFixed(6), lon: newLon.toFixed(6) });
      const map = mapRef.current;
      if (!map) return;
      if (bounds) {
        map.fitBounds(
          [
            [bounds.south, bounds.west],
            [bounds.north, bounds.east],
          ],
          { maxZoom: 15, padding: [10, 10] }
        );
      } else {
        map.setView([newLat, newLon], 12);
      }
    },
    [patch]
  );

  const handleStart = useCallback(() => {
    if (!form.keywords.trim()) {
      toast.error("Enter at least one keyword.");
      return;
    }
    startScrape.mutate(
      {
        name: form.name || "Untitled Job",
        keywords: form.keywords,
        lang: form.lang || "en",
        zoom: form.zoom || 15,
        lat: form.lat || "0",
        lon: form.lon || "0",
        depth: form.depth || 10,
        email: form.email,
        fast_mode: form.fastMode,
        radius: form.radius || 10000,
        max_time: form.maxTime || "10m",
        proxies: form.proxies || "",
        delay: form.delay || 0,
        strategy: form.strategy || "standard",
        monitor_reviews: form.monitorReviews,
        search_transport: form.searchTransport,
        place_pages: form.placePages,
        reviews_after: form.reviewsAfter || undefined,
        reviews_before: form.reviewsBefore || undefined,
      },
      {
        // Stay on the map: the live tile view is the job's progress screen.
        onSuccess: (job) => trackJob(job.id, job.name),
        onError: (err) => {
          toast.error(String(err));
        },
      }
    );
  }, [form, startScrape]);

  return (
    <div className="flex h-full w-full">
      {/* Route column: the scan's settings, docked */}
      {panelOpen ? (
        <ScrapeConfigPanel
          form={form}
          onChange={patch}
          onSubmit={handleStart}
          starting={startScrape.isPending}
          running={live.status === "running" || live.status === "pending"}
        />
      ) : (
        <div className="flex w-11 shrink-0 flex-col items-center gap-1 border-r bg-background py-3">
          <RailButton title={backLabel} onClick={goBack}>
            <ArrowLeft className="h-4 w-4" />
          </RailButton>
          <RailButton title="Show scan settings" onClick={() => setPanelOpen(true)}>
            <PanelLeftOpen className="h-4 w-4" />
          </RailButton>
          <RailButton title="Start a new scrape" onClick={startNewScrape}>
            <Plus className="h-4 w-4" />
          </RailButton>
        </div>
      )}

      {/* The map */}
      <div className="relative min-w-0 flex-1">
        <MapContainer
          center={[lat, lon]}
          zoom={13}
          zoomControl={false}
          attributionControl={false}
          className="h-full w-full"
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
          <MapInstance mapRef={mapRef} />
          <FitJobBounds />
          {panelOpen && (
            <>
              <ClickHandler onClick={(a, b) => setCenter(a, b)} />
              <Marker
                position={[lat, lon]}
                draggable
                eventHandlers={{ dragend: handleMarkerDrag }}
              />
              <Circle
                center={[lat, lon]}
                radius={form.radius}
                pathOptions={{
                  color: palette.accent,
                  fillColor: palette.accent,
                  fillOpacity: 0.05,
                  weight: 1.5,
                  dashArray: "6 4",
                }}
              />
            </>
          )}
          <GridOverlay
            lat={lat}
            lon={lon}
            radius={form.radius}
            zoom={form.zoom}
            visible={showGrid && !liveActive}
          />
          {liveActive && <LiveTilesLayer />}
          {liveActive && <LiveLeadsLayer />}
        </MapContainer>

        {/* Place search and the tile preview toggle, on the map */}
        {panelOpen && (
          <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] flex items-start justify-between gap-3 max-[960px]:flex-col">
            <div className="pointer-events-auto w-[clamp(13rem,22vw,20rem)]">
              <LocationSearch onSelect={handleLocationSelect} />
            </div>
            {!liveActive && (
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                aria-pressed={showGrid}
                className={cn(
                  "pointer-events-auto flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--color-rule)] bg-[var(--color-paper-3)] px-2.5 text-xs font-medium shadow-[var(--shadow-control)] transition-colors duration-[var(--dur-micro)]",
                  showGrid
                    ? "text-[var(--text-accent)]"
                    : "text-foreground hover:bg-[var(--color-fill-1)]"
                )}
              >
                <Grid className="h-[15px] w-[15px]" />
                <span className="max-sm:hidden">
                  {showGrid ? `${gridCellCount.toLocaleString()} tiles shown` : "Show tiles"}
                </span>
                <span className="hidden max-sm:inline">{gridCellCount.toLocaleString()}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* The live board, docked */}
      {liveActive && (
        <LiveScanPanel
          onViewResults={(id, name) => setResultsFor({ id, name })}
          onExport={(id) => exportJob.mutate(id)}
          onExportGeoJson={(id) => exportJobGeoJson.mutate(id)}
        />
      )}

      <ResultsDialog
        jobId={resultsFor?.id ?? null}
        jobName={resultsFor?.name ?? ""}
        onClose={() => setResultsFor(null)}
      />
    </div>
  );
}

/** One control on the collapsed settings rail, standing in for the panel it folds away. */
function RailButton({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted-foreground transition-colors duration-[var(--dur-micro)] hover:bg-[var(--color-fill-1)] hover:text-foreground"
    >
      {children}
    </button>
  );
}
