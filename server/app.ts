import express, { Request, Response } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { portalRouter } from './portalRoutes.js';
import { dbManager } from './db.js';
import { getSupabaseAdmin, getSupabaseClient, isSupabaseConfigured, isSupabasePrivilegedConfigured } from './supabase.js';
import { listPublicServicePackagesFromSupabase } from './packagesService.js';
import { getPublicTaxSettingsFromSupabase } from './companySettingsService.js';
import { contactLimiter, designLimiter, managementLimiter, affiliateTrackingLimiter, checkoutResumeLimiter } from './rateLimiter.js';
import { createTenantWebsiteEnquiry } from './websiteEnquiryService.js';
import {
  recordAffiliateReferralInSupabase,
  resolveAffiliateClickAttributionInSupabase,
  trackAffiliateClickInSupabase,
  createNotificationInSupabase,
  createDirectOrderInSupabase,
  processMonthlyRenewalsInSupabase,
  settlePaymentAtomicallyInSupabase,
  fulfillDirectOrderOnPaymentInSupabase,
  processPendingDirectOrderFulfillments,
  withPaymentSettlementLock,
  recordCheckoutSessionInSupabase,
  findActiveCheckoutSessionInSupabase,
  getCheckoutSessionByReferenceInSupabase,
  findExistingPaymentByReferenceInSupabase,
  formatSupabasePaymentRecord,
  getInvoiceByIdFromSupabase,
  recordStageHistoryInSupabase,
  createLeadActivityInSupabase,
} from './supabasePortalService.js';
import { createAutomatedFollowupInSupabase, runFollowupAutomationsAndReminders, isValidUuid } from './followupsService.js';
import { registerPaystackRoutes } from './paystackRoutes.js';
import { paystackConfigService } from './paystackConfigService.js';
import { paystackPaymentGateway } from './paystackPaymentGateway.js';
import { queueAndAttemptTransactionalEmail, processEmailOutbox, processResendWebhook, escapeEmailHtml } from './emailService.js';
import {
  CANONICAL_LEAD_COLUMNS,
  CanonicalLeadRow,
  toApplicationLead,
  toCanonicalInsertPayload,
} from './crmAdapter.js';
import {
  generateRobotsTxt,
  generateSitemapXml,
  getPublicResourceBySlug,
  listPublicResources,
  publishDueScheduledArticles,
} from './resourcesService.js';

dotenv.config({ quiet: true });

export interface ServicePaymentHandlerDeps {
  supabaseAdmin?: any;
  gateway?: {
    createCheckoutSession?: typeof paystackPaymentGateway.createCheckoutSession;
    verifyTransaction?: typeof paystackPaymentGateway.verifyTransaction;
    getSession?: typeof paystackPaymentGateway.getSession;
  };
}

function normalizeEmail(val: unknown): string {
  return typeof val === 'string' ? val.trim().toLowerCase() : '';
}

async function resolveDirectOrderAndInvoice(params: {
  supabaseAdmin: any;
  orderId?: string;
  invoiceId?: string;
}): Promise<{ order: any; invoice: any; memOrder: any; memInvoice: any }> {
  let sbOrder: any = null;
  let sbInvoice: any = null;

  if (params.supabaseAdmin) {
    if (params.orderId) {
      try {
        const cleanOrderId = params.orderId.trim();
        if (isValidUuid(cleanOrderId)) {
          const { data } = await params.supabaseAdmin
            .from('direct_orders')
            .select('*')
            .eq('id', cleanOrderId)
            .maybeSingle();
          if (data) sbOrder = data;
        } else {
          // Optional fallback if an ORD-... reference from invoices.metadata is provided
          const { data: invByMeta } = await params.supabaseAdmin
            .from('invoices')
            .select('id, order_id')
            .contains('metadata', { orderNumber: cleanOrderId })
            .maybeSingle();
          if (invByMeta?.order_id) {
            const { data } = await params.supabaseAdmin
              .from('direct_orders')
              .select('*')
              .eq('id', invByMeta.order_id)
              .maybeSingle();
            if (data) sbOrder = data;
          }
        }
      } catch {}
    }

    const invLookupId = params.invoiceId || sbOrder?.invoice_id;
    if (invLookupId) {
      sbInvoice = await getInvoiceByIdFromSupabase(params.supabaseAdmin, invLookupId);
    }

    if (!sbOrder && sbInvoice?.id) {
      try {
        const { data } = await params.supabaseAdmin
          .from('direct_orders')
          .select('*')
          .eq('invoice_id', sbInvoice.id)
          .maybeSingle();
        if (data) sbOrder = data;
      } catch {}
    }

    // When Supabase is configured, never silently fall back to non-UUID in-memory dbManager IDs
    return {
      order: sbOrder,
      invoice: sbInvoice,
      memOrder: null,
      memInvoice: null,
    };
  }

  const allOrders = dbManager.getDirectOrders();
  const allInvoices = dbManager.getAllInvoices();

  let memOrder = params.orderId
    ? allOrders.find((o) => o.id === params.orderId || o.orderNumber === params.orderId) || null
    : null;
  let memInvoice = params.invoiceId
    ? allInvoices.find((i: any) => i.id === params.invoiceId || i.invoiceNumber === params.invoiceId) || null
    : null;

  if (!memOrder && memInvoice) {
    const targetInvoiceId = memInvoice.id;
    memOrder = allOrders.find((o) => o.invoiceId === targetInvoiceId) || null;
  }
  if (!memInvoice && memOrder?.invoiceId) {
    memInvoice = allInvoices.find((i: any) => i.id === memOrder.invoiceId) || null;
  }

  return {
    order: memOrder,
    invoice: memInvoice,
    memOrder,
    memInvoice,
  };
}

export async function handlePublicOnboardingPaystackInitRequest(
  req: Request,
  res: Response,
  deps?: ServicePaymentHandlerDeps
) {
  try {
    const rawOrderId = req.body?.orderId ? String(req.body.orderId).trim() : undefined;
    const rawInvoiceId = req.body?.invoiceId ? String(req.body.invoiceId).trim() : undefined;
    const cleanEmail = normalizeEmail(req.body?.email);

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ success: false, error: 'Customer email address is required.' });
    }
    if (!rawOrderId && !rawInvoiceId) {
      return res.status(400).json({ success: false, error: 'Order ID or Invoice ID is required.' });
    }

    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Authoritative database checkout service is unavailable.',
      });
    }

    const { order, invoice } = await resolveDirectOrderAndInvoice({
      supabaseAdmin,
      orderId: rawOrderId,
      invoiceId: rawInvoiceId,
    });

    if (!order || !invoice) {
      return res.status(404).json({
        success: false,
        error: 'Direct onboarding order or invoice not found.',
      });
    }

    if (supabaseAdmin && !isValidUuid(invoice.id)) {
      console.error('[PublicOnboardingPaystackInit] Refusing checkout session for non-UUID invoice:', {
        orderId: order.id,
        invoiceId: invoice.id,
      });
      return res.status(500).json({
        success: false,
        error: 'Unable to record onboarding checkout session in database.',
      });
    }

    const linkedOrderInvId = order.invoice_id || order.invoiceId;
    if (linkedOrderInvId && linkedOrderInvId !== invoice.id) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Invoice does not belong to the specified onboarding order.',
      });
    }

    const orderEmail = normalizeEmail(order.contact_email || order.customer_email || order.customerEmail);
    const invEmail = normalizeEmail(invoice.recipientEmail || invoice.client_profiles?.email);
    const expectedEmail = orderEmail || invEmail;
    if (!expectedEmail || expectedEmail !== cleanEmail) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Email does not match onboarding order owner.',
      });
    }

    const invStatusLower = String(invoice.status || '').toLowerCase();
    if (
      invoice.supersededByInvoiceId ||
      invoice.superseded_by_invoice_id ||
      ['void', 'cancelled', 'refunded', 'superseded'].includes(invStatusLower)
    ) {
      return res.status(400).json({ success: false, error: 'Cannot pay cancelled, refunded, superseded, or voided invoice.' });
    }

    const authoritativeAmountCents = Number(
      invoice.remainingBalanceCents ?? invoice.remaining_balance_cents ?? invoice.totalAmountCents ?? invoice.total_cents ?? 0
    );
    const orderStatusLower = String(order.status || '').toLowerCase();
    if (invStatusLower === 'paid' || orderStatusLower === 'paid' || orderStatusLower === 'completed' || authoritativeAmountCents <= 0) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        error: 'This onboarding order invoice has already been settled.',
      });
    }

    const authoritativeCurrency = String(invoice.currency || 'ZAR').toUpperCase();

    if (supabaseAdmin) {
      const existingActive = await findActiveCheckoutSessionInSupabase(supabaseAdmin, {
        invoiceId: invoice.id,
        amountCents: authoritativeAmountCents,
        currency: authoritativeCurrency,
        provider: 'paystack',
      });
      if (existingActive?.metadata?.accessCode) {
        const reusedSession = {
          sessionId: existingActive.metadata?.sessionId || existingActive.session_reference,
          invoiceId: existingActive.invoice_id,
          invoiceNumber: existingActive.metadata?.invoiceNumber || invoice.invoiceNumber || invoice.invoice_number,
          amountCents: Number(existingActive.amount_cents),
          currency: existingActive.currency || authoritativeCurrency,
          clientEmail: expectedEmail,
          clientBusiness:
            existingActive.metadata?.clientBusiness ||
            order.business_name ||
            order.customerBusinessName ||
            order.contact_name ||
            order.customerFullName,
          accessCode: existingActive.metadata.accessCode,
          reference: existingActive.session_reference,
          expiresAt: existingActive.expires_at,
          status: 'open' as const,
          provider: 'paystack' as const,
          environment: existingActive.metadata?.environment || 'test',
        };
        return res.status(200).json({
          success: true,
          reused: true,
          session: reusedSession,
          accessCode: reusedSession.accessCode,
          reference: reusedSession.reference,
        });
      }
    }

    const origin =
      (req.headers?.origin as string) || `${req.protocol || 'https'}://${req.get?.('host') || 'aviocloud.space'}`;
    const createCheckoutSessionFn =
      deps?.gateway?.createCheckoutSession ||
      paystackPaymentGateway.createCheckoutSession.bind(paystackPaymentGateway);

    let session: any;
    try {
      session = await createCheckoutSessionFn(
        {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber || invoice.invoice_number,
          remainingBalanceCents: authoritativeAmountCents,
          clientBusiness:
            order.business_name ||
            order.customer_business_name ||
            order.customerBusinessName ||
            order.contact_name ||
            order.customerFullName ||
            'AVIO CLOUD Client',
          recipientEmail: expectedEmail,
          currency: authoritativeCurrency,
        },
        origin
      );
    } catch (paystackErr: any) {
      console.error('[PublicOnboardingPaystackInit] Paystack initialization failed (no checkout_sessions row written):', {
        orderId: order.id,
        invoiceId: invoice.id,
        error: paystackErr?.message || 'Paystack error',
      });
      return res.status(502).json({
        success: false,
        error: paystackErr?.message || 'Unable to initialize Paystack checkout session.',
      });
    }

    if (!session?.reference || !session?.checkoutUrl || (session.environment === 'live' && !session.accessCode)) {
      return res.status(502).json({
        success: false,
        error: 'Paystack did not return a valid embedded checkout session. Please retry or contact support.',
      });
    }

    if (supabaseAdmin) {
      const persistRes = await recordCheckoutSessionInSupabase(supabaseAdmin, {
        sessionReference: session.reference,
        clientId: invoice.clientId || invoice.client_id || order.client_id || null,
        orderId: isValidUuid(order.id) ? order.id : null,
        invoiceId: invoice.id,
        amountCents: authoritativeAmountCents,
        currency: authoritativeCurrency,
        authorizationUrl: session.checkoutUrl,
        expiresAt: session.expiresAt,
        metadata: {
          flow: 'direct_onboarding',
          sessionId: session.sessionId,
          reference: session.reference,
          orderId: order.id,
          invoiceNumber: invoice.invoiceNumber || invoice.invoice_number,
          customerEmail: expectedEmail,
          provider: 'paystack',
          environment: session.environment,
          ...(session.accessCode ? { accessCode: session.accessCode } : {}),
        },
      });

      if (!persistRes.success) {
        console.error('[PublicOnboardingPaystackInit] Failed to persist checkout_sessions:', {
          orderId: order.id,
          invoiceId: invoice.id,
          code: persistRes.code || null,
          error: persistRes.error,
        });
        return res.status(500).json({
          success: false,
          error: 'Unable to record onboarding checkout session in database.',
        });
      }
    }

    return res.status(200).json({
      success: true,
      session: {
        sessionId: session.sessionId,
        invoiceId: session.invoiceId,
        invoiceNumber: session.invoiceNumber,
        amountCents: session.amountCents,
        currency: session.currency,
        accessCode: session.accessCode,
        reference: session.reference,
        expiresAt: session.expiresAt,
        status: session.status,
        provider: session.provider,
        environment: session.environment,
      },
      accessCode: session.accessCode,
      reference: session.reference,
      testPending: Boolean(session.checkoutUrl?.includes('paystack_checkout=test_pending')),
    });
  } catch (err: any) {
    console.error('[PublicOnboardingPaystackInit] Error:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Error initializing onboarding Paystack payment.',
    });
  }
}

