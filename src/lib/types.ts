export type MissionStatus = "active" | "paused" | "completed";
export type MemberStatus = "active" | "suspended";
export type EntryType = "submission" | "reversal" | "adjustment";
export type EntryStatus = "accepted" | "reversed";
export type CorrectionRequestType = "reverse" | "adjust";
export type CorrectionStatus = "pending" | "approved" | "rejected";

export interface MissionAggregate {
  mission_id: string;
  slug: string;
  title: string;
  description: string;
  durood_text_ar: string;
  target_count: string;
  status: MissionStatus;
  total_completed: string;
  remaining_count: string;
  over_completed_by: string;
  progress_percent: number;
  actual_progress_percent: number;
  updated_at: string;
  server_time: string;
}

export interface MemberProfile {
  id: string;
  display_name: string;
  recovery_code_hint: string;
  status: MemberStatus;
  created_at: string;
}

export interface MemberDashboardSummary {
  member: MemberProfile;
  aggregate: MissionAggregate;
  personal_total: string;
  pending_corrections: number;
  server_time: string;
}

export interface RecitationEntry {
  id: string;
  client_submission_id: string;
  mission_id: string;
  quantity: string;
  entry_type: EntryType;
  status: EntryStatus;
  reversed_entry_id?: string | null;
  reason?: string | null;
  client_submitted_at: string;
  server_created_at: string;
}

export interface SubmitRecitationResponse {
  accepted: boolean;
  duplicate: boolean;
  entry: RecitationEntry;
  personal_total: string;
  aggregate: MissionAggregate;
}

export interface CorrectionRequestItem {
  id: string;
  member_id: string;
  entry_id: string;
  request_type: CorrectionRequestType;
  requested_quantity: string | null;
  reason: string;
  status: CorrectionStatus;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  entry_quantity?: string;
  member_name?: string;
}

export interface AdminMemberStat {
  member_id: string;
  display_name: string;
  status: MemberStatus;
  total_recitations: string;
  accepted_entries_count: number;
  reversed_entries_count: number;
  last_submission_at: string | null;
  created_at: string;
}

export interface AdminDatewiseRow {
  report_date: string;
  net_quantity: string;
  submissions_count: number;
  reversals_count: number;
  unique_members: number;
}

export interface AdminAuditLog {
  id: string;
  actor_id: string | null;
  actor_role: "admin" | "member" | "system";
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type SyncState =
  | "online"
  | "offline"
  | "pending"
  | "syncing"
  | "synced"
  | "failed";

export type ReflectionCategory = "ayah" | "hadith" | "quote";

export interface DailyReflection {
  id: string;
  category: ReflectionCategory;
  publish_date: string;
  title: string | null;
  arabic_text: string | null;
  urdu_text: string;
  reference: string | null;
  is_published: boolean;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface DailyReflectionsPayload {
  date: string;
  items: DailyReflection[];
}
