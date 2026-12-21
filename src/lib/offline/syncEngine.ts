import {
  getOfflineDb,
  type PendingSubmissionRecord,
  type SyncedEntryRecord,
} from "@/lib/offline/db";
import type {
  MemberDashboardSummary,
  MissionAggregate,
  RecitationEntry,
  SubmitRecitationResponse,
} from "@/lib/types";
import { positiveSafeIntSchema } from "@/lib/validation";

export interface SyncRunResult {
  attempted: number;
  synced: number;
  failed: number;
  skippedOffline: boolean;
  authExpired?: boolean;
  latestSummary?: {
    aggregate: MissionAggregate;
    personalTotal: string;
  };
}

export interface EnqueueOptions {
  memberId: string;
  missionId: string;
  quantity: number;
  clientSubmissionId?: string;
  clientSubmittedAt?: string;
}

const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 60_000;
const DEFAULT_SYNC_TIMEOUT_MS = 20_000;

export function computeBackoffDelayMs(retryCount: number): number {
  const exp = Math.min(Math.max(retryCount, 0), 6);
  const raw = Math.min(BASE_BACKOFF_MS * Math.pow(2, exp), MAX_BACKOFF_MS);
  const jitter = Math.floor(Math.random() * 500);
  return Math.min(raw + jitter, MAX_BACKOFF_MS);
}

/**
 * Generates a globally unique UUID v4 using Web Crypto API.
 */