export async function handleDirectCheckoutRequest(
  req: Request,
  res: Response,
  deps?: ServicePaymentHandlerDeps
) {
  try {
    const {
      packageId,
      fullName,
      businessName,
      email,
      phone,
      websiteUrl,
      requirements,
      referralCode,
      referralClickId,
      honeypot,
    } = req.body || {};

    if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
      return res.status(400).json({ success: false, error: 'Spam submission detected.' });
    }

    if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
      return res.status(400).json({ success: false, error: 'Full name is required.' });
    }

    const emailTrim = email ? String(email).trim().toLowerCase() : '';
    if (!emailTrim || !emailTrim.includes('@') || !emailTrim.includes('.')) {
      return res.status(400).json({ success: false, error: 'A valid email address is required.' });
    }

    if (!phone || typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({ success: false, error: 'Phone/WhatsApp number is required.' });
    }

    if (!packageId || typeof packageId !== 'string' || !packageId.trim()) {
      return res.status(400).json({ success: false, error: 'Managed Services package selection is required.' });
    }

    const origin =
      (req.headers?.origin as string) || `${req.protocol || 'https'}://${req.get?.('host') || 'aviocloud.space'}`;
    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();

    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Authoritative database checkout service is unavailable.',
      });
    }

    let order: any = null;
    let invoice: any = null;

    if (supabaseAdmin) {
      try {
        const sbRes = await createDirectOrderInSupabase(supabaseAdmin, {
          packageId: packageId.trim(),
          fullName: fullName.trim(),
          businessName: businessName?.trim(),
          email: emailTrim,
          phone: phone.trim(),
          websiteUrl: websiteUrl?.trim(),
          requirements: requirements?.trim(),
          referralCode: referralCode ? String(referralCode) : undefined,
          referralClickId: referralClickId ? String(referralClickId) : undefined,
          origin,
        });
        order = sbRes.order;
        invoice = sbRes.invoice;
      } catch (sbErr: any) {
        if (sbErr?.isValidation) {
          return res.status(400).json({ success: false, error: sbErr.message });
        }
        console.error('[CheckoutDirect] Failed to initialize onboarding order/invoice in Supabase:', {
          message: sbErr?.message || 'Database error',
        });
        return res.status(500).json({
          success: false,
          error: 'Unable to initialize onboarding order in database.',
        });
      }
    } else {
      const dbRes = dbManager.createDirectOrder({
        packageId: packageId.trim(),
        fullName: fullName.trim(),
        businessName: businessName?.trim(),
        email: emailTrim,
        phone: phone.trim(),
        websiteUrl: websiteUrl?.trim(),
        requirements: requirements?.trim(),
        referralCode: referralCode ? String(referralCode) : undefined,
      });

      order = dbRes.order;
      invoice = dbRes.invoice;

      if (!invoice || !order) {
        return res.status(400).json({ success: false, error: dbRes.error || 'Failed to initialize order.' });
      }
    }

    if (!invoice || !order) {
      return res.status(500).json({ success: false, error: 'Failed to initialize order and invoice.' });
    }

    const authoritativeAmountCents = Number(
      invoice.remainingBalanceCents ??
        invoice.remaining_balance_cents ??
        invoice.totalAmountCents ??
        invoice.total_cents ??
        0
    );
    const authoritativeCurrency = String(invoice.currency || 'ZAR').toUpperCase();

    // Reuse an existing active checkout session if one is already initialized for this unpaid invoice
    if (supabaseAdmin) {
      if (!isValidUuid(invoice.id)) {
        console.error('[CheckoutDirect] Refusing checkout_sessions insert for non-UUID invoice:', {
          orderId: order.id,
          invoiceId: invoice.id,
        });
        return res.status(500).json({
          success: false,
          error: 'Unable to record onboarding checkout session in database.',
        });
      }

      const existingActive = await findActiveCheckoutSessionInSupabase(supabaseAdmin, {
        invoiceId: invoice.id,
        amountCents: authoritativeAmountCents,
        currency: authoritativeCurrency,
        provider: 'paystack',
      });

      if (existingActive?.metadata?.accessCode) {
        const reusedSession = {
          sessionId: existingActive.metadata?.sessionId || existingActive.session_reference,
          invoiceId: existingActive.invoice_id,
          invoiceNumber: existingActive.metadata?.invoiceNumber || invoice.invoiceNumber || invoice.invoice_number,
          amountCents: Number(existingActive.amount_cents),
          currency: existingActive.currency || authoritativeCurrency,
          clientEmail: emailTrim,
          clientBusiness: businessName?.trim() || fullName.trim(),
          accessCode: existingActive.metadata.accessCode,
          reference: existingActive.session_reference,
          expiresAt: existingActive.expires_at,
          status: 'open' as const,
          provider: 'paystack' as const,
          environment: existingActive.metadata?.environment || 'test',
        };
        return res.status(200).json({
          success: true,
          reused: true,
          order,
          invoice,
          reference: reusedSession.reference,
          accessCode: reusedSession.accessCode,
          session: reusedSession,
          message: 'Direct order and invoice initialized successfully.',
        });
      }
    }

    const createCheckoutSessionFn =
      deps?.gateway?.createCheckoutSession ||
      paystackPaymentGateway.createCheckoutSession.bind(paystackPaymentGateway);

    let session: any = null;
    try {
      session = await createCheckoutSessionFn(
        {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber || invoice.invoice_number,
          remainingBalanceCents: authoritativeAmountCents,
          clientBusiness: businessName?.trim() || fullName.trim(),
          recipientEmail: emailTrim,
          currency: authoritativeCurrency,
        },
        origin
      );
    } catch (gateErr: any) {
      console.error('[CheckoutDirect] Paystack session initialization failed (no checkout_sessions row written):', {
        orderId: order.id,
        invoiceId: invoice.id,
        error: gateErr?.message || 'Paystack error',
      });
      return res.status(502).json({
        success: false,
        error: gateErr?.message || 'Unable to initialize Paystack checkout session.',
      });
    }

    if (!session?.reference || !session?.checkoutUrl || (session.environment === 'live' && !session.accessCode)) {
      return res.status(502).json({
        success: false,
        error: 'Paystack did not return a valid embedded checkout session. Please retry or contact support.',
      });
    }

    if (supabaseAdmin) {
      const persistRes = await recordCheckoutSessionInSupabase(supabaseAdmin, {
        sessionReference: session.reference,
        clientId: invoice.clientId || invoice.client_id || order.client_id || order.clientId || null,
        orderId: isValidUuid(order.id) ? order.id : null,
        invoiceId: invoice.id,
        amountCents: authoritativeAmountCents,
        currency: authoritativeCurrency,
        authorizationUrl: session.checkoutUrl,
        expiresAt: session.expiresAt,
        metadata: {
          flow: 'direct_onboarding',
          sessionId: session.sessionId,
          reference: session.reference,
          orderId: order.id,
          invoiceNumber: invoice.invoiceNumber || invoice.invoice_number,
          customerEmail: emailTrim,
          provider: 'paystack',
          environment: session.environment,
          ...(session.accessCode ? { accessCode: session.accessCode } : {}),
        },
      });

      if (!persistRes.success) {
        console.error('[CheckoutDirect] Failed to persist checkout_sessions:', {
          orderId: order.id,
          invoiceId: invoice.id,
          code: persistRes.code || null,
          error: persistRes.error,
        });
        return res.status(500).json({
          success: false,
          error: 'Unable to record onboarding checkout session in database.',
        });
      }
    }

    return res.status(200).json({
      success: true,
      order,
      invoice,
      reference: session.reference,
      accessCode: session.accessCode,
      testPending: Boolean(session.checkoutUrl?.includes('paystack_checkout=test_pending')),
      session: {
        sessionId: session.sessionId,
        invoiceId: session.invoiceId,
        invoiceNumber: session.invoiceNumber,
        amountCents: session.amountCents,
        currency: session.currency,
        accessCode: session.accessCode,
        reference: session.reference,
        expiresAt: session.expiresAt,
        status: session.status,
        provider: session.provider,
        environment: session.environment,
      },
      message: 'Direct order and invoice initialized successfully.',
    });
  } catch (err: any) {
    console.error('[CheckoutDirect] Unexpected error:', err?.message || err);
    return res.status(500).json({ success: false, error: err?.message || 'Error processing direct order.' });
  }
}

