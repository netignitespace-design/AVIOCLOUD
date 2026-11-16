import express, { Request, Response } from 'express';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { portalRouter } from './portalRoutes.js';
import { dbManager } from './db.js';
import { getSupabaseAdmin, getSupabaseClient, isSupabaseConfigured, isSupabasePrivilegedConfigured } from './supabase.js';
import { listPublicServicePackagesFromSupabase } from './packagesService.js';
import { getPublicTaxSettingsFromSupabase } from './companySettingsService.js';
import { contactLimiter, designLimiter, managementLimiter } from './rateLimiter.js';
import {
  recordAffiliateReferralInSupabase,
  trackAffiliateClickInSupabase,
  createNotificationInSupabase,
  createDirectOrderInSupabase,
  processMonthlyRenewalsInSupabase,
  settlePaymentAtomicallyInSupabase,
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
import { processEmailOutbox } from './emailService.js';
import {
  CANONICAL_LEAD_COLUMNS,
  CanonicalLeadRow,
  toApplicationLead,
  toCanonicalInsertPayload,
} from './crmAdapter.js';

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
      if (existingActive) {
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
          checkoutUrl: existingActive.authorization_url,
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
          checkoutUrl: reusedSession.checkoutUrl,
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

    if (!session?.reference || !session?.checkoutUrl) {
      return res.status(502).json({
        success: false,
        error: 'Paystack did not return a valid checkout session reference or URL.',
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
      session,
      checkoutUrl: session.checkoutUrl,
      reference: session.reference,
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

      if (existingActive) {
        const reusedSession = {
          sessionId: existingActive.metadata?.sessionId || existingActive.session_reference,
          invoiceId: existingActive.invoice_id,
          invoiceNumber: existingActive.metadata?.invoiceNumber || invoice.invoiceNumber || invoice.invoice_number,
          amountCents: Number(existingActive.amount_cents),
          currency: existingActive.currency || authoritativeCurrency,
          clientEmail: emailTrim,
          clientBusiness: businessName?.trim() || fullName.trim(),
          checkoutUrl: existingActive.authorization_url,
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
          checkoutUrl: reusedSession.checkoutUrl,
          reference: reusedSession.reference,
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

    if (!session?.reference || !session?.checkoutUrl) {
      return res.status(502).json({
        success: false,
        error: 'Paystack did not return a valid checkout session reference or URL.',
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
      checkoutUrl: session.checkoutUrl,
      reference: session.reference,
      session,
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

        const existingInviteToken = await resolveExistingInviteToken();
        const formattedExisting = supabaseAdmin
          ? formatSupabasePaymentRecord(recordedPayment, targetInvoice)
          : recordedPayment;

        return res.status(200).json({
          success: true,
          verified: true,
          duplicate: true,
          message: 'Payment has already been verified and reconciled.',
          payment: formattedExisting,
          invoiceNumber: invNumber,
          transactionId: verifiedRef,
          amountCents: verifiedAmountCents,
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
          return res.status(200).json({
            success: true,
            verified: true,
            duplicate: true,
            message: 'Payment has already been verified and reconciled.',
            payment: sbResult.payment,
            invoiceNumber: invNumber,
            transactionId: verifiedRef,
            amountCents: verifiedAmountCents,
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

        return res.status(200).json({
          success: true,
          verified: true,
          message: 'Payment completed successfully. Your managed service is now activated!',
          payment: sbResult.payment,
          invoiceNumber: invNumber,
          transactionId: verifiedRef,
          amountCents: verifiedAmountCents,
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
    const supabase =
      deps && 'supabaseAdmin' in deps
        ? deps.supabaseAdmin
        : getSupabaseAdmin() || getSupabaseClient();

    if (!supabase) {
      return res.status(503).json({
        success: false,
        error: 'Authoritative service pricing database is unavailable.',
      });
    }

    const packages = await listPublicServicePackagesFromSupabase(supabase);
    return res.status(200).json({
      success: true,
      packages,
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
        fullName,
        email,
        whatsapp,
        country,
        businessName,
        promotionalPlatform,
        promotionalUrl,
        audienceSize,
        audienceDescription,
        promotionStrategy,
        preferredContactMethod,
        termsAccepted,
        honeypot,
      } = req.body || {};

      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      const result = dbManager.createAffiliateApplication({
        fullName,
        email,
        whatsapp,
        country,
        businessName,
        promotionalPlatform,
        promotionalUrl,
        audienceSize,
        audienceDescription,
        promotionStrategy,
        preferredContactMethod,
        termsAccepted,
      });

      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }

      // If Supabase is configured with privileged service-role key, sync affiliate to Supabase authoritatively
      if (isSupabasePrivilegedConfigured()) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase && result.affiliate) {
            // Check if email already exists in Supabase
            const { data: existing } = await supabase
              .from('affiliates')
              .select('id')
              .ilike('email', result.affiliate.normalizedEmail)
              .maybeSingle();

            if (existing) {
              return res.status(400).json({
                success: false,
                error: 'An affiliate application or account with this email address already exists. Please sign in or contact operations.',
              });
            }

            // Insert into affiliates table using canonical 0005 columns
            const { data: sbInserted, error: sbError } = await supabase.from('affiliates').insert({
              full_name: result.affiliate.fullName,
              email: result.affiliate.normalizedEmail || result.affiliate.email,
              phone: result.affiliate.whatsapp || null,
              referral_code: result.affiliate.referralCode,
              status: 'Pending',
              banking_details: {
                country: result.affiliate.country || 'South Africa',
                promotionalPlatform: result.affiliate.promotionalPlatform || null,
                promotionalUrl: result.affiliate.promotionalUrl || null,
                audienceSize: result.affiliate.audienceSize || null,
                audienceDescription: result.affiliate.audienceDescription || null,
                promotionStrategy: result.affiliate.promotionStrategy || null,
              },
            }).select('id').single();

            // Best-effort record in affiliate_applications table for application audit trail
            try {
              await supabase.from('affiliate_applications').insert({
                full_name: result.affiliate.fullName,
                email: result.affiliate.normalizedEmail || result.affiliate.email,
                phone: result.affiliate.whatsapp || null,
                promotional_strategy: result.affiliate.promotionStrategy || result.affiliate.promotionalPlatform || null,
                status: 'Pending',
              });
            } catch {
              // Non-blocking audit record
            }

            if (sbError) {
              console.error('Supabase affiliate application insert error:', sbError.message);
              return res.status(500).json({
                success: false,
                error: `Unable to save affiliate application to database: ${sbError.message}`,
              });
            }

            if (sbInserted?.id) {
              result.affiliate.id = sbInserted.id;
            }
          }
        } catch (sbErr: any) {
          console.error('Supabase affiliate sync error:', sbErr.message);
          return res.status(500).json({
            success: false,
            error: sbErr.message || 'Error saving affiliate application to database.',
          });
        }
      }

      return res.status(200).json({
        success: true,
        message: 'Your affiliate application has been submitted successfully. Our operations team will review your application and contact you via email.',
        affiliate: result.affiliate,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error processing application.' });
    }
  });

  // POST /api/affiliates/track-click: Attribution Click Tracking
  app.post('/api/affiliates/track-click', async (req, res) => {
    try {
      const { referralCode, landingPage, sessionRef } = req.body || {};
      const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;

      const result = dbManager.trackAffiliateClick(
        referralCode,
        landingPage || '/',
        sessionRef,
        clientIp
      );

      // Authoritative Supabase click tracking when service role is configured
      if (isSupabasePrivilegedConfigured() && referralCode) {
        try {
          const supabase = getSupabaseAdmin();
          if (supabase) {
            await trackAffiliateClickInSupabase(supabase, referralCode, landingPage || '/', sessionRef, clientIp);
          }
        } catch (sbClickErr) {
          console.warn('Notice tracking click in Supabase:', sbClickErr);
        }
      }

      return res.status(200).json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || 'Error tracking referral click.' });
    }
  });

  // ====================================================================
  // Path A: Public Tax Policy, Service Packages Catalogue & Direct Checkout
  // ====================================================================
  app.get('/api/public/tax-settings', async (_req, res) => {
    try {
      const supabase = getSupabaseAdmin() || getSupabaseClient();
      if (supabase) {
        const taxSettings = await getPublicTaxSettingsFromSupabase(supabase);
        return res.status(200).json({ success: true, taxSettings });
      }
      const taxSettings = dbManager.getPublicTaxSettings();
      return res.status(200).json({ success: true, taxSettings });
    } catch (err: any) {
      console.error('[PublicTaxSettings] Failed to load public tax policy:', err?.message || err);
      return res.status(500).json({ success: false, error: 'Unable to load public tax policy.' });
    }
  });

  app.get('/api/services/packages', (req, res) => {
    return handleListPublicServicePackagesRequest(req, res);
  });

  app.post('/api/services/checkout-direct', managementLimiter, (req, res) => {
    return handleDirectCheckoutRequest(req, res);
  });

  // GET /api/services/checkout-order/:orderId: Resume abandoned checkout by order ID
  app.get('/api/services/checkout-order/:orderId', async (req, res) => {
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

        if (isValidUuid(cleanOrderId)) {
          const { data } = await supabaseAdmin
            .from('direct_orders')
            .select('*')
            .eq('id', cleanOrderId)
            .maybeSingle();
          if (data) sbOrder = data;
        } else {
          const { data: invByMeta } = await supabaseAdmin
            .from('invoices')
            .select('id, order_id')
            .contains('metadata', { orderNumber: cleanOrderId })
            .maybeSingle();
          if (invByMeta?.order_id) {
            const { data } = await supabaseAdmin
              .from('direct_orders')
              .select('*')
              .eq('id', invByMeta.order_id)
              .maybeSingle();
            if (data) sbOrder = data;
          }
        }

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

      const dbOrder = dbManager.getDirectOrders().find((o) => o.id === cleanOrderId || o.orderNumber === cleanOrderId);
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

  // API Route: POST /api/management-leads: Public 3-Step Management Funnel Endpoint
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

        if (referralCode) {
          const codeStr = String(referralCode).toUpperCase().trim();
          const { data: affData } = await supabase
            .from('affiliates')
            .select('id, referral_code, full_name, email, status')
            .eq('referral_code', codeStr)
            .maybeSingle();
          if (
            affData &&
            String(affData.status || '').toLowerCase() === 'approved' &&
            String(affData.email || '').toLowerCase().trim() !== emailTrim
          ) {
            affId = affData.id;
            affCode = affData.referral_code;
            affName = affData.full_name;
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
        if (affCode && sbLead.id) {
          await recordAffiliateReferralInSupabase(supabase, affCode, {
            id: sbLead.id,
            name: fullName.trim(),
            email: emailTrim,
            service: requestedService.trim(),
          });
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

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'hello@aviocloud.space';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Operations <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: email.trim(),
              subject: `New Management Request: ${requestedService} — ${fullName.trim()}`,
              text: `AVIO CLOUD — Management Service Request\n--------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${email.trim()}\nPhone: ${phone.trim()}\nBusiness: ${businessName?.trim() || 'N/A'}\nService: ${requestedService}\nWebsite: ${websiteUrl?.trim() || 'N/A'}\nContact Preference: ${preferredContactMethod || 'Email'}\n\nRequirements:\n${requirements.trim()}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
        }
      }

      return res.status(200).json({
        success: true,
        leadId: responseLeadId,
        lead: responseLead,
        message: "Your request has been received. We'll review your requirements and contact you to discuss the next steps.",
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

        if (referralCode) {
          const { data: affData } = await supabase
            .from('affiliates')
            .select('id, referral_code, full_name, email, status')
            .eq('referral_code', String(referralCode).toUpperCase().trim())
            .maybeSingle();
          if (
            affData &&
            affData.status === 'Approved' &&
            String(affData.email || '').toLowerCase().trim() !== emailTrim.toLowerCase()
          ) {
            affId = affData.id;
            affCode = affData.referral_code;
            affName = affData.full_name;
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
        if (affCode && sbInserted.id) {
          await recordAffiliateReferralInSupabase(supabase, affCode, {
            id: sbInserted.id,
            name: fullName.trim(),
            email: emailTrim,
            service: requestedService.trim(),
          });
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

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'hello@aviocloud.space';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Inquiries <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: emailTrim,
              subject: `New Design Inquiry: ${requestedService} — ${fullName.trim()}`,
              text: `AVIO CLOUD — Design & Custom Development Inquiry\n------------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${emailTrim}\nPhone: ${phone.trim()}\nService: ${requestedService}\nWebsite: ${cleanUrl || 'None provided'}\nBusiness: ${businessName?.trim() || 'N/A'}\nContact Preference: ${preferredContactMethod || 'Email'}\n\nProject Description:\n${requirements.trim()}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
        }
      }

      const responseBody = {
        success: true,
        leadId: responseLeadId,
        lead: responseLead,
        message: "Your inquiry has been received. We'll be in touch within 1 business day.",
      };

      if (idempotencyKey && typeof idempotencyKey === 'string') {
        designIdempotencyCache.set(idempotencyKey.trim(), {
          status: 200,
          body: responseBody,
          timestamp: Date.now(),
        });
      }

      return res.status(200).json(responseBody);
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Internal server error processing request.',
      });
    }
  });

  // API Route: POST /api/contact: General Enquiry Endpoint
  app.post('/api/contact', contactLimiter, async (req, res) => {
    try {
      const {
        fullName,
        businessName,
        email,
        phone,
        enquiryType,
        message,
        // Legacy compatibility
        service,
        description,
        referralCode,
        honeypot,
      } = req.body || {};

      // Basic bot spam protection (honeypot field)
      if (honeypot && typeof honeypot === 'string' && honeypot.trim().length > 0) {
        return res.status(400).json({ success: false, error: 'Spam submission detected.' });
      }

      // Required base contact fields
      if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
        return res.status(400).json({ success: false, error: 'Full name is required.' });
      }

      const emailTrim = typeof email === 'string' ? email.toLowerCase().trim() : '';
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        return res.status(400).json({ success: false, error: 'A valid email address is required.' });
      }

      // Phone is optional for general enquiries, but if supplied, validate reasonably
      let cleanPhone = '';
      if (phone && typeof phone === 'string' && phone.trim().length > 0) {
        const phoneTrim = phone.trim();
        const digitsOnly = phoneTrim.replace(/\D/g, '');
        if (digitsOnly.length < 6 || phoneTrim.length < 7) {
          return res.status(400).json({ success: false, error: 'Please provide a valid phone or WhatsApp number.' });
        }
        cleanPhone = phoneTrim;
      }

      // Enquiry Type & Message (support both new and legacy names)
      const finalEnquiryType = (enquiryType || service || 'General enquiry').toString().trim();
      const finalMessage = (message || description || '').toString().trim();

      if (!finalMessage) {
        return res.status(400).json({ success: false, error: 'Please enter a message.' });
      }

      let responseLeadId: string | undefined;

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

        if (referralCode) {
          const { data: affData } = await supabase
            .from('affiliates')
            .select('id, referral_code, full_name, email, status')
            .eq('referral_code', String(referralCode).toUpperCase().trim())
            .maybeSingle();
          if (
            affData &&
            affData.status === 'Approved' &&
            String(affData.email || '').toLowerCase().trim() !== emailTrim
          ) {
            affId = affData.id;
            affCode = affData.referral_code;
            affName = affData.full_name;
          }
        }

        const now = new Date().toISOString();
        const insertPayload: any = {
          full_name: fullName.trim(),
          email: emailTrim,
          phone: cleanPhone || '',
          business_name: businessName?.trim() || null,
          requested_service: finalEnquiryType,
          website_url: null,
          requirements: finalMessage,
          preferred_contact_method: 'Email',
          source_page: '/contact',
          lead_type: 'general',
          status: 'new',
          internal_notes: `General enquiry: ${finalEnquiryType} from /contact`,
          affiliate_id: affId,
          referral_code: affCode,
          attribution_locked_at: affId ? now : null,
          source: affId ? 'affiliate' : 'direct',
        };

        const { data: sbInserted, error: sbError } = await safeInsertManagementLead(supabase, insertPayload);

        if (sbError || !sbInserted) {
          console.error('Supabase contact lead write error:', sbError?.message || 'Unknown error');
          return res.status(500).json({
            success: false,
            error: `Unable to save enquiry to Supabase: ${sbError?.message || 'Insert failed'}`,
          });
        }

        responseLeadId = sbInserted.id;

        await recordStageHistoryInSupabase(supabase, {
          leadId: sbInserted.id,
          fromStage: null,
          toStage: sbInserted.pipeline_stage,
          changedBy: null,
          reason: 'Public contact enquiry submitted',
        });

        await createLeadActivityInSupabase(supabase, {
          leadId: sbInserted.id,
          targetType: 'management_lead',
          targetId: sbInserted.id,
          action: 'GENERAL_ENQUIRY_SUBMITTED',
          description: `New general enquiry (${finalEnquiryType}) from ${sbInserted.contact_name}`,
          category: 'crm',
          actorName: sbInserted.contact_name,
          actorRole: 'client',
          metadata: {
            enquiryType: finalEnquiryType,
            sourcePage: '/contact',
            referralCode: affCode,
          },
        });

        // Record authoritative referral record in Supabase
        if (affCode && sbInserted.id) {
          await recordAffiliateReferralInSupabase(supabase, affCode, {
            id: sbInserted.id,
            name: fullName.trim(),
            email: emailTrim,
            service: finalEnquiryType,
          });
        }

        // Create persistent admin notification in Supabase
        await createNotificationInSupabase(supabase, {
          role: 'admin',
          type: 'lead',
          title: affId ? 'New Affiliate-Referred Enquiry' : 'New General Enquiry',
          message: `${fullName.trim()} submitted an enquiry: ${finalEnquiryType}${affName ? ` (Referred by ${affName})` : ''}.`,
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
            notes: `Automated 24-hour sales follow-up for contact enquiry (${finalEnquiryType}).`,
          });
        } catch (folErr) {
          console.warn('Notice creating automated follow-up on contact enquiry:', folErr);
        }
      } else {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({
            success: false,
            error: 'Database service unavailable: Supabase is not configured in production.',
          });
        }

        // Save to local database manager (dev/test fallback only)
        const dbResult = dbManager.createGeneralEnquiry({
          fullName: fullName.trim(),
          email: emailTrim,
          phone: cleanPhone,
          enquiryType: finalEnquiryType,
          message: finalMessage,
          sourcePage: '/contact',
        });

        if (!dbResult.success) {
          return res.status(400).json({ success: false, error: dbResult.error });
        }

        // Attribution lock if referralCode supplied
        if (referralCode && dbResult.lead) {
          dbManager.recordAffiliateReferral(String(referralCode), {
            id: dbResult.lead.id,
            name: dbResult.lead.fullName,
            email: dbResult.lead.email,
            service: dbResult.lead.requestedService,
          });
        }

        responseLeadId = dbResult.lead?.id;
      }

      // Optional transactional email alert via Resend if configured
      const resendApiKey = process.env.RESEND_API_KEY;
      const contactEmail = process.env.CONTACT_EMAIL || 'hello@aviocloud.space';
      if (resendApiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendApiKey}`,
            },
            body: JSON.stringify({
              from: 'AVIO CLOUD Inquiries <onboarding@resend.dev>',
              to: [contactEmail],
              reply_to: emailTrim,
              subject: `General Enquiry: ${finalEnquiryType} — ${fullName.trim()}`,
              text: `AVIO CLOUD — General Contact Form Submission\n------------------------------------------------\nFull Name: ${fullName.trim()}\nEmail: ${emailTrim}\nPhone / WhatsApp: ${cleanPhone || 'Not provided'}\nEnquiry Type: ${finalEnquiryType}\n\nMessage:\n${finalMessage}`,
            }),
          });
        } catch (mailErr) {
          console.warn('Background email dispatch notice:', mailErr);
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

      let supabaseResult: any = null;
      const supabase = getSupabaseAdmin();
      if (supabase) {
        try {
          supabaseResult = await processMonthlyRenewalsInSupabase(supabase);
        } catch (sbErr: any) {
          console.warn('Notice processing monthly renewals in Supabase cron:', sbErr.message);
        }
      }

      const dbResult = dbManager.processMonthlyRenewals();
      const processedCount = (supabaseResult?.processedCount ?? 0) + (dbResult.processedCount ?? 0);

      return res.status(200).json({
        success: true,
        executedAt: new Date().toISOString(),
        supabaseProcessed: supabaseResult?.processedCount ?? 0,
        dbProcessed: dbResult.processedCount ?? 0,
        totalProcessed: processedCount,
        message: 'Monthly renewal check executed successfully.',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err.message || 'Error processing scheduled monthly renewals.',
      });
    }
  };

  app.get('/api/cron/process-renewals', handleCronRenewals);
  app.post('/api/cron/process-renewals', handleCronRenewals);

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
      const result = await processEmailOutbox(supabase, 25);
      return res.status(200).json({
        success: true,
        executedAt: new Date().toISOString(),
        ...result,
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

  // Daily automated server-side background renewal scheduler (24-hour fallback)
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
  const renewalInterval = setInterval(async () => {
    try {
      const supabase = getSupabaseAdmin();
      if (supabase) {
        await processMonthlyRenewalsInSupabase(supabase);
      }
      dbManager.processMonthlyRenewals();
    } catch (err: any) {
      console.warn('Background 24h monthly renewal execution notice:', err.message);
    }
  }, TWENTY_FOUR_HOURS);
  if (renewalInterval && typeof renewalInterval.unref === 'function') {
    renewalInterval.unref();
  }

  return app;
}
