// Google Sheets patient sync — client-side labels + state helpers.
// The calls live in lib/api (getSyncStatus / syncNow); this module holds
// the shape the patients page renders.

export interface SyncStatus {
  configured: boolean;
  pending: number;
  failed: number;
  synced: number;
  total: number;
}

export interface SyncResult {
  ok: boolean;
  configured: boolean;
  synced: number;
  failed: number;
  message?: string;
  results: Array<{ id: string; status: string; error?: string }>;
}

/** One-line badge text for the patients page, e.g. "3 to sync · 1 failed". */
export function syncBadgeText(status: SyncStatus): string {
  if (!status.configured) return "Sheets not connected";
  const parts: string[] = [];
  if (status.pending > 0) parts.push(`${status.pending} to sync`);
  if (status.failed > 0) parts.push(`${status.failed} failed`);
  if (parts.length === 0) return status.synced > 0 ? "All synced" : "Nothing to sync";
  return parts.join(" · ");
}

export function syncStateLabel(state: "PENDING" | "SYNCED" | "FAILED"): string {
  return state === "SYNCED" ? "Synced" : state === "FAILED" ? "Sync failed" : "Not synced";
}