export function generateSubmissionUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Cryptographically strong fallback via getRandomValues
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10, 16).join("")}`;
}

/**
 * STEP 1-5 of offline-first submission flow:
 * Saves a complete submission record in IndexedDB BEFORE attempting any network call.
 */
export async function enqueueLocalSubmission(
  options: EnqueueOptions
): Promise<PendingSubmissionRecord> {
  const validQty = positiveSafeIntSchema.parse(options.quantity);
  const db = getOfflineDb();
  const now = Date.now();
  const record: PendingSubmissionRecord = {
    clientSubmissionId: options.clientSubmissionId ?? generateSubmissionUuid(),
    memberId: options.memberId,
    missionId: options.missionId,
    quantity: validQty,
    clientSubmittedAt: options.clientSubmittedAt ?? new Date(now).toISOString(),
    syncStatus: "pending",
    retryCount: 0,
    nextRetryAt: now,
    lastError: null,
    permanentFailure: false,
    createdAt: now,
    updatedAt: now,
  };

  await db.pendingSubmissions.put(record);
  await requestBackgroundSync();
  return record;
}

export async function getPendingSubmissions(memberId?: string): Promise<PendingSubmissionRecord[]> {
  const db = getOfflineDb();
  if (memberId) {
    return db.pendingSubmissions
      .where("memberId")
      .equals(memberId)
      .sortBy("createdAt");
  }
  return db.pendingSubmissions.orderBy("createdAt").toArray();
}

export async function getSyncedHistory(memberId: string): Promise<SyncedEntryRecord[]> {
  const db = getOfflineDb();
  const items = await db.syncedHistory
    .where("memberId")
    .equals(memberId)
    .toArray();
  return items.sort(
    (a, b) => new Date(b.server_created_at).getTime() - new Date(a.server_created_at).getTime()
  );
}

export async function replaceSyncedHistory(
  memberId: string,
  entries: RecitationEntry[]
): Promise<void> {
  const db = getOfflineDb();
  const now = Date.now();
  const records: SyncedEntryRecord[] = entries.map((e) => ({
    ...e,
    memberId,
    syncedAt: now,
  }));

  await db.transaction("rw", db.syncedHistory, async () => {
    await db.syncedHistory.where("memberId").equals(memberId).delete();
    if (records.length > 0) {
      await db.syncedHistory.bulkPut(records);
    }
  });
}

export async function cachePublicAggregate(aggregate: MissionAggregate): Promise<void> {
  const db = getOfflineDb();
  await db.cachedSnapshots.put({
    key: "public_aggregate",
    payload: aggregate,
    savedAt: Date.now(),
  });
}

export async function getCachedPublicAggregate(): Promise<MissionAggregate | null> {
  const db = getOfflineDb();
  const row = await db.cachedSnapshots.get("public_aggregate");
  return row ? (row.payload as MissionAggregate) : null;
}

export async function cacheMemberSummary(summary: MemberDashboardSummary): Promise<void> {
  const db = getOfflineDb();
  await db.cachedSnapshots.put({
    key: "member_summary",
    payload: summary,
    savedAt: Date.now(),
  });
}

export async function getCachedMemberSummary(): Promise<MemberDashboardSummary | null> {
  const db = getOfflineDb();
  const row = await db.cachedSnapshots.get("member_summary");
  return row ? (row.payload as MemberDashboardSummary) : null;
}

export async function recordLastSyncTime(isoTime?: string): Promise<void> {
  const db = getOfflineDb();
  await db.syncMeta.put({
    key: "last_sync_at",
    value: isoTime ?? new Date().toISOString(),
    updatedAt: Date.now(),
  });
}

export async function getLastSyncTime(): Promise<string | null> {
  const db = getOfflineDb();
  const row = await db.syncMeta.get("last_sync_at");
  return row?.value ?? null;
}

export async function requestBackgroundSync(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  try {
    const registration = await navigator.serviceWorker.ready;
    if ("sync" in registration) {
      await (registration as ServiceWorkerRegistration & {
        sync: { register: (tag: string) => Promise<void> };
      }).sync.register("durood-sync");
    }
  } catch {
    // Background Sync API is optional; foreground/online/manual sync covers all browsers.
  }
}

let inFlightSync: Promise<SyncRunResult> | null = null;

/**
 * Resets any records stuck in "syncing" state after an interrupted app restart or crash.
 */
export async function recoverInterruptedSyncRecords(): Promise<void> {
  const db = getOfflineDb();
  await db.pendingSubmissions
    .where("syncStatus")
    .equals("syncing")
    .modify({ syncStatus: "pending", updatedAt: Date.now() });
}

/**
 * Runs the controlled synchronization queue:
 * - Processes pending items strictly sequentially to avoid flooding.
 * - Uses unique clientSubmissionId for idempotent backend processing.
 * - NEVER deletes a pending record before receiving confirmed server acknowledgement.
 * - Applies exponential backoff on transient failures.
 * - Retains permanently rejected records visibly with clear error details.
 */
export async function runPendingSync(options?: {
  memberId?: string;
  force?: boolean;
  ignoreBackoff?: boolean;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<SyncRunResult> {
  const isOnline = typeof navigator === "undefined" ? true : navigator.onLine;
  if (!isOnline && !options?.force) {
    return { attempted: 0, synced: 0, failed: 0, skippedOffline: true };
  }

  // Single-flight mutex inside current tab
  if (inFlightSync) {
    return inFlightSync;
  }

  const execute = async (): Promise<SyncRunResult> => {
    const db = getOfflineDb();
    const fetchFn = options?.fetcher ?? fetch;
    const now = Date.now();

    await recoverInterruptedSyncRecords();

    const candidates = await getPendingSubmissions(options?.memberId);
    const eligible = candidates.filter((item) => {
      if (item.permanentFailure && !options?.force) return false;
      if (options?.force || options?.ignoreBackoff) return true;
      return item.nextRetryAt <= now;
    });

    if (eligible.length === 0) {
      return { attempted: 0, synced: 0, failed: 0, skippedOffline: false };
    }

    let attempted = 0;
    let synced = 0;
    let failed = 0;
    let authExpired = false;
    let latestSummary: SyncRunResult["latestSummary"] | undefined;
    const timeoutMs = options?.timeoutMs ?? DEFAULT_SYNC_TIMEOUT_MS;

    for (const item of eligible) {
      // Stop early if connectivity drops mid-queue
      if (typeof navigator !== "undefined" && !navigator.onLine && !options?.force) {
        break;
      }

      attempted += 1;

      await db.pendingSubmissions.update(item.clientSubmissionId, {
        syncStatus: "syncing",
        updatedAt: Date.now(),
      });

      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      const timeoutId =
        controller && timeoutMs > 0
          ? setTimeout(() => controller.abort(), timeoutMs)
          : null;

      try {
        const response = await fetchFn("/api/recitations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          signal: controller?.signal,
          body: JSON.stringify({
            clientSubmissionId: item.clientSubmissionId,
            missionId: item.missionId,
            quantity: item.quantity,
            clientSubmittedAt: item.clientSubmittedAt,
          }),
        });

        let payload: (SubmitRecitationResponse & { error?: string; code?: string }) | null = null;
        try {
          payload = (await response.json()) as SubmitRecitationResponse & {
            error?: string;
            code?: string;
          };
        } catch {
          payload = null;
        }

        // Only delete from pending queue on EXPLICIT confirmed server acknowledgement!
        if (
          response.ok &&
          payload?.accepted === true &&
          payload.entry?.client_submission_id === item.clientSubmissionId
        ) {
          const syncedRecord: SyncedEntryRecord = {
            ...payload.entry,
            memberId: item.memberId,
            syncedAt: Date.now(),
          };

          await db.transaction("rw", db.pendingSubmissions, db.syncedHistory, async () => {
            await db.syncedHistory.put(syncedRecord);
            await db.pendingSubmissions.delete(item.clientSubmissionId);
          });

          if (payload.aggregate) {
            await cachePublicAggregate(payload.aggregate);
            latestSummary = {
              aggregate: payload.aggregate,
              personalTotal: payload.personal_total,
            };
          }

          await recordLastSyncTime();
          synced += 1;
          continue;
        }

        // Determine if error is permanent client/business rejection vs transient retryable error
        const isPermanent =
          response.status === 400 ||
          response.status === 403 ||
          response.status === 404 ||
          response.status === 422;

        const errMessage =
          payload?.error ||
          (response.status === 401
            ? "سیشن ختم ہو چکا ہے، براہ کرم دوبارہ شامل ہوں۔"
            : `سرور کی خرابی (کوڈ ${response.status})`);

        const nextRetryCount = item.retryCount + 1;
        await db.pendingSubmissions.update(item.clientSubmissionId, {
          syncStatus: "failed",
          retryCount: nextRetryCount,
          nextRetryAt: Date.now() + computeBackoffDelayMs(nextRetryCount),
          lastError: errMessage,
          permanentFailure: isPermanent,
          updatedAt: Date.now(),
        });

        failed += 1;

        // If auth session expired, stop hammering the server until user re-authenticates
        if (response.status === 401) {
          authExpired = true;
          break;
        }
      } catch (networkErr) {
        const isAbort =
          networkErr instanceof Error && networkErr.name === "AbortError";
        const nextRetryCount = item.retryCount + 1;
        const message = isAbort
          ? "سرور سے جواب آنے میں تاخیر ہوئی۔ براہ کرم دوبارہ کوشش کریں۔"
          : networkErr instanceof Error && networkErr.message
          ? "انٹرنیٹ منقطع ہے۔ بحالی پر خودکار ہم آہنگی ہوگی۔"
          : "ہم آہنگی ناکام ہو گئی۔";

        await db.pendingSubmissions.update(item.clientSubmissionId, {
          syncStatus: "failed",
          retryCount: nextRetryCount,
          nextRetryAt: Date.now() + computeBackoffDelayMs(nextRetryCount),
          lastError: message,
          permanentFailure: false,
          updatedAt: Date.now(),
        });

        failed += 1;
        break; // Avoid burning retries on remaining items while network is down
      } finally {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
        }
      }
    }

    return { attempted, synced, failed, skippedOffline: false, authExpired, latestSummary };
  };

  // Cross-tab Web Locks API when available so two open tabs don't race the same queue
  let runPromise: Promise<SyncRunResult>;
  if (typeof navigator !== "undefined" && "locks" in navigator && navigator.locks?.request) {
    runPromise = (async (): Promise<SyncRunResult> => {
      let lockedResult: SyncRunResult | undefined;
      await navigator.locks.request(
        "durood-shareef-sync-lock",
        { mode: "exclusive" },
        async () => {
          lockedResult = await execute();
        }
      );
      return lockedResult ?? { attempted: 0, synced: 0, failed: 0, skippedOffline: false };
    })().finally(() => {
      inFlightSync = null;
    });
  } else {
    runPromise = execute().finally(() => {
      inFlightSync = null;
    });
  }

  inFlightSync = runPromise;
  return runPromise;
}

/**
 * Allows a member to explicitly remove a permanently rejected entry ONLY if they choose to dismiss it.
 * Never called automatically.
 */
export async function dismissPermanentFailedSubmission(clientSubmissionId: string): Promise<void> {
  const db = getOfflineDb();
  const row = await db.pendingSubmissions.get(clientSubmissionId);
  if (row && row.permanentFailure) {
    await db.pendingSubmissions.delete(clientSubmissionId);
  }
}
