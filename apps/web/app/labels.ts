export const pages = {
  dashboard: "Overview",
  copilot: "Ask AI",
  analytics: "Media Analytics",
  spotreview: "Ad Verification",
  signalguard: "Data Quality",
  investigations: "Issue Management",
  reports: "Reports",
  agents: "Analysis History",
  workflows: "Automation",
  sources: "Data & Uploads",
  audit: "Activity Log",
  settings: "Settings",
} as const;

const terms = new Map(
  Object.entries({
    Orchestrator: "Plan analysis",
    Ingestion: "Load records",
    "Media Analytics": "Analyze ads",
    SpotReview: "Check scheduled ads",
    SignalGuard: "Check device data",
    Investigation: "Find related cases",
    Validation: "Verify results",
    Reporting: "Prepare report",
    Analysis: "Analysis",
    Reconciliation: "Ad Matching",
    bookings: "Scheduled ads",
    playouts: "Aired ads",
    telemetry: "Device data",
    devices: "Devices",
    "All bookings": "All ads",
    "Complete analysis": "Full analysis",
    "Device checks": "Device health",
    "Synthetic data": "Sample data",
    "Cloud operator": "Workspace admin",
    Provider: "AI service",
    "Validated response": "AI response verified",
    "Cache hit": "Saved result reused",
    Membership: "Workspace access",
    "Queued Complete analysis": "Full analysis queued",
    waiting_for_review: "Ready for review",
    running: "In progress",
    queued: "Queued",
    partial: "Incomplete",
    completed: "Completed",
    failed: "Failed",
    cancelled: "Cancelled",
    canceled: "Cancelled",
    Requested: "Review requested",
    "Guided offline": "Guided analysis",
    "Cloud AI": "Cloud AI",
    "Local AI": "Local AI",
    Manual: "Started manually",
    Schedule: "Schedule",
    Copilot: "Ask AI",
    "Playout logs": "Broadcast records",
    "Export pdf": "Downloaded PDF",
    "Export pptx": "Downloaded PPTX",
    "Export xlsx": "Downloaded XLSX",
    "Export csv": "Downloaded CSV",
    Import: "Data import",
    lo: "Expected minimum",
    hi: "Expected maximum",
    row_num: "Source row",
    refs: "Related records",
    scope: "Data set",
    id: "Reference",
    batch: "Source batch",
    observed: "Recorded",
    candidates: "Possible matches",
    incident: "Incident",
    matrix: "Classification counts",
  }),
);

const opaque =
  /^(?:supabase:)?(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i;
export function label(value: unknown) {
  const text = String(value ?? "").trim();
  if (!text) return "—";
  if (opaque.test(text))
    return text.startsWith("supabase:") ? "Workspace member" : "Record";
  return (
    terms.get(text) ??
    text.replace(/_/g, " ").replace(/ \x2f [0-9a-f]{8}$/i, "")
  );
}
export function member(actor: string, current: string) {
  if (actor && actor === current) return "You";
  return opaque.test(actor)
    ? "Member · " + actor.slice(-4).toUpperCase()
    : label(actor);
}
export function accountName(user: {
  displayName?: string;
  email?: string;
  actor?: string;
}) {
  return (
    user.displayName ||
    user.email ||
    (!user.actor || opaque.test(user.actor) ? "My account" : user.actor)
  );
}
export function initials(name: string) {
  return (
    name
      .split("@")[0]
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "U"
  );
}
export function prettyDate(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const descriptions: Record<string, string> = {
  dashboard:
    "Monitor advertising performance, verify ad delivery and review data quality.",
  analytics: "Explore ads by brand, channel, market and time.",
  spotreview:
    "Compare scheduled ads with actual broadcasts and review any differences.",
  signalguard:
    "Monitor device reporting and investigate unusual data patterns.",
  investigations:
    "Track issues, review supporting details and assign next steps.",
  reports: "Review analysis findings, request approval and download reports.",
  agents: "Follow analysis progress and revisit completed results.",
  workflows: "Schedule recurring checks or start a one-time analysis.",
  sources:
    "Manage data sets and upload scheduled ads, broadcast records or device data.",
  audit: "Find changes to analyses, reports and workspace access.",
  settings: "Manage your account and available workspace preferences.",
};