export async function handleServiceChargeTokenRequest(
  req: Request,
  res: Response,
  deps?: ServicePaymentHandlerDeps
) {
  try {
    const { orderId, invoiceId, token, email } = req.body || {};

    if (!token || typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({ success: false, error: 'Payment transaction reference is required.' });
    }
    const cleanToken = token.trim();

    if (!invoiceId && !orderId) {
      return res.status(400).json({ success: false, error: 'Invoice ID or Order ID is required.' });
    }

    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ success: false, error: 'Customer email address is required for verification.' });
    }

    const cleanOrderId = typeof orderId === 'string' && orderId.trim() ? orderId.trim() : undefined;
    const cleanInvoiceId = typeof invoiceId === 'string' && invoiceId.trim() ? invoiceId.trim() : undefined;

    const supabaseAdmin = deps && 'supabaseAdmin' in deps ? deps.supabaseAdmin : getSupabaseAdmin();
    if (!supabaseAdmin && process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        error: 'Authoritative database payment settlement service is unavailable.',
      });
    }

    const verifyTransactionFn =
      deps?.gateway?.verifyTransaction ||
      paystackPaymentGateway.verifyTransaction.bind(paystackPaymentGateway);
    const getSessionFn =
      deps?.gateway?.getSession ||
      paystackPaymentGateway.getSession.bind(paystackPaymentGateway);

    const { order, invoice: targetInvoice, memOrder } = await resolveDirectOrderAndInvoice({
      supabaseAdmin,
      orderId: cleanOrderId,
      invoiceId: cleanInvoiceId,
    });

    if (cleanOrderId && !order) {
      return res.status(404).json({ success: false, error: 'Onboarding order could not be found.' });
    }

    if (!targetInvoice) {
      return res.status(404).json({ success: false, error: 'Invoice could not be found.' });
    }

    // Require direct onboarding order association so public endpoint cannot settle unrelated portal invoices
    if (!order) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Invoice is not associated with a direct onboarding order.',
      });
    }

    const orderInvoiceId = order.invoice_id || order.invoiceId;
    if (orderInvoiceId && orderInvoiceId !== targetInvoice.id) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Order does not match the specified invoice.',
      });
    }

    const orderEmail = normalizeEmail(order.contact_email || order.customer_email || order.customerEmail);
    const invoiceEmail = normalizeEmail(targetInvoice.recipientEmail || targetInvoice.client_profiles?.email);
    const expectedCustomerEmail = orderEmail || invoiceEmail;

    if (!expectedCustomerEmail || expectedCustomerEmail !== cleanEmail) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Email does not match onboarding order customer.',
      });
    }

    const invStatusLower = String(targetInvoice.status || '').toLowerCase();
    if (
      targetInvoice.supersededByInvoiceId ||
      targetInvoice.superseded_by_invoice_id ||
      ['void', 'cancelled', 'refunded', 'superseded'].includes(invStatusLower)
    ) {
      return res.status(400).json({
        success: false,
        error: 'Cannot settle payment against a cancelled, refunded, superseded, or voided invoice.',
      });
    }

    const orderStatusLower = String(order.status || '').toLowerCase();
    const authoritativeTotalCents = Math.round(
      Number(
        targetInvoice.totalAmountCents ??
          targetInvoice.total_cents ??
          targetInvoice.remainingBalanceCents ??
          targetInvoice.remaining_balance_cents ??
          0
      )
    );
    const remainingBalanceCents = Math.round(
      Number(
        targetInvoice.remainingBalanceCents ??
          targetInvoice.remaining_balance_cents ??
          authoritativeTotalCents
      )
    );

    return await withPaymentSettlementLock(cleanToken, async () => {
      // 1. Check existing recorded payments and checkout sessions
      const checkoutSession = supabaseAdmin
        ? await getCheckoutSessionByReferenceInSupabase(supabaseAdmin, cleanToken)
        : null;
      const gatewaySession = getSessionFn(cleanToken);

      const recordedPayment = supabaseAdmin
        ? await findExistingPaymentByReferenceInSupabase(supabaseAdmin, cleanToken)
        : dbManager.getAllPayments().find((p) => p.gatewayTransactionId === cleanToken) || null;

      if (checkoutSession) {
        if (!recordedPayment) {
          if (checkoutSession.status === 'expired' || checkoutSession.status === 'abandoned') {
            return res.status(400).json({
              success: false,
              error: `Checkout session cannot be settled because its status is ${checkoutSession.status}.`,
            });
          }
          if (
            checkoutSession.status === 'initialized' &&
            checkoutSession.expires_at &&
            new Date(checkoutSession.expires_at).getTime() <= Date.now()
          ) {
            return res.status(400).json({
              success: false,
              error: 'Checkout session has expired.',
            });
          }
        }
        if (checkoutSession.invoice_id && checkoutSession.invoice_id !== targetInvoice.id) {
          return res.status(403).json({
            success: false,
            error: 'Access denied: Transaction reference belongs to another invoice.',
          });
        }
        if (checkoutSession.order_id && isValidUuid(order.id) && checkoutSession.order_id !== order.id) {
          return res.status(403).json({
            success: false,
            error: 'Access denied: Checkout session belongs to another onboarding order.',
          });
        }
        const sessEmail = normalizeEmail(checkoutSession.metadata?.customerEmail || checkoutSession.metadata?.clientEmail);
        if (sessEmail && sessEmail !== cleanEmail) {
          return res.status(403).json({
            success: false,
            error: 'Access denied: Transaction reference belongs to a different customer.',
          });
        }
      }

      // 2. Authoritative gateway verification (MUST fail closed when invalid)
      const verification = await verifyTransactionFn(cleanToken);
      if (!verification || !verification.valid) {
        return res.status(400).json({
          success: false,
          error: verification?.reason || 'Paystack transaction verification failed. Payment not confirmed.',
        });
      }

      const verifiedRef = String(verification.reference || cleanToken).trim();
      if (verifiedRef !== cleanToken) {
        return res.status(400).json({
          success: false,
          error: 'Verified transaction reference mismatch.',
        });
      }

      // 3. Enforce strict binding between verified reference and invoice/order/customer
      const sessionInvoiceId = checkoutSession?.invoice_id || gatewaySession?.invoiceId;
      const metaInvoiceId = verification.metadata?.invoiceId ? String(verification.metadata.invoiceId).trim() : undefined;

      if (metaInvoiceId && metaInvoiceId !== targetInvoice.id && metaInvoiceId !== (targetInvoice.invoiceNumber || targetInvoice.invoice_number)) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: Paystack transaction belongs to another invoice.',
        });
      }

      if (!sessionInvoiceId && !metaInvoiceId) {
        return res.status(400).json({
          success: false,
          error: 'Transaction reference is not bound to this invoice or checkout session.',
        });
      }

      if (sessionInvoiceId && sessionInvoiceId !== targetInvoice.id) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: Checkout session belongs to another invoice.',
        });
      }

      const verifiedCustomerEmail = normalizeEmail(verification.customerEmail);
      if (verifiedCustomerEmail && verifiedCustomerEmail !== expectedCustomerEmail) {
        return res.status(403).json({
          success: false,
          error: 'Access denied: Paystack transaction customer does not match onboarding customer.',
        });
      }

      // 4. Enforce authoritative database currency and amount
      const invoiceCurrency = String(targetInvoice.currency || 'ZAR').toUpperCase();
      const verifiedCurrency = String(verification.currency || '').toUpperCase();
      if (!verifiedCurrency || verifiedCurrency !== invoiceCurrency) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment currency does not match invoice currency.',
        });
      }

      const verifiedAmountCents = Math.round(Number(verification.amountCents ?? 0));
      if (!Number.isFinite(verifiedAmountCents) || verifiedAmountCents <= 0) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment amount must be greater than zero.',
        });
      }

      if (checkoutSession && Number(checkoutSession.amount_cents) !== verifiedAmountCents) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment amount does not match checkout session amount.',
        });
      }

      const invNumber = targetInvoice.invoice_number || targetInvoice.invoiceNumber;

      const queueOnboardingPaymentConfirmation = async (payment: any) => {
        if (!supabaseAdmin || !expectedCustomerEmail) return;
        const amount = new Intl.NumberFormat('en-ZA', {
          style: 'currency',
          currency: invoiceCurrency,
        }).format(verifiedAmountCents / 100);
        const appUrl = (process.env.APP_URL || 'https://www.aviocloud.space').replace(/\/$/, '');
        const portalUrl = `${appUrl}/login`;
        try {
          await queueAndAttemptTransactionalEmail(supabaseAdmin, {
            idempotencyKey: `payment-confirmation:${payment?.id || verifiedRef}`,
            to: expectedCustomerEmail,
            subject: `Payment received — invoice ${invNumber}`,
            type: 'payment_confirmation',
            text: `We have received your payment of ${amount} for AVIO CLOUD invoice ${invNumber}. Reference: ${verifiedRef}. Sign in to view your updated invoice and receipt: ${portalUrl}`,
            html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>Payment received</h2><p>We have successfully received your payment for invoice <strong>${escapeEmailHtml(invNumber)}</strong>.</p><p><strong>Amount received: ${escapeEmailHtml(amount)}</strong></p><p>Reference: ${escapeEmailHtml(verifiedRef)}</p><p><a href="${escapeEmailHtml(portalUrl)}">Sign in to view your updated invoice and receipt.</a></p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
            metadata: {
              invoiceId: targetInvoice.id,
              invoiceNumber: invNumber,
              paymentId: payment?.id || null,
              reference: verifiedRef,
              source: 'direct_onboarding_verify',
            },
          });
        } catch (emailError: any) {
          // Email delivery is a side effect; never reverse or fail a settled payment.
          console.warn('[OnboardingPaymentEmail] Payment settled but confirmation could not be queued:', emailError?.message || 'Unknown error.');
        }
      };

      // Helper to resolve existing portal invite token safely without creating duplicates
      const resolveExistingInviteToken = async (): Promise<string | null> => {
        if (!supabaseAdmin && memOrder) {
          const clientDir = dbManager.getAllClientsDirectory();
          const client = clientDir.clients.find(
            (c: any) => c.email.toLowerCase() === expectedCustomerEmail
          );
          if (client?.portalInviteToken) return client.portalInviteToken;
        }
        return null;
      };

      // 5. Idempotent Retry vs Conflict check for existing recorded payment
      if (recordedPayment) {
        const recordedInvId = recordedPayment.invoice_id || recordedPayment.invoiceId;
        const recordedAmtCents = Math.round(Number(recordedPayment.amount_cents ?? recordedPayment.amountCents ?? 0));
        const recordedCurrency = String(recordedPayment.currency || 'ZAR').toUpperCase();

        if (
          recordedInvId !== targetInvoice.id ||
          recordedAmtCents !== verifiedAmountCents ||
          recordedCurrency !== verifiedCurrency
        ) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: 'Payment reference conflicts with an existing settlement (different invoice, amount, or currency).',
          });
        }

        if (authoritativeTotalCents > 0 && verifiedAmountCents !== authoritativeTotalCents) {
          return res.status(400).json({
            success: false,
            error: 'Verified payment amount does not match expected onboarding invoice total.',
          });
        }

        let fulfillment: any = null;
        let fulfillmentPending = false;
        if (supabaseAdmin) {
          try {
            fulfillment = await fulfillDirectOrderOnPaymentInSupabase(supabaseAdmin, targetInvoice.id, recordedPayment);
          } catch (error) {
            fulfillmentPending = true;
            console.error('[PublicOnboardingVerify] Duplicate payment fulfillment remains pending:', error);
          }
        }
        const existingInviteToken = fulfillment?.invitationToken || await resolveExistingInviteToken();
        const formattedExisting = supabaseAdmin
          ? formatSupabasePaymentRecord(recordedPayment, targetInvoice)
          : recordedPayment;

        return res.status(200).json({
          success: true,
          verified: true,
          duplicate: true,
          message: fulfillmentPending
            ? 'Payment is already recorded. Service activation is being retried automatically.'
            : 'Payment has already been verified and reconciled.',
          payment: formattedExisting,
          invoiceNumber: invNumber,
          transactionId: verifiedRef,
          amountCents: verifiedAmountCents,
          fulfillmentPending,
          ...(existingInviteToken
            ? { invitationUrl: `/portal/accept-invite?token=${existingInviteToken}` }
            : {}),
        });
      }

      // 6. New settlement eligibility checks
      if (checkoutSession?.status === 'verified') {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: 'Checkout session has already been verified and settled under another reference.',
        });
      }

      if (invStatusLower === 'paid' || orderStatusLower === 'paid' || orderStatusLower === 'completed' || remainingBalanceCents <= 0) {
        return res.status(409).json({
          success: false,
          error: 'This onboarding order invoice has already been settled.',
        });
      }

      if (verifiedAmountCents !== remainingBalanceCents) {
        return res.status(400).json({
          success: false,
          error: 'Verified payment amount does not match expected onboarding invoice total.',
        });
      }

      // 7. Single authoritative atomic settlement (Supabase OR isolated non-production dev/test dbManager)
      const eventId = `evt_ps_onb_${verifiedRef}`;

      if (supabaseAdmin) {
        const sbResult = await settlePaymentAtomicallyInSupabase(supabaseAdmin, {
          eventId,
          invoiceId: targetInvoice.id,
          amountCents: verifiedAmountCents,
          transactionId: verifiedRef,
          gateway: 'paystack',
          currency: invoiceCurrency,
          sessionReference: checkoutSession?.session_reference || verifiedRef,
          customerEmail: expectedCustomerEmail,
          rawPayload: {
            source: 'direct_onboarding_verify',
            orderId: order.id,
            reference: verifiedRef,
            metadata: verification.metadata,
          },
        });

        if (sbResult.conflict) {
          return res.status(409).json({
            success: false,
            conflict: true,
            error: sbResult.error || 'Payment reference conflicts with an existing settlement.',
          });
        }

        if (sbResult.duplicate) {
          await queueOnboardingPaymentConfirmation(sbResult.payment);
          return res.status(200).json({
            success: true,
            verified: true,
            duplicate: true,
            message: sbResult.fulfillmentPending
              ? 'Payment is already recorded. Service activation is being retried automatically.'
              : sbResult.awaitingFullPayment
                ? 'Payment is recorded. Service activation will complete once the invoice is paid in full.'
                : 'Payment has already been verified and reconciled.',
            payment: sbResult.payment,
            invoiceNumber: invNumber,
            transactionId: verifiedRef,
            amountCents: verifiedAmountCents,
            fulfillmentPending: Boolean(sbResult.fulfillmentPending),
            awaitingFullPayment: Boolean(sbResult.awaitingFullPayment),
            ...(sbResult.invitationToken
              ? { invitationUrl: `/portal/accept-invite?token=${sbResult.invitationToken}` }
              : {}),
          });
        }

        if (!sbResult.success) {
          if (sbResult.rpcUnavailable || sbResult.rpcFailed) {
            return res.status(sbResult.rpcUnavailable ? 503 : 500).json({
              success: false,
              error: sbResult.error || 'Atomic payment settlement failed.',
            });
          }
          return res.status(400).json({
            success: false,
            error: sbResult.error || 'Failed to settle onboarding payment.',
          });
        }

        await queueOnboardingPaymentConfirmation(sbResult.payment);
        const onboardingMessage = sbResult.fulfillmentPending
          ? 'Payment received. Your service activation is being retried automatically.'
          : sbResult.awaitingFullPayment
            ? 'Payment received. Your service will activate once the invoice is paid in full.'
            : 'Payment completed successfully. Your managed service is now activated!';
        return res.status(200).json({
          success: true,
          verified: true,
          message: onboardingMessage,
          payment: sbResult.payment,
          invoiceNumber: invNumber,
          transactionId: verifiedRef,
          amountCents: verifiedAmountCents,
          fulfillmentPending: Boolean(sbResult.fulfillmentPending),
          awaitingFullPayment: Boolean(sbResult.awaitingFullPayment),
          ...(sbResult.invitationToken
            ? { invitationUrl: `/portal/accept-invite?token=${sbResult.invitationToken}` }
            : {}),
        });
      }

      // Isolated non-production in-memory store (only when Supabase is not configured)
      const dbResult = dbManager.processGatewayPayment({
        provider: 'paystack',
        eventId,
        invoiceId: targetInvoice.id,
        amountCents: verifiedAmountCents,
        transactionId: verifiedRef,
        currency: invoiceCurrency,
        customerEmail: expectedCustomerEmail,
      });

      if (dbResult.conflict) {
        return res.status(409).json({
          success: false,
          conflict: true,
          error: dbResult.error || 'Payment reference conflicts with an existing settlement.',
        });
      }

      if (dbResult.duplicate) {
        const existingInviteToken = await resolveExistingInviteToken();
        return res.status(200).json({
          success: true,
          verified: true,
          duplicate: true,
          message: 'Payment has already been verified and reconciled.',
          payment: dbResult.payment,
          invoiceNumber: invNumber,
          transactionId: verifiedRef,
          amountCents: verifiedAmountCents,
          ...(existingInviteToken
            ? { invitationUrl: `/portal/accept-invite?token=${existingInviteToken}` }
            : {}),
        });
      }

      if (!dbResult.success) {
        return res.status(400).json({
          success: false,
          error: dbResult.error || 'Onboarding payment settlement failed.',
        });
      }

      let resolvedInviteToken: string | null = dbResult.clientInviteToken || null;
      if (memOrder && !resolvedInviteToken) {
        resolvedInviteToken = await resolveExistingInviteToken();
      }

      return res.status(200).json({
        success: true,
        verified: true,
        message: 'Payment completed successfully. Your managed service is now activated!',
        payment: dbResult.payment,
        invoiceNumber: invNumber,
        transactionId: verifiedRef,
        amountCents: verifiedAmountCents,
        ...(resolvedInviteToken
          ? { invitationUrl: `/portal/accept-invite?token=${resolvedInviteToken}` }
          : {}),
      });
    });
  } catch (err: any) {
    console.error('Error verifying onboarding payment:', err?.message || err);
    return res.status(500).json({ success: false, error: 'Internal server error processing payment.' });
  }
}

