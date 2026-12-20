import Dexie, { type Table } from "dexie";
import type { MemberDashboardSummary, MissionAggregate, RecitationEntry } from "@/lib/types";

export type LocalSyncStatus = "pending" | "syncing" | "failed";

export interface PendingSubmissionRecord {
  clientSubmissionId: string; // Primary key (globally unique UUID generated at submission time)
  memberId: string;
  missionId: string;
  quantity: number;
  clientSubmittedAt: string;
  syncStatus: LocalSyncStatus;
  retryCount: number;
  nextRetryAt: number; // epoch ms
  lastError: string | null;
  permanentFailure: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SyncedEntryRecord extends RecitationEntry {
  memberId: string;
  syncedAt: number;
}

export interface CachedSnapshotRecord {
  key: "public_aggregate" | "member_summary";
  payload: MissionAggregate | MemberDashboardSummary;
  savedAt: number;
}

export interface SyncMetaRecord {
  key: string;
  value: string;
  updatedAt: number;
}

export class DuroodOfflineDB extends Dexie {
  pendingSubmissions!: Table<PendingSubmissionRecord, string>;
  syncedHistory!: Table<SyncedEntryRecord, string>;
  cachedSnapshots!: Table<CachedSnapshotRecord, string>;
  syncMeta!: Table<SyncMetaRecord, string>;

  constructor() {
    super("durood_shareef_mission_db_v1");

    this.version(1).stores({
      pendingSubmissions: "clientSubmissionId, memberId, missionId, syncStatus, nextRetryAt, createdAt",
      syncedHistory: "client_submission_id, id, memberId, mission_id, server_created_at",
      cachedSnapshots: "key",
      syncMeta: "key",
    });
  }
}

let dbInstance: DuroodOfflineDB | null = null;

export function getOfflineDb(): DuroodOfflineDB {
  if (!dbInstance) {
    dbInstance = new DuroodOfflineDB();
  }
  return dbInstance;
}

export function resetOfflineDbForTests(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
