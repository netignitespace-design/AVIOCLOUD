-- ====================================================================
-- AVIO CLOUD — General Contact Enquiries Migration
-- Version: 20261024000003_general_contact_enquiries.sql
-- Description: Makes phone optional in public.management_leads to
--              support general contact enquiries without requiring phone numbers.
-- ====================================================================

ALTER TABLE public.management_leads 
ALTER COLUMN phone DROP NOT NULL;