export async function handleListPublicServicePackagesRequest(
  _req: Request,
  res: Response,
  deps?: ServicePaymentHandlerDeps
) {
  try {
    const hasExplicitDeps = Boolean(deps && 'supabaseAdmin' in deps);
    const supabaseAdmin = hasExplicitDeps ? deps!.supabaseAdmin : getSupabaseAdmin();
    const isLocalDevFallbackAllowed =
      !hasExplicitDeps &&
      process.env.NODE_ENV !== 'production' &&
      process.env.NODE_ENV !== 'test';

    if (supabaseAdmin) {
      const packages = await listPublicServicePackagesFromSupabase(supabaseAdmin);
      return res.status(200).json({
        success: true,
        packages,
      });
    }

    const supabaseClient = hasExplicitDeps ? null : getSupabaseClient();
    if (supabaseClient) {
      try {
        const packages = await listPublicServicePackagesFromSupabase(supabaseClient);
        return res.status(200).json({
          success: true,
          packages,
        });
      } catch (anonErr: any) {
        if (isLocalDevFallbackAllowed) {
          console.warn(
            '[PublicServicePackages] Public Supabase read blocked while privileged service_role key is unavailable in local development; using local development package catalog fallback:',
            anonErr?.message || anonErr
          );
          return res.status(200).json({
            success: true,
            packages: dbManager.getPublicServicePackages(),
          });
        }
        throw anonErr;
      }
    }

    if (isLocalDevFallbackAllowed) {
      return res.status(200).json({
        success: true,
        packages: dbManager.getPublicServicePackages(),
      });
    }

    return res.status(503).json({
      success: false,
      error: 'Authoritative service pricing database is unavailable.',
    });
  } catch (err: any) {
    console.error('[PublicServicePackages] Failed to load active packages from Supabase:', err?.message || err);
    return res.status(500).json({
      success: false,
      error: err?.message || 'Unable to load active service packages.',
    });
  }
}

