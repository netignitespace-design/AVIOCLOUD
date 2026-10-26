-- ====================================================================
-- AVIO CLOUD — Design & Custom Development Inquiries Migration
-- Version: 20261024000002_design_service_leads.sql
-- Description: Extends public.management_leads with lead_type column
--              to distinctly classify Design/Project leads vs Management leads,
--              ensuring seamless CRM segregation while reusing existing infrastructure.
-- ====================================================================

ALTER TABLE public.management_leads 
ADD COLUMN IF NOT EXISTS lead_type TEXT NOT NULL DEFAULT 'management';

CREATE INDEX IF NOT EXISTS idx_management_leads_lead_type ON public.management_leads(lead_type);
