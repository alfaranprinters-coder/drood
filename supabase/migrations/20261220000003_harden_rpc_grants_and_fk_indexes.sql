-- =============================================================================
-- Migration 00003: Harden anon RPC grants & add covering FK indexes
-- =============================================================================

REVOKE EXECUTE ON FUNCTION public.get_member_dashboard_summary(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.submit_recitation(uuid, uuid, bigint, timestamptz) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_active_admin(uuid) FROM anon;

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_corrections_adjustment_entry_id ON public.correction_requests(adjustment_entry_id);
CREATE INDEX IF NOT EXISTS idx_corrections_reversal_entry_id ON public.correction_requests(reversal_entry_id);
CREATE INDEX IF NOT EXISTS idx_corrections_reviewed_by ON public.correction_requests(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_missions_updated_by ON public.missions(updated_by);
CREATE INDEX IF NOT EXISTS idx_recitation_created_by ON public.recitation_entries(created_by);
