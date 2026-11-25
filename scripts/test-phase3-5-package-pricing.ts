process.env.NODE_ENV = 'test';

import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AddressInfo } from 'node:net';
import { createExpressApp } from '../server/app.js';
import { calculateNextRenewalDate } from '../shared/billingDates.js';
import { setSupabaseAdminOverrideForTests } from '../server/supabase.js';
import {
  calculatePackageFinancials,
  calculateVatCents,
  parseVatBasisPoints,
  createServicePackageInSupabase,
  updateServicePackageInSupabase,
  deleteServicePackageInSupabase,
} from '../server/packagesService.js';
import { PackageActionConfirmModal } from '../src/admin/components/PackageActionConfirmModal.js';
import {
  createDeletePendingAction,
  canDismissPendingAction,
  executePackagePendingAction,
  type PackagePendingAction,
  type PackageActionNotice,
} from '../src/admin/packagePricingActions.js';

let passed = 0;
let failed = 0;

function check(condition: boolean, name: string, detail?: string) {
  if (condition) {
    console.log(`  [PASS] ${name}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CANONICAL_COLUMNS: Record<string, Set<string>> = {
  client_profiles: new Set([
    'id', 'user_id', 'business_name', 'contact_name', 'email', 'phone',
    'vat_number', 'billing_address', 'status', 'currency', 'created_at', 'updated_at',
  ]),
  service_packages: new Set([
    'id', 'name', 'category', 'description', 'subtotal_cents', 'vat_rate',
    'total_cents', 'billing_interval', 'features', 'is_active', 'display_order',
    'created_at', 'updated_at',
  ]),
  invoices: new Set([
    'id', 'client_id', 'order_id', 'invoice_number', 'subtotal_cents', 'vat_rate',
    'vat_rate_bps', 'vat_enabled', 'tax_snapshot', 'supersedes_invoice_id', 'superseded_by_invoice_id',
    'vat_cents', 'total_cents', 'remaining_balance_cents', 'currency', 'status',
    'issue_date', 'due_date', 'paid_at', 'payment_method', 'banking_details',
    'metadata', 'service_id', 'billing_period', 'created_at', 'updated_at',
  ]),
  service_payment_authorizations: new Set([
    'id', 'service_id', 'client_id', 'provider', 'authorization_code_encrypted', 'customer_code',
    'customer_email', 'authorization_signature', 'card_brand', 'card_type', 'card_last4',
    'exp_month', 'exp_year', 'authorized_amount_cents', 'currency', 'status', 'consented_at',
    'consent_version', 'last_used_at', 'created_at', 'updated_at',
  ]),
  recurring_payment_attempts: new Set([
    'id', 'service_id', 'invoice_id', 'authorization_id', 'attempt_number', 'idempotency_key',
    'gateway_reference', 'amount_cents', 'currency', 'status', 'attempted_at', 'next_retry_at',
    'completed_at', 'failure_code', 'failure_message', 'provider_response', 'created_at', 'updated_at',
  ]),
  invoice_items: new Set([
    'id', 'invoice_id', 'description', 'quantity', 'unit_price_cents', 'amount_cents', 'created_at',
  ]),
  direct_orders: new Set([
    'id', 'client_id', 'package_id', 'package_name', 'package_price_cents', 'billing_interval',
    'business_name', 'contact_name', 'contact_email', 'contact_phone', 'website_url',
    'notes', 'status', 'invoice_id', 'created_at', 'updated_at',
  ]),
  checkout_sessions: new Set([
    'id', 'session_reference', 'client_id', 'order_id', 'invoice_id', 'amount_cents',
    'currency', 'status', 'authorization_url', 'expires_at', 'metadata', 'created_at', 'updated_at',
  ]),
  payments: new Set([
    'id', 'invoice_id', 'client_id', 'amount_cents', 'allocated_vat_cents', 'currency', 'gateway',
    'gateway_reference', 'gateway_channel', 'payment_status', 'paid_at', 'raw_payload', 'created_at',
  ]),
  management_services: new Set([
    'id', 'client_id', 'package_id', 'service_type', 'service_status', 'agreed_price_cents',
    'package_price_cents', 'billing_interval', 'billing_frequency', 'domain', 'start_date',
    'next_renewal_date', 'metadata', 'created_at', 'updated_at',
  ]),
  client_invitations: new Set([
    'id', 'client_id', 'email', 'invitation_token', 'status', 'expires_at', 'accepted_at', 'created_by', 'created_at',
  ]),
  audit_logs: new Set([
    'id', 'actor_id', 'actor_name', 'actor_role', 'category', 'target_type', 'target_id',
    'action', 'description', 'metadata', 'ip_address', 'created_at',
  ]),
  admin_users: new Set([
    'id', 'user_id', 'email', 'full_name', 'role', 'is_active', 'last_login_at', 'created_at', 'updated_at',
  ]),
  company_settings: new Set([
    'id', 'company_name', 'legal_entity_name', 'company_registration_number', 'vat_enabled',
    'vat_registration_number', 'vat_effective_date', 'default_vat_rate_bps', 'default_currency',
    'support_phone', 'support_email', 'billing_email', 'website_url', 'physical_address',
    'postal_address', 'bank_name', 'bank_account_holder', 'bank_account_number', 'bank_branch_code',
    'bank_account_type', 'invoice_prefix', 'default_payment_terms', 'default_invoice_notes',
    'created_at', 'updated_at', 'updated_by',
  ]),
  notifications: new Set([
    'id', 'user_id', 'client_id', 'affiliate_id', 'role', 'type', 'title', 'message', 'link', 'is_read', 'created_at',
  ]),
};

function createCanonicalSupabaseMock() {
  const nowIso = '2026-10-01T10:00:00.000Z';
  const adminAuthUserId = '11111111-1111-4111-8111-111111111111';
  const adminUserRowId = 'aaaa1111-2222-4333-8444-555566667777';
  const inactiveAdminRowId = 'bbbb1111-2222-4333-8444-555566667777';
  const inactiveAdminAuthId = 'cccccccc-1111-4111-8111-111111111111';
  const unlinkedAdminRowId = 'dddd1111-2222-4333-8444-555566667777';
  const existingClientId = '44444444-4444-4444-8444-444444444444';
  const legacySubscriptionId = '22222222-2222-4222-8222-222222222222';
  const customBuildInvoiceId = '33333333-3333-4333-8333-333333333333';

  const state: Record<string, any[]> = {
    auth_users: [
      { id: adminAuthUserId, email: 'kay@aviocloud.space' },
      { id: inactiveAdminAuthId, email: 'inactive_admin@aviocloud.co.za' },
    ],
    admin_users: [
      {
        id: adminUserRowId,
        user_id: adminAuthUserId,
        email: 'kay@aviocloud.space',
        full_name: 'AVIO Cloud Operations',
        role: 'super_admin',
        is_active: true,
        last_login_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: inactiveAdminRowId,
        user_id: inactiveAdminAuthId,
        email: 'inactive_admin@aviocloud.co.za',
        full_name: 'Inactive Administrator',
        role: 'admin',
        is_active: false,
        last_login_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: unlinkedAdminRowId,
        user_id: null,
        email: 'unlinked_admin@aviocloud.co.za',
        full_name: 'Unlinked Admin',
        role: 'admin',
        is_active: true,
        last_login_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    service_packages: [
      {
        id: 'hosting-essential',
        name: 'Managed Hosting Essential',
        category: 'hosting',
        description: 'High-speed cloud hosting environment, automated SSL, offsite backups.',
        subtotal_cents: 20000,
        vat_rate: 15,
        total_cents: 23000,
        billing_interval: 'monthly',
        features: ['Fast NVMe hosting', 'Automated SSL', 'Daily backups'],
        is_active: true,
        display_order: 1,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'hosting-plus',
        name: 'Managed Hosting Plus (Website Care)',
        category: 'care',
        description: 'Managed hosting plus routine updates, content edits, and support.',
        subtotal_cents: 100000,
        vat_rate: 15,
        total_cents: 115000,
        billing_interval: 'monthly',
        features: ['Everything in Essential', 'Routine updates', 'Priority support'],
        is_active: true,
        display_order: 2,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'hosting-enterprise',
        name: 'Managed Hosting Enterprise',
        category: 'hosting',
        description: 'Tailored infrastructure care for custom platforms and APIs.',
        subtotal_cents: 500000,
        vat_rate: 15,
        total_cents: 575000,
        billing_interval: 'monthly',
        features: ['Dedicated resources', 'DB monitoring', 'Emergency SLA'],
        is_active: true,
        display_order: 3,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'custom-build',
        name: 'Custom Cloud Application & Engineering',
        category: 'custom',
        description: 'Bespoke cloud architecture and custom web applications.',
        subtotal_cents: 500000,
        vat_rate: 15,
        total_cents: 575000,
        billing_interval: 'once_off',
        features: ['Bespoke architecture', 'API integration'],
        is_active: true,
        display_order: 4,
        created_at: nowIso,
        updated_at: nowIso,
      },
      {
        id: 'legacy-archive-pkg',
        name: 'Legacy Archived Plan',
        category: 'hosting',
        description: 'Retired plan hidden from public checkout.',
        subtotal_cents: 15000,
        vat_rate: 15,
        total_cents: 17250,
        billing_interval: 'monthly',
        features: ['Legacy tier'],
        is_active: false,
        display_order: 99,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    client_profiles: [
      {
        id: existingClientId,
        user_id: null,
        business_name: 'Legacy Partner Corp',
        contact_name: 'Sarah Mokoena',
        email: 'sarah@legacypartner.co.za',
        phone: '+27 82 555 0101',
        status: 'active',
        currency: 'ZAR',
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    management_services: [
      {
        id: legacySubscriptionId,
        client_id: existingClientId,
        package_id: 'hosting-essential',
        service_type: 'Managed Hosting Essential',
        service_status: 'active',
        agreed_price_cents: 20000,
        package_price_cents: 20000,
        billing_interval: 'monthly',
        billing_frequency: 'monthly',
        domain: 'legacypartner.co.za',
        start_date: '2026-01-01',
        next_renewal_date: '2026-11-01',
        metadata: {},
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    invoices: [
      {
        id: customBuildInvoiceId,
        client_id: existingClientId,
        order_id: null,
        invoice_number: 'INV-2026-0001',
        service_id: null,
        billing_period: null,
        subtotal_cents: 500000,
        vat_rate: 15,
        vat_cents: 75000,
        total_cents: 575000,
        remaining_balance_cents: 575000,
        currency: 'ZAR',
        status: 'issued',
        issue_date: '2026-09-01',
        due_date: '2026-09-08',
        metadata: { packageIds: ['custom-build'] },
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    service_payment_authorizations: [],
    recurring_payment_attempts: [],
    invoice_items: [
      {
        id: crypto.randomUUID(),
        invoice_id: customBuildInvoiceId,
        description: 'Custom Cloud Application & Engineering',
        quantity: 1,
        unit_price_cents: 500000,
        amount_cents: 500000,
        created_at: nowIso,
      },
    ],
    direct_orders: [],
    checkout_sessions: [],
    payments: [],
    client_invitations: [],
    affiliates: [],
    affiliate_referrals: [],
    affiliate_commissions: [],
    audit_logs: [],
    notifications: [],
    company_settings: [
      {
        id: 1,
        company_name: 'AVIO CLOUD',
        legal_entity_name: null,
        company_registration_number: null,
        vat_enabled: true,
        vat_registration_number: '4999999999',
        vat_effective_date: '2020-01-01',
        default_vat_rate_bps: 1500,
        default_currency: 'ZAR',
        support_phone: '0692410916',
        support_email: 'hello@aviocloud.space',
        billing_email: null,
        website_url: null,
        physical_address: null,
        postal_address: null,
        bank_name: null,
        bank_account_holder: null,
        bank_account_number: null,
        bank_branch_code: null,
        bank_account_type: null,
        invoice_prefix: 'INV',
        default_payment_terms: 'Due on Receipt',
        default_invoice_notes: null,
        created_at: nowIso,
        updated_at: nowIso,
        updated_by: null,
      },
    ],
  };

  function validateColumns(table: string, row: Record<string, any>): { code: string; message: string } | null {
    const allowed = CANONICAL_COLUMNS[table];
    if (!allowed) return null;
    for (const key of Object.keys(row)) {
      if (!allowed.has(key)) {
        return {
          code: 'PGRST204',
          message: `Could not find the '${key}' column of '${table}' in the schema cache`,
        };
      }
    }
    return null;
  }

  function validateAndInsert(table: string, payload: Record<string, any>) {
    const colErr = validateColumns(table, payload);
    if (colErr) return { data: null, error: colErr };

    const ts = new Date().toISOString();
    const row: Record<string, any> = {
      ...(table === 'service_packages' ? {} : { id: crypto.randomUUID() }),
      created_at: ts,
      updated_at: ts,
      ...payload,
    };

    if (table === 'service_packages') {
      if (!row.id || !row.name || !row.category || !row.description) {
        return { data: null, error: { code: '23502', message: 'null value in service_packages violates not-null constraint' } };
      }
      if (!['hosting', 'care', 'design', 'custom'].includes(row.category)) {
        return { data: null, error: { code: '23514', message: 'violates service_packages_category_check' } };
      }
      if (!['monthly', 'annual', 'once_off'].includes(row.billing_interval)) {
        return { data: null, error: { code: '23514', message: 'violates service_packages_billing_interval_check' } };
      }
      if (state.service_packages.some((p) => p.id === row.id)) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "service_packages_pkey"' } };
      }
    }

    if (table === 'invoices') {
      if (!row.client_id || !UUID_REGEX.test(row.client_id)) {
        return { data: null, error: { code: '23502', message: 'null value in column "client_id" of invoices' } };
      }
      if (!['draft', 'issued', 'paid', 'overdue', 'cancelled', 'refunded'].includes(row.status)) {
        return { data: null, error: { code: '23514', message: `violates invoices_status_check (got "${row.status}")` } };
      }
    }

    if (table === 'direct_orders') {
      if (!row.package_id || !state.service_packages.some((p) => p.id === row.package_id)) {
        return { data: null, error: { code: '23503', message: 'violates direct_orders_package_id_fkey' } };
      }
    }

    if (table === 'management_services') {
      if (row.package_id && !state.service_packages.some((p) => p.id === row.package_id)) {
        return { data: null, error: { code: '23503', message: 'violates management_services_package_id_fkey' } };
      }
      if (!['monthly', 'annual', 'quarterly'].includes(row.billing_interval)) {
        return { data: null, error: { code: '23514', message: `violates management_services_billing_interval_check (got "${row.billing_interval}")` } };
      }
    }

    if (table === 'audit_logs') {
      delete row.updated_at;
      // Enforce real PostgreSQL FK constraint:
      // audit_logs.actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL
      if (row.actor_id !== null && row.actor_id !== undefined) {
        if (!UUID_REGEX.test(String(row.actor_id))) {
          return {
            data: null,
            error: {
              code: '22P02',
              message: `invalid input syntax for type uuid: "${row.actor_id}"`,
            },
          };
        }
        if (!state.auth_users.some((u) => u.id === row.actor_id)) {
          return {
            data: null,
            error: {
              code: '23503',
              message: 'insert or update on table "audit_logs" violates foreign key constraint "audit_logs_actor_id_fkey"',
            },
          };
        }
      }
    }

    if (!state[table]) state[table] = [];
    state[table].push(row);
    return { data: row, error: null };
  }

  function validateAndUpdate(table: string, patch: Record<string, any>, matched: any[]) {
    const colErr = validateColumns(table, patch);
    if (colErr) return { data: null, error: colErr };

    for (const r of matched) {
      if (table === 'service_packages') {
        if (patch.category && !['hosting', 'care', 'design', 'custom'].includes(patch.category)) {
          return { data: null, error: { code: '23514', message: 'violates service_packages_category_check' } };
        }
        if (patch.billing_interval && !['monthly', 'annual', 'once_off'].includes(patch.billing_interval)) {
          return { data: null, error: { code: '23514', message: 'violates service_packages_billing_interval_check' } };
        }
      }
      Object.assign(r, patch);
    }
    return { data: matched, error: null };
  }

  const client: any = {
    from: (table: string) => {
      const filters: Array<(r: any) => boolean> = [];
      let selectOpts: any = null;
      let selectCols = '*';
      const orderSpecs: Array<{ col: string; ascending: boolean }> = [];
      let limitVal: number | null = null;
      let pendingOp: 'select' | 'insert' | 'update' | 'delete' = 'select';
      let opPayload: any = null;

      const execute = async (): Promise<{ data: any; error: any; count?: number }> => {
        const rows = state[table] || [];

        if (pendingOp === 'insert') {
          const items = Array.isArray(opPayload) ? opPayload : [opPayload];
          const inserted: any[] = [];
          for (const item of items) {
            const res = validateAndInsert(table, item);
            if (res.error) return { data: null, error: res.error };
            inserted.push(res.data);
          }
          return { data: Array.isArray(opPayload) ? inserted : inserted[0], error: null };
        }

        const matched = rows.filter((r) => filters.every((fn) => fn(r)));

        if (pendingOp === 'update') {
          const res = validateAndUpdate(table, opPayload, matched);
          if (res.error) return { data: null, error: res.error };
          return { data: res.data, error: null };
        }

        if (pendingOp === 'delete') {
          if (table === 'service_packages') {
            for (const target of matched) {
              const usedInServices = state.management_services.some((s) => s.package_id === target.id);
              const usedInOrders = state.direct_orders.some((o) => o.package_id === target.id);
              if (usedInServices || usedInOrders) {
                return {
                  data: null,
                  error: {
                    code: '23503',
                    message: 'update or delete on table "service_packages" violates foreign key constraint',
                  },
                };
              }
            }
          }
          state[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
          return { data: matched, error: null };
        }

        if (selectOpts?.count === 'exact' && selectOpts?.head) {
          return { data: null, error: null, count: matched.length };
        }

        let result = [...matched];
        if (orderSpecs.length > 0) {
          result.sort((a, b) => {
            for (const spec of orderSpecs) {
              if (a[spec.col] === b[spec.col]) continue;
              return spec.ascending
                ? a[spec.col] > b[spec.col] ? 1 : -1
                : a[spec.col] < b[spec.col] ? 1 : -1;
            }
            return 0;
          });
        }
        if (limitVal !== null) {
          result = result.slice(0, limitVal);
        }

        if (table === 'invoices' && selectCols.includes('client_profiles')) {
          result = result.map((inv) => ({
            ...inv,
            client_profiles: state.client_profiles.find((c) => c.id === inv.client_id) || null,
            invoice_items: state.invoice_items.filter((it) => it.invoice_id === inv.id),
          }));
        }

        return { data: result, error: null };
      };

      const qb: any = {
        select: (cols = '*', opts?: any) => {
          selectCols = cols;
          if (opts) selectOpts = opts;
          return qb;
        },
        insert: (data: any) => {
          pendingOp = 'insert';
          opPayload = data;
          return qb;
        },
        update: (patch: any) => {
          pendingOp = 'update';
          opPayload = patch;
          return qb;
        },
        delete: () => {
          pendingOp = 'delete';
          return qb;
        },
        eq: (col: string, val: any) => {
          filters.push((r) => r[col] === val);
          return qb;
        },
        ilike: (col: string, pattern: string) => {
          const unescaped = pattern.replace(/\\(.)/g, '$1').toLowerCase();
          filters.push((r) => String(r[col] || '').toLowerCase() === unescaped);
          return qb;
        },
        gt: (col: string, val: any) => {
          filters.push((r) => String(r[col] || '') > String(val));
          return qb;
        },
        contains: (col: string, obj: Record<string, any>) => {
          filters.push((r) => {
            const target = r[col] || {};
            return Object.entries(obj).every(([k, v]) => target[k] === v);
          });
          return qb;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orderSpecs.push({ col, ascending: opts?.ascending !== false });
          return qb;
        },
        limit: (n: number) => {
          limitVal = n;
          return qb;
        },
        maybeSingle: async () => {
          const res = await execute();
          if (res.error) return { data: null, error: res.error };
          const row = Array.isArray(res.data) ? res.data[0] || null : res.data || null;
          return { data: row, error: null };
        },
        single: async () => {
          const res = await execute();
          if (res.error) return { data: null, error: res.error };
          const row = Array.isArray(res.data) ? res.data[0] || null : res.data || null;
          return row ? { data: row, error: null } : { data: null, error: { code: 'PGRST116', message: 'Row not found' } };
        },
        then: (resolve: any, reject: any) => execute().then(resolve, reject),
      };

      return qb;
    },
  };

  return {
    client,
    state,
    adminAuthUserId,
    adminUserRowId,
    inactiveAdminRowId,
    unlinkedAdminRowId,
    existingClientId,
    legacySubscriptionId,
    customBuildInvoiceId,
  };
}

async function runTests() {
  console.log('\n============================================================');
  console.log('AVIO CLOUD Phase 3.5: Service & Package Pricing Manager Tests');
  console.log('============================================================\n');

  // -------------------------------------------------------------------------
  // 1. Unit Tests: Integer Cents & Basis Points VAT Calculations
  // -------------------------------------------------------------------------
  console.log('1. Pure Integer-Cents & VAT Basis-Points Math');
  check(parseVatBasisPoints(15) === 1500, 'parseVatBasisPoints(15) === 1500');
  check(parseVatBasisPoints(15.5) === 1550, 'parseVatBasisPoints(15.5) === 1550');
  check(parseVatBasisPoints(0) === 0, 'parseVatBasisPoints(0) === 0');
  check(calculateVatCents(19999, 15) === 3000, 'calculateVatCents(19999, 15) === 3000');
  const fin = calculatePackageFinancials(100000, 15);
  check(
    fin.subtotalCents === 100000 && fin.vatCents === 15000 && fin.totalCents === 115000,
    'calculatePackageFinancials(100000, 15) -> 115000 exact'
  );
  const finZero = calculatePackageFinancials(25000, 0);
  check(
    finZero.vatCents === 0 && finZero.totalCents === 25000,
    'calculatePackageFinancials(25000, 0) -> 0 VAT exempt exact'
  );
  const finHalfPct = calculatePackageFinancials(100000, 15.5);
  check(
    finHalfPct.vatCents === 15500 && finHalfPct.totalCents === 115500,
    'calculatePackageFinancials(100000, 15.5) -> 115500 exact'
  );

  // Boot real Express server over loopback ephemeral port
  const originalFetch = globalThis.fetch;
  let lastPaystackInitAmountKobo: number | null = null;
  let lastPaystackInitReference: string | null = null;

  const mock = createCanonicalSupabaseMock();
  setSupabaseAdminOverrideForTests(null);

  const app = createExpressApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  // Intercept Paystack outbound calls only while letting localhost API calls through
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    if (url.startsWith('https://api.paystack.co/transaction/initialize')) {
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
      lastPaystackInitAmountKobo = Number(parsedBody.amount ?? 0);
      lastPaystackInitReference = parsedBody.reference || `AVIO_TEST_${Date.now()}`;
      return new Response(
        JSON.stringify({
          status: true,
          message: 'Authorization URL created',
          data: {
            authorization_url: `https://checkout.paystack.com/${lastPaystackInitReference}`,
            access_code: 'test_access_code',
            reference: lastPaystackInitReference,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    // -------------------------------------------------------------------------
    // 2. Fail-Closed 503 Behavior When Supabase Unavailable
    // -------------------------------------------------------------------------
    console.log('\n2. Fail-Closed 503 When Authoritative DB Unavailable');
    {
      const pub503 = await originalFetch(`${baseUrl}/api/services/packages`);
      check(pub503.status === 503, `GET /api/services/packages returns 503 when DB unavailable (got ${pub503.status})`);

      const adm503 = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      check(adm503.status === 503, `GET /api/portal/admin/packages returns 503 when DB unavailable (got ${adm503.status})`);
    }

    // Activate canonical Supabase mock
    setSupabaseAdminOverrideForTests(mock.client);

    // -------------------------------------------------------------------------
    // 3. RBAC & Authentication Enforcement
    // -------------------------------------------------------------------------
    console.log('\n3. Authentication & Admin RBAC Enforcement');
    {
      const unauthGet = await originalFetch(`${baseUrl}/api/portal/admin/packages`);
      check(unauthGet.status === 401, `Unauthenticated GET /api/portal/admin/packages rejected with 401 (got ${unauthGet.status})`);

      const unauthPost = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 'unauth-pkg', name: 'X', category: 'hosting', description: 'X', subtotalCents: 1000, vatRate: 15, billingInterval: 'monthly' }),
      });
      check(unauthPost.status === 401, `Unauthenticated POST /api/portal/admin/packages rejected with 401`);

      const clientForbidden = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        headers: { Authorization: 'Bearer test_auth_client' },
      });
      check(clientForbidden.status === 403, `Client token rejected on admin packages with 403 (got ${clientForbidden.status})`);

      const affForbidden = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        headers: { Authorization: 'Bearer test_affiliate_token_partner@test.com' },
      });
      check(affForbidden.status === 403, `Affiliate token rejected on admin packages with 403 (got ${affForbidden.status})`);

      const inactiveAdminForbidden = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        headers: { Authorization: 'Bearer test_auth_inactive_admin' },
      });
      check(inactiveAdminForbidden.status === 403, `Inactive admin token rejected with 403 (got ${inactiveAdminForbidden.status})`);

      const clientWriteForbidden = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-essential`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_client', 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotalCents: 1 }),
      });
      check(clientWriteForbidden.status === 403, `Client token rejected on PATCH /api/portal/admin/packages/:id with 403 (got ${clientWriteForbidden.status})`);

      const affWriteForbidden = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-essential`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_affiliate_token_partner@test.com' },
      });
      check(affWriteForbidden.status === 403, `Affiliate token rejected on DELETE /api/portal/admin/packages/:id with 403 (got ${affWriteForbidden.status})`);
    }

    // -------------------------------------------------------------------------
    // 4. Public Package Catalogue Endpoint
    // -------------------------------------------------------------------------
    console.log('\n4. Public GET /api/services/packages Filtering & Hygiene');
    {
      const pubRes = await originalFetch(`${baseUrl}/api/services/packages`);
      const pubJson = await pubRes.json();
      check(pubRes.status === 200 && pubJson.success === true, 'GET /api/services/packages returns 200');
      check(
        pubJson.packages.length === 4 && !pubJson.packages.some((p: any) => p.id === 'legacy-archive-pkg'),
        'Public catalogue returns only active packages and excludes inactive packages'
      );
      check(
        pubJson.packages.every((p: any) => !('referenceCounts' in p)),
        'Public catalogue strips internal referenceCounts metadata'
      );
      check(
        pubJson.packages[0]?.id === 'hosting-essential' && pubJson.packages[0]?.subtotalCents === 20000,
        'Public catalogue sorted by displayOrder with exact subtotalCents'
      );
    }

    // -------------------------------------------------------------------------
    // 5. Validation & Admin Package CRUD + Audit Trail
    // -------------------------------------------------------------------------
    console.log('\n5. Input Validation, CRUD Lifecycle & Immediate Public Sync');
    {
      const badFloatRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'bad-float',
          name: 'Bad Float',
          category: 'hosting',
          description: 'Invalid price type',
          subtotalCents: 199.5,
          vatRate: 15,
          billingInterval: 'monthly',
        }),
      });
      check(badFloatRes.status === 400, `Float subtotalCents rejected with 400 (got ${badFloatRes.status})`);

      const badVatRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'bad-vat',
          name: 'Bad VAT',
          category: 'hosting',
          description: 'Invalid VAT',
          subtotalCents: 10000,
          vatRate: 150,
          billingInterval: 'monthly',
        }),
      });
      check(badVatRes.status === 400, `Out-of-range vatRate > 100 rejected with 400 (got ${badVatRes.status})`);

      const badSlugRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'Invalid Slug!',
          name: 'Invalid Slug',
          category: 'hosting',
          description: 'Bad slug',
          subtotalCents: 10000,
          vatRate: 15,
          billingInterval: 'monthly',
        }),
      });
      check(badSlugRes.status === 400, `Invalid package slug rejected with 400 (got ${badSlugRes.status})`);

      // Create valid new package
      const createRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'hosting-pro',
          name: 'Managed Hosting Pro',
          category: 'hosting',
          description: 'Dedicated high-throughput managed cloud tier.',
          subtotalCents: 250000,
          vatRate: 15,
          billingInterval: 'monthly',
          features: ['Dedicated vCPU', 'Hourly Snapshots'],
          isActive: true,
          displayOrder: 5,
        }),
      });
      const createJson = await createRes.json();
      check(
        createRes.status === 201 && createJson.package?.totalCents === 287500,
        `Created hosting-pro (201) with exact totalCents=287500 (got ${createJson.package?.totalCents})`
      );

      // Duplicate slug rejection -> 409
      const dupRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'hosting-pro',
          name: 'Duplicate Hosting Pro',
          category: 'hosting',
          description: 'Duplicate',
          subtotalCents: 250000,
          vatRate: 15,
          billingInterval: 'monthly',
        }),
      });
      check(dupRes.status === 409, `Duplicate slug returns 409 Conflict (got ${dupRes.status})`);

      // Public API immediately exposes new package
      const pubAfterCreate = await (await originalFetch(`${baseUrl}/api/services/packages`)).json();
      check(
        pubAfterCreate.packages.some((p: any) => p.id === 'hosting-pro' && p.totalCents === 287500),
        'Newly created package appears immediately on GET /api/services/packages'
      );

      // Edit package name, description, and features via PATCH
      const patchMetaRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-pro`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Managed Hosting Pro v2',
          description: 'Upgraded dedicated NVMe cloud tier with continuous backups and SLA.',
          features: ['Dedicated vCPU', 'Hourly Snapshots', '24/7 Priority SLA', 'WAF Protection'],
        }),
      });
      const patchMetaJson = await patchMetaRes.json();
      check(
        patchMetaRes.status === 200 &&
          patchMetaJson.package?.name === 'Managed Hosting Pro v2' &&
          patchMetaJson.package?.description === 'Upgraded dedicated NVMe cloud tier with continuous backups and SLA.' &&
          Array.isArray(patchMetaJson.package?.features) &&
          patchMetaJson.package.features.length === 4 &&
          patchMetaJson.package.features.includes('WAF Protection'),
        'PATCH update persists edited package name, description, and features list'
      );

      // Update package pricing & interval via PUT (zero VAT)
      const putRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-pro`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subtotalCents: 19999,
          vatRate: 0,
          billingInterval: 'annual',
        }),
      });
      const putJson = await putRes.json();
      check(
        putRes.status === 200 &&
          putJson.package?.totalCents === 19999 &&
          putJson.package?.billingInterval === 'annual',
        'PUT update sets zero VAT & annual interval accurately'
      );

      // Deactivate hosting-pro
      const deactRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-pro/status`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      });
      const deactJson = await deactRes.json();
      check(deactRes.status === 200 && deactJson.package?.isActive === false, 'Deactivate status endpoint succeeds');

      const pubAfterDeact = await (await originalFetch(`${baseUrl}/api/services/packages`)).json();
      check(
        !pubAfterDeact.packages.some((p: any) => p.id === 'hosting-pro'),
        'Deactivated package immediately disappears from public GET /api/services/packages'
      );

      // Checkout referencing inactive package must be rejected cleanly
      const inactiveCheckoutRes = await originalFetch(`${baseUrl}/api/services/checkout-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: 'hosting-pro',
          fullName: 'Inactive Test',
          email: 'inactive.test@example.co.za',
          phone: '+27 83 111 2222',
        }),
      });
      check(
        inactiveCheckoutRes.status === 400,
        `Checkout for inactive package rejected cleanly (got ${inactiveCheckoutRes.status})`
      );

      // Invoice creation referencing inactive package must be rejected cleanly
      const inactiveInvRes = await originalFetch(`${baseUrl}/api/portal/admin/invoices`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: mock.existingClientId,
          items: [{ packageId: 'hosting-pro', quantity: 1 }],
          status: 'issued',
        }),
      });
      check(
        inactiveInvRes.status === 400,
        `Invoice creation referencing inactive package rejected cleanly with 400 (got ${inactiveInvRes.status})`
      );

      // Reactivate hosting-pro
      const reactRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-pro/status`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      check(reactRes.status === 200 && (await reactRes.json()).package?.isActive === true, 'Reactivation restores package');

      // Delete unreferenced package -> 200
      const delOkRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-pro`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      check(delOkRes.status === 200, `Deleting unreferenced package succeeds with 200 (got ${delOkRes.status})`);
    }

    // -------------------------------------------------------------------------
    // 6. Public Checkout + Paystack Init Live Sync & Historical Order Preservation
    // -------------------------------------------------------------------------
    console.log('\n6. Checkout & Paystack Live Pricing + Historical Invoice Integrity');
    {
      // Checkout #1 for hosting-plus @ R1,000 ex VAT (115000 incl VAT)
      const order1Res = await originalFetch(`${baseUrl}/api/services/checkout-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: 'hosting-plus',
          fullName: 'First Buyer',
          email: 'buyer1@example.co.za',
          phone: '+27 83 100 0001',
        }),
      });
      const order1Json = await order1Res.json();
      check(
        order1Res.status === 200 &&
          order1Json.invoice?.subtotalCents === 100000 &&
          order1Json.invoice?.totalAmountCents === 115000,
        `Checkout #1 uses current DB price 115000 incl VAT`
      );

      // Paystack init #1
      process.env.PAYSTACK_SECRET_KEY = 'sk_test_mock_phase35';
      process.env.PAYSTACK_PUBLIC_KEY = 'pk_test_mock_phase35';
      const psInit1 = await originalFetch(`${baseUrl}/api/services/paystack/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order1Json.order.id,
          invoiceId: order1Json.invoice.id,
          email: 'buyer1@example.co.za',
        }),
      });
      check(
        psInit1.status === 200 && lastPaystackInitAmountKobo === 115000,
        `Paystack init #1 sends live amount 115000 cents (got ${lastPaystackInitAmountKobo})`
      );

      // Admin updates hosting-plus price from R1,000 (100000) to R1,250 (125000) ex VAT (143750 incl VAT)
      const patchPlusRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-plus`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subtotalCents: 125000,
          vatRate: 15,
        }),
      });
      const patchPlusJson = await patchPlusRes.json();
      check(
        patchPlusRes.status === 200 && patchPlusJson.package?.totalCents === 143750,
        'Admin price update changes hosting-plus to 125000 ex / 143750 incl VAT'
      );

      // Historical Order #1 & Invoice #1 remain unchanged
      const historicalInv1 = mock.state.invoices.find((i) => i.id === order1Json.invoice.id);
      const historicalOrd1 = mock.state.direct_orders.find((o) => o.id === order1Json.order.id);
      check(
        historicalInv1?.total_cents === 115000 && historicalOrd1?.package_price_cents === 100000,
        'Historical invoice (115000) and order (100000) remain untouched after catalogue price edit'
      );

      // Checkout #2 + Paystack init #2 reflect the updated 143750 cents price
      const order2Res = await originalFetch(`${baseUrl}/api/services/checkout-direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: 'hosting-plus',
          fullName: 'Second Buyer',
          email: 'buyer2@example.co.za',
          phone: '+27 83 100 0002',
        }),
      });
      const order2Json = await order2Res.json();
      check(
        order2Res.status === 200 &&
          order2Json.invoice?.subtotalCents === 125000 &&
          order2Json.invoice?.totalAmountCents === 143750,
        'Checkout #2 immediately uses updated DB price 143750 incl VAT'
      );

      const psInit2 = await originalFetch(`${baseUrl}/api/services/paystack/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order2Json.order.id,
          invoiceId: order2Json.invoice.id,
          email: 'buyer2@example.co.za',
        }),
      });
      check(
        psInit2.status === 200 && lastPaystackInitAmountKobo === 143750,
        `Paystack init #2 sends updated amount 143750 cents (got ${lastPaystackInitAmountKobo})`
      );
    }

    // -------------------------------------------------------------------------
    // 7. Server-Authoritative Invoice Builder & Historical Invoice Protection
    // -------------------------------------------------------------------------
    console.log('\n7. Admin Invoice Builder Server-Side Pricing & Tamper Resistance');
    {
      // Attempt client-tampered price (1 cent) on packageId='hosting-plus' (currently 125000 ex VAT)
      const invCreateRes = await originalFetch(`${baseUrl}/api/portal/admin/invoices`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: mock.existingClientId,
          status: 'issued',
          items: [
            {
              packageId: 'hosting-plus',
              description: 'Tampered Description Ignored Price',
              quantity: 2,
              unitPriceCents: 1, // Should be ignored!
            },
          ],
        }),
      });
      const invCreateJson = await invCreateRes.json();
      check(
        invCreateRes.status === 201 &&
          invCreateJson.invoice?.subtotalCents === 250000 &&
          invCreateJson.invoice?.vatAmountCents === 37500 &&
          invCreateJson.invoice?.totalAmountCents === 287500,
        `Admin invoice overrides tampered price and calculates exact 250000 subtotal / 37500 VAT / 287500 total`
      );
      check(
        Array.isArray(invCreateJson.invoice?.metadata?.packageIds) &&
          invCreateJson.invoice.metadata.packageIds.includes('hosting-plus'),
        'Admin invoice persists authoritative packageIds inside metadata'
      );

      // Update hosting-plus again to R1,500 (150000) and verify created invoice stays 287500
      await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-plus`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotalCents: 150000 }),
      });
      const createdInvRow = mock.state.invoices.find((i) => i.id === invCreateJson.invoice.id);
      check(
        createdInvRow?.subtotal_cents === 250000 && createdInvRow?.total_cents === 287500,
        'Previously created admin invoice totals remain immutable after later package edit'
      );
    }

    // -------------------------------------------------------------------------
    // 8. Client Subscriptions (management_services) Historical Protection & Provisioning
    // -------------------------------------------------------------------------
    console.log('\n8. Client Subscriptions Historical Protection & Provisioning Sync');
    {
      // Update hosting-essential from R200 (20000) to R350 (35000)
      const patchEss = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-essential`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotalCents: 35000 }),
      });
      check(patchEss.status === 200, 'Updated hosting-essential price to 35000 cents');

      // Existing legacy subscription must keep agreed_price_cents = 20000
      const legacySub = mock.state.management_services.find((s) => s.id === mock.legacySubscriptionId);
      check(
        legacySub?.agreed_price_cents === 20000 && legacySub?.package_price_cents === 20000,
        'Existing active client subscription agreed_price_cents remains 20000 after catalogue increase'
      );

      // Newly provisioned service for client uses updated 35000 price
      const provRes = await originalFetch(`${baseUrl}/api/portal/admin/clients/${mock.existingClientId}/services`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: 'hosting-essential',
          domain: 'fresh-branch.co.za',
        }),
      });
      const provJson = await provRes.json();
      check(
        provRes.status === 201 &&
          provJson.service?.agreedPriceCents === 35000 &&
          provJson.service?.packageId === 'hosting-essential',
        `Newly provisioned client service uses updated 35000 price (got ${provJson.service?.agreedPriceCents})`
      );
      check(
        Boolean(provJson.service?.startDate && provJson.service?.nextRenewalDate) &&
          provJson.service.nextRenewalDate === calculateNextRenewalDate(provJson.service.startDate, 'monthly'),
        'New recurring service receives its first scheduled renewal date'
      );

      const servicesBeforeOnceOff = mock.state.management_services.length;
      const onceOffRes = await originalFetch(`${baseUrl}/api/portal/admin/clients/${mock.existingClientId}/services`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId: 'custom-build' }),
      });
      check(
        onceOffRes.status === 400 && mock.state.management_services.length === servicesBeforeOnceOff,
        'Once-off package is rejected by recurring subscription provisioning'
      );

      const statusRes = await originalFetch(`${baseUrl}/api/portal/admin/services/${provJson.service.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceStatus: 'suspended' }),
      });
      const statusJson = await statusRes.json();
      check(
        statusRes.status === 200 &&
          statusJson.service?.serviceStatus === 'suspended' &&
          mock.state.management_services.find((s) => s.id === provJson.service.id)?.service_status === 'suspended',
        'Admin can suspend a managed service through the audited status endpoint'
      );
      check(
        mock.state.audit_logs.some((entry) =>
          entry.target_type === 'management_service' &&
          entry.target_id === provJson.service.id &&
          entry.action === 'SERVICE_STATUS_UPDATED'
        ),
        'Managed service status changes are written to the audit log'
      );
    }

    // -------------------------------------------------------------------------
    // 9. Safe Delete Conflict Protection (409) Across All Referencing Tables
    // -------------------------------------------------------------------------
    console.log('\n9. Referenced Package Deletion Protection (409 Conflict)');
    {
      const delServiceRef = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-essential`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      check(
        delServiceRef.status === 409,
        `Cannot delete package referenced by management_services (got ${delServiceRef.status})`
      );

      const delOrderRef = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-plus`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      check(
        delOrderRef.status === 409,
        `Cannot delete package referenced by direct_orders (got ${delOrderRef.status})`
      );

      const delInvRef = await originalFetch(`${baseUrl}/api/portal/admin/packages/custom-build`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      check(
        delInvRef.status === 409,
        `Cannot delete package referenced by invoices.metadata (got ${delInvRef.status})`
      );
    }

    // -------------------------------------------------------------------------
    // 10. Append-Only Audit Log Trail & Actor FK Compliance Verification
    // -------------------------------------------------------------------------
    console.log('\n10. Append-Only Audit Log Trail & FK Actor UUID Verification');
    {
      const auditRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/audit-logs`, {
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      const auditJson = await auditRes.json();
      const logs: any[] = auditJson.logs || [];
      const actions = new Set(logs.map((l: any) => l.action));
      check(auditRes.status === 200 && auditJson.success === true, 'GET /api/portal/admin/packages/audit-logs returns 200');
      check(
        actions.has('PACKAGE_CREATED') &&
          actions.has('PACKAGE_UPDATED') &&
          actions.has('PACKAGE_DEACTIVATED') &&
          actions.has('PACKAGE_ACTIVATED') &&
          actions.has('PACKAGE_DELETED'),
        `Audit trail records create/update/deactivate/activate/delete actions (got: ${Array.from(actions).join(', ')})`
      );
      check(
        logs.length >= 6 &&
          logs.every((l) => l.actorId === mock.adminAuthUserId && l.actorId !== mock.adminUserRowId),
        `All ${logs.length} audit logs store auth.users.id (${mock.adminAuthUserId}) and NEVER admin_users.id (${mock.adminUserRowId})`
      );

      const metaUpdateLog = logs.find(
        (l: any) =>
          l.action === 'PACKAGE_UPDATED' &&
          l.targetId === 'hosting-pro' &&
          Array.isArray(l.metadata?.changedFields) &&
          l.metadata.changedFields.includes('name') &&
          l.metadata.changedFields.includes('features')
      );
      check(
        Boolean(metaUpdateLog) &&
          metaUpdateLog.metadata?.previousValues?.name === 'Managed Hosting Pro' &&
          metaUpdateLog.metadata?.newValues?.name === 'Managed Hosting Pro v2' &&
          metaUpdateLog.metadata?.newValues?.description === 'Upgraded dedicated NVMe cloud tier with continuous backups and SLA.' &&
          Array.isArray(metaUpdateLog.metadata?.newValues?.features) &&
          metaUpdateLog.metadata.newValues.features.length === 4,
        'Update audit log captures exact before/after snapshots for name, description, and features'
      );

      const updateLog = logs.find(
        (l: any) => l.action === 'PACKAGE_UPDATED' && l.targetId === 'hosting-essential'
      );
      check(
        updateLog?.metadata?.previousValues?.subtotalCents === 20000 &&
          updateLog?.metadata?.newValues?.subtotalCents === 35000,
        'Update audit log captures exact before/after subtotalCents'
      );
    }

    // -------------------------------------------------------------------------
    // 11. Fail-Safe Actor Resolution Guards (No Silent Null / Unlinked PK)
    // -------------------------------------------------------------------------
    console.log('\n11. Fail-Safe Actor Resolution & Auth UUID Integrity');
    {
      const countBefore = mock.state.service_packages.length;

      // Missing actor fails safely before any mutation
      let missingActorRejected = false;
      try {
        await createServicePackageInSupabase(
          mock.client,
          {
            id: 'fail-safe-test',
            name: 'Fail Safe Test',
            category: 'hosting',
            description: 'Must not be created without actor',
            subtotalCents: 10000,
            billingInterval: 'monthly',
          },
          null
        );
      } catch (err: any) {
        missingActorRejected = err?.name === 'ValidationError';
      }
      check(
        missingActorRejected && mock.state.service_packages.length === countBefore,
        'Missing actor throws ValidationError before mutating service_packages'
      );

      // Admin record with user_id = null and no authUserId fails safely (never falls back to admin_users.id)
      let unlinkedAdminRejected = false;
      try {
        await updateServicePackageInSupabase(
          mock.client,
          'hosting-essential',
          { name: 'Should Never Apply' },
          { id: mock.unlinkedAdminRowId, authUserId: null, email: 'unlinked_admin@aviocloud.co.za', role: 'admin' }
        );
      } catch (err: any) {
        unlinkedAdminRejected = err?.name === 'ValidationError';
      }
      const essRow = mock.state.service_packages.find((p) => p.id === 'hosting-essential');
      check(
        unlinkedAdminRejected && essRow?.name === 'Managed Hosting Essential',
        'Unlinked admin without auth.users UUID fails safely without inserting admin_users.id into audit_logs'
      );

      // Inactive admin in admin_users fails safely even with authUserId present
      let inactiveServiceRejected = false;
      try {
        await deleteServicePackageInSupabase(
          mock.client,
          'legacy-archive-pkg',
          { id: mock.inactiveAdminRowId, email: 'inactive_admin@aviocloud.co.za', role: 'admin' }
        );
      } catch (err: any) {
        inactiveServiceRejected = err?.name === 'ValidationError';
      }
      check(
        inactiveServiceRejected && mock.state.service_packages.some((p) => p.id === 'legacy-archive-pkg'),
        'Inactive admin in admin_users is rejected before deleting unreferenced package'
      );

      // Admin passing only admin_users.id (and email) still resolves linked user_id -> auth.users.id cleanly
      const directUpdate = await updateServicePackageInSupabase(
        mock.client,
        'legacy-archive-pkg',
        { description: 'Updated via admin_users.id lookup resolving to user_id FK.' },
        { id: mock.adminUserRowId, email: 'kay@aviocloud.space', role: 'super_admin' }
      );
      const directLog = mock.state.audit_logs[mock.state.audit_logs.length - 1];
      check(
        directUpdate.id === 'legacy-archive-pkg' &&
          directLog?.actor_id === mock.adminAuthUserId &&
          directLog?.actor_id !== mock.adminUserRowId,
        'Passing admin_users.id resolves linked admin_users.user_id for audit_logs.actor_id FK compliance'
      );
    }

    // -------------------------------------------------------------------------
    // 12. Phase 3.5.2: Package Deletion Repair, Confirmation Modal & UX Flow
    // -------------------------------------------------------------------------
    console.log('\n12. Phase 3.5.2 Package Deletion Workflow, Confirmation Modal & Edge Cases');
    {
      // Create a temporary unreferenced package & a checkout_session-referenced package
      const tempPkgRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'temp-delete-ux-pkg',
          name: 'Temporary Delete UX Plan',
          category: 'hosting',
          description: 'Package created specifically to verify Phase 3.5.2 delete UX & backend cleanup.',
          subtotalCents: 45000,
          vatRate: 15,
          billingInterval: 'monthly',
          features: ['Temp SLA'],
          isActive: true,
          displayOrder: 25,
        }),
      });
      const tempPkgJson = await tempPkgRes.json();
      check(tempPkgRes.status === 201 && tempPkgJson.package?.id === 'temp-delete-ux-pkg', 'Created temporary package for deletion workflow tests');

      // Seed a checkout_session referencing 'hosting-enterprise' ONLY in metadata
      mock.state.checkout_sessions.push({
        id: crypto.randomUUID(),
        session_reference: 'AVIO_CHK_REF_TEST',
        client_id: mock.existingClientId,
        order_id: null,
        invoice_id: null,
        amount_cents: 575000,
        currency: 'ZAR',
        status: 'pending',
        authorization_url: null,
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        metadata: { packageSnapshots: [{ packageId: 'hosting-enterprise' }] },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      // Test Case 1: Clicking Delete opens confirmation modal WITHOUT calling DELETE API
      const listBeforeRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      const listBeforeJson = await listBeforeRes.json();
      let uiPackages = [...(listBeforeJson.packages || [])];
      const targetPkg = uiPackages.find((p: any) => p.id === 'temp-delete-ux-pkg');

      let apiCallsDuringOpenOrCancel = 0;
      const countedFetcher: typeof fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        if (method === 'DELETE') apiCallsDuringOpenOrCancel += 1;
        const resolvedUrl = url.startsWith('/') ? `${baseUrl}${url}` : url;
        return originalFetch(resolvedUrl, init);
      };

      let modalPending: PackagePendingAction | null = createDeletePendingAction(targetPkg);
      const modalHtml = renderToStaticMarkup(
        React.createElement(PackageActionConfirmModal, {
          pendingAction: modalPending,
          isDark: true,
          isExecuting: false,
          errorMessage: null,
          onCancel: () => {},
          onConfirm: () => {},
        })
      );

      check(
        apiCallsDuringOpenOrCancel === 0 &&
          modalHtml.includes('role="dialog"') &&
          modalHtml.includes('Delete Service Package') &&
          modalHtml.includes('Temporary Delete UX Plan') &&
          modalHtml.includes('permanent') &&
          modalHtml.includes('referenced by existing client services, direct orders, or invoices cannot be deleted') &&
          modalHtml.includes('Cancel') &&
          modalHtml.includes('Delete Package'),
        '1. Clicking Delete opens confirmation modal with package name, permanence/reference warnings, Cancel & Delete Package actions without calling API'
      );

      // Test Case 2: Cancelling closes modal cleanly without deleting anything
      const canCancelIdle = canDismissPendingAction(false);
      if (canCancelIdle) {
        modalPending = null;
      }
      check(
        canCancelIdle &&
          modalPending === null &&
          apiCallsDuringOpenOrCancel === 0 &&
          mock.state.service_packages.some((p) => p.id === 'temp-delete-ux-pkg'),
        '2. Cancelling closes confirmation modal without calling DELETE API or altering DB'
      );

      // Test Case 7 (concurrent / loading guard): Loading state prevents dismiss & rapid duplicate confirm triggers only 1 DELETE
      const loadingHtml = renderToStaticMarkup(
        React.createElement(PackageActionConfirmModal, {
          pendingAction: createDeletePendingAction(targetPkg),
          isDark: true,
          isExecuting: true,
          errorMessage: null,
          onCancel: () => {},
          onConfirm: () => {},
        })
      );
      check(
        canDismissPendingAction(true) === false &&
          loadingHtml.includes('Deleting...') &&
          loadingHtml.includes('disabled'),
        '7a. Loading state disables Cancel/Delete buttons, shows Deleting... indicator, and blocks modal dismissal'
      );

      // Test Case 3 & 7b: Rapid duplicate confirmations send strictly 1 DELETE request, update UI list/count, show success notice, close modal
      modalPending = createDeletePendingAction(targetPkg);
      let uiNotice: PackageActionNotice | null = null;
      let uiError: string | null = null;
      let uiExecuting = false;
      const lockRef = { current: false };
      let deleteCallCount = 0;

      const trackedDeleteFetcher: typeof fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        if (method === 'DELETE') deleteCallCount += 1;
        const resolvedUrl = url.startsWith('/') ? `${baseUrl}${url}` : url;
        return originalFetch(resolvedUrl, init);
      };

      const refreshFromServer = async () => {
        const r = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
          headers: { Authorization: 'Bearer test_auth_admin' },
        });
        const j = await r.json();
        if (r.ok && j.success) uiPackages = j.packages;
      };

      const [firstConfirmResult, secondConfirmResult] = await Promise.all([
        executePackagePendingAction({
          action: modalPending,
          token: 'test_auth_admin',
          lockRef,
          fetcher: trackedDeleteFetcher,
          onSetExecuting: (v) => {
            uiExecuting = v;
          },
          onSetPendingError: (e) => {
            uiError = e;
          },
          onCloseModal: () => {
            modalPending = null;
          },
          onSetNotice: (n) => {
            uiNotice = n;
          },
          onPackageRemoved: (id) => {
            uiPackages = uiPackages.filter((p: any) => p.id !== id);
          },
          onRefreshCatalogue: refreshFromServer,
        }),
        executePackagePendingAction({
          action: modalPending,
          token: 'test_auth_admin',
          lockRef,
          fetcher: trackedDeleteFetcher,
          onSetExecuting: (v) => {
            uiExecuting = v;
          },
          onSetPendingError: (e) => {
            uiError = e;
          },
          onCloseModal: () => {
            modalPending = null;
          },
          onSetNotice: (n) => {
            uiNotice = n;
          },
          onPackageRemoved: (id) => {
            uiPackages = uiPackages.filter((p: any) => p.id !== id);
          },
          onRefreshCatalogue: refreshFromServer,
        }),
      ]);

      check(
        deleteCallCount === 1 &&
          firstConfirmResult === true &&
          secondConfirmResult === false &&
          lockRef.current === false &&
          uiExecuting === false,
        `3 & 7b. Rapid double-click confirmation submits strictly 1 DELETE request (count=${deleteCallCount})`
      );

      const finalUiNotice = uiNotice as PackageActionNotice | null;
      check(
        modalPending === null &&
          uiError === null &&
          finalUiNotice?.type === 'success' &&
          finalUiNotice.text.includes('Temporary Delete UX Plan') &&
          !uiPackages.some((p: any) => p.id === 'temp-delete-ux-pkg') &&
          uiPackages.length === listBeforeJson.packages.length - 1,
        '3. Confirming deletion removes package, updates displayed package count, sets success notice, and closes modal'
      );

      // Test Case 4: Refreshing confirms deleted package stays deleted in both admin & public endpoints
      const adminAfterDel = await (
        await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
          headers: { Authorization: 'Bearer test_auth_admin' },
        })
      ).json();
      const pubAfterDel = await (await originalFetch(`${baseUrl}/api/services/packages`)).json();
      check(
        !adminAfterDel.packages.some((p: any) => p.id === 'temp-delete-ux-pkg') &&
          !pubAfterDel.packages.some((p: any) => p.id === 'temp-delete-ux-pkg'),
        '4. Reloading admin & public package catalogues confirms deleted package remains deleted'
      );

      // Test Case 8: PACKAGE_DELETED audit log recorded with auth.users.id UUID (never admin_users.id)
      const deletedAuditLog = mock.state.audit_logs.find(
        (l) => l.action === 'PACKAGE_DELETED' && l.target_id === 'temp-delete-ux-pkg'
      );
      check(
        Boolean(deletedAuditLog) &&
          deletedAuditLog?.actor_id === mock.adminAuthUserId &&
          deletedAuditLog?.actor_id !== mock.adminUserRowId,
        `8. PACKAGE_DELETED audit log stores verified auth.users.id (${mock.adminAuthUserId}) and never admin_users.id`
      );

      // Test Case 5: Deleting referenced packages returns 409 Conflict, protects records, keeps modal open with error
      const delCheckoutSessRef = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-enterprise`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      const delCheckoutSessJson = await delCheckoutSessRef.json();
      check(
        delCheckoutSessRef.status === 409 &&
          String(delCheckoutSessJson.error || '').toLowerCase().includes('checkout sessions') &&
          mock.state.service_packages.some((p) => p.id === 'hosting-enterprise'),
        `5a. Checkout session metadata reference blocks deletion with 409 Conflict (got ${delCheckoutSessRef.status})`
      );

      const essCountBefore = mock.state.management_services.length;
      const ordCountBefore = mock.state.direct_orders.length;
      const invCountBefore = mock.state.invoices.length;
      const essPkg = uiPackages.find((p: any) => p.id === 'hosting-essential');
      let refModalPending: PackagePendingAction | null = createDeletePendingAction(essPkg);
      let refModalError: string | null = null;
      let refUiNotice: PackageActionNotice | null = null;
      const refLock = { current: false };

      const refConfirmOk = await executePackagePendingAction({
        action: refModalPending,
        token: 'test_auth_admin',
        lockRef: refLock,
        fetcher: countedFetcher,
        onSetExecuting: () => {},
        onSetPendingError: (e) => {
          refModalError = e;
        },
        onCloseModal: () => {
          refModalPending = null;
        },
        onSetNotice: (n) => {
          refUiNotice = n;
        },
        onPackageRemoved: (id) => {
          uiPackages = uiPackages.filter((p: any) => p.id !== id);
        },
        onRefreshCatalogue: refreshFromServer,
      });

      const refErrorModalHtml = refModalPending
        ? renderToStaticMarkup(
            React.createElement(PackageActionConfirmModal, {
              pendingAction: refModalPending,
              isDark: false,
              isExecuting: false,
              errorMessage: refModalError,
              onCancel: () => {},
              onConfirm: () => {},
            })
          )
        : '';

      check(
        refConfirmOk === false &&
          refModalPending !== null &&
          refLock.current === false &&
          refUiNotice === null &&
          Boolean(refModalError) &&
          String(refModalError).includes('client subscriptions') &&
          refErrorModalHtml.includes('role="alert"') &&
          uiPackages.some((p: any) => p.id === 'hosting-essential') &&
          mock.state.management_services.length === essCountBefore &&
          mock.state.direct_orders.length === ordCountBefore &&
          mock.state.invoices.length === invCountBefore,
        '5b. Referenced package delete preserves all historical records, keeps modal open & usable with error alert, and never shows false success'
      );

      // Test Case 6: Backend / audit failure rolls back deletion and restores modal to usable state without false success
      const rollbackPkgRes = await originalFetch(`${baseUrl}/api/portal/admin/packages`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'audit-rollback-pkg',
          name: 'Audit Rollback Test Plan',
          category: 'hosting',
          description: 'Verifies compensating rollback if audit_logs insert fails after delete.',
          subtotalCents: 30000,
          vatRate: 15,
          billingInterval: 'monthly',
        }),
      });
      const rollbackPkg = (await rollbackPkgRes.json()).package;

      // Wrap mock client temporarily to simulate audit_logs DB failure on PACKAGE_DELETED
      const failingAuditMock: any = {
        from: (table: string) => {
          const qb = mock.client.from(table);
          if (table === 'audit_logs') {
            const origInsert = qb.insert;
            qb.insert = (payload: any) => {
              if (payload?.action === 'PACKAGE_DELETED') {
                return Promise.resolve({
                  data: null,
                  error: { code: '23503', message: 'simulated audit_logs failure during delete' },
                });
              }
              return origInsert(payload);
            };
          }
          return qb;
        },
      };

      setSupabaseAdminOverrideForTests(failingAuditMock);
      let failModalPending: PackagePendingAction | null = createDeletePendingAction(rollbackPkg);
      let failModalError: string | null = null;
      let failNotice: PackageActionNotice | null = null;
      let failExecuting = false;
      const failLock = { current: false };

      const failOk = await executePackagePendingAction({
        action: failModalPending,
        token: 'test_auth_admin',
        lockRef: failLock,
        fetcher: countedFetcher,
        onSetExecuting: (v) => {
          failExecuting = v;
        },
        onSetPendingError: (e) => {
          failModalError = e;
        },
        onCloseModal: () => {
          failModalPending = null;
        },
        onSetNotice: (n) => {
          failNotice = n;
        },
        onPackageRemoved: () => {
          throw new Error('onPackageRemoved must not run when deletion fails');
        },
        onRefreshCatalogue: refreshFromServer,
      });
      setSupabaseAdminOverrideForTests(mock.client);

      check(
        failOk === false &&
          failModalPending !== null &&
          failExecuting === false &&
          failLock.current === false &&
          failNotice === null &&
          Boolean(failModalError) &&
          mock.state.service_packages.some((p) => p.id === 'audit-rollback-pkg'),
        '6. Backend/audit failure restores package via compensating rollback, keeps modal open & usable, displays error, and emits no false success'
      );

      // Test Case 9: Unauthorized deletion requests (401/403) cannot delete audit-rollback-pkg
      const auditCountBeforeUnauth = mock.state.audit_logs.length;
      const unauthDel = await originalFetch(`${baseUrl}/api/portal/admin/packages/audit-rollback-pkg`, {
        method: 'DELETE',
      });
      const clientDel = await originalFetch(`${baseUrl}/api/portal/admin/packages/audit-rollback-pkg`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_client' },
      });
      const inactiveAdminDel = await originalFetch(`${baseUrl}/api/portal/admin/packages/audit-rollback-pkg`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_inactive_admin' },
      });
      check(
        unauthDel.status === 401 &&
          clientDel.status === 403 &&
          inactiveAdminDel.status === 403 &&
          mock.state.service_packages.some((p) => p.id === 'audit-rollback-pkg') &&
          mock.state.audit_logs.length === auditCountBeforeUnauth,
        `9. Unauthorized DELETE requests rejected (401=${unauthDel.status}, client 403=${clientDel.status}, inactive admin 403=${inactiveAdminDel.status}) without mutations`
      );

      // Clean up audit-rollback-pkg cleanly and verify 10. create/edit/deactivate/activate still intact
      const cleanDelRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/audit-rollback-pkg`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer test_auth_admin' },
      });
      const stillEditRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/hosting-essential`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotalCents: 36000 }),
      });
      const stillDeactRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/legacy-archive-pkg/status`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      const stillReactRes = await originalFetch(`${baseUrl}/api/portal/admin/packages/legacy-archive-pkg/status`, {
        method: 'POST',
        headers: { Authorization: 'Bearer test_auth_admin', 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      });
      check(
        cleanDelRes.status === 200 &&
          stillEditRes.status === 200 &&
          stillDeactRes.status === 200 &&
          stillReactRes.status === 200,
        '10. Post-delete create, edit, activate, and deactivate workflows remain intact and operational'
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
    setSupabaseAdminOverrideForTests(null);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\n------------------------------------------------------------`);
  console.log(`Summary: ${passed} passed, ${failed} failed`);
  console.log(`------------------------------------------------------------\n`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Fatal test failure:', err);
  process.exit(1);
});
