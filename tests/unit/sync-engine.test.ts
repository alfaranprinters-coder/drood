import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { getOfflineDb, resetOfflineDbForTests } from "@/lib/offline/db";
import {
  computeBackoffDelayMs,
  enqueueLocalSubmission,
  getPendingSubmissions,
  getSyncedHistory,
  recoverInterruptedSyncRecords,
  runPendingSync,
} from "@/lib/offline/syncEngine";

const MEMBER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MISSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeMockAggregate(total: number) {
  return {
    mission_id: MISSION_ID,
    slug: "main-mission",
    title: "درود شریف مشن",
    description: "",
    durood_text_ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
    target_count: "10000",
    status: "active" as const,
    total_completed: String(total),
    remaining_count: String(Math.max(10000 - total, 0)),
    over_completed_by: String(Math.max(total - 10000, 0)),
    progress_percent: Math.min((total / 10000) * 100, 100),
    actual_progress_percent: (total / 10000) * 100,
    updated_at: new Date().toISOString(),
    server_time: new Date().toISOString(),
  };
}

afterEach(async () => {
  const db = getOfflineDb();
  await db.delete();
  resetOfflineDbForTests();
});

describe("Offline-First Queue & Synchronization Engine", () => {
  it("Test 4 & 11: saves offline entry durably and retains it after DB restart", async () => {
    const saved = await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 313,
    });

    // Simulate network failure during sync attempt
    const failingFetch: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const res = await runPendingSync({
      memberId: MEMBER_ID,
      force: true,
      fetcher: failingFetch,
    });

    expect(res.synced).toBe(0);
    expect(res.failed).toBe(1);

    // Simulate app restart by closing and reopening Dexie connection
    resetOfflineDbForTests();
    const pendingAfterRestart = await getPendingSubmissions(MEMBER_ID);

    expect(pendingAfterRestart).toHaveLength(1);
    expect(pendingAfterRestart[0].clientSubmissionId).toBe(saved.clientSubmissionId);
    expect(pendingAfterRestart[0].quantity).toBe(313);
    expect(pendingAfterRestart[0].syncStatus).toBe("failed");
    expect(pendingAfterRestart[0].retryCount).toBe(1);
  });

  it("Test 5 & 6: auto-syncs when online and never double-counts repeated syncs", async () => {
    const acceptedUuids = new Set<string>();
    let total = 0;

    const idempotentServerFetch: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body));
      const isDuplicate = acceptedUuids.has(body.clientSubmissionId);
      if (!isDuplicate) {
        acceptedUuids.add(body.clientSubmissionId);
        total += body.quantity;
      }

      return new Response(
        JSON.stringify({
          accepted: true,
          duplicate: isDuplicate,
          entry: {
            id: `srv-${body.clientSubmissionId}`,
            client_submission_id: body.clientSubmissionId,
            mission_id: body.missionId,
            quantity: String(body.quantity),
            entry_type: "submission",
            status: "accepted",
            client_submitted_at: body.clientSubmittedAt,
            server_created_at: new Date().toISOString(),
          },
          personal_total: String(total),
          aggregate: makeMockAggregate(total),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const sub = await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 100,
    });

    // Trigger sync multiple times including re-enqueuing same UUID
    await runPendingSync({ memberId: MEMBER_ID, force: true, fetcher: idempotentServerFetch });
    await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 100,
      clientSubmissionId: sub.clientSubmissionId,
    });
    await runPendingSync({ memberId: MEMBER_ID, force: true, fetcher: idempotentServerFetch });

    expect(total).toBe(100);
    expect(await getPendingSubmissions(MEMBER_ID)).toHaveLength(0);
    const synced = await getSyncedHistory(MEMBER_ID);
    expect(synced).toHaveLength(1);
    expect(synced[0].client_submission_id).toBe(sub.clientSubmissionId);
  });

  it("never deletes pending record if server returns unacknowledged 500 error", async () => {
    await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 50,
    });

    const serverErrorFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: "Database busy" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });

    const result = await runPendingSync({
      memberId: MEMBER_ID,
      force: true,
      fetcher: serverErrorFetch,
    });

    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    const pending = await getPendingSubmissions(MEMBER_ID);
    expect(pending).toHaveLength(1);
    expect(pending[0].quantity).toBe(50);
  });

  it("recovers records left in 'syncing' state after interrupted crash", async () => {
    const sub = await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 77,
    });
    const db = getOfflineDb();
    await db.pendingSubmissions.update(sub.clientSubmissionId, { syncStatus: "syncing" });

    await recoverInterruptedSyncRecords();
    const pending = await getPendingSubmissions(MEMBER_ID);
    expect(pending[0].syncStatus).toBe("pending");
  });

  it("applies bounded exponential backoff delays", () => {
    const d0 = computeBackoffDelayMs(0);
    const d3 = computeBackoffDelayMs(3);
    const d9 = computeBackoffDelayMs(9);
    expect(d0).toBeGreaterThanOrEqual(2000);
    expect(d3).toBeGreaterThanOrEqual(16000);
    expect(d9).toBeLessThanOrEqual(60000);
  });

  it("aborts a stalled mobile request on timeout and keeps entry queued", async () => {
    await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 33,
    });

    const stalledFetch: typeof fetch = (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });

    const result = await runPendingSync({
      memberId: MEMBER_ID,
      force: true,
      timeoutMs: 30,
      fetcher: stalledFetch,
    });

    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    const pending = await getPendingSubmissions(MEMBER_ID);
    expect(pending).toHaveLength(1);
    expect(pending[0].syncStatus).toBe("failed");
    expect(pending[0].permanentFailure).toBe(false);
    expect(pending[0].lastError).toContain("تاخیر");
  });

  it("sets authExpired on 401 without discarding pending entries", async () => {
    await enqueueLocalSubmission({
      memberId: MEMBER_ID,
      missionId: MISSION_ID,
      quantity: 99,
    });

    const unauthorizedFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: "" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });

    const result = await runPendingSync({
      memberId: MEMBER_ID,
      force: true,
      fetcher: unauthorizedFetch,
    });

    expect(result.authExpired).toBe(true);
    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    const pending = await getPendingSubmissions(MEMBER_ID);
    expect(pending).toHaveLength(1);
    expect(pending[0].permanentFailure).toBe(false);
    expect(pending[0].lastError).toContain("سیشن ختم");
  });
});
