-- Reconciled source filename for existing production migration 20261117011143 (0019_remove_unneeded_security_definer).
-- This file records an already-applied migration; do not replay it against production.
-- AVIO CLOUD — Migration 0019: remove SECURITY DEFINER from pure/read-through helpers.
-- These functions do not require elevated table privileges:
--   * get_effective_vat_rate_bps delegates to the separately reviewed,
--     intentionally public get_effective_tax_policy() function.
--   * round_mul_div_half_up_bigint performs pure numeric arithmetic only.
-- Keep the existing function signatures, bodies, search_path settings, and grants.
-- This reduces unnecessary execution privilege without changing API behaviour.

ALTER FUNCTION public.get_effective_vat_rate_bps(date) SECURITY INVOKER;
ALTER FUNCTION public.round_mul_div_half_up_bigint(numeric, numeric, numeric) SECURITY INVOKER;
