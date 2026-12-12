import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, type HealthSummary } from "@/lib/wails";

interface HealthDialogProps {
  jobId: string | null;
  jobName: string;
  onClose: () => void;
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

export function healthMetrics(
  h: HealthSummary
): Array<{ label: string; value: string; hint: string }> {
  return [
    {
      label: "Completeness",
      value: `${h.completenessScore}%`,
      hint: "Title, address, phone and website filled, averaged over all leads",
    },
    {
      label: "Tiles scanned",
      value: `${h.tilesScanned} of ${h.tilesTotal}`,
      hint: "Base-grid tiles that finished",
    },
    {
      label: "Results per tile",
      value: String(h.avgResultsPerTile),
      hint: "Average over finished tiles",
    },
    { label: "Leads", value: String(h.leadsTotal), hint: "Businesses found" },
    {
      label: "Missing phone",
      value: `${h.missingPhonePct}%`,
      hint: "No phone, counting phones found on the website",
    },
    { label: "Missing website", value: `${h.missingWebsitePct}%`, hint: "No website listed" },
    {
      label: "Duplicates skipped",
      value: String(h.duplicatesSkipped),
      hint: "Businesses seen again; counted from this version on",
    },
    {
      label: "Skipped leads",
      value: String(h.skippedLeads),
      hint: "Found but not finished. Usually a paused job",
    },
    {
      label: "Flagged leads",
      value: String(h.flaggedLeads),
      hint: "Website blocked, missing or unreadable. Check by hand",
    },
  ];
}

export function HealthDialog({ jobId, jobName, onClose }: HealthDialogProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["health", jobId],
    queryFn: () => api.getJobHealth(jobId ?? ""),
    enabled: jobId !== null,
  });

  return (
    <Dialog open={jobId !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-base">
            Data health{jobName ? `: ${jobName}` : ""}
          </DialogTitle>
          <DialogDescription>
            Computed from this job's stored data. Definitions are in docs/HEALTH-SUMMARY.md.
          </DialogDescription>
        </DialogHeader>
        {isLoading && <p className="text-sm text-muted-foreground">Calculating…</p>}
        {isError && (
          <p className="text-sm text-destructive">Couldn't calculate the health summary.</p>
        )}
        {data && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {healthMetrics(data).map((m) => (
              <Metric key={m.label} {...m} />
            ))}
          </div>
        )}
        {data === null && !isLoading && (
          <p className="text-sm text-muted-foreground">No data for this job.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
