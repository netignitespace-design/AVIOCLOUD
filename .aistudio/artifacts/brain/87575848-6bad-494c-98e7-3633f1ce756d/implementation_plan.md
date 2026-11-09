# AVIO CLOUD — Platform Audit & Full Connectivity Execution Plan

## Objective
Perform a comprehensive audit of all admin and client portal functions, ensuring 100% database connectivity, zero mock or hardcoded data, and complete operational readiness across all modules.

---

## Phase 1: Admin Overview & Metric Card Streamlining
- **Action**: Remove the "Live Websites" card from the Admin Overview dashboard (`/src/admin/AdminOverview.tsx`).
- **Layout Adjustments**: Adjust the metric card grid from 6 columns to 5 columns (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`).
- **Database Verification**: Ensure Active Clients, Active Projects, Support Requests, Tasks Due Soon, and Outstanding Invoices read directly from authoritative database queries (`getAdminOverview` / Supabase).

## Phase 2: CRM & Sales Pipeline Audit
- **Action**: Audit `AdminLeads.tsx`, `LeadDetailView.tsx`, and CRM backend endpoints (`/api/portal/admin/crm/*`).
- **Connectivity**: Verify that stage transitions, client conversions, follow-ups, and internal notes persist correctly to Supabase / `dbManager`.

## Phase 3: Client Accounts & Services Audit
- **Action**: Verify `AdminClients.tsx`, `ClientDetailView.tsx`, and `AdminWebsites.tsx`.
- **Connectivity**: Ensure client creation, managed hosting association, and domain tracking update in real-time.

## Phase 4: Finance, Invoicing & Yoco Gateways Audit
- **Action**: Audit `AdminBilling.tsx`, `InvoiceBuilderModal.tsx`, `AdminPaymentSettings.tsx`.
- **Connectivity**: Verify sequential invoice numbering, VAT calculations, manual EFT receipts, and live Yoco production key storage.

## Phase 5: Support Desk & Project Management Audit
- **Action**: Audit `AdminSupport.tsx`, `AdminProjects.tsx`, `PortalSupport.tsx`, and `PortalProjects.tsx`.
- **Connectivity**: Ensure ticket replies, status changes, and milestone sign-offs update database records immediately.