export function createExpressApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Configure trusted proxy handling for accurate client IP resolution behind reverse proxies
  const trustProxySetting = process.env.TRUST_PROXY || (process.env.NODE_ENV === 'production' ? '1' : false);
  if (trustProxySetting) {
    app.set('trust proxy', trustProxySetting);
  }

  app.use(
    express.json({
      limit: '100kb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  // Published AVIO enquiry forms submit native URL-encoded HTML form data.
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));

  // Mount portalRouter and Paystack routes (includes /api/payments/webhook/paystack & /standard)
  app.use('/api/portal', portalRouter);
  registerPaystackRoutes(app, portalRouter);

  // Safe system configuration healthcheck (never returns sensitive values)
  app.get('/api/system/status', (_req, res) => {
    return res.status(200).json({
      success: true,
      supabaseConnected: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
    });
  });

  // Public endpoint: returns safe public key for Paystack Checkout (never exposes secret keys)
  app.get('/api/payments/public-key', (_req, res) => {
    try {
      const creds = paystackConfigService.getActiveCredentials();
      const fallbackPublicKey = process.env.NODE_ENV === 'production' ? '' : 'pk_test_aviocloud_placeholder';
      return res.status(200).json({
        success: true,
        publicKey: creds.publicKey || fallbackPublicKey,
        environment: creds.environment,
        enabled: creds.enabled,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Unable to retrieve payment configuration.' });
    }
  });

  // Resilient Supabase Management Leads Insertion via Canonical CRM Adapter
  async function safeInsertManagementLead(supabase: any, rawPayload: any) {
    const { payload, error: valErr } = toCanonicalInsertPayload(rawPayload);
    if (valErr) {
      return { data: null, error: { message: valErr } };
    }

    const { data: sbInserted, error: sbError } = await supabase
      .from('management_leads')
      .insert(payload)
      .select(CANONICAL_LEAD_COLUMNS)
      .single();

    return { data: sbInserted as CanonicalLeadRow | null, error: sbError };
  }

  // ====================================================================
  // Public Affiliate Programme Endpoints
  // ====================================================================

  // POST /api/affiliates/apply: Public Affiliate Application Endpoint
  app.post('/api/affiliates/apply', contactLimiter, async (req, res) => {
    try {
      const {
        fullName, email, whatsapp, country, businessName, promotionalPlatform,
        promotionalUrl, audienceSize, audienceDescription, promotionStrategy,
        preferredContactMethod, termsAccepted, honeypot,
      } = req.body || {};

      if (typeof honeypot === 'string' && honeypot.trim()) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanWhatsapp = typeof whatsapp === 'string' ? whatsapp.trim() : '';
      const cleanPlatform = typeof promotionalPlatform === 'string' ? promotionalPlatform.trim() : '';
      if (!cleanName || cleanName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
          cleanEmail.length > 254 || !cleanWhatsapp || cleanWhatsapp.length > 40 ||
          !cleanPlatform || cleanPlatform.length > 120) {
        return res.status(400).json({
          success: false,
          error: 'Enter a valid name, email address, WhatsApp number and primary promotional platform.',
        });
      }
      if (termsAccepted === false) {
        return res.status(400).json({ success: false, error: 'You must accept the affiliate programme terms and conditions.' });
      }

      const cleanOptional = (value: unknown, max: number) =>
        typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
      const supabase = getSupabaseAdmin();
      let affiliate: any = null;

      if (supabase) {
        const { data: existing, error: existingError } = await supabase
          .from('affiliates')
          .select('id')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (existingError) throw existingError;
        if (existing) {
          return res.status(409).json({
            success: false,
            error: 'An affiliate application or account with this email address already exists. Please sign in or contact operations.',
          });
        }

        let referralCode = '';
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate = `AVIO-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          const { data: codeMatch, error: codeError } = await supabase
            .from('affiliates')
            .select('id')
            .eq('referral_code', candidate)
            .maybeSingle();
          if (codeError) throw codeError;
          if (!codeMatch) { referralCode = candidate; break; }
        }
        if (!referralCode) throw new Error('Unable to allocate a unique affiliate referral code. Please try again.');

        const bankingDetails = {
          country: cleanOptional(country, 80) || 'South Africa',
          businessName: cleanOptional(businessName, 160),
          promotionalPlatform: cleanPlatform,
          promotionalUrl: cleanOptional(promotionalUrl, 500),
          audienceSize: cleanOptional(audienceSize, 80),
          audienceDescription: cleanOptional(audienceDescription, 1000),
          promotionStrategy: cleanOptional(promotionStrategy, 2000),
          preferredContactMethod: cleanOptional(preferredContactMethod, 40) || 'Email',
          termsAccepted: termsAccepted !== false,
          termsAcceptedAt: new Date().toISOString(),
        };
        const { data: inserted, error: insertError } = await supabase
          .from('affiliates')
          .insert({
            full_name: cleanName,
            email: cleanEmail,
            phone: cleanWhatsapp,
            referral_code: referralCode,
            status: 'Pending',
            banking_details: bankingDetails,
          })
          .select('id, full_name, email, phone, referral_code, status, created_at')
          .single();

        if (insertError) {
          if (insertError.code === '23505') {
            return res.status(409).json({
              success: false,
              error: 'An affiliate application or account with this email address already exists.',
            });
          }
          throw insertError;
        }
        affiliate = {
          id: inserted.id,
          fullName: inserted.full_name,
          email: inserted.email,
          normalizedEmail: inserted.email,
          whatsapp: inserted.phone || '',
          country: bankingDetails.country,
          businessName: bankingDetails.businessName || undefined,
          promotionalPlatform: bankingDetails.promotionalPlatform,
          promotionalUrl: bankingDetails.promotionalUrl || undefined,
          audienceSize: bankingDetails.audienceSize || undefined,
          audienceDescription: bankingDetails.audienceDescription || undefined,
          promotionStrategy: bankingDetails.promotionStrategy || undefined,
          preferredContactMethod: bankingDetails.preferredContactMethod,
          termsAccepted: true,
          referralCode: inserted.referral_code,
          status: inserted.status,
          createdAt: inserted.created_at,
        };

        // Keep the separate review queue in sync; the affiliates row remains authoritative.
        const { error: applicationError } = await supabase.from('affiliate_applications').insert({
          full_name: cleanName,
          email: cleanEmail,
          phone: cleanWhatsapp,
          promotional_strategy: bankingDetails.promotionStrategy || bankingDetails.promotionalPlatform,
          status: 'Pending',
        });
        if (applicationError) {
          console.warn('[AffiliateApplication] Could not create secondary review-queue row:', applicationError.message);
        }
      } else {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            success: false,
            error: 'Affiliate application service is unavailable. No local fallback was used.',
          });
        }
        const localResult = dbManager.createAffiliateApplication({
          fullName: cleanName,
          email: cleanEmail,
          whatsapp: cleanWhatsapp,
          country,
          businessName,
          promotionalPlatform: cleanPlatform,
          promotionalUrl,
          audienceSize,
          audienceDescription,
          promotionStrategy,
          preferredContactMethod,
          termsAccepted,
        });
        if (!localResult.success || !localResult.affiliate) {
          return res.status(400).json({ success: false, error: localResult.error || 'Unable to submit application.' });
        }
        affiliate = localResult.affiliate;
      }

      const emailSupabase = getSupabaseAdmin();
      if (emailSupabase && affiliate) {
        try {
          const applicantName = String(affiliate.fullName || 'there');
          const applicantEmail = String(affiliate.normalizedEmail || affiliate.email || '').trim().toLowerCase();
          if (applicantEmail) {
            await queueAndAttemptTransactionalEmail(emailSupabase, {
              idempotencyKey: `affiliate-application-received:${affiliate.id || applicantEmail}`,
              to: applicantEmail,
              toName: applicantName,
              subject: 'We received your AVIO CLOUD affiliate application',
              type: 'affiliate_application_received',
              text: `Hello ${applicantName}, we have received your AVIO CLOUD affiliate application. Our team will review it and contact you by email once a decision has been made. No account is activated until approval.`,
              html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#171717"><h2>Application received</h2><p>Hello ${applicantName.replace(/[&<>"']/g, (ch: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string))},</p><p>We have received your AVIO CLOUD affiliate application.</p><p>Our team will review your application and contact you by email once a decision has been made.</p><p>Your affiliate account is not active until approval.</p><p>AVIO CLOUD<br/>hello@aviocloud.space</p></div>`,
              metadata: { affiliateId: affiliate.id || null },
            });
          }
        } catch (mailErr: any) {
          console.warn('[AffiliateApplicationEmail] Application saved but confirmation could not be queued:', mailErr?.message || 'Unknown error.');
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Your affiliate application has been submitted successfully. Our operations team will review it and contact you via email.',
        affiliate,
      });
    } catch (err: any) {
      console.error('[AffiliateApplication] Could not submit application:', err?.message || 'Unknown error.');
      return res.status(500).json({ success: false, error: 'Unable to submit your affiliate application right now.' });
    }
  });

  // POST /api/affiliates/track-click: Attribution Click Tracking
  app.post('/api/affiliates/track-click', affiliateTrackingLimiter, async (req, res) => {
    try {
      const { referralCode, landingPage, sessionRef } = req.body || {};
      const cleanCode = typeof referralCode === 'string' ? referralCode.trim().toUpperCase() : '';
      if (!cleanCode || cleanCode.length > 40) {
        return res.status(400).json({ success: false, error: 'A valid referral code is required.' });
      }
      const cleanLandingPage = typeof landingPage === 'string' && landingPage.startsWith('/')
        ? landingPage.slice(0, 500)
        : '/';
      const clientIp = req.ip || req.socket?.remoteAddress || undefined;
      const supabase = getSupabaseAdmin();

      if (supabase) {
        const result = await trackAffiliateClickInSupabase(supabase, cleanCode, cleanLandingPage, sessionRef, clientIp);
        if (!result.success) return res.status(400).json({ success: false, error: result.error || 'Invalid referral code.' });
        return res.status(200).json(result);
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ success: false, error: 'Affiliate tracking is unavailable. No local fallback was used.' });
      }
      return res.status(200).json(dbManager.trackAffiliateClick(cleanCode, cleanLandingPage, sessionRef, clientIp));
    } catch (err: any) {
      console.error('[AffiliateClickTracking] Failed:', err?.message || 'Unknown error.');
      return res.status(503).json({ success: false, error: 'Affiliate tracking is temporarily unavailable.' });
    }
  });

  // ====================================================================
  // Path A: Public Tax Policy, Service Packages Catalogue & Direct Checkout
  // ====================================================================
  app.get('/api/public/tax-settings', async (_req, res) => {
    try {
      const supabaseAdmin = getSupabaseAdmin();
      const isLocalDevFallbackAllowed =
        process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test';

      if (supabaseAdmin) {
        const taxSettings = await getPublicTaxSettingsFromSupabase(supabaseAdmin);
        return res.status(200).json({ success: true, taxSettings });
      }

      const supabaseClient = getSupabaseClient();
      if (supabaseClient) {
        try {
          const taxSettings = await getPublicTaxSettingsFromSupabase(supabaseClient);
          return res.status(200).json({ success: true, taxSettings });
        } catch (anonErr: any) {
          if (isLocalDevFallbackAllowed) {
            console.warn(
              '[PublicTaxSettings] Public client read failed while privileged service_role key is unavailable in local development; using local verified defaults:',
              anonErr?.message || anonErr
            );
            return res.status(200).json({
              success: true,
              taxSettings: dbManager.getPublicTaxSettings(),
            });
          }
          throw anonErr;
        }
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Public tax settings service is temporarily unavailable.',
        });
      }

      const taxSettings = dbManager.getPublicTaxSettings();
      return res.status(200).json({ success: true, taxSettings });
    } catch (err: any) {
      console.error('[PublicTaxSettings] Failed to load public tax policy:', err?.message || err);
      return res.status(500).json({ success: false, error: 'Unable to load public tax policy.' });
    }
  });

  // Public Resources, Editorial Guides, Dynamic XML Sitemap & Robots.txt
  const resolvePublicResourcesDbClient = () => getSupabaseAdmin() || getSupabaseClient();
  const resolveSiteBaseOrigin = (req: Request) => {
    const envUrl = (process.env.APP_URL || process.env.VITE_APP_URL || '').trim();
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const protoHeader = typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'].split(',')[0].trim() : '';
    const hostHeader = typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host') || 'www.aviocloud.space';
    const proto = protoHeader || req.protocol || 'https';
    return `${proto}://${hostHeader}`.replace(/\/+$/, '');
  };

  app.get('/api/public/resources', async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      const queryOpts = {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      };
      const dbClient = resolvePublicResourcesDbClient();
      const isLocalDevFallbackAllowed =
        process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test';

      if (dbClient) {
        try {
          const result = await listPublicResources(dbClient, queryOpts);
          return res.status(200).json({ success: true, ...result });
        } catch (sbErr: any) {
          if (!isLocalDevFallbackAllowed) throw sbErr;
          console.warn('[PublicResources] Falling back to local dev store:', sbErr?.message || sbErr);
        }
      } else if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Resources service unavailable: database connection is not configured.',
        });
      }

      const fallbackResult = await listPublicResources(null, queryOpts);
      return res.status(200).json({ success: true, ...fallbackResult });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Unable to load resources.' });
    }
  });

  app.get('/api/public/resources/:slug', async (req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      const slug = req.params.slug || '';
      const dbClient = resolvePublicResourcesDbClient();
      const isLocalDevFallbackAllowed =
        process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test';

      if (dbClient) {
        try {
          const result = await getPublicResourceBySlug(dbClient, slug);
          if (!result) {
            return res.status(404).json({ success: false, error: 'Resource article not found.' });
          }
          return res.status(200).json({ success: true, ...result });
        } catch (sbErr: any) {
          if (!isLocalDevFallbackAllowed) throw sbErr;
          console.warn('[PublicResourceDetail] Falling back to local dev store:', sbErr?.message || sbErr);
        }
      } else if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Resources service unavailable: database connection is not configured.',
        });
      }

      const fallbackResult = await getPublicResourceBySlug(null, slug);
      if (!fallbackResult) {
        return res.status(404).json({ success: false, error: 'Resource article not found.' });
      }
      return res.status(200).json({ success: true, ...fallbackResult });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Unable to load resource article.' });
    }
  });

  const handleSitemapXml = async (req: Request, res: Response) => {
    try {
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      const dbClient = resolvePublicResourcesDbClient();
      const origin = resolveSiteBaseOrigin(req);
      let xml = '';
      if (dbClient) {
        try {
          xml = await generateSitemapXml(dbClient, origin);
        } catch {
          xml = await generateSitemapXml(null, origin);
        }
      } else {
        xml = await generateSitemapXml(null, origin);
      }
      return res.status(200).send(xml);
    } catch {
      const fallbackXml = await generateSitemapXml(null, resolveSiteBaseOrigin(req));
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      return res.status(200).send(fallbackXml);
    }
  };

  app.get('/sitemap.xml', handleSitemapXml);
  app.get('/api/sitemap.xml', handleSitemapXml);

  const handleRobotsTxt = (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(generateRobotsTxt(resolveSiteBaseOrigin(req)));
  };

  app.get('/robots.txt', handleRobotsTxt);
  app.get('/api/robots.txt', handleRobotsTxt);

  app.get('/api/services/packages', (req, res) => {
    return handleListPublicServicePackagesRequest(req, res);
  });

  app.post('/api/services/checkout-direct', managementLimiter, (req, res) => {
    return handleDirectCheckoutRequest(req, res);
  });

  // GET /api/services/checkout-order/:orderId: Resume abandoned checkout by order ID
  app.get('/api/services/checkout-order/:orderId', checkoutResumeLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0, must-revalidate');
    try {
      const { orderId } = req.params;
      if (!orderId) {
        return res.status(400).json({ success: false, error: 'Order ID is required.' });
      }

      const cleanOrderId = orderId.trim();
      const supabaseAdmin = getSupabaseAdmin();

      if (supabaseAdmin) {
        let sbOrder: any = null;
        let sbInvoice: any = null;

        if (!isValidUuid(cleanOrderId)) {
          return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        const { data } = await supabaseAdmin
          .from('direct_orders')
          .select('id, package_id, package_name, package_price_cents, contact_name, contact_email, contact_phone, business_name, website_url, status, invoice_id')
          .eq('id', cleanOrderId)
          .maybeSingle();
        if (data) sbOrder = data;

        if (!sbOrder) {
          return res.status(404).json({ success: false, error: 'Order not found.' });
        }

        if (sbOrder.invoice_id) {
          sbInvoice = await getInvoiceByIdFromSupabase(supabaseAdmin, sbOrder.invoice_id);
        }

        const totalAmountCents = Number(
          sbInvoice?.totalAmountCents ?? sbOrder.total_amount_cents ?? sbOrder.total_cents ?? sbOrder.package_price_cents ?? 0
        );

        return res.status(200).json({
          success: true,
          order: {
            id: sbOrder.id,
            orderNumber: sbInvoice?.invoiceNumber?.replace(/^INV-/, 'ORD-') || sbOrder.order_number || `ORD-${sbOrder.id.slice(0, 8)}`,
            packageId: sbOrder.package_id,
            packageName: sbOrder.package_name,
            totalAmountCents,
            customerFullName: sbOrder.contact_name || sbOrder.customer_full_name,
            customerEmail: sbOrder.contact_email || sbOrder.customer_email,
            customerPhone: sbOrder.contact_phone || sbOrder.customer_phone,
            customerBusinessName: sbOrder.business_name || sbOrder.customer_business_name,
            websiteUrl: sbOrder.website_url,
            status: sbOrder.status,
            invoiceId: sbInvoice?.id || sbOrder.invoice_id,
          },
          invoice: sbInvoice
            ? {
                id: sbInvoice.id,
                invoiceNumber: sbInvoice.invoiceNumber,
                totalAmountCents: sbInvoice.totalAmountCents,
                remainingBalanceCents: sbInvoice.remainingBalanceCents,
                status: sbInvoice.status,
              }
            : null,
        });
      }

      // Isolated non-production fallback store
      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Authoritative database order lookup service is unavailable.',
        });
      }

      const dbOrder = dbManager.getDirectOrders().find((o) => o.id === cleanOrderId);
      const invoice = dbOrder
        ? dbManager.getAllInvoices().find((i: any) => i.id === dbOrder.invoiceId) || null
        : null;

      if (!dbOrder) {
        return res.status(404).json({ success: false, error: 'Order not found.' });
      }

      return res.status(200).json({
        success: true,
        order: {
          id: dbOrder.id,
          orderNumber: dbOrder.orderNumber,
          packageId: dbOrder.packageId,
          packageName: dbOrder.packageName,
          totalAmountCents: dbOrder.totalAmountCents,
          customerFullName: dbOrder.customerFullName,
          customerEmail: dbOrder.customerEmail,
          customerPhone: dbOrder.customerPhone,
          customerBusinessName: dbOrder.customerBusinessName,
          websiteUrl: dbOrder.websiteUrl,
          status: dbOrder.status,
          invoiceId: invoice?.id || dbOrder.invoiceId,
        },
        invoice: invoice
          ? {
              id: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              totalAmountCents: invoice.totalAmountCents,
              remainingBalanceCents: invoice.remainingBalanceCents,
              status: invoice.status,
            }
          : null,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error fetching order.' });
    }
  });

  // Scoped Public Onboarding Paystack Initialization Endpoint (order + email verified, DB-authoritative)
  app.post('/api/services/paystack/initialize', managementLimiter, (req, res) => {
    return handlePublicOnboardingPaystackInitRequest(req, res);
  });

  // POST /api/services/charge-token:
  // Authoritatively verifies a direct onboarding payment reference with Paystack, binds reference/session/order/email,
  // and settles atomically before activating managed services.
  app.post('/api/services/charge-token', managementLimiter, (req, res) => {
    return handleServiceChargeTokenRequest(req, res);
  });

  // Tenant-aware customer website enquiries. This is deliberately separate
  // from AVIO's own marketing funnel at /api/website-enquiries.
  app.post('/api/website-builder/enquiries', contactLimiter, async (req: any, res) => {
    try {
      const supabase = getSupabaseAdmin();
      if (!supabase || !isSupabasePrivilegedConfigured()) {
        return res.status(503).json({ success: false, code: 'DATABASE_UNAVAILABLE', error: 'Enquiry service is temporarily unavailable.' });
      }
      const origin = req.get('origin');
      const referer = req.get('referer');
      const result = await createTenantWebsiteEnquiry(supabase, {
        body: req.body,
        origin,
        referer,
      });
      const wantsHtml = String(req.get('accept') || '').toLowerCase().includes('text/html');
      if (!result.ok) {
        if (wantsHtml) {
          return res.status(result.status).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Enquiry not submitted</title><body><main><h1>We could not submit your enquiry</h1><p>Please return to the website and check your details before trying again.</p></main></body></html>');
        }
        return res.status(result.status).json({ success: false, code: result.code, error: result.error });
      }
      if (wantsHtml) {
        return res.status(200).type('html').send('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Enquiry received</title><body><main><h1>Thank you</h1><p>Your enquiry has been received. The website team will follow up with you.</p><a href="javascript:history.back()">Return to the website</a></main></body></html>');
      }
      return res.status(201).json({
        success: true,
        enquiryId: result.enquiryId,
        duplicate: result.duplicate,
        message: 'Thank you. Your enquiry has been received.',
      });
    } catch (error: any) {
      console.error('[WebsiteEnquiry] Submission failed:', error?.message || error);
      return res.status(500).json({ success: false, code: 'ENQUIRY_SAVE_FAILED', error: 'We could not submit your enquiry. Please try again later.' });
    }
  });

  // API Route: POST /api/management-leads: Public 3-Step Management Funnel Endpoint
  // Native HTML forms from customer websites submit here. The request is
  // normalised into the existing authoritative management-lead pipeline.
  app.post('/api/website-enquiries', (req: any, _res, next) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const reserved = new Set([
      'fullName', 'email', 'phone', 'businessName', 'requestedService',
      'websiteUrl', 'preferredContactMethod', 'sourcePage', 'honeypot',
      'website', 'requirements',
    ]);
    const additionalDetails = Object.entries(body)
      .filter(([key, value]) => !reserved.has(key) && typeof value === 'string' && String(value).trim())
      .map(([key, value]) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()) + ': ' + String(value).trim())
      .join('\n');
    const requirements = [typeof body.requirements === 'string' ? body.requirements.trim() : '', additionalDetails]
      .filter(Boolean)
      .join('\n\n');
    req.body = {
      fullName: body.fullName,
      email: body.email,
      phone: body.phone,
      businessName: body.businessName,
      requestedService: typeof body.requestedService === 'string' && body.requestedService.trim()
        ? body.requestedService.trim()
        : 'Website enquiry',
      websiteUrl: body.websiteUrl,
      preferredContactMethod: body.preferredContactMethod || 'Email',
      sourcePage: typeof body.sourcePage === 'string' ? body.sourcePage.slice(0, 160) : 'AVIO Website Studio',
      requirements,
      honeypot: body.honeypot || body.website,
    };
    req.url = '/api/management-leads';
    next();
  });

  app.post('/api/management-leads', managementLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        requestedService,
        websiteUrl,
        requirements,
        preferredContactMethod,
        sourcePage,
        referralCode,
        referralClickId,
        honeypot,
      } = req.body || {};

      // Bot spam protection
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Mandatory field validations
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      const emailTrim = email ? String(email).trim().toLowerCase() : '';
      if (!emailTrim || !emailTrim.includes('@') || !emailTrim.includes('.')) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim()) {
        return res.status(400).json({ success: false, error: 'Phone or WhatsApp number is required.' });
      }

      if (!requestedService || typeof requestedService !== 'string' || !requestedService.trim()) {
        return res.status(400).json({ success: false, error: 'Please choose what you need help managing.' });
      }

      if (!requirements || typeof requirements !== 'string' || !requirements.trim()) {
        return res.status(400).json({ success: false, error: 'Please briefly describe your requirements or needs.' });
      }

      // URL validation if provided
      if (websiteUrl && typeof websiteUrl === 'string' && websiteUrl.trim()) {
        const urlStr = websiteUrl.trim();
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(urlStr)) {
          return res.status(400).json({ success: false, error: 'Please provide a valid website URL (e.g. https://yourbusiness.co.za).' });
        }
      }

      let responseLeadId: string | undefined;
      let responseLead: any;

      // Authoritative Supabase persistence when privileged key is configured
      if (isSupabasePrivilegedConfigured()) {
        const supabase = getSupabaseAdmin();
        if (!supabase) {
          return res.status(503).json({
            success: false,
            error: 'Database service unavailable: Supabase client could not be initialized.',
          });
        }

        let affId: string | null = null;
        let affCode: string | null = null;
        let affName: string | null = null;

        if (referralCode && referralClickId) {
          try {
            const codeStr = String(referralCode).toUpperCase().trim();
            const attribution = await resolveAffiliateClickAttributionInSupabase(
              supabase, codeStr, String(referralClickId).trim()
            );
            const affData = attribution?.affiliate;
            if (affData && String(affData.email || '').toLowerCase().trim() !== emailTrim) {
              affId = affData.id;
              affCode = affData.referral_code;
              affName = affData.full_name;
            }
          } catch (attributionError: any) {
            // Referral tracking is optional; it must not block a valid lead submission.
            console.warn('[ManagementLead] Optional affiliate attribution failed:', attributionError?.message);
          }
        }

        const now = new Date().toISOString();
        const { data: sbLead, error: sbError } = await safeInsertManagementLead(supabase, {
          full_name: fullName.trim(),
          email: emailTrim,
          phone: phone.trim(),
          business_name: businessName?.trim() || null,
          requested_service: requestedService.trim(),
          website_url: websiteUrl?.trim() || null,
          requirements: requirements.trim(),
          preferred_contact_method: preferredContactMethod || 'Email',
          source_page: sourcePage || '/managed-hosting',
          status: 'new',
          lead_type: 'management',
          affiliate_id: affId,
          referral_code: affCode,
          attribution_locked_at: affId ? now : null,
          source: affId ? 'affiliate' : 'direct',
        });

        if (sbError || !sbLead) {
          console.error('Supabase lead write error:', sbError?.message || 'Unknown error');
          return res.status(500).json({
            success: false,
            error: `Unable to save request to Supabase: ${sbError?.message || 'Insert failed'}`,
          });
        }

        responseLeadId = sbLead.id;
        responseLead = toApplicationLead(sbLead, {
          affiliate: affId
            ? { id: affId, full_name: affName || undefined, referral_code: affCode || undefined }
            : null,
        });

        // Record initial canonical stage history & CRM activity
        await recordStageHistoryInSupabase(supabase, {
          leadId: sbLead.id,
          fromStage: null,
          toStage: sbLead.pipeline_stage,
          changedBy: null,
          reason: 'Public management inquiry submitted',
        });

        await createLeadActivityInSupabase(supabase, {
          leadId: sbLead.id,
          targetType: 'management_lead',
          targetId: sbLead.id,
          action: 'MANAGEMENT_LEAD_SUBMITTED',
          description: `New management inquiry submitted by ${sbLead.contact_name} for ${sbLead.service_interested}`,
          category: 'crm',
          actorName: sbLead.contact_name,
          actorRole: 'client',
          metadata: {
            requestedService: sbLead.service_interested,
            sourcePage: sourcePage || '/managed-hosting',
            referralCode: affCode,
          },
        });

        // Record authoritative referral record in Supabase
        if (affCode && sbLead.id && referralClickId) {
          try {
            await recordAffiliateReferralInSupabase(supabase, affCode, {
              id: sbLead.id,
              name: fullName.trim(),
              email: emailTrim,
              service: requestedService.trim(),
            }, String(referralClickId));
          } catch (referralError: any) {
            console.warn('[ManagementLead] Optional affiliate referral write failed:', referralError?.message);
          }
        }

        // Create persistent admin notification in Supabase
        await createNotificationInSupabase(supabase, {
          role: 'admin',
          type: 'lead',
          title: affId ? 'New Affiliate-Referred Inquiry' : 'New Management Inquiry',
          message: `${fullName.trim()} submitted a ${requestedService.trim()} inquiry${affName ? ` (Referred by ${affName})` : ''}.`,
          link: '/admin/leads',
        });

        // Automated follow-up trigger (+24 hours, idempotent)
        try {
          await createAutomatedFollowupInSupabase(supabase, {
            automationKey: `lead_new_enquiry:${sbLead.id}`,
            recordType: 'lead',
            recordId: sbLead.id,
            title: `New Enquiry Follow-up: ${businessName?.trim() || fullName.trim()}`,
            category: 'sales',
            followupType: 'call',
            priority: 'high',
            scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            notes: `Automated 24-hour sales follow-up for new ${requestedService.trim()} enquiry from ${sourcePage || '/managed-hosting'}.`,
          });
        } catch (folErr) {
          console.warn('Notice creating automated follow-up on lead creation:', folErr);
        }
      } else {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            success: false,
            error: 'Database service unavailable: Supabase is not configured in production.',
          });
        }

        const result = dbManager.createManagementLead({
          fullName: fullName.trim(),
          email: emailTrim,
          phone: phone.trim(),
          businessName: businessName?.trim() || undefined,
          requestedService: requestedService.trim(),
          websiteUrl: websiteUrl?.trim() || undefined,
          requirements: requirements.trim(),
          preferredContactMethod: preferredContactMethod || 'Email',
          sourcePage: sourcePage || '/managed-hosting',
          referralCode: referralCode ? String(referralCode) : undefined,
        });

        if (!result.success) {
          return res.status(400).json({ success: false, error: result.error });
        }

        // Attribution lock if referralCode supplied
        if (referralCode && result.lead) {
          dbManager.recordAffiliateReferral(String(referralCode), {
            id: result.lead.id,
            name: result.lead.fullName,
            email: result.lead.email,
            service: result.lead.requestedService,
          });
        }

        responseLeadId = result.lead?.id;
        responseLead = result.lead;
      }

      // Queue the management enquiry alert through the retryable Resend outbox.
      const emailSupabase = getSupabaseAdmin();
      const contactEmail = process.env.CONTACT_EMAIL || 'hello@aviocloud.space';
      if (emailSupabase) {
        try {
          await queueAndAttemptTransactionalEmail(emailSupabase, {
            idempotencyKey: `management-enquiry:${responseLeadId || email.trim()}:${Date.now()}`,
            to: contactEmail, replyTo: email.trim(),
            subject: `New Management Request: ${requestedService} — ${fullName.trim()}`,
            type: 'management_enquiry',
            text: `Full Name: ${escapeEmailHtml(fullName.trim())}\nEmail: ${escapeEmailHtml(email.trim())}\nPhone: ${escapeEmailHtml(phone.trim())}\nBusiness: ${escapeEmailHtml(businessName?.trim() || 'N/A')}\nService: ${escapeEmailHtml(requestedService)}\nWebsite: ${escapeEmailHtml(websiteUrl?.trim() || 'N/A')}\nRequirements:\n${requirements.trim()}`,
            html: `<div style="font-family:Arial,sans-serif"><h2>New Management Request</h2><p>Name: ${escapeEmailHtml(fullName.trim())}</p><p>Email: ${escapeEmailHtml(email.trim())}</p><p>Phone: ${escapeEmailHtml(phone.trim())}</p><p>Business: ${escapeEmailHtml(businessName?.trim() || 'N/A')}</p><p>Service: ${escapeEmailHtml(requestedService)}</p><p>Website: ${escapeEmailHtml(websiteUrl?.trim() || 'N/A')}</p><p>Requirements:</p><p>${requirements.trim().replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string)).replace(/\n/g, '<br/>')}</p></div>`,
            metadata: { leadId: responseLeadId || null },
          });
        } catch (mailErr: any) {
          console.warn('[ManagementEmail] Request saved but notification could not be queued:', mailErr?.message || 'Unknown error.');
        }
      }

      const successMessage = "Your enquiry has been received. The team will review your details and contact you soon.";
      if (req.accepts('html')) {
        return res.status(200).type('html').send(
          '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Enquiry received</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f3f6fa;color:#172438;font-family:system-ui,sans-serif}.card{max-width:520px;padding:36px;border:1px solid #dce3ec;border-radius:18px;background:#fff;text-align:center;box-shadow:0 16px 50px #17243812}h1{margin:0 0 12px;font-size:28px}p{line-height:1.6;color:#526176}a{display:inline-block;margin-top:12px;color:#1e5fb8}</style></head><body><main class="card"><h1>Thank you</h1><p>' + successMessage + '</p><p>You can close this page now.</p></main></body></html>'
        );
      }
      return res.status(200).json({
        success: true,
        leadId: responseLeadId,
        lead: responseLead,
        message: successMessage,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing request.',
      });
    }
  });

  // Idempotency cache for design inquiries
  const designIdempotencyCache = new Map<string, { status: number; body: any; timestamp: number }>();

  // API Route: POST /api/design-leads: Design Services Inquiry Endpoint
  app.post('/api/design-leads', designLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        requestedService,
        websiteUrl,
        requirements,
        preferredContactMethod,
        sourcePage,
        referralCode,
        referralClickId,
        honeypot,
        idempotencyKey,
      } = req.body || {};

      // Idempotency guard: return previously processed response if already handled
      if (idempotencyKey && typeof idempotencyKey === 'string' && idempotencyKey.trim()) {
        const cached = designIdempotencyCache.get(idempotencyKey.trim());
        if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
          return res.status(cached.status).json(cached.body);
        }
      }

      // Bot spam protection
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Mandatory field validations
      if (!fullName || typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length < 2) {
        return res.status(400).json({ success: false, error: 'Full name is required (minimum 2 characters).' });
      }

      const emailTrim = email ? String(email).trim() : '';
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      if (!phone || typeof phone !== 'string' || !phone.trim() || phone.trim().length < 6) {
        return res.status(400).json({ success: false, error: 'A valid phone or WhatsApp number is required.' });
      }

      if (!requestedService || typeof requestedService !== 'string' || !requestedService.trim()) {
        return res.status(400).json({ success: false, error: 'Please choose a design service.' });
      }

      if (!requirements || typeof requirements !== 'string' || !requirements.trim()) {
        return res.status(400).json({ success: false, error: 'Please describe your project (what you want to build and achieve).' });
      }

      if (requirements.trim().length < 10) {
        return res.status(400).json({ success: false, error: 'Please provide a few more details about your project (at least 10 characters).' });
      }

      if (requirements.trim().length > 3000) {
        return res.status(400).json({ success: false, error: 'Project description cannot exceed 3,000 characters.' });
      }

      // URL validation if provided
      let cleanUrl: string | undefined = undefined;
      if (websiteUrl && typeof websiteUrl === 'string' && websiteUrl.trim()) {
        const urlStr = websiteUrl.trim();
        const urlPattern = /^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/;
        if (!urlPattern.test(urlStr) || urlStr.toLowerCase().startsWith('javascript:') || urlStr.toLowerCase().startsWith('ftp:')) {
          return res.status(400).json({ success: false, error: 'Please enter a valid website URL (e.g. https://yourwebsite.com).' });
        }
        cleanUrl = urlStr.startsWith('http://') || urlStr.startsWith('https://') ? urlStr : `https://${urlStr}`;
      }

      let responseLeadId: string | undefined;
      let responseLead: any;

      // Authoritative Supabase persistence when privileged key is configured
      if (isSupabasePrivilegedConfigured()) {
        const supabase = getSupabaseAdmin();
        if (!supabase) {
          return res.status(503).json({
            success: false,
            error: 'Database service unavailable: Supabase client could not be initialized.',
          });
        }

        let affId: string | null = null;
        let affCode: string | null = null;
        let affName: string | null = null;

        if (referralCode && referralClickId) {
          try {
            const attribution = await resolveAffiliateClickAttributionInSupabase(
              supabase,
              String(referralCode).toUpperCase().trim(),
              String(referralClickId).trim()
            );
            const affData = attribution?.affiliate;
            if (affData && String(affData.email || '').toLowerCase().trim() !== emailTrim.toLowerCase()) {
              affId = affData.id;
              affCode = affData.referral_code;
              affName = affData.full_name;
            }
          } catch (attributionError: any) {
            // Referral tracking is optional; it must not block a valid design inquiry.
            console.warn('[DesignLead] Optional affiliate attribution failed:', attributionError?.message);
          }
        }

        const now = new Date().toISOString();
        const insertPayload: any = {
          full_name: fullName.trim(),
          email: emailTrim.toLowerCase(),
          phone: phone.trim(),
          business_name: businessName?.trim() || null,
          requested_service: requestedService.trim(),
          website_url: cleanUrl || null,
          requirements: requirements.trim(),
          preferred_contact_method: preferredContactMethod || 'Email',
          source_page: sourcePage || '/website-design',
          lead_type: 'design',
          status: 'new',
          internal_notes: 'Design inquiry submitted from /website-design',
          affiliate_id: affId,
          referral_code: affCode,
          attribution_locked_at: affId ? now : null,
          source: affId ? 'affiliate' : 'direct',
        };

        const { data: sbInserted, error: sbError } = await safeInsertManagementLead(supabase, insertPayload);

        if (sbError || !sbInserted) {
          console.error('Supabase lead write error:', sbError?.message || 'Unknown error');
          return res.status(500).json({
            success: false,
            error: `Unable to save request to Supabase: ${sbError?.message || 'Insert failed'}`,
          });
        }

        responseLeadId = sbInserted.id;
        responseLead = toApplicationLead(sbInserted, {
          affiliate: affId
            ? { id: affId, full_name: affName || undefined, referral_code: affCode || undefined }
            : null,
        });

        await recordStageHistoryInSupabase(supabase, {
          leadId: sbInserted.id,
          fromStage: null,
          toStage: sbInserted.pipeline_stage,
          changedBy: null,
          reason: 'Public design inquiry submitted',
        });

        await createLeadActivityInSupabase(supabase, {
          leadId: sbInserted.id,
          targetType: 'management_lead',
          targetId: sbInserted.id,
          action: 'DESIGN_LEAD_SUBMITTED',
          description: `New design inquiry submitted by ${sbInserted.contact_name} for ${sbInserted.service_interested}`,
          category: 'crm',
          actorName: sbInserted.contact_name,
          actorRole: 'client',
          metadata: {
            requestedService: sbInserted.service_interested,
            sourcePage: sourcePage || '/website-design',
            referralCode: affCode,
          },
        });

        // Record authoritative referral record in Supabase
        if (affCode && sbInserted.id && referralClickId) {
          try {
            await recordAffiliateReferralInSupabase(supabase, affCode, {
              id: sbInserted.id,
              name: fullName.trim(),
              email: emailTrim,
              service: requestedService.trim(),
            }, String(referralClickId));
          } catch (referralError: any) {
            console.warn('[DesignLead] Optional affiliate referral write failed:', referralError?.message);
          }
        }

        // Create persistent admin notification in Supabase
        await createNotificationInSupabase(supabase, {
          role: 'admin',
          type: 'lead',
          title: affId ? 'New Affiliate-Referred Inquiry' : 'New Design Project Inquiry',
          message: `${fullName.trim()} requested ${requestedService.trim()}${affName ? ` (Referred by ${affName})` : ''}.`,
          link: '/admin/leads',
        });

        // Automated follow-up trigger (+24 hours, idempotent)
        try {
          await createAutomatedFollowupInSupabase(supabase, {
            automationKey: `lead_new_enquiry:${sbInserted.id}`,
            recordType: 'lead',
            recordId: sbInserted.id,
            title: `New Enquiry Follow-up: ${businessName?.trim() || fullName.trim()}`,
            category: 'sales',
            followupType: 'call',
            priority: 'high',
            scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            notes: `Automated 24-hour sales follow-up for design enquiry (${requestedService.trim()}).`,
          });
        } catch (folErr) {
          console.warn('Notice creating automated follow-up on design lead creation:', folErr);
        }
      } else {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            success: false,
            error: 'Database service unavailable: Supabase is not configured in production.',
          });
        }

        // Store lead in CRM dbManager (dev/test fallback only)
        const result = dbManager.createDesignLead({
          fullName: fullName.trim(),
          email: emailTrim,
          phone: phone.trim(),
          businessName: businessName?.trim() || undefined,
          requestedService: requestedService.trim(),
          websiteUrl: cleanUrl,
          requirements: requirements.trim(),
          preferredContactMethod: preferredContactMethod || 'Email',
          sourcePage: sourcePage || '/website-design',
        });

        if (!result.success) {
          return res.status(400).json({ success: false, error: result.error });
        }

        // Attribution lock if referralCode supplied
        if (referralCode && result.lead) {
          dbManager.recordAffiliateReferral(String(referralCode), {
            id: result.lead.id,
            name: result.lead.fullName,
            email: result.lead.email,
            service: result.lead.requestedService,
          });
        }

        responseLeadId = result.lead?.id;
        responseLead = result.lead;
      }

      // Queue the design enquiry alert through the retryable Resend outbox.
      const emailSupabase = getSupabaseAdmin();
      const contactEmail = process.env.CONTACT_EMAIL || 'hello@aviocloud.space';
      if (emailSupabase) {
        try {
          await queueAndAttemptTransactionalEmail(emailSupabase, {
            idempotencyKey: `design-enquiry:${responseLeadId || emailTrim}:${Date.now()}`,
            to: contactEmail, replyTo: emailTrim,
            subject: `New Design Inquiry: ${requestedService} — ${fullName.trim()}`,
            type: 'design_enquiry',
            text: `Full Name: ${escapeEmailHtml(fullName.trim())}\nEmail: ${escapeEmailHtml(emailTrim)}\nPhone: ${escapeEmailHtml(phone.trim())}\nService: ${escapeEmailHtml(requestedService)}\nWebsite: ${escapeEmailHtml(cleanUrl || 'None provided')}\nBusiness: ${escapeEmailHtml(businessName?.trim() || 'N/A')}\nRequirements:\n${requirements.trim()}`,
            html: `<div style="font-family:Arial,sans-serif"><h2>New Design Inquiry</h2><p>Name: ${escapeEmailHtml(fullName.trim())}</p><p>Email: ${escapeEmailHtml(emailTrim)}</p><p>Phone: ${escapeEmailHtml(phone.trim())}</p><p>Service: ${escapeEmailHtml(requestedService)}</p><p>Website: ${escapeEmailHtml(cleanUrl || 'None provided')}</p><p>Business: ${escapeEmailHtml(businessName?.trim() || 'N/A')}</p><p>Requirements:</p><p>${requirements.trim().replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string)).replace(/\n/g, '<br/>')}</p></div>`,
            metadata: { leadId: responseLeadId || null },
          });
        } catch (mailErr: any) {
          console.warn('[DesignEmail] Request saved but notification could not be queued:', mailErr?.message || 'Unknown error.');
        }
      }

      return res.status(200).json({
        success: true,
        delivered: true,
        message: 'Thank you for contacting AVIO CLOUD. We have received your message.',
        leadId: responseLeadId,
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing enquiry.',
      });
    }
  });

  const verifyCronAuth = (req: express.Request, res: express.Response): boolean => {
    const configuredSecret = (process.env.CRON_SECRET || process.env.SCHEDULE_SECRET || '').trim();
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd && !configuredSecret) {
      res.status(503).json({
        success: false,
        error: 'Cron scheduler secret (CRON_SECRET) is not configured in production.',
      });
      return false;
    }

    const expectedSecret = configuredSecret || 'avio_cron_secret_2026';
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';
    const headerSecret = typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'].trim() : '';
    const candidateSecret = bearerToken || headerSecret;

    const timingSafeMatch = (a: string, b: string): boolean => {
      if (!a || !b) return false;
      const bufA = Buffer.from(a, 'utf8');
      const bufB = Buffer.from(b, 'utf8');
      return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    };

    const isNonProdVercelMock =
      !isProd &&
      (req.headers['x-vercel-cron'] === '1' ||
        Boolean(req.headers['user-agent'] && req.headers['user-agent'].includes('vercel-cron')));

    if (!timingSafeMatch(candidateSecret, expectedSecret) && !isNonProdVercelMock) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized: Invalid or missing cron authentication token.',
      });
      return false;
    }

    return true;
  };

  // Dedicated Cron Renewal Endpoint (Vercel Cron with CRON_SECRET Authorization Bearer header)
  const handleCronRenewals = async (req: express.Request, res: express.Response) => {
    try {
      if (!verifyCronAuth(req, res)) return;

      const supabase = getSupabaseAdmin();
      if (supabase) {
        // Supabase is the production source of truth. Never run the legacy local
        // JSON renewal engine alongside it or silently fall back after a DB error.
        const supabaseResult = await processMonthlyRenewalsInSupabase(supabase);
        return res.status(200).json({
          success: true,
          executedAt: new Date().toISOString(),
          supabaseProcessed: supabaseResult.processedCount ?? 0,
          dbProcessed: 0,
          totalProcessed: supabaseResult.processedCount ?? 0,
          message: 'Monthly renewal check executed successfully.',
        });
      }

      if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({
          success: false,
          error: 'Database service unavailable: production renewals require the Supabase service-role client.',
        });
      }

      // Local JSON fallback is reserved for local development and isolated tests.
      const dbResult = dbManager.processMonthlyRenewals();
      return res.status(200).json({
        success: true,
        executedAt: new Date().toISOString(),
        supabaseProcessed: 0,
        dbProcessed: dbResult.processedCount ?? 0,
        totalProcessed: dbResult.processedCount ?? 0,
        message: 'Local development renewal check executed successfully.',
      });
    } catch (err: any) {
      console.error('[RenewalCron] Supabase renewal processing failed:', err?.message || 'Unknown error');
      return res.status(500).json({
        success: false,
        error: 'Unable to process scheduled renewals. The authoritative database operation failed.',
      });
    }
  };

  app.get('/api/cron/process-renewals', handleCronRenewals);
  app.post('/api/cron/process-renewals', handleCronRenewals);

  // Resend webhook: verify Svix signature against the exact raw request body before processing.
  app.post('/api/webhooks/resend', async (req: any, res: express.Response) => {
    try {
      const secret = String(process.env.RESEND_WEBHOOK_SECRET || '').trim();
      if (!secret) {
        return res.status(503).json({ success: false, error: 'Resend webhook signing secret is not configured.' });
      }
      const eventId = String(req.headers['svix-id'] || '');
      const timestamp = String(req.headers['svix-timestamp'] || '');
      const signatures = String(req.headers['svix-signature'] || '');
      const rawBody = Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : '';
      const timestampSeconds = Number(timestamp);
      if (!eventId || !timestamp || !signatures || !rawBody || !Number.isFinite(timestampSeconds) ||
          Math.abs(Date.now() / 1000 - timestampSeconds) > 5 * 60) {
        return res.status(400).json({ success: false, error: 'Invalid or expired webhook signature headers.' });
      }

      const signingKey = secret.startsWith('whsec_') ? secret.slice(6) : secret;
      const expected = crypto.createHmac('sha256', Buffer.from(signingKey, 'base64'))
        .update(`${eventId}.${timestamp}.${rawBody}`)
        .digest('base64');
      const valid = signatures.split(' ').some((part: string) => {
        const [version, candidate] = part.split(',');
        if (version !== 'v1' || !candidate) return false;
        const a = Buffer.from(expected);
        const b = Buffer.from(candidate);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      });
      if (!valid) return res.status(401).json({ success: false, error: 'Invalid Resend webhook signature.' });

      const supabase = getSupabaseAdmin();
      if (!supabase) return res.status(503).json({ success: false, error: 'Database service unavailable.' });
      const event = JSON.parse(rawBody);
      const result = await processResendWebhook(supabase, { ...event, id: eventId });
      return res.status(200).json({ success: true, ...result });
    } catch (err: any) {
      console.error('[ResendWebhook] Event processing failed:', err?.message || 'Unknown error');
      return res.status(500).json({ success: false, error: 'Unable to process Resend webhook event.' });
    }
  });

  const handleCronEmailOutbox = async (req: express.Request, res: express.Response) => {
    try {
      if (!verifyCronAuth(req, res)) return;
      const supabase = getSupabaseAdmin();
      if (!supabase) {
        return res.status(503).json({
          success: false,
          error: 'Database service unavailable: Supabase service-role client is not configured.',
        });
      }
      let result = { processed: 0, sent: 0 };
      let emailProcessingFailed = false;
      try {
        result = await processEmailOutbox(supabase, 10);
      } catch (emailError) {
        emailProcessingFailed = true;
        console.error('[EmailOutboxCron] Email batch failed:', emailError);
      }

      // Shared scheduled worker also retries direct-order provisioning; keep this idempotent and bounded.
      let directOrderFulfillment = { processed: 0, completed: 0, failed: 0 };
      try {
        directOrderFulfillment = await processPendingDirectOrderFulfillments(supabase, 5);
      } catch (fulfillmentError) {
        console.error('[DirectOrderFulfillmentCron] Retry batch failed:', fulfillmentError);
      }

      return res.status(emailProcessingFailed ? 500 : 200).json({
        success: !emailProcessingFailed,
        executedAt: new Date().toISOString(),
        ...result,
        directOrderFulfillment,
        ...(emailProcessingFailed ? { error: 'Transactional email queue processing failed.' } : {}),
      });
    } catch (err: any) {
      console.error('[EmailOutboxCron] Processing failed:', err?.message || 'Unknown error');
      return res.status(500).json({
        success: false,
        error: 'Transactional email queue processing failed.',
      });
    }
  };

  app.get('/api/cron/process-email-outbox', handleCronEmailOutbox);
  app.post('/api/cron/process-email-outbox', handleCronEmailOutbox);

  const handleCronFollowupReminders = async (req: express.Request, res: express.Response) => {
    try {
      if (!verifyCronAuth(req, res)) return;

      const supabase = getSupabaseAdmin();
      if (!supabase) {
        return res.status(503).json({
          success: false,
          error: 'Database service unavailable: SUPABASE_SERVICE_ROLE_KEY is not configured on the server.',
        });
      }

      const result = await runFollowupAutomationsAndReminders(supabase);
      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Error processing follow-up automations and reminders.',
      });
    }
  };

  app.get('/api/cron/process-followup-reminders', handleCronFollowupReminders);
  app.post('/api/cron/process-followup-reminders', handleCronFollowupReminders);

  // One daily worker keeps the Hobby deployment within its two-job, once-daily
  // Cron allowance while running billing, email delivery and follow-up tasks.
  const handleCronDailyOperations = async (req: express.Request, res: express.Response) => {
    if (!verifyCronAuth(req, res)) return;
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Daily operations require the Supabase service-role client.',
      });
    }

    const results: Record<string, any> = {};
    const failures: string[] = [];

    try {
      results.renewals = await processMonthlyRenewalsInSupabase(supabase);
    } catch (error: any) {
      failures.push('renewals');
      console.error('[DailyOperationsCron] Renewal processing failed:', error?.message || 'Unknown error');
    }

    try {
      results.emailOutbox = await processEmailOutbox(supabase, 10);
    } catch (error: any) {
      failures.push('email_outbox');
      console.error('[DailyOperationsCron] Email outbox processing failed:', error?.message || 'Unknown error');
    }

    try {
      results.directOrderFulfillment = await processPendingDirectOrderFulfillments(supabase, 5);
    } catch (error: any) {
      failures.push('direct_order_fulfillment');
      console.error('[DailyOperationsCron] Direct-order fulfillment retry failed:', error?.message || 'Unknown error');
    }

    try {
      results.followups = await runFollowupAutomationsAndReminders(supabase);
    } catch (error: any) {
      failures.push('followups');
      console.error('[DailyOperationsCron] Follow-up processing failed:', error?.message || 'Unknown error');
    }

    try {
      results.resources = await publishDueScheduledArticles(supabase);
    } catch (error: any) {
      failures.push('resources');
      console.error('[DailyOperationsCron] Scheduled resources publishing failed:', error?.message || 'Unknown error');
    }

    return res.status(failures.length ? 500 : 200).json({
      success: failures.length === 0,
      executedAt: new Date().toISOString(),
      results,
      failures,
    });
  };

  app.get('/api/cron/run-daily-operations', handleCronDailyOperations);
  app.post('/api/cron/run-daily-operations', handleCronDailyOperations);

  // Local development fallback only. Production renewals are driven by the
  // authenticated Vercel Cron endpoint above; serverless timers are not reliable
  // and must never run the legacy JSON engine alongside Supabase.
  if (process.env.NODE_ENV !== 'production') {
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    const renewalInterval = setInterval(async () => {
      try {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          await processMonthlyRenewalsInSupabase(supabase);
        } else {
          dbManager.processMonthlyRenewals();
        }
      } catch (err: any) {
        console.warn('Background 24h monthly renewal execution notice:', err.message);
      }
    }, TWENTY_FOUR_HOURS);
    if (renewalInterval && typeof renewalInterval.unref === 'function') {
      renewalInterval.unref();
    }
  }

  return app;
}
