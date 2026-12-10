import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  handleDirectCheckoutRequest,
  handlePublicOnboardingPaystackInitRequest,
  handleServiceChargeTokenRequest,
} from '../server/app.js';
import {
  createDirectOrderInSupabase,
  recordCheckoutSessionInSupabase,
  trackAffiliateClickInSupabase,
  triggerAffiliateCommissionInSupabase,
} from '../server/supabasePortalService.js';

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

function createMockRes() {
  const state: { statusCode: number; body: any } = { statusCode: 200, body: null };
  const res: any = {
    status: (code: number) => {
      state.statusCode = code;
      return res;
    },
    json: (payload: any) => {
      state.body = payload;
      return res;
    },
  };
  return { res, state };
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
    'metadata', 'created_at', 'updated_at',
  ]),
  invoice_items: new Set([
    'id', 'invoice_id', 'description', 'quantity', 'unit_price_cents', 'amount_cents', 'created_at',
  ]),
  direct_orders: new Set([
    'id', 'client_id', 'package_id', 'package_name', 'package_price_cents', 'billing_interval',
    'business_name', 'contact_name', 'contact_email', 'contact_phone', 'website_url',
    'notes', 'status', 'invoice_id', 'fulfillment_attempts', 'fulfillment_last_error',
    'fulfilled_at', 'created_at', 'updated_at',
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
    'next_renewal_date', 'metadata', 'direct_order_id', 'created_at', 'updated_at',
  ]),
  client_invitations: new Set([
    'id', 'client_id', 'email', 'invitation_token', 'status', 'expires_at', 'accepted_at', 'created_by', 'created_at',
  ]),
  affiliates: new Set([
    'id', 'user_id', 'full_name', 'email', 'phone', 'referral_code', 'status',
    'banking_details', 'commission_rate', 'created_at', 'updated_at',
  ]),
  affiliate_clicks: new Set([
    'id', 'affiliate_id', 'referral_code', 'landing_page', 'ip_hash', 'created_at',
  ]),
  affiliate_referrals: new Set([
    'id', 'affiliate_id', 'lead_id', 'client_id', 'referred_email', 'status',
    'is_locked', 'attribution_expires_at', 'converted_at', 'created_at', 'updated_at',
  ]),
  affiliate_commissions: new Set([
    'id', 'affiliate_id', 'referral_id', 'payment_id', 'invoice_id', 'invoice_number',
    'qualifying_amount_cents', 'vat_rate', 'net_amount_cents', 'commission_rate',
    'commission_amount_cents', 'currency', 'status', 'payout_id', 'created_at', 'updated_at',
  ]),
  affiliate_settings: new Set([
    'id', 'programme_enabled', 'commission_rate', 'cookie_duration_days', 'min_payout_cents', 'updated_at',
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
  audit_logs: new Set([
    'id', 'actor_id', 'actor_name', 'actor_role', 'category', 'target_type', 'target_id',
    'action', 'description', 'metadata', 'ip_address', 'created_at',
  ]),
  webhook_events: new Set([
    'id', 'gateway', 'event_type', 'event_id', 'idempotency_key', 'status', 'payload', 'error_message', 'processed_at', 'created_at',
  ]),
};

/**
 * Strict PostgreSQL / PostgREST canonical schema simulator matching Migrations 0001–0013.
 * Throws real Postgres-equivalent errors for unknown columns (PGRST204 / 42703),
 * NOT NULL violations (23502), CHECK violations (23514), FK violations (23503), and UNIQUE violations (23505).
 */
function createCanonicalSupabaseMock(options?: { seedEnterprisePackage?: boolean; failCheckoutSessionInsert?: boolean; failAffiliateReferralInsertOnce?: boolean }) {
  const packages = [
    { id: 'hosting-essential', name: 'Managed Hosting Essential', subtotal_cents: 20000, total_cents: 23000, billing_interval: 'monthly', is_active: true },
    { id: 'hosting-plus', name: 'Managed Hosting Plus', subtotal_cents: 100000, total_cents: 115000, billing_interval: 'monthly', is_active: true },
    { id: 'custom-build', name: 'Custom Cloud Application & Engineering', subtotal_cents: 500000, total_cents: 575000, billing_interval: 'once_off', is_active: true },
  ];
  if (options?.seedEnterprisePackage !== false) {
    packages.push({
      id: 'hosting-enterprise',
      name: 'Managed Hosting Enterprise',
      subtotal_cents: 500000,
      total_cents: 575000,
      billing_interval: 'monthly',
      is_active: true,
    });
  }

  const affiliateId = 'aaaaaaaa-1111-4111-8111-111111111111';

  let failAffiliateReferralInsertOnce = options?.failAffiliateReferralInsertOnce === true;

  const state: Record<string, any[]> = {
    service_packages: packages,
    client_profiles: [],
    management_leads: [],
    invoices: [],
    invoice_items: [],
    direct_orders: [],
    checkout_sessions: [],
    payments: [],
    management_services: [],
    client_invitations: [],
    affiliates: [
      {
        id: affiliateId,
        full_name: 'Partner One',
        email: 'partner@example.com',
        referral_code: 'AVIO20',
        status: 'Approved',
        commission_rate: 0.2,
      },
    ],
    affiliate_clicks: [],
    affiliate_referrals: [],
    affiliate_commissions: [],
    affiliate_settings: [
      { id: 1, programme_enabled: true, commission_rate: 0.2, cookie_duration_days: 30, min_payout_cents: 100000 },
    ],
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
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        updated_by: null,
      },
    ],
    notifications: [],
    audit_logs: [],
    webhook_events: [],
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

    const nowIso = new Date().toISOString();
    const row: Record<string, any> = { id: crypto.randomUUID(), created_at: nowIso, updated_at: nowIso, ...payload };

    if (table === 'affiliate_referrals' && failAffiliateReferralInsertOnce) {
      failAffiliateReferralInsertOnce = false;
      return { data: null, error: { code: 'XX000', message: 'Simulated transient affiliate referral insert failure' } };
    }

    if (table === 'client_profiles') {
      if (!row.business_name || !row.contact_name || !row.email) {
        return { data: null, error: { code: '23502', message: 'null value in column of client_profiles violates not-null constraint' } };
      }
      if (!['active', 'suspended', 'archived', 'pending_onboarding'].includes(row.status || 'active')) {
        return { data: null, error: { code: '23514', message: 'new row for relation "client_profiles" violates check constraint "client_profiles_status_check"' } };
      }
      const normEmail = String(row.email).trim().toLowerCase();
      if (state.client_profiles.some((c) => String(c.email).trim().toLowerCase() === normEmail)) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "uq_client_profiles_email_lower"' } };
      }
    }

    if (table === 'invoices') {
      if (!row.client_id || !UUID_REGEX.test(row.client_id)) {
        return { data: null, error: { code: '23502', message: 'null value in column "client_id" of relation "invoices" violates not-null constraint' } };
      }
      if (!state.client_profiles.some((c) => c.id === row.client_id)) {
        return { data: null, error: { code: '23503', message: 'insert or update on table "invoices" violates foreign key constraint "invoices_client_id_fkey"' } };
      }
      if (row.order_id && !state.direct_orders.some((o) => o.id === row.order_id)) {
        return { data: null, error: { code: '23503', message: 'insert or update on table "invoices" violates foreign key constraint "invoices_order_id_fkey"' } };
      }
      if (!['draft', 'issued', 'paid', 'overdue', 'cancelled', 'refunded'].includes(row.status)) {
        return { data: null, error: { code: '23514', message: `new row for relation "invoices" violates check constraint "invoices_status_check" (got "${row.status}")` } };
      }
      if (state.invoices.some((i) => i.invoice_number === row.invoice_number)) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "invoices_invoice_number_key"' } };
      }
    }

    if (table === 'invoice_items') {
      if (!row.invoice_id || !state.invoices.some((i) => i.id === row.invoice_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "invoice_items_invoice_id_fkey"' } };
      }
      if (row.amount_cents === undefined || row.amount_cents === null) {
        return { data: null, error: { code: '23502', message: 'null value in column "amount_cents" of relation "invoice_items" violates not-null constraint' } };
      }
    }

    if (table === 'direct_orders') {
      if (!row.package_id || !state.service_packages.some((p) => p.id === row.package_id)) {
        return { data: null, error: { code: '23503', message: 'insert or update on table "direct_orders" violates foreign key constraint "direct_orders_package_id_fkey"' } };
      }
      if (!row.business_name || !row.contact_name || !row.contact_email) {
        return { data: null, error: { code: '23502', message: 'null value in column of direct_orders violates not-null constraint' } };
      }
      if (row.client_id && !state.client_profiles.some((c) => c.id === row.client_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "direct_orders_client_id_fkey"' } };
      }
      if (row.invoice_id && !state.invoices.some((i) => i.id === row.invoice_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "fk_direct_orders_invoice"' } };
      }
      if (!['pending', 'completed', 'abandoned'].includes(row.status)) {
        return { data: null, error: { code: '23514', message: `new row for relation "direct_orders" violates check constraint "direct_orders_status_check" (got "${row.status}")` } };
      }
    }

    if (table === 'checkout_sessions') {
      if (options?.failCheckoutSessionInsert) {
        return {
          data: null,
          error: {
            code: '42501',
            message: 'new row violates row-level security policy for table "checkout_sessions"',
            details: 'Simulated DB failure',
            hint: 'Check service_role policy',
          },
        };
      }
      if (!row.session_reference || !row.amount_cents) {
        return { data: null, error: { code: '23502', message: 'null value in checkout_sessions violates not-null constraint' } };
      }
      if (!['initialized', 'verified', 'expired', 'abandoned'].includes(row.status)) {
        return { data: null, error: { code: '23514', message: 'violates check constraint "checkout_sessions_status_check"' } };
      }
      if (row.client_id && !state.client_profiles.some((c) => c.id === row.client_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "checkout_sessions_client_id_fkey"' } };
      }
      if (row.order_id && !state.direct_orders.some((o) => o.id === row.order_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "checkout_sessions_order_id_fkey"' } };
      }
      if (row.invoice_id && !state.invoices.some((i) => i.id === row.invoice_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "checkout_sessions_invoice_id_fkey"' } };
      }
      if (state.checkout_sessions.some((s) => s.session_reference === row.session_reference)) {
        return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "checkout_sessions_session_reference_key"' } };
      }
    }

    if (table === 'affiliate_referrals') {
      if (row.lead_id && !state.management_leads.some((l) => l.id === row.lead_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "affiliate_referrals_lead_id_fkey"' } };
      }
      if (row.client_id && !state.client_profiles.some((c) => c.id === row.client_id)) {
        return { data: null, error: { code: '23503', message: 'violates foreign key constraint "affiliate_referrals_client_id_fkey"' } };
      }
    }

    state[table].push(row);
    return { data: row, error: null };
  }

  function validateAndUpdate(table: string, patch: Record<string, any>, matched: any[]) {
    const colErr = validateColumns(table, patch);
    if (colErr) return { data: null, error: colErr };
    for (const r of matched) {
      if (table === 'client_profiles' && patch.status && !['active', 'suspended', 'archived', 'pending_onboarding'].includes(patch.status)) {
        return { data: null, error: { code: '23514', message: 'violates client_profiles_status_check' } };
      }
      if (table === 'direct_orders' && patch.status && !['pending', 'completed', 'abandoned'].includes(patch.status)) {
        return { data: null, error: { code: '23514', message: 'violates direct_orders_status_check' } };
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
      let orderSpec: { col: string; ascending: boolean } | null = null;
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
          state[table] = rows.filter((r) => !filters.every((fn) => fn(r)));
          return { data: matched, error: null };
        }

        if (selectOpts?.count === 'exact' && selectOpts?.head) {
          return { data: null, error: null, count: matched.length };
        }

        let result = [...matched];
        if (orderSpec) {
          const { col, ascending } = orderSpec;
          result.sort((a, b) => {
            if (a[col] === b[col]) return 0;
            return ascending ? (a[col] > b[col] ? 1 : -1) : a[col] < b[col] ? 1 : -1;
          });
        }
        if (limitVal !== null) {
          result = result.slice(0, limitVal);
        }

        // Hydrate common relations on invoices select
        if (table === 'invoices' && selectCols.includes('client_profiles')) {
          result = result.map((inv) => ({
            ...inv,
            client_profiles: state.client_profiles.find((c) => c.id === inv.client_id) || null,
            invoice_items: state.invoice_items.filter((it) => it.invoice_id === inv.id),
          }));
        }
        if (table === 'payments' && selectCols.includes('invoices')) {
          result = result.map((pay) => ({
            ...pay,
            invoices: state.invoices.find((i) => i.id === pay.invoice_id) || null,
            client_profiles: state.client_profiles.find((c) => c.id === pay.client_id) || null,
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
          orderSpec = { col, ascending: opts?.ascending !== false };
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

    rpc: async (fnName: string, args: any) => {
      if (fnName === 'fulfill_direct_order_after_payment') {
        const inv = state.invoices.find((i) => i.id === args.p_invoice_id);
        const order = state.direct_orders.find((o) => o.invoice_id === args.p_invoice_id);
        if (!order) {
          return { data: { success: true, has_direct_order: false, fulfilled: false }, error: null };
        }
        if (!inv) {
          return { data: { success: false, error: 'Invoice not found.' }, error: null };
        }
        if (order.status === 'abandoned') {
          return { data: { success: true, has_direct_order: true, fulfilled: false, skipped: true }, error: null };
        }
        if (inv.status !== 'paid' || Number(inv.remaining_balance_cents) > 0) {
          return { data: { success: true, has_direct_order: true, fulfilled: false, awaiting_full_payment: true }, error: null };
        }

        const client = state.client_profiles.find((c) => c.id === (order.client_id || inv.client_id));
        if (!client) {
          return { data: { success: false, error: 'Client profile not found.' }, error: null };
        }
        if (client.status === 'pending_onboarding') client.status = 'active';
        inv.client_id = client.id;

        let service = state.management_services.find((m) => m.direct_order_id === order.id);
        const duplicate = Boolean(service);
        if (!service) {
          service = {
            id: crypto.randomUUID(),
            client_id: client.id,
            service_type: order.package_name,
            service_status: 'active',
            agreed_price_cents: order.package_price_cents,
            package_id: order.package_id,
            package_price_cents: order.package_price_cents,
            billing_interval: order.billing_interval === 'annual' ? 'annual' : 'monthly',
            billing_frequency: order.billing_interval === 'annual' ? 'annual' : 'monthly',
            domain: order.website_url,
            start_date: new Date().toISOString().slice(0, 10),
            next_renewal_date: new Date(Date.now() + (order.billing_interval === 'annual' ? 365 : 30) * 86400000).toISOString().slice(0, 10),
            metadata: { source: 'direct_order_payment_fulfillment', directOrderId: order.id },
            direct_order_id: order.id,
          };
          state.management_services.push(service);
        }

        let invitation = null;
        if (!client.user_id) {
          invitation = state.client_invitations.find((i) =>
            i.client_id === client.id && i.email.toLowerCase() === client.email.toLowerCase() &&
            i.status === 'pending' && new Date(i.expires_at).getTime() > Date.now()
          );
          if (!invitation) {
            invitation = {
              id: crypto.randomUUID(),
              client_id: client.id,
              email: client.email,
              invitation_token: 'inv_' + crypto.randomBytes(24).toString('hex'),
              status: 'pending',
              expires_at: new Date(Date.now() + 14 * 86400000).toISOString(),
              accepted_at: null,
              created_by: null,
              created_at: new Date().toISOString(),
            };
            state.client_invitations.push(invitation);
          }
        }

        order.status = 'completed';
        order.client_id = client.id;
        order.fulfillment_attempts = Number(order.fulfillment_attempts || 0) + 1;
        order.fulfillment_last_error = null;
        order.fulfilled_at = new Date().toISOString();

        return {
          data: {
            success: true,
            has_direct_order: true,
            fulfilled: true,
            duplicate,
            direct_order_id: order.id,
            client_id: client.id,
            service_id: service.id,
            invitation_token: invitation?.invitation_token || null,
            package_name: order.package_name,
            business_name: client.business_name,
            contact_name: client.contact_name,
          },
          error: null,
        };
      }

      if (fnName !== 'settle_invoice_payment_atomic') {
        return { data: null, error: { code: 'PGRST202', message: `Unknown RPC ${fnName}` } };
      }

      const inv = state.invoices.find((i) => i.id === args.p_invoice_id);
      if (!inv) {
        return { data: { success: false, code: 'INVOICE_NOT_FOUND', error: 'Invoice not found.' }, error: null };
      }

      const existing = state.payments.find((p) => p.gateway_reference === args.p_gateway_reference);
      if (existing) {
        return {
          data: {
            success: true,
            duplicate: true,
            payment_id: existing.id,
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            client_id: inv.client_id,
            amount_cents: existing.amount_cents,
            currency: existing.currency,
            gateway_reference: existing.gateway_reference,
          },
          error: null,
        };
      }

      const session = state.checkout_sessions.find((s) => s.session_reference === args.p_session_reference);
      if (session) {
        if (session.status !== 'initialized') {
          return { data: { success: false, code: 'SESSION_INACTIVE', error: 'Session inactive' }, error: null };
        }
        session.status = 'verified';
      }

      const payment = {
        id: crypto.randomUUID(),
        invoice_id: inv.id,
        client_id: inv.client_id,
        amount_cents: Number(args.p_amount_cents),
        currency: args.p_currency || 'ZAR',
        gateway: args.p_gateway || 'paystack',
        gateway_reference: args.p_gateway_reference,
        payment_status: 'success',
        paid_at: new Date().toISOString(),
        raw_payload: args.p_raw_payload || {},
      };
      state.payments.push(payment);
      inv.remaining_balance_cents = Math.max(0, inv.remaining_balance_cents - payment.amount_cents);
      if (inv.remaining_balance_cents === 0) {
        inv.status = 'paid';
        inv.paid_at = payment.paid_at;
      }

      return {
        data: {
          success: true,
          duplicate: false,
          payment_id: payment.id,
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          client_id: inv.client_id,
          amount_cents: payment.amount_cents,
          currency: payment.currency,
          gateway_reference: payment.gateway_reference,
          remaining_balance_cents: inv.remaining_balance_cents,
          invoice_status: inv.status,
        },
        error: null,
      };
    },
  };

  return { client, state };
}

async function runTests() {
  console.log('\n============================================================');
  console.log('PHASE 3.4A: PUBLIC ONBOARDING CHECKOUT PERSISTENCE TESTS');
  console.log('============================================================\n');

  const appSource = fs.readFileSync(path.join(process.cwd(), 'server/app.ts'), 'utf8');
  const designRouteStart = appSource.indexOf("app.post('/api/design-leads'");
  const nextRouteStart = appSource.indexOf("app.post(", designRouteStart + 1);
  const designRouteSource = designRouteStart >= 0
    ? appSource.slice(designRouteStart, nextRouteStart > designRouteStart ? nextRouteStart : undefined)
    : '';
  check(
    designRouteSource.includes('referralClickId') &&
      designRouteSource.includes('resolveAffiliateClickAttributionInSupabase') &&
      designRouteSource.includes('String(referralClickId)') &&
      !/\.from\('affiliates'\)[\s\S]{0,300}\.eq\('referral_code'/.test(designRouteSource),
    '0a. Public design leads use server-verified click attribution rather than trusting a referral code alone'
  );

  // Self-referrals and unverified referral codes must never be persisted as order attribution.
  {
    const selfReferral = createCanonicalSupabaseMock({ seedEnterprisePackage: true });
    const click = await trackAffiliateClickInSupabase(
      selfReferral.client,
      'AVIO20',
      '/managed-hosting',
      undefined,
      '203.0.113.11'
    );
    const result = await createDirectOrderInSupabase(selfReferral.client, {
      packageId: 'hosting-essential',
      fullName: 'Partner One',
      email: 'partner@example.com',
      phone: '+27820000001',
      referralCode: 'AVIO20',
      referralClickId: click.clickId,
    });
    const invoice = selfReferral.state.invoices[0];
    const order = selfReferral.state.direct_orders[0];
    check(
      result.success === true &&
        !invoice?.metadata?.affiliateId &&
        !invoice?.metadata?.referralCode &&
        !String(order?.notes || '').includes('Referral:') &&
        selfReferral.state.affiliate_referrals.length === 0,
      '0b. Affiliate self-referrals are excluded from invoice metadata, order notes and referral records'
    );
  }

  // Existing commission recovery must not depend on today's programme eligibility/settings.
  {
    const replay = createCanonicalSupabaseMock();
    const clientId = 'bbbbbbbb-2222-4222-8222-222222222222';
    const paymentId = 'cccccccc-3333-4333-8333-333333333333';
    const referralId = 'dddddddd-4444-4444-8444-444444444444';
    const commissionId = 'eeeeeeee-5555-4555-8555-555555555555';
    replay.state.client_profiles.push({
      id: clientId,
      business_name: 'Replay Client',
      contact_name: 'Replay Client',
      email: 'replay@example.com',
      status: 'active',
    });
    replay.state.affiliate_settings[0].programme_enabled = false;
    replay.state.affiliate_settings[0].commission_rate = 0.8;
    replay.state.affiliate_referrals.push({
      id: referralId,
      affiliate_id: 'aaaaaaaa-1111-4111-8111-111111111111',
      client_id: clientId,
      referred_email: 'replay@example.com',
      status: 'Lead',
      is_locked: false,
      attribution_expires_at: new Date(Date.now() - 60_000).toISOString(),
      converted_at: null,
    });
    replay.state.affiliates[0].status = 'Archived';
    replay.state.affiliate_commissions.push({
      id: commissionId,
      affiliate_id: 'aaaaaaaa-1111-4111-8111-111111111111',
      referral_id: referralId,
      payment_id: paymentId,
      invoice_id: 'ffffffff-6666-4666-8666-666666666666',
      invoice_number: 'INV-REPLAY-001',
      qualifying_amount_cents: 115000,
      vat_rate: 15,
      net_amount_cents: 100000,
      commission_rate: 0.2,
      commission_amount_cents: 20000,
      currency: 'ZAR',
      status: 'Pending',
    });

    const replayed = await triggerAffiliateCommissionInSupabase(
      replay.client,
      {
        id: paymentId,
        payment_status: 'success',
        amount_cents: 115000,
        allocated_vat_cents: 15000,
      },
      {
        id: 'ffffffff-6666-4666-8666-666666666666',
        client_id: clientId,
        invoice_number: 'INV-REPLAY-001',
        vat_rate_bps: 1500,
      },
    );
    check(
      replayed?.id === commissionId &&
        replay.state.affiliate_referrals[0].status === 'Active Client' &&
        replay.state.audit_logs.length === 1 &&
        replay.state.notifications.length === 1 &&
        replay.state.notifications[0].message.includes('R 200.00'),
      '0c. Existing commission audit and notification replay uses its stored snapshot after programme, affiliate and attribution status changes'
    );
  }

  // 1. Canonical Direct Checkout Success Path (New Client -> pending_onboarding -> invoices -> invoice_items -> direct_orders -> checkout_sessions)
  {
    const sb = createCanonicalSupabaseMock({ seedEnterprisePackage: true, failAffiliateReferralInsertOnce: true });
    const mockRes = createMockRes();
    const createdRefs: string[] = [];
    // Attribution is now server-verified from a persisted affiliate click, not
    // accepted from a referral code alone. Mirror the public click-tracking flow.
    const trackedClick = await trackAffiliateClickInSupabase(
      sb.client,
      'AVIO20',
      '/managed-hosting',
      undefined,
      '203.0.113.10'
    );
    check(Boolean(trackedClick.success && trackedClick.clickId), '0. Approved affiliate click is recorded with a server-issued click ID');

    await handleDirectCheckoutRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          packageId: 'hosting-essential',
          fullName: 'Thabo Mokoena',
          businessName: 'Thabo Logistics',
          email: 'Thabo@Logistics.co.za',
          phone: '+27821234567',
          websiteUrl: 'thabologistics.co.za',
          referralCode: 'AVIO20',
          referralClickId: trackedClick.clickId,
        },
      } as any,
      mockRes.res,
      {
        supabaseAdmin: sb.client,
        gateway: {
          createCheckoutSession: async (inv: any) => {
            const ref = `INV_MOCK_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
            createdRefs.push(ref);
            return {
              sessionId: `ps_${crypto.randomBytes(4).toString('hex')}`,
              invoiceId: inv.id,
              invoiceNumber: inv.invoiceNumber,
              amountCents: inv.remainingBalanceCents,
              currency: 'ZAR',
              clientEmail: inv.recipientEmail,
              clientBusiness: inv.clientBusiness,
              accessCode: `AC_${ref}`,
              checkoutUrl: `https://checkout.paystack.com/${ref}`,
              reference: ref,
              expiresAt: new Date(Date.now() + 7200_000).toISOString(),
              status: 'open',
              provider: 'paystack',
              environment: 'test',
            };
          },
        },
      }
    );

    const body = mockRes.state.body;
    const clientProfile = sb.state.client_profiles[0];
    const invoice = sb.state.invoices[0];
    const invoiceItem = sb.state.invoice_items[0];
    const directOrder = sb.state.direct_orders[0];
    const checkoutSession = sb.state.checkout_sessions[0];
    const affiliateReferral = sb.state.affiliate_referrals[0];

    check(
      mockRes.state.statusCode === 200 &&
        body?.success === true &&
        Boolean(body?.reference || body?.session?.reference) &&
        !Object.prototype.hasOwnProperty.call(body || {}, 'checkoutUrl') &&
        UUID_REGEX.test(body?.order?.id) &&
        UUID_REGEX.test(body?.invoice?.id),
      '1. Public onboarding checkout-direct returns a reference without exposing a hosted checkout URL',
      `status=${mockRes.state.statusCode}, err=${body?.error}`
    );

    check(
      clientProfile?.status === 'pending_onboarding' &&
        clientProfile?.email === 'thabo@logistics.co.za' &&
        invoice?.client_id === clientProfile?.id &&
        invoice?.order_id === directOrder?.id &&
        invoice?.status === 'issued' &&
        invoice?.total_cents === 23000 &&
        invoice?.remaining_balance_cents === 23000 &&
        invoiceItem?.amount_cents === 20000 &&
        directOrder?.status === 'pending' &&
        directOrder?.package_id === 'hosting-essential' &&
        checkoutSession?.status === 'initialized' &&
        checkoutSession?.invoice_id === invoice?.id &&
        checkoutSession?.order_id === directOrder?.id &&
        checkoutSession?.client_id === clientProfile?.id &&
        sb.state.payments.length === 0,
      '2. Database rows persisted cleanly with UUID FKs, canonical status ("issued", "pending", "pending_onboarding", "initialized"), and zero payments at init'
    );

    check(
      !affiliateReferral,
      '3. A transient optional referral-write failure does not block the customer checkout'
    );

    // 2. Double-click / Duplicate checkout-direct for same client, package & website reuses existing pending order/invoice/checkout_session
    const dupRes = createMockRes();
    let secondPaystackCalls = 0;
    await handleDirectCheckoutRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          packageId: 'hosting-essential',
          fullName: 'Thabo Mokoena',
          businessName: 'Thabo Logistics',
          email: 'thabo@logistics.co.za',
          phone: '+27821234567',
          websiteUrl: 'thabologistics.co.za',
          referralCode: 'AVIO20',
          referralClickId: trackedClick.clickId,
        },
      } as any,
      dupRes.res,
      {
        supabaseAdmin: sb.client,
        gateway: {
          createCheckoutSession: async () => {
            secondPaystackCalls++;
            throw new Error('Should reuse active session without calling Paystack twice');
          },
        },
      }
    );

    check(
      dupRes.state.statusCode === 200 &&
        dupRes.state.body?.reused === true &&
        dupRes.state.body?.reference === createdRefs[0] &&
        sb.state.invoices.length === 1 &&
        sb.state.direct_orders.length === 1 &&
        sb.state.checkout_sessions.length === 1 &&
        secondPaystackCalls === 0,
      '4. Duplicate onboarding checkout-direct reuses pending order, issued invoice, and active checkout_session idempotently'
    );
    const recoveredReferral = sb.state.affiliate_referrals[0];
    check(
      Boolean(recoveredReferral) &&
        recoveredReferral.client_id === clientProfile.id &&
        recoveredReferral.lead_id === null,
      '4a. Reused pending checkout repairs a referral write that failed during the original request'
    );

    // 3. Repeated /api/services/paystack/initialize reuses active session & verifies email ownership
    const initDupRes = createMockRes();
    await handlePublicOnboardingPaystackInitRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          orderId: directOrder.id,
          invoiceId: invoice.id,
          email: 'thabo@logistics.co.za',
        },
      } as any,
      initDupRes.res,
      { supabaseAdmin: sb.client }
    );

    check(
      initDupRes.state.statusCode === 200 &&
        initDupRes.state.body?.reused === true &&
        initDupRes.state.body?.reference === createdRefs[0] &&
        sb.state.checkout_sessions.length === 1,
      '5. POST /api/services/paystack/initialize reuses active checkout_sessions row for onboarding order'
    );

    // 4. End-to-end verified settlement via /api/services/charge-token activates client, completes order, provisions service & invite
    const settleRes = createMockRes();
    await handleServiceChargeTokenRequest(
      {
        body: {
          orderId: directOrder.id,
          invoiceId: invoice.id,
          token: createdRefs[0],
          email: 'thabo@logistics.co.za',
        },
      } as any,
      settleRes.res,
      {
        supabaseAdmin: sb.client,
        gateway: {
          getSession: () => null,
          verifyTransaction: async (ref: string) => ({
            valid: true,
            provider: 'paystack',
            reference: ref,
            amountCents: 23000,
            currency: 'ZAR',
            status: 'success',
            customerEmail: 'thabo@logistics.co.za',
            metadata: { invoiceId: invoice.id },
          }),
        },
      }
    );

    check(
      settleRes.state.statusCode === 200 &&
        settleRes.state.body?.verified === true &&
        sb.state.invoices[0].status === 'paid' &&
        sb.state.invoices[0].remaining_balance_cents === 0 &&
        sb.state.direct_orders[0].status === 'completed' &&
        sb.state.client_profiles[0].status === 'active' &&
        sb.state.checkout_sessions[0].status === 'verified' &&
        sb.state.management_services.length === 1 &&
        sb.state.client_invitations.length === 1,
      '6. Verified settlement upgrades pending_onboarding -> active, completes direct_orders canonically, verifies session, and provisions service + invite'
    );
  }

  // 5. hosting-enterprise & legacy aliases work with 0012 seeded, and fail explicitly without dbManager fallback if unseeded
  {
    const sbSeeded = createCanonicalSupabaseMock({ seedEnterprisePackage: true });
    const entRes = await createDirectOrderInSupabase(sbSeeded.client, {
      packageId: 'hosting-enterprise',
      fullName: 'Enterprise Founder',
      email: 'ent@example.com',
      phone: '+27820001111',
    });
    check(
      entRes.success === true &&
        entRes.order.package_id === 'hosting-enterprise' &&
        entRes.invoice.totalAmountCents === 575000 &&
        sbSeeded.state.direct_orders[0].business_name === 'Enterprise Founder',
      '7. hosting-enterprise works with Migration 0012 seeded and falls back business_name safely when optional company name omitted'
    );

    const sbUnseeded = createCanonicalSupabaseMock({ seedEnterprisePackage: false });
    const failEntRes = createMockRes();
    await handleDirectCheckoutRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          packageId: 'hosting-enterprise',
          fullName: 'Enterprise Unseeded',
          email: 'unseeded@example.com',
          phone: '+27820002222',
        },
      } as any,
      failEntRes.res,
      { supabaseAdmin: sbUnseeded.client }
    );

    check(
      failEntRes.state.statusCode === 500 &&
        failEntRes.state.body?.success === false &&
        sbUnseeded.state.invoices.length === 0 &&
        sbUnseeded.state.direct_orders.length === 0 &&
        sbUnseeded.state.checkout_sessions.length === 0,
      '8. Failed direct_orders FK insert rolls back dangling invoice, refuses dbManager non-UUID fallback, and returns explicit 500'
    );
  }

  // 6. Database failure inserting checkout_sessions returns explicit 500 without misleading 200 success
  {
    const sbBrokenSession = createCanonicalSupabaseMock({ failCheckoutSessionInsert: true });
    const brokenRes = createMockRes();
    await handleDirectCheckoutRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          packageId: 'hosting-plus',
          fullName: 'Broken Session User',
          email: 'broken.sess@example.com',
          phone: '+27820003333',
        },
      } as any,
      brokenRes.res,
      {
        supabaseAdmin: sbBrokenSession.client,
        gateway: {
          createCheckoutSession: async (inv: any) => ({
            sessionId: 'ps_broken_1',
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            amountCents: 115000,
            currency: 'ZAR',
            clientEmail: inv.recipientEmail,
            clientBusiness: inv.clientBusiness,
            checkoutUrl: 'https://checkout.paystack.com/broken_ref_1',
            reference: 'broken_ref_1',
            expiresAt: new Date(Date.now() + 7200_000).toISOString(),
            status: 'open',
            provider: 'paystack',
            environment: 'test',
          }),
        },
      }
    );

    check(
      brokenRes.state.statusCode === 500 &&
        brokenRes.state.body?.success === false &&
        brokenRes.state.body?.error === 'Unable to record onboarding checkout session in database.' &&
        sbBrokenSession.state.checkout_sessions.length === 0,
      '9. checkout_sessions DB insert failure returns explicit HTTP 500 error (never swallows error or fakes 200 success)'
    );
  }

  // 7. Failed Paystack initialization leaves ZERO unusable checkout_sessions rows
  {
    const sbPaystackFail = createCanonicalSupabaseMock({ seedEnterprisePackage: true });
    const psFailRes = createMockRes();
    await handleDirectCheckoutRequest(
      {
        protocol: 'https',
        headers: { origin: 'https://aviocloud.space' },
        get: () => 'aviocloud.space',
        body: {
          packageId: 'hosting-essential',
          fullName: 'Paystack Error User',
          email: 'ps.fail@example.com',
          phone: '+27820004444',
        },
      } as any,
      psFailRes.res,
      {
        supabaseAdmin: sbPaystackFail.client,
        gateway: {
          createCheckoutSession: async () => {
            throw new Error('Paystack live checkout error: Upstream timeout');
          },
        },
      }
    );

    check(
      psFailRes.state.statusCode === 502 &&
        psFailRes.state.body?.success === false &&
        sbPaystackFail.state.checkout_sessions.length === 0,
      '10. Failed Paystack init returns HTTP 502 and leaves zero unusable checkout_sessions rows in database'
    );
  }

  // 8. Non-UUID invoiceId is rejected cleanly by recordCheckoutSessionInSupabase & Paystack init
  {
    const sbNonUuid = createCanonicalSupabaseMock();
    const resNonUuid = await recordCheckoutSessionInSupabase(sbNonUuid.client, {
      sessionReference: 'INV_NON_UUID_TEST',
      invoiceId: 'inv_legacy_non_uuid',
      amountCents: 23000,
      authorizationUrl: 'https://checkout.paystack.com/test',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    check(
      resNonUuid.success === false && resNonUuid.code === 'INVALID_PARAMETERS',
      '11. Non-UUID invoiceId rejected cleanly before hitting checkout_sessions insert'
    );
  }

  // 9. Verify forward-only Migration 0012 SQL exists and seeds hosting-enterprise cleanly
  {
    const mig0012 = fs.readFileSync(
      path.join(process.cwd(), 'supabase', 'migrations', '0012_seed_hosting_enterprise_package.sql'),
      'utf-8'
    );
    check(
      mig0012.includes("'hosting-enterprise'") &&
        mig0012.includes('INSERT INTO public.service_packages') &&
        mig0012.includes('ON CONFLICT (id) DO UPDATE'),
      '12. Forward-only SQL Migration 0012 idempotently seeds hosting-enterprise in public.service_packages'
    );
  }

  // 10. Public abandoned-checkout resume is UUID-only, rate-limited, no-store and selects a bounded field set.
  {
    const appSource = fs.readFileSync(path.join(process.cwd(), 'server', 'app.ts'), 'utf-8');
    const limiterSource = fs.readFileSync(path.join(process.cwd(), 'server', 'rateLimiter.ts'), 'utf-8');
    check(
      appSource.includes("checkout-order/:orderId', checkoutResumeLimiter") &&
      appSource.includes("Cache-Control', 'private, no-store") &&
      appSource.includes("if (!isValidUuid(cleanOrderId))") &&
      appSource.includes("Public tax settings service is temporarily unavailable.") &&
      appSource.includes(".select('id, package_id, package_name, package_price_cents") &&
      !appSource.includes("o.orderNumber === cleanOrderId"),
      '13. Public checkout resume rejects enumerable order references, limits responses to required fields, and disables caching'
    );
    check(
      limiterSource.includes("name: 'checkout-resume'") &&
      limiterSource.includes("RATE_LIMIT_CHECKOUT_RESUME_MAX"),
      '14. Checkout resume uses a dedicated configurable shared rate limit'
    );
  }

  console.log(`\n============================================================`);
  console.log(`PHASE 3.4A ONBOARDING TESTS COMPLETE: ${passed} passed, ${failed} failed`);
  console.log(`============================================================\n`);

  assert.equal(failed, 0, `${failed} Phase 3.4A assertion(s) failed`);
}

runTests().catch((err) => {
  console.error('Fatal error in Phase 3.4A test suite:', err);
  process.exit(1);
});
