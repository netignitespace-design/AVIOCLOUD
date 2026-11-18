-- Reconciled source filename for existing production migration 20261117010400 (0018_index_foreign_key_columns).
-- This file records an already-applied migration; do not replay it against production.
-- AVIO CLOUD — Migration 0018: index foreign-key columns used for joins and parent-row maintenance.
-- Supabase performance advisor identified these referencing columns as lacking
-- a covering index. CREATE INDEX IF NOT EXISTS makes this safe to re-run.
-- Existing rows and foreign-key definitions are not changed.

CREATE INDEX IF NOT EXISTS idx_affiliate_applications_reviewed_by
  ON public.affiliate_applications (reviewed_by);

CREATE INDEX IF NOT EXISTS idx_affiliate_commission_reversals_applied_to_payout_id
  ON public.affiliate_commission_reversals (applied_to_payout_id);

CREATE INDEX IF NOT EXISTS idx_affiliate_commission_reversals_created_by
  ON public.affiliate_commission_reversals (created_by);

CREATE INDEX IF NOT EXISTS idx_affiliate_commission_reversals_invoice_id
  ON public.affiliate_commission_reversals (invoice_id);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_invoice_id
  ON public.affiliate_commissions (invoice_id);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_referral_id
  ON public.affiliate_commissions (referral_id);

CREATE INDEX IF NOT EXISTS idx_affiliate_payouts_processed_by
  ON public.affiliate_payouts (processed_by);

CREATE INDEX IF NOT EXISTS idx_checkout_sessions_client_id
  ON public.checkout_sessions (client_id);

CREATE INDEX IF NOT EXISTS idx_client_invitations_created_by
  ON public.client_invitations (created_by);

CREATE INDEX IF NOT EXISTS idx_company_settings_updated_by
  ON public.company_settings (updated_by);

CREATE INDEX IF NOT EXISTS idx_crm_followups_completed_by
  ON public.crm_followups (completed_by);

CREATE INDEX IF NOT EXISTS idx_crm_followups_created_by
  ON public.crm_followups (created_by);

CREATE INDEX IF NOT EXISTS idx_crm_stage_history_changed_by
  ON public.crm_stage_history (changed_by);

CREATE INDEX IF NOT EXISTS idx_direct_orders_package_id
  ON public.direct_orders (package_id);

CREATE INDEX IF NOT EXISTS idx_invoices_order_id
  ON public.invoices (order_id);

CREATE INDEX IF NOT EXISTS idx_project_deliverables_approved_by
  ON public.project_deliverables (approved_by);
