-- ====================================================================
-- AVIO CLOUD — Migration 0012: Seed Managed Hosting Enterprise Package
-- Aligns public.service_packages with the public onboarding tiers
-- ('hosting-essential', 'hosting-plus', 'hosting-enterprise') so
-- direct_orders.package_id and management_services.package_id foreign
-- keys succeed for Systems Management / Enterprise onboarding.
--
-- IMPORTANT: DO NOT EXECUTE AUTOMATICALLY. Review before applying manually.
-- ====================================================================

BEGIN;

INSERT INTO public.service_packages (
    id,
    name,
    category,
    description,
    subtotal_cents,
    vat_rate,
    total_cents,
    billing_interval,
    features,
    is_active,
    display_order
) VALUES (
    'hosting-enterprise',
    'Managed Hosting Enterprise',
    'hosting',
    'Tailored infrastructure care for custom applications, internal platforms, APIs, and dedicated instances.',
    500000, -- R5,000.00 ex VAT
    15.00,
    575000, -- R5,750.00 incl 15% VAT
    'monthly',
    '["Dedicated server resources & custom environments", "Database health monitoring & automated failovers", "Performance tuning & infrastructure engineering", "Direct WhatsApp emergency operations channel"]'::jsonb,
    true,
    3
)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    description = EXCLUDED.description,
    subtotal_cents = EXCLUDED.subtotal_cents,
    vat_rate = EXCLUDED.vat_rate,
    total_cents = EXCLUDED.total_cents,
    billing_interval = EXCLUDED.billing_interval,
    features = EXCLUDED.features,
    is_active = EXCLUDED.is_active,
    updated_at = timezone('utc'::text, now());

COMMIT;
